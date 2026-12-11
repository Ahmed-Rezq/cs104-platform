const encoder = new TextEncoder();
const HOST_SESSION = '__Host-cs104_session';
const HOST_BROWSER = '__Host-cs104_browser';
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const PRIVATE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const MEDIA = 'https://ahmed-rezq.github.io/cs104-platform';
const PAGE_SIZE = 50;

function json(data, status = 200, cookie) {
  const headers = new Headers(PRIVATE);
  if (cookie) headers.set('Set-Cookie', cookie);
  return Response.json(data, { status, headers });
}

function fail(status, error) {
  return json({ error }, status);
}

function cookieValue(request, key) {
  return request.headers.get('Cookie')?.split(/;\s*/).find(value => value.startsWith(key + '='))?.slice(key.length + 1);
}

function tokenFrom(request, key) {
  const token = cookieValue(request, key);
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
}

function cookie(name, value, ttl) {
  return name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + ttl;
}

const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

async function signed(env, value) {
  if (!/^[a-f0-9]{64}$/.test(env.CS104_CODE_KEY ?? '')) throw new Error('Missing CS104_CODE_KEY');
  const key = await crypto.subtle.importKey('raw', encoder.encode(env.CS104_CODE_KEY),
    { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return hex(await crypto.subtle.sign('HMAC', key, encoder.encode(value)));
}

async function studentCode(env, id) {
  const tag = (await signed(env, 'cs104-code-v1:' + id)).slice(0, 24).toUpperCase();
  return 'CS104-' + tag.match(/.{6}/g).join('-');
}

function normalCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase().replace(/[\s-]/g, '');
  return /^CS104[A-F0-9]{24}$/.test(code) ? code : null;
}

function nameFrom(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().normalize('NFC');
  return name.length >= 2 && name.length <= 60 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(8192);
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > buffer.length) {
      await reader.cancel();
      return null;
    }
    buffer.set(value, length);
    length += value.length;
  }
  try { return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length))); }
  catch { return null; }
}

function owner(request, env) {
  const email = request.headers.get('oai-authenticated-user-email')?.trim().toLowerCase();
  const allowed = env.CS104_OWNER_EMAIL?.trim().toLowerCase();
  return Boolean(email && allowed && email === allowed && request.headers.get('oai-authenticated-user-id'));
}

async function authenticated(db, token) {
  if (!token) return null;
  return db.prepare(`SELECT student.* FROM cs104_sessions AS session
    JOIN cs104_students AS student ON student.id = session.student_id
    WHERE session.token_digest = ? AND session.expires > ?`)
    .bind(await digest(token), Date.now()).first();
}

function progressMap(rows) {
  return Object.fromEntries(rows.map(row => [row.part_id, {
    position: row.position,
    duration: row.duration,
    played: row.position,
    completed: Boolean(row.completed),
    noteOpens: row.note_opens,
  }]));
}

function profileData(row, progress) {
  return {
    id: row.id,
    name: row.name,
    joined: row.joined,
    lastActive: row.last_active,
    visitCount: row.visit_count,
    lastVisit: row.last_visit,
    progress: progressMap(progress),
  };
}

async function profile(env, row) {
  const { results } = await env.DB.prepare('SELECT * FROM cs104_progress WHERE student_id = ?')
    .bind(row.id).all();
  return { ...profileData(row, results), code: await studentCode(env, row.id) };
}

function studentVisit(db, id, now) {
  return db.prepare(`UPDATE cs104_students
    SET last_active = MAX(last_active, ?), visit_count = visit_count + 1,
    last_visit = MAX(COALESCE(last_visit, 0), ?) WHERE id = ?`).bind(now, now, id);
}

async function startSession(env, id, previousToken, statements = []) {
  const db = env.DB;
  const now = Date.now();
  const token = randomToken();
  const where = previousToken ? 'expires <= ? OR token_digest = ?' : 'expires <= ?';
  const params = previousToken ? [now, await digest(previousToken)] : [now];
  await db.batch([
    ...statements,
    db.prepare('DELETE FROM cs104_sessions WHERE ' + where).bind(...params),
    db.prepare('INSERT INTO cs104_sessions (token_digest, student_id, expires) VALUES (?, ?, ?)')
      .bind(await digest(token), id, now + SESSION_SECONDS * 1000),
    studentVisit(db, id, now),
  ]);
  const row = await db.prepare('SELECT * FROM cs104_students WHERE id = ?').bind(id).first();
  return json(await profile(env, row), 200, cookie(HOST_SESSION, token, SESSION_SECONDS));
}

const bounded = (value, max) => Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0;

function progressUpdate(db, id, part, data, importing = false) {
  const duration = bounded(data.duration, 21600);
  const position = bounded(data.position, duration || 21600);
  const notes = importing ? bounded(data.noteOpens, 10000) : 0;
  return db.prepare(`INSERT INTO cs104_progress (student_id, part_id, position, duration, completed, note_opens)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, part_id) DO UPDATE SET
      position = MAX(position, excluded.position), duration = MAX(duration, excluded.duration),
      completed = MAX(completed, excluded.completed), note_opens = MAX(note_opens, excluded.note_opens)`)
    .bind(id, part, position, duration, Number(data.completed === true && duration > 0 && position >= 0.9 * duration), notes);
}

async function register(env, data, previousToken, importing) {
  const name = nameFrom(data?.name);
  if (!name) return fail(400, 'اكتب اسمك من حرفين إلى ٦٠ حرفًا.');
  if (importing && (typeof data.transfer !== 'string' || !/^[a-f0-9]{64}$/.test(data.transfer) ||
      !data.progress || typeof data.progress !== 'object' || Array.isArray(data.progress))) {
    return fail(400, 'ملف التقدّم القديم غير صالح.');
  }
  const id = importing ? await signed(env, 'cs104-import-v1:' + data.transfer) : crypto.randomUUID();
  const db = env.DB;
  const now = Date.now();
  const code = await studentCode(env, id);
  const statements = [
    db.prepare(`INSERT INTO cs104_students (id, name, code_digest, joined, last_active)
      VALUES (?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`)
      .bind(id, name, await digest(normalCode(code)), importing && data.joined >= 1 && data.joined <= now ? Math.floor(data.joined) : now, now),
  ];
  if (importing) {
    for (let part = 1; part <= 5; part += 1) {
      if (data.progress[part]) statements.push(progressUpdate(db, id, part, data.progress[part], true));
    }
  }
  return startSession(env, id, previousToken, statements);
}

async function recordVisit(env, request, student) {
  const db = env.DB;
  const known = tokenFrom(request, HOST_BROWSER);
  const browser = known || randomToken();
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const operations = [
    db.prepare('INSERT OR IGNORE INTO cs104_browser_visits (browser_digest) VALUES (?)').bind(await digest(browser)),
    db.prepare(`INSERT INTO cs104_daily_visits (day, visits, first_at, last_at)
      VALUES (?, 1, ?, ?) ON CONFLICT(day) DO UPDATE SET visits = visits + 1,
      first_at = MIN(first_at, excluded.first_at), last_at = MAX(last_at, excluded.last_at)`).bind(day, now, now),
  ];
  if (student) operations.push(studentVisit(db, student.id, now));
  await db.batch(operations);
  return json({ ok: true }, 200, known ? null : cookie(HOST_BROWSER, browser, 31536000));
}

async function report(db, url) {
  const page = Number(url.searchParams.get('page') ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return fail(400, 'رقم الصفحة غير صالح.');
  const [rows, progress, totals, recent] = await db.batch([
    db.prepare('SELECT * FROM cs104_students ORDER BY joined DESC, id DESC LIMIT ? OFFSET ?')
      .bind(PAGE_SIZE + 1, page * PAGE_SIZE),
    db.prepare(`SELECT p.* FROM cs104_progress AS p WHERE p.student_id IN
      (SELECT id FROM cs104_students ORDER BY joined DESC, id DESC LIMIT ? OFFSET ?)`).bind(PAGE_SIZE, page * PAGE_SIZE),
    db.prepare(`SELECT SUM(visits) AS total, MIN(first_at) AS firstAt, MAX(last_at) AS lastAt,
      (SELECT COUNT(*) FROM cs104_browser_visits) AS browsers FROM cs104_daily_visits`),
    db.prepare('SELECT day, visits FROM cs104_daily_visits ORDER BY day DESC LIMIT 14'),
  ]);
  const byStudent = new Map();
  for (const row of progress.results) {
    if (!byStudent.has(row.student_id)) byStudent.set(row.student_id, []);
    byStudent.get(row.student_id).push(row);
  }
  return json({
    students: rows.results.slice(0, PAGE_SIZE).map(row => profileData(row, byStudent.get(row.id) || [])),
    hasNext: rows.results.length > PAGE_SIZE,
    visits: { ...totals.results[0], byDay: Object.fromEntries(recent.results.map(row => [row.day, row.visits])) },
  });
}

async function api(request, env, url) {
  const { pathname } = url;
  const method = request.method;
  const route = method + ' ' + pathname;
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) return fail(403, 'افتح المنصة من رابطها الأصلي.');
  const db = env.DB;

  if (pathname.startsWith('/api/admin/')) {
    if (!owner(request, env)) return fail(403, 'لوحة المتابعة مخصّصة للأدمن.');
    if (route === 'GET /api/admin/report') return report(db, url);
    if (route === 'GET /api/admin/student') {
      const row = await db.prepare('SELECT * FROM cs104_students WHERE id = ?').bind(url.searchParams.get('id') || '').first();
      return row ? json(await profile(env, row)) : fail(404, 'الطالب غير موجود.');
    }
    return fail(404, 'الطلب غير متاح.');
  }

  const token = tokenFrom(request, HOST_SESSION);
  if (route === 'POST /api/register') return register(env, await readBody(request), token, false);
  if (route === 'POST /api/import') return register(env, await readBody(request), token, true);
  if (route === 'POST /api/login') {
    const code = normalCode((await readBody(request))?.code);
    const row = code && await db.prepare('SELECT id FROM cs104_students WHERE code_digest = ?').bind(await digest(code)).first();
    return row ? startSession(env, row.id, token) : fail(401, 'الكود مش مظبوط. انسخه كامل وجرّب تاني.');
  }
  if (route === 'POST /api/logout') {
    if (token) await db.prepare('DELETE FROM cs104_sessions WHERE token_digest = ?').bind(await digest(token)).run();
    return json({ ok: true }, 200, cookie(HOST_SESSION, '', 0));
  }

  const student = await authenticated(db, token);
  if (route === 'POST /api/visit') return recordVisit(env, request, student);
  if (!student) return fail(401, 'ادخل بكود حسابك أولاً.');
  if (route === 'GET /api/me') return json(await profile(env, student));
  if (route === 'POST /api/progress' || route === 'POST /api/note') {
    const data = await readBody(request);
    if (data?.studentId !== student.id) return fail(409, 'الحساب اتغيّر. حدّث الصفحة وجرّب تاني.');
    const part = data.part;
    if (!Number.isInteger(part) || part < 1 || part > 5) return fail(400, 'الجزء غير صالح.');
    const change = pathname.endsWith('/note')
      ? db.prepare(`INSERT INTO cs104_progress (student_id, part_id, note_opens) VALUES (?, ?, 1)
          ON CONFLICT(student_id, part_id) DO UPDATE SET note_opens = note_opens + 1`).bind(student.id, part)
      : progressUpdate(db, student.id, part, data);
    await db.batch([
      change,
      db.prepare('UPDATE cs104_students SET last_active = MAX(last_active, ?) WHERE id = ?').bind(Date.now(), student.id),
    ]);
    return json({ ok: true });
  }
  return fail(404, 'الطلب غير متاح.');
}

function asset(path, head) {
  const headers = new Headers(PRIVATE);
  headers.set('Content-Type', path.endsWith('.js') ? 'application/javascript; charset=utf-8' :
    path.endsWith('.css') ? 'text/css; charset=utf-8' : 'text/html; charset=utf-8');
  headers.set('Referrer-Policy', path === '/admin.html' ? 'no-referrer' : 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://ahmed-rezq.github.io; media-src https://ahmed-rezq.github.io; connect-src 'self'; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  return new Response(head ? null : ASSETS[path], { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith('/api/')) return await api(request, env, url);
      const head = request.method === 'HEAD';
      if (request.method !== 'GET' && !head) return fail(405, 'الطريقة غير متاحة.');
      if (path === '/admin' || path === '/admin/' || path === '/admin.html') {
        if (!request.headers.get('oai-authenticated-user-id')) {
          return new Response(null, { status: 302, headers: { ...PRIVATE, Location: '/signin-with-chatgpt?return_to=%2Fadmin.html' } });
        }
        if (!owner(request, env)) return fail(403, 'لوحة المتابعة مخصّصة للأدمن.');
        if (path !== '/admin.html') return new Response(null, { status: 302, headers: { ...PRIVATE, Location: '/admin.html' } });
        return asset('/admin.html', head);
      }
      if (/^\/assets\/(characters\/[a-z-]+\.png|posters\/part[1-5]\.jpg|videos\/part[1-5]\.mp4|notes\/part[1-5]\.pdf)$/.test(path)) {
        return Response.redirect(MEDIA + path, 302);
      }
      const file = path === '/' ? '/index.html' : path;
      if (Object.hasOwn(ASSETS, file)) return asset(file, head);
      return fail(404, 'الصفحة غير موجودة.');
    } catch {
      return fail(503, 'الخدمة غير متاحة مؤقتًا. جرّب تاني.');
    }
  },
};
