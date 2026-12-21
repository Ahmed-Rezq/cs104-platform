// CS104 platform — Cloudflare Worker + D1.
// Students sign in with a name + code; the owner follows everything from /admin.

const SESSION_SECONDS = 60 * 60 * 24 * 30;
const COOKIE_SESSION = 'cs104_session';
const COOKIE_BROWSER = 'cs104_browser';
const COOKIE_ADMIN = 'cs104_admin';
const PARTS = 5;
const PAGE_SIZE = 50;
const PRIVATE = { 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff' };
const MEDIA = 'https://ahmed-rezq.github.io/cs104-platform';

const encoder = new TextEncoder();
const hex = bytes => Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
const randomToken = () => hex(crypto.getRandomValues(new Uint8Array(32)));
const digest = async value => hex(await crypto.subtle.digest('SHA-256', encoder.encode(value)));

function json(data, status = 200, cookies = []) {
  const headers = new Headers(PRIVATE);
  for (const value of [].concat(cookies).filter(Boolean)) headers.append('Set-Cookie', value);
  return Response.json(data, { status, headers });
}
const fail = (status, error) => json({ error }, status);

function cookieValue(request, key) {
  const raw = request.headers.get('Cookie');
  if (!raw) return null;
  const found = raw.split(/;\s*/).find(value => value.startsWith(key + '='));
  return found ? found.slice(key.length + 1) : null;
}
function tokenFrom(request, key) {
  const token = cookieValue(request, key);
  return /^[a-f0-9]{64}$/.test(token ?? '') ? token : null;
}
function cookie(name, value, ttl) {
  return name + '=' + value + '; Path=/; Secure; HttpOnly; SameSite=Lax; Max-Age=' + ttl;
}

async function readBody(request) {
  if (!request.headers.get('Content-Type')?.startsWith('application/json') || !request.body) return null;
  const reader = request.body.getReader();
  const buffer = new Uint8Array(16384);
  let length = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (length + value.length > buffer.length) { await reader.cancel(); return null; }
    buffer.set(value, length);
    length += value.length;
  }
  try { return JSON.parse(new TextDecoder().decode(buffer.subarray(0, length))); }
  catch { return null; }
}

function normalCode(value) {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase().replace(/[\s-]/g, '');
  return /^CS104[A-F0-9]{24}$/.test(code) ? code : null;
}
function prettyCode(code) {
  const body = String(code || '').replace(/^CS104-?/, '').replace(/[^A-F0-9]/gi, '').toUpperCase();
  return 'CS104-' + body.match(/.{6}/g).join('-');
}
function newCode() {
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return prettyCode(hex(bytes));
}
function maskCode(code) {
  const groups = String(code || '').split('-');
  if (groups.length < 5) return 'CS104-••••••';
  return groups[0] + '-' + groups[1] + '-' + groups.slice(2).map(() => '••••••').join('-');
}
// ---------- name matching ----------
// Two names count as "the same person" after folding the Arabic spelling
// differences people type, and allowing one or two letters of slip.
function nameKey(value) {
  return String(value || '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ة/g, 'ه')
    .replace(/ى/g, 'ي')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();
}
function editDistance(a, b) {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    const current = [i];
    for (let j = 1; j <= b.length; j += 1) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      current[j] = Math.min(previous[j] + 1, current[j - 1] + 1, previous[j - 1] + cost);
    }
    previous = current;
  }
  return previous[b.length];
}
function closeName(a, b) {
  const ka = nameKey(a);
  const kb = nameKey(b);
  if (!ka || !kb) return false;
  if (ka === kb) return true;
  const ca = ka.replace(/ /g, '');
  const cb = kb.replace(/ /g, '');
  if (ca === cb) return true;
  const wa = ka.split(' ');
  const wb = kb.split(' ');
  if (wa.length !== wb.length && Math.min(ca.length, cb.length) >= 3) {
    const subset = (x, y) => x.every((word) => y.includes(word));
    if (subset(wa, wb) || subset(wb, wa)) return true;
  }
  const distance = editDistance(ca, cb);
  const shortest = Math.min(ca.length, cb.length);
  if (shortest >= 8) return distance <= 2;
  if (shortest >= 6) return distance <= 1;
  return false;
}
function proofKey(value) {
  return typeof value === 'string' ? value.toUpperCase().replace(/[^A-Z0-9]/g, '') : '';
}
function nameFrom(value) {
  if (typeof value !== 'string') return null;
  const name = value.trim().normalize('NFC').replace(/\s+/g, ' ');
  return name.length >= 2 && name.length <= 60 && !/[\u0000-\u001f\u007f]/.test(name) ? name : null;
}
function textFrom(value, max = 600) {
  if (typeof value !== 'string') return '';
  return value.trim().normalize('NFC').slice(0, max);
}

// ---------- rate limiting (per isolate, best effort) ----------
const hits = new Map();
function limited(key, max, windowMs) {
  const now = Date.now();
  const list = (hits.get(key) || []).filter(t => now - t < windowMs);
  list.push(now);
  hits.set(key, list);
  if (hits.size > 5000) hits.clear();
  return list.length > max;
}
function clientKey(request) {
  return request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'local';
}

// ---------- admin passcode ----------
// Workers Free caps CPU per request, so the passcode uses a salted, iterated
// SHA-256 (cheap enough to run inside the request, still not a plain hash).
const PASS_ROUNDS = 600;
async function stretch(passcode, saltHex) {
  let bytes = encoder.encode(saltHex + ':' + passcode);
  for (let i = 0; i < PASS_ROUNDS; i += 1) {
    bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  }
  return hex(bytes);
}
async function makePasscode(passcode) {
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  return 'stretch1$' + PASS_ROUNDS + '$' + salt + '$' + await stretch(passcode, salt);
}
async function checkPasscode(passcode, stored) {
  const [scheme, , salt, hash] = String(stored || '').split('$');
  if (scheme !== 'stretch1' || !salt || !hash) return false;
  return (await stretch(passcode, salt)) === hash;
}

// ---------- shapes ----------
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
    suggestionsDone: Boolean(row.suggestions_done),
    progress: progressMap(progress),
  };
}

async function studentById(env, id) {
  return env.DB.prepare('SELECT * FROM students WHERE id = ?').bind(id).first();
}
async function progressRows(env, id) {
  const { results } = await env.DB.prepare('SELECT * FROM progress WHERE student_id = ?').bind(id).all();
  return results;
}
async function unreadCount(env, id) {
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM messages WHERE student_id = ? AND read_at IS NULL').bind(id).first();
  return row ? row.n : 0;
}
async function openReminder(env, id) {
  const row = await env.DB.prepare('SELECT * FROM reminders WHERE student_id = ? AND pressed_at IS NULL ORDER BY sent_at DESC LIMIT 1').bind(id).first();
  return row ? { stage: row.stage, sentAt: row.sent_at } : null;
}

async function profile(env, row) {
  const [progress, unread, reminder] = await Promise.all([
    progressRows(env, row.id), unreadCount(env, row.id), openReminder(env, row.id),
  ]);
  const [pending, chatUnread, pendingCount] = await Promise.all([
    pendingAlert(env, row.id), unreadChat(env, row.id),
    env.DB.prepare(`SELECT COUNT(*) AS n FROM alerts AS a
      LEFT JOIN alert_states AS st ON st.alert_id = a.id AND st.student_id = ?
      WHERE (a.student_id IS NULL OR a.student_id = ?) AND st.pressed_at IS NULL`).bind(row.id, row.id).first(),
  ]);
  await ensureLevelDrafts(env, row);
  const level = await pendingLevel(env, row.id);
  return {
    ...profileData(row, progress),
    code: row.code,
    pendingLevel: level,
    unreadMessages: unread,
    startReminder: reminder,
    pendingAlert: pending ? { id: pending.id, title: pending.title, body: pending.body, buttonLabel: pending.button_label } : null,
    pendingAlerts: pendingCount ? pendingCount.n : 0,
    unreadChat: chatUnread,
  };
}

async function session(env, token) {
  if (!token) return null;
  return env.DB.prepare(`SELECT student.* FROM sessions AS session
    JOIN students AS student ON student.id = session.student_id
    WHERE session.token_digest = ? AND session.expires > ?`)
    .bind(await digest(token), Date.now()).first();
}

async function startSession(env, id, previousToken, statements = [], extraCookies = []) {
  const now = Date.now();
  const token = randomToken();
  const where = previousToken ? 'expires <= ? OR token_digest = ?' : 'expires <= ?';
  const params = previousToken ? [now, await digest(previousToken)] : [now];
  await env.DB.batch([
    ...statements,
    env.DB.prepare('DELETE FROM sessions WHERE ' + where).bind(...params),
    env.DB.prepare('INSERT INTO sessions (token_digest, student_id, expires) VALUES (?, ?, ?)')
      .bind(await digest(token), id, now + SESSION_SECONDS * 1000),
    env.DB.prepare('UPDATE students SET last_active = MAX(last_active, ?), visit_count = visit_count + 1, last_visit = MAX(COALESCE(last_visit, 0), ?) WHERE id = ?')
      .bind(now, now, id),
  ]);
  const row = await studentById(env, id);
  return json(await profile(env, row), 200, [cookie(COOKIE_SESSION, token, SESSION_SECONDS), ...extraCookies]);
}

// Every browser gets a random identifier, so an account can be recognised on
// the device that made it without trusting the name alone.
function ensureBrowser(request) {
  const known = tokenFrom(request, COOKIE_BROWSER);
  if (known) return { token: known, cookie: null };
  const token = randomToken();
  return { token, cookie: cookie(COOKIE_BROWSER, token, 31536000) };
}

// ---------- student API ----------
async function register(env, request, data, previousToken) {
  const name = nameFrom(data?.name);
  if (!name) return fail(400, 'اكتب اسمك من حرفين إلى ٦٠ حرفًا.');
  if (data?.force !== true) {
    const { results } = await env.DB.prepare('SELECT id, name, code, joined FROM students ORDER BY joined ASC LIMIT 1000').all();
    const matches = results.filter((row) => closeName(name, row.name));
    if (matches.length) {
      const matchId = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO account_matches (id, typed_name, student_id, candidate_count, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(matchId, name, matches[0].id, matches.length, Date.now()).run();
      return json({
        match: true,
        matchId,
        matches: matches.map((row) => ({
          id: row.id,
          name: row.name,
          maskedCode: maskCode(row.code),
          joined: row.joined,
        })),
      });
    }
  }
  const id = crypto.randomUUID();
  const now = Date.now();
  let code = newCode();
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const taken = await env.DB.prepare('SELECT id FROM students WHERE code_digest = ?').bind(await digest(normalCode(code))).first();
    if (!taken) break;
    code = newCode();
  }
  const browser = ensureBrowser(request);
  const insert = env.DB.prepare(`INSERT INTO students (id, name, code, code_digest, joined, last_active, suggestions_done)
    VALUES (?, ?, ?, ?, ?, ?, 0)`).bind(id, name, code, await digest(normalCode(code)), now, now);
  const remember = env.DB.prepare('INSERT OR IGNORE INTO student_browsers (student_id, browser_digest, seen_at) VALUES (?, ?, ?)')
    .bind(id, await digest(browser.token), now);
  return startSession(env, id, previousToken, [insert, remember], [browser.cookie]);
}

async function login(env, data, previousToken) {
  const code = normalCode(data?.code);
  if (!code) return fail(401, 'الكود مش مظبوط. انسخه كامل وجرّب تاني.');
  const row = await env.DB.prepare('SELECT id FROM students WHERE code_digest = ?').bind(await digest(code)).first();
  if (!row) return fail(401, 'الكود مش مظبوط. انسخه كامل وجرّب تاني.');
  return startSession(env, row.id, previousToken);
}

async function claimAccount(env, request, data, previousToken) {
  if (limited('claim:' + clientKey(request), 8, 10 * 60 * 1000)) return fail(429, 'محاولات كتير. استنى شوية وجرّب تاني.');
  const studentId = typeof data?.studentId === 'string' ? data.studentId : '';
  const proof = proofKey(data?.proof);
  const matchId = typeof data?.matchId === 'string' ? data.matchId : '';
  if (!studentId || proof.length < 4) return fail(400, 'اكتب آخر ٤ حروف أو أرقام من الكود.');
  const row = await env.DB.prepare('SELECT id, name, code FROM students WHERE id = ?').bind(studentId).first();
  if (!row) return fail(404, 'الحساب مش موجود. حدّث الصفحة وجرّب تاني.');
  const code = proofKey(row.code);
  if (!(proof === code || code.endsWith(proof))) {
    return fail(401, 'الكود مش مطابق. اتأكد من آخر ٤ حروف من كودك وجرّب تاني.');
  }
  const match = matchId
    ? await env.DB.prepare('SELECT id, typed_name FROM account_matches WHERE id = ?').bind(matchId).first()
    : null;
  if (match && !closeName(match.typed_name, row.name)) return fail(400, 'الاسم مش مطابق للحساب. جرّب من الأول.');
  const browser = ensureBrowser(request);
  const statements = [
    env.DB.prepare('INSERT OR IGNORE INTO student_browsers (student_id, browser_digest, seen_at) VALUES (?, ?, ?)')
      .bind(row.id, await digest(browser.token), Date.now()),
  ];
  if (match) {
    statements.push(env.DB.prepare('UPDATE account_matches SET claimed_at = ?, student_id = ? WHERE id = ? AND claimed_at IS NULL')
      .bind(Date.now(), row.id, match.id));
  }
  return startSession(env, row.id, previousToken, statements, [browser.cookie]);
}

async function recordVisit(env, request, student) {
  const known = tokenFrom(request, COOKIE_BROWSER);
  const browser = known || randomToken();
  const now = Date.now();
  const day = new Date(now).toISOString().slice(0, 10);
  const operations = [
    env.DB.prepare('INSERT OR IGNORE INTO browser_visits (browser_digest) VALUES (?)').bind(await digest(browser)),
    env.DB.prepare(`INSERT INTO daily_visits (day, visits, first_at, last_at)
      VALUES (?, 1, ?, ?) ON CONFLICT(day) DO UPDATE SET visits = visits + 1,
      first_at = MIN(first_at, excluded.first_at), last_at = MAX(last_at, excluded.last_at)`).bind(day, now, now),
  ];
  if (student) {
    operations.push(env.DB.prepare(`INSERT INTO student_browsers (student_id, browser_digest, seen_at) VALUES (?, ?, ?)
      ON CONFLICT(student_id, browser_digest) DO UPDATE SET seen_at = excluded.seen_at`)
      .bind(student.id, await digest(browser), now));
    operations.push(env.DB.prepare('UPDATE students SET last_active = MAX(last_active, ?) WHERE id = ?').bind(now, student.id));
  }
  await env.DB.batch(operations);
  return json({ ok: true }, 200, known ? null : cookie(COOKIE_BROWSER, browser, 31536000));
}

const bounded = (value, max) => Number.isFinite(value) ? Math.max(0, Math.min(max, Math.round(value))) : 0;

function progressUpdate(env, id, part, data) {
  const duration = bounded(data.duration, 21600);
  const position = bounded(data.position, duration || 21600);
  return env.DB.prepare(`INSERT INTO progress (student_id, part_id, position, duration, completed, updated_at)
    VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(student_id, part_id) DO UPDATE SET
      position = MAX(position, excluded.position), duration = MAX(duration, excluded.duration),
      completed = MAX(completed, excluded.completed), updated_at = excluded.updated_at`)
    .bind(id, part, position, duration, Number(data.completed === true && duration > 0 && position >= 0.9 * duration), Date.now());
}

// ---------- recovery ----------
async function recoverySearch(env, request, data) {
  const raw = textFrom(data?.name, 60);
  if (raw.length < 2) return fail(400, 'اكتب اسمك (حرفين على الأقل).');
  const like = '%' + raw.replace(/[%_]/g, '') + '%';
  const { results } = await env.DB.prepare(`SELECT id, name, joined, code, last_active FROM students
    WHERE lower(name) LIKE lower(?) ORDER BY joined DESC LIMIT 20`).bind(like).all();
  const browser = tokenFrom(request, COOKIE_BROWSER);
  const browserDigest = browser ? await digest(browser) : null;
  const known = new Set();
  if (browserDigest && results.length) {
    const { results: rows } = await env.DB.prepare(
      'SELECT student_id FROM student_browsers WHERE browser_digest = ?').bind(browserDigest).all();
    rows.forEach(row => known.add(row.student_id));
  }
  const progress = new Map();
  if (results.length) {
    const ids = results.map(row => row.id);
    const { results: rows } = await env.DB.prepare(
      `SELECT student_id, position, duration, completed FROM progress WHERE student_id IN (${ids.map(() => '?').join(',')})`)
      .bind(...ids).all();
    rows.forEach(row => {
      const list = progress.get(row.student_id) || [];
      list.push(row);
      progress.set(row.student_id, list);
    });
  }
  return json({
    matches: results.map(row => {
      const list = progress.get(row.id) || [];
      const percent = list.length ? list.reduce((sum, p) => sum
        + (p.duration ? Math.min(100, (p.position / p.duration) * 100) : (p.completed ? 100 : 0)), 0) / PARTS : 0;
      return {
        id: row.id,
        name: row.name,
        joined: row.joined,
        lastActive: row.last_active,
        maskedCode: maskCode(row.code),
        percent: Math.round(percent),
        sameBrowser: known.has(row.id),
      };
    }),
  });
}

async function recoveryRequest(env, request, data) {
  const id = String(data?.studentId || '');
  const row = await studentById(env, id);
  if (!row) return fail(404, 'الحساب مش موجود.');
  const key = clientKey(request);
  if (limited('rec:' + key, 6, 60 * 60 * 1000)) return fail(429, 'حاول تاني بعد شوية.');

  const browser = ensureBrowser(request);
  const browserDigest = await digest(browser.token);
  const known = await env.DB.prepare('SELECT 1 FROM student_browsers WHERE student_id = ? AND browser_digest = ?')
    .bind(id, browserDigest).first();
  if (known) return json({ status: 'instant', code: row.code }, 200, [browser.cookie]);
  const pending = await env.DB.prepare("SELECT id FROM recoveries WHERE student_id = ? AND status = 'pending' LIMIT 1")
    .bind(id).first();
  if (pending) return json({ status: 'pending', requestId: pending.id }, 200, [browser.cookie]);
  const requestId = crypto.randomUUID();
  await env.DB.prepare(`INSERT INTO recoveries (id, student_id, browser_digest, note, created_at, status)
    VALUES (?, ?, ?, ?, ?, 'pending')`)
    .bind(requestId, id, browserDigest, textFrom(data?.note, 200), Date.now()).run();
  return json({ status: 'pending', requestId }, 200, [browser.cookie]);
}

async function recoveryStatus(env, request, url) {
  const id = url.searchParams.get('id') || '';
  const row = await env.DB.prepare('SELECT * FROM recoveries WHERE id = ?').bind(id).first();
  if (!row) return fail(404, 'الطلب مش موجود.');
  const browser = tokenFrom(request, COOKIE_BROWSER);
  const browserDigest = browser ? await digest(browser) : '';
  if (row.status !== 'approved') return json({ status: row.status });
  if (!row.browser_digest || row.browser_digest !== browserDigest) return fail(403, 'الطلب ده مش من المتصفح ده.');
  const student = await studentById(env, row.student_id);
  return json({ status: 'approved', code: student ? student.code : null });
}



const RECOVERY_REPLY = 'تم استعادة حسابك ✅ أنا كودي، لو محتاج أي حاجة اكتبلي هنا';
async function sendRecoveryReply(env, recoveryId) {
  const row = await env.DB.prepare('SELECT student_id FROM recoveries WHERE id = ?').bind(recoveryId).first();
  if (!row || !row.student_id) return false;
  const now = Date.now();
  const recent = await env.DB.prepare(`SELECT 1 FROM chat_messages WHERE student_id = ? AND from_role = 'admin'
    AND body = ? AND created_at > ?`).bind(row.student_id, RECOVERY_REPLY, now - 60 * 60 * 1000).first();
  if (recent) return false;
  await env.DB.prepare(`INSERT INTO chat_messages (id, student_id, from_role, body, created_at, status, sent_at)
    VALUES (?, ?, 'admin', ?, ?, 'sent', ?)`)
    .bind(crypto.randomUUID(), row.student_id, RECOVERY_REPLY, now, now).run();
  return true;
}

// ---------- alerts + private chat ----------
async function pendingAlert(env, studentId) {
  const row = await env.DB.prepare(`SELECT a.* FROM alerts AS a
    LEFT JOIN alert_states AS st ON st.alert_id = a.id AND st.student_id = ?
    WHERE (a.student_id IS NULL OR a.student_id = ?) AND st.pressed_at IS NULL
      AND COALESCE(a.mode, 'gate') = 'gate'
    ORDER BY a.created_at ASC LIMIT 1`).bind(studentId, studentId).first();
  return row || null;
}

async function alertsFor(env, studentId) {
  const { results } = await env.DB.prepare(`SELECT a.*, st.seen_at, st.pressed_at FROM alerts AS a
    LEFT JOIN alert_states AS st ON st.alert_id = a.id AND st.student_id = ?
    WHERE (a.student_id IS NULL OR a.student_id = ?)
    ORDER BY a.created_at DESC LIMIT 100`).bind(studentId, studentId).all();
  return results;
}

async function markAlert(env, studentId, alertId, field) {
  const alert = await env.DB.prepare('SELECT * FROM alerts WHERE id = ?').bind(alertId).first();
  if (!alert || (alert.student_id && alert.student_id !== studentId)) return false;
  await env.DB.prepare(`INSERT INTO alert_states (alert_id, student_id, ${field}) VALUES (?, ?, ?)
    ON CONFLICT(alert_id, student_id) DO UPDATE SET ${field} = COALESCE(alert_states.${field}, excluded.${field})`)
    .bind(alertId, studentId, Date.now()).run();
  return true;
}

async function unreadChat(env, studentId) {
  const row = await env.DB.prepare("SELECT COUNT(*) AS n FROM chat_messages WHERE student_id = ? AND from_role = 'admin' AND status = 'sent' AND read_at IS NULL")
    .bind(studentId).first();
  return row ? row.n : 0;
}

async function chatThread(env, studentId, { includeDrafts = false } = {}) {
  const sql = includeDrafts
    ? 'SELECT * FROM chat_messages WHERE student_id = ? ORDER BY created_at ASC'
    : "SELECT * FROM chat_messages WHERE student_id = ? AND (from_role = 'student' OR status = 'sent') ORDER BY created_at ASC";
  const { results } = await env.DB.prepare(sql).bind(studentId).all();
  return results;
}


// ---------- level messages (per-student, approved by the owner) ----------
const LEVEL_TRIGGERS = [
  { key: 'welcome', label: 'أول زيارة للمنصة' },
  { key: 'first_video', label: 'خلاص أول قسم فيديوهات' },
  { key: 'first_notes', label: 'خلاص أول قسم مذكرات' },
  { key: 'p25', label: 'تقدّم ٢٥٪' },
  { key: 'p50', label: 'تقدّم ٥٠٪' },
  { key: 'p75', label: 'تقدّم ٧٥٪' },
  { key: 'p100', label: 'تقدّم ١٠٠٪' },
];
const LEVEL_BANDS = [
  { key: 'lt25', label: 'أقل من ٢٥٪' },
  { key: 'b25', label: 'من ٢٥٪ لأقل من ٥٠٪' },
  { key: 'b50', label: 'من ٥٠٪ لأقل من ٧٥٪' },
  { key: 'b75', label: 'من ٧٥٪ لأقل من ١٠٠٪' },
  { key: 'b100', label: '١٠٠٪' },
];
const LEVEL_TEMPLATES = {
  lt25: { title: 'يلا نبدأ يا {الاسم}', body: 'لسه نسبة تقدمك {النسبة}٪. عايزين نشوف تقدم أكبر خلال الأيام الجاية، ابدأ بجزء واحد بس النهاردة.', buttonLabel: 'هبدأ' },
  b25: { title: 'خطوة حلوة يا {الاسم}', body: 'وصلت {النسبة}٪ من الكورس. كمّل بنفس الشكل وخلي كل يوم فيه جزء صغير.', buttonLabel: 'كمّل' },
  b50: { title: 'برافو يا {الاسم}!', body: 'خلصت {النسبة}٪ من الكورس. أنت عدّيت النص، حافظ على الحماس ده.', buttonLabel: 'كمّل' },
  b75: { title: 'قرّبت تخلص يا {الاسم}', body: 'وصلت {النسبة}٪. فاضل شوية صغير، كمّل لحد آخر جزء.', buttonLabel: 'كمّل' },
  b100: { title: 'مبروك يا {الاسم}', body: 'خلصت {النسبة}٪ من الكورس. راجع المذكرات تاني وخلّي المراجعة عادة.', buttonLabel: 'تمام' },
};

function bandOf(percent) {
  if (percent >= 99.5) return 'b100';
  if (percent >= 75) return 'b75';
  if (percent >= 50) return 'b50';
  if (percent >= 25) return 'b25';
  return 'lt25';
}

async function levelTemplates(env) {
  const { results } = await env.DB.prepare("SELECT key, value FROM settings WHERE key LIKE 'level:%'").all();
  const saved = new Map();
  results.forEach((row) => {
    try { saved.set(row.key.slice(6), JSON.parse(row.value)); } catch {}
  });
  return LEVEL_BANDS.map((band) => {
    const row = saved.get(band.key) || {};
    const base = LEVEL_TEMPLATES[band.key];
    return {
      band: band.key, label: band.label,
      title: row.title || base.title,
      body: row.body || base.body,
      buttonLabel: row.buttonLabel || base.buttonLabel,
    };
  });
}

const AR_DIGITS = ['٠', '١', '٢', '٣', '٤', '٥', '٦', '٧', '٨', '٩'];
const arabicNumber = (value) => String(value).replace(/[0-9]/g, (d) => AR_DIGITS[Number(d)]);
async function levelPresets(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'level:presets'").first();
  if (!row) return [];
  try {
    const list = JSON.parse(row.value);
    return Array.isArray(list) ? list : [];
  } catch {
    return [];
  }
}

function renderTemplate(text, name, percent) {
  return String(text || '')
    .replaceAll('{الاسم}', name || '')
    .replaceAll('{النسبة}', arabicNumber(percent));
}

async function levelSnapshot(env, studentId) {
  const { results } = await env.DB.prepare('SELECT * FROM progress WHERE student_id = ?').bind(studentId).all();
  const first = results.find(row => Number(row.part_id) === 1);
  const percent = results.length ? results.reduce((sum, p) => sum
    + (p.duration ? Math.min(100, (p.position / p.duration) * 100) : (p.completed ? 100 : 0)), 0) / PARTS : 0;
  return {
    percent: Math.round(percent),
    met: {
      welcome: true,
      first_video: Boolean(first && first.completed),
      first_notes: Boolean(first && Number(first.note_opens) > 0),
      p25: percent >= 25,
      p50: percent >= 50,
      p75: percent >= 75,
      p100: percent >= 99.5,
    },
  };
}

async function levelExcluded(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'level:exclude'").first();
  let list = ['أحمد رزق'];
  if (row) {
    try {
      const saved = JSON.parse(row.value);
      if (Array.isArray(saved)) list = saved;
    } catch {}
  }
  return list;
}

async function ensureLevelDrafts(env, student) {
  const norm = (value) => String(value || '').trim().toLowerCase();
  const excluded = await levelExcluded(env);
  if (excluded.some(name => norm(name) === norm(student.name))) return;
  const presets = await levelPresets(env);
  const preset = presets.find(item => norm(item.match) === norm(student.name));
  if (preset) {
    const made = await env.DB.prepare("SELECT 1 FROM level_messages WHERE student_id = ? AND trigger_key = 'preset'").bind(student.id).first();
    if (!made) {
      await env.DB.prepare(`INSERT OR IGNORE INTO level_messages
        (id, student_id, trigger_key, band, title, body, button_label, status, created_at)
        VALUES (?, ?, 'preset', 'custom', ?, ?, ?, 'draft', ?)`)
        .bind(crypto.randomUUID(), student.id, preset.title || 'رسالة ليك', preset.body, preset.buttonLabel || 'تمام', Date.now()).run();
    }
    return;
  }
  const snap = await levelSnapshot(env, student.id);
  const { results: existing } = await env.DB.prepare('SELECT trigger_key FROM level_messages WHERE student_id = ?').bind(student.id).all();
  const have = new Set(existing.map(row => row.trigger_key));
  const missing = LEVEL_TRIGGERS.filter(t => snap.met[t.key] && !have.has(t.key));
  if (!missing.length) return;
  const templates = await levelTemplates(env);
  const band = bandOf(snap.percent);
  const tpl = templates.find(item => item.band === band) || templates[0];
  const now = Date.now();
  for (const trigger of missing) {
    await env.DB.prepare(`INSERT OR IGNORE INTO level_messages
      (id, student_id, trigger_key, band, title, body, button_label, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'draft', ?)`)
      .bind(crypto.randomUUID(), student.id, trigger.key, band,
        renderTemplate(tpl.title, student.name, snap.percent),
        renderTemplate(tpl.body, student.name, snap.percent),
        tpl.buttonLabel, now).run();
  }
}

async function pendingLevel(env, studentId) {
  const row = await env.DB.prepare(`SELECT * FROM level_messages
    WHERE student_id = ? AND status = 'approved' AND pressed_at IS NULL
    ORDER BY created_at ASC LIMIT 1`).bind(studentId).first();
  if (!row) return null;
  await env.DB.prepare('UPDATE level_messages SET seen_at = COALESCE(seen_at, ?) WHERE id = ?').bind(Date.now(), row.id).run();
  return { id: row.id, triggerKey: row.trigger_key, title: row.title, body: row.body, buttonLabel: row.button_label };
}

async function markLevel(env, studentId, id, field) {
  const row = await env.DB.prepare('SELECT * FROM level_messages WHERE id = ? AND student_id = ?').bind(id, studentId).first();
  if (!row || row.status !== 'approved') return false;
  await env.DB.prepare(`UPDATE level_messages SET ${field} = COALESCE(${field}, ?) WHERE id = ?`).bind(Date.now(), id).run();
  return true;
}


// ---------- read-only events feed (monitoring) ----------
async function eventsKey(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'events_key'").first();
  return row ? row.value : null;
}

function parseSince(raw) {
  if (!raw) return 0;
  const text = String(raw).trim();
  if (/^\d+$/.test(text)) return Number(text);
  const parsed = Date.parse(text);
  return Number.isFinite(parsed) ? parsed : 0;
}

async function eventsFeed(env, url) {
  const since = parseSince(url.searchParams.get('since'));
  const limitRaw = Number(url.searchParams.get('limit') || 200);
  const limit = Number.isSafeInteger(limitRaw) && limitRaw > 0 ? Math.min(limitRaw, 1000) : 200;
  const lower = Math.max(0, since);
  const [students, progress, recoveries, chats, suggestions, levels, alerts, matches] = await env.DB.batch([
    env.DB.prepare('SELECT id, name, joined, last_active, visit_count FROM students'),
    env.DB.prepare('SELECT * FROM progress WHERE COALESCE(updated_at, 0) >= ?').bind(lower),
    env.DB.prepare('SELECT * FROM recoveries WHERE created_at >= ? OR COALESCE(decided_at, 0) >= ?').bind(lower, lower),
    env.DB.prepare('SELECT * FROM chat_messages WHERE created_at >= ? OR COALESCE(sent_at, 0) >= ?').bind(lower, lower),
    env.DB.prepare('SELECT * FROM suggestions WHERE created_at >= ? OR COALESCE(read_at, 0) >= ?').bind(lower, lower),
    env.DB.prepare('SELECT * FROM level_messages WHERE created_at >= ? OR COALESCE(approved_at, 0) >= ? OR COALESCE(seen_at, 0) >= ? OR COALESCE(pressed_at, 0) >= ?')
      .bind(lower, lower, lower, lower),
    env.DB.prepare('SELECT * FROM alerts WHERE created_at >= ?').bind(lower),
    env.DB.prepare('SELECT * FROM account_matches WHERE created_at >= ? OR COALESCE(claimed_at, 0) >= ?').bind(lower, lower),
  ]);
  const names = new Map(students.results.map((row) => [row.id, row.name]));
  const events = [];
  const push = (type, at, studentId, data, extraId = '') => {
    if (!at || at < lower) return;
    events.push({
      id: type + ':' + (studentId || 'x') + ':' + at + (extraId ? ':' + extraId : ''),
      type, at, studentId: studentId || null, student: studentId ? names.get(studentId) || null : null, data,
    });
  };
  students.results.forEach((row) => {
    if (row.joined >= lower) push('student_registered', row.joined, row.id, { visits: row.visit_count });
  });
  progress.results.forEach((row) => {
    const at = Number(row.updated_at || 0);
    if (!at || at < lower) return;
    push('progress', at, row.student_id, {
      part: row.part_id, position: row.position, duration: row.duration,
      completed: Boolean(row.completed), noteOpens: row.note_opens,
    }, 'p' + row.part_id);
  });
  recoveries.results.forEach((row) => {
    push('recovery_requested', row.created_at, row.student_id, { status: row.status }, row.id);
    if (row.decided_at) push('recovery_decided', row.decided_at, row.student_id, { status: row.status }, row.id);
  });
  chats.results.forEach((row) => {
    if (row.from_role === 'student') push('chat_from_student', row.created_at, row.student_id, { body: row.body }, row.id);
    else {
      push('chat_draft', row.created_at, row.student_id, { status: row.status, body: row.body }, row.id);
      if (row.sent_at) push('chat_sent', row.sent_at, row.student_id, { body: row.body }, row.id);
    }
  });
  suggestions.results.forEach((row) => {
    push('suggestion', row.created_at, row.student_id, { additions: row.additions, subject: row.subject }, row.id);
    if (row.read_at) push('suggestion_read', row.read_at, row.student_id, {}, row.id);
  });
  levels.results.forEach((row) => {
    push('level_message', row.created_at, row.student_id, { trigger: row.trigger_key, status: row.status, title: row.title }, row.id);
    if (row.approved_at) push('level_approved', row.approved_at, row.student_id, { title: row.title }, row.id);
    if (row.seen_at) push('level_seen', row.seen_at, row.student_id, { title: row.title }, row.id);
    if (row.pressed_at) push('level_pressed', row.pressed_at, row.student_id, { title: row.title }, row.id);
  });
  alerts.results.forEach((row) => {
    push('alert_created', row.created_at, row.student_id, { title: row.title, mode: row.mode || 'gate' }, row.id);
  });
  matches.results.forEach((row) => {
    push('account_match_prompt', row.created_at, null, { typed: row.typed_name, candidates: row.candidate_count }, row.id);
    if (row.claimed_at) push('account_claimed', row.claimed_at, row.student_id, { typed: row.typed_name }, row.id);
  });
  events.sort((a, b) => a.at - b.at);
  const page = events.slice(0, limit);
  const last = page.length ? page[page.length - 1].at + 1 : lower;
  return json({
    ok: true,
    since: lower,
    now: Date.now(),
    count: page.length,
    hasMore: events.length > page.length,
    nextSince: last,
    events: page,
  });
}

// ---------- admin ----------
async function setupKeyValue(env) {
  const row = await env.DB.prepare("SELECT value FROM settings WHERE key = 'setup_key'").first();
  return row ? row.value : null;
}
async function setupKeyOk(env, provided) {
  if (typeof provided !== 'string' || provided.length < 16) return false;
  const stored = await setupKeyValue(env);
  return Boolean(stored) && stored === provided;
}

async function adminConfigured(env) {
  return Boolean(await env.DB.prepare('SELECT 1 FROM admin LIMIT 1').first());
}
async function adminSession(env, request) {
  const token = tokenFrom(request, COOKIE_ADMIN);
  if (!token) return false;
  const row = await env.DB.prepare('SELECT 1 FROM admin_sessions WHERE token_digest = ? AND expires > ?')
    .bind(await digest(token), Date.now()).first();
  return Boolean(row);
}

async function report(env, url) {
  const page = Number(url.searchParams.get('page') ?? 0);
  if (!Number.isSafeInteger(page) || page < 0 || page > 100000) return fail(400, 'رقم الصفحة غير صالح.');
  const [rows, progress, totals, recent, suggestionRows, messageRows] = await env.DB.batch([
    env.DB.prepare('SELECT * FROM students ORDER BY joined DESC, id DESC LIMIT ? OFFSET ?').bind(PAGE_SIZE + 1, page * PAGE_SIZE),
    env.DB.prepare(`SELECT p.* FROM progress AS p WHERE p.student_id IN
      (SELECT id FROM students ORDER BY joined DESC, id DESC LIMIT ? OFFSET ?)`).bind(PAGE_SIZE, page * PAGE_SIZE),
    env.DB.prepare(`SELECT SUM(visits) AS total, MIN(first_at) AS firstAt, MAX(last_at) AS lastAt,
      (SELECT COUNT(*) FROM browser_visits) AS browsers FROM daily_visits`),
    env.DB.prepare('SELECT day, visits FROM daily_visits ORDER BY day DESC LIMIT 14'),
    env.DB.prepare(`SELECT s.id, s.student_id, s.additions, s.subject, s.created_at, s.read_at, st.name
      FROM suggestions AS s JOIN students AS st ON st.id = s.student_id ORDER BY s.created_at DESC LIMIT 200`),
    env.DB.prepare(`SELECT m.id, m.student_id, m.kind, m.title, m.body, m.created_at, m.read_at, st.name
      FROM messages AS m JOIN students AS st ON st.id = m.student_id ORDER BY m.created_at DESC LIMIT 200`),
  ]);
  const byStudent = new Map();
  for (const row of progress.results) {
    if (!byStudent.has(row.student_id)) byStudent.set(row.student_id, []);
    byStudent.get(row.student_id).push(row);
  }
  const ids = rows.results.slice(0, PAGE_SIZE).map(row => row.id);
  const reminderRows = ids.length
    ? (await env.DB.prepare(`SELECT * FROM reminders WHERE student_id IN (${ids.map(() => '?').join(',')}) ORDER BY sent_at`)
      .bind(...ids).all()).results
    : [];
  const remindersBy = new Map();
  reminderRows.forEach(row => {
    const list = remindersBy.get(row.student_id) || [];
    list.push({ stage: row.stage, sentAt: row.sent_at, pressedAt: row.pressed_at });
    remindersBy.set(row.student_id, list);
  });
  const chatUnreadBy = new Map();
  if (ids.length) {
    const { results: chatRows } = await env.DB.prepare(`SELECT student_id, COUNT(*) AS n FROM chat_messages
      WHERE from_role = 'student' AND read_at IS NULL AND student_id IN (${ids.map(() => '?').join(',')}) GROUP BY student_id`)
      .bind(...ids).all();
    chatRows.forEach((row) => chatUnreadBy.set(row.student_id, row.n));
  }
  const messagesBy = new Map();
  messageRows.results.forEach(row => {
    const list = messagesBy.get(row.student_id) || [];
    list.push(row);
    messagesBy.set(row.student_id, list);
  });
  const students = rows.results.slice(0, PAGE_SIZE).map(row => ({
    ...profileData(row, byStudent.get(row.id) || []),
    code: row.code,
    reminders: remindersBy.get(row.id) || [],
    messages: messagesBy.get(row.id) || [],
    chatUnread: chatUnreadBy.get(row.id) || 0,
  }));
  return json({
    students,
    hasNext: rows.results.length > PAGE_SIZE,
    visits: { ...totals.results[0], byDay: Object.fromEntries(recent.results.map(row => [row.day, row.visits])) },
    suggestions: suggestionRows.results,
  });
}

async function sendStartReminders(env) {
  const now = Date.now();
  const { results } = await env.DB.prepare(`SELECT s.*,
      (SELECT COUNT(*) FROM progress p WHERE p.student_id = s.id AND (p.position > 0 OR p.completed = 1)) AS started,
      (SELECT COUNT(*) FROM reminders r WHERE r.student_id = s.id) AS reminders_sent,
      (SELECT MAX(sent_at) FROM reminders r WHERE r.student_id = s.id) AS last_sent,
      (SELECT COUNT(*) FROM reminders r WHERE r.student_id = s.id AND r.pressed_at IS NULL) AS unpressed
    FROM students AS s`).all();
  const due = results.filter(row => {
    if (row.started) return false;
    if (!row.reminders_sent) return now - row.joined >= 48 * 3600 * 1000;
    return row.unpressed > 0 && now - row.last_sent >= 48 * 3600 * 1000;
  });
  if (!due.length) return json({ sent: 0 });
  await env.DB.batch(due.map(row => env.DB.prepare('INSERT INTO reminders (id, student_id, stage, sent_at) VALUES (?, ?, ?, ?)')
    .bind(crypto.randomUUID(), row.id, row.reminders_sent ? 2 : 1, now)));
  return json({ sent: due.length });
}

async function deleteStudent(env, data) {
  const id = String(data?.studentId || '');
  const row = await studentById(env, id);
  if (!row) return fail(404, 'الطالب مش موجود.');
  await env.DB.batch([
    env.DB.prepare('DELETE FROM progress WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM sessions WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM student_browsers WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM messages WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM suggestions WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM recoveries WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM reminders WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM chat_messages WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM alert_states WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM alerts WHERE student_id = ?').bind(id),
    env.DB.prepare('DELETE FROM students WHERE id = ?').bind(id),
  ]);
  return json({ deleted: true, name: row.name });
}

// ---------- router ----------
async function api(request, env, url) {
  const { pathname } = url;
  const method = request.method;
  const route = method + ' ' + pathname;
  if (method !== 'GET' && request.headers.get('Origin') !== url.origin) {
    return fail(403, 'افتح المنصة من رابطها الأصلي.');
  }

  if (pathname === '/api/events' || pathname === '/events.json') {
    const expected = await eventsKey(env);
    const given = request.headers.get('X-Events-Key') || url.searchParams.get('key') || '';
    if (!expected || given !== expected) return fail(401, 'مفتاح المتابعة مش صح.');
    if (limited('events:' + clientKey(request), 120, 60 * 1000)) return fail(429, 'حاول تاني بعد شوية.');
    return eventsFeed(env, url);
  }

  if (pathname.startsWith('/api/admin/')) {
    if (route === 'GET /api/admin/state') {
      const configured = await adminConfigured(env);
      return json({
        configured,
        signedIn: await adminSession(env, request),
        setupAllowed: configured ? false : await setupKeyOk(env, url.searchParams.get('key') || ''),
      });
    }
    if (route === 'POST /api/admin/setup') {
      if (await adminConfigured(env)) return fail(409, 'كود الدخول متظبط خلاص.');
      if (limited('setup:' + clientKey(request), 5, 60 * 60 * 1000)) return fail(429, 'حاول تاني بعد شوية.');
      const data = await readBody(request);
      if (!(await setupKeyOk(env, data?.key))) return fail(403, 'لينك التنصيب مش صح أو استخدم قبل كده.');
      const passcode = String(data?.passcode || '');
      if (!/^\d{6,}$/.test(passcode)) return fail(400, 'اكتب كود من ٦ أرقام على الأقل.');
      await env.DB.batch([
        env.DB.prepare('INSERT INTO admin (pass_digest, created_at) VALUES (?, ?)').bind(await makePasscode(passcode), Date.now()),
        env.DB.prepare("DELETE FROM settings WHERE key = 'setup_key'"),
      ]);
      const token = randomToken();
      await env.DB.prepare('INSERT INTO admin_sessions (token_digest, expires) VALUES (?, ?)')
        .bind(await digest(token), Date.now() + SESSION_SECONDS * 1000).run();
      return json({ ok: true }, 200, cookie(COOKIE_ADMIN, token, SESSION_SECONDS));
    }
    if (route === 'POST /api/admin/login') {
      if (limited('adminlogin:' + clientKey(request), 8, 10 * 60 * 1000)) return fail(429, 'محاولات كتير. استنى شوية.');
      const passcode = String((await readBody(request))?.passcode || '');
      const row = await env.DB.prepare('SELECT pass_digest FROM admin LIMIT 1').first();
      if (!row || !(await checkPasscode(passcode, row.pass_digest))) return fail(401, 'الكود غلط.');
      const token = randomToken();
      await env.DB.batch([
        env.DB.prepare('DELETE FROM admin_sessions WHERE expires <= ?').bind(Date.now()),
        env.DB.prepare('INSERT INTO admin_sessions (token_digest, expires) VALUES (?, ?)')
          .bind(await digest(token), Date.now() + SESSION_SECONDS * 1000),
      ]);
      return json({ ok: true }, 200, cookie(COOKIE_ADMIN, token, SESSION_SECONDS));
    }
    if (route === 'POST /api/admin/logout') {
      const token = tokenFrom(request, COOKIE_ADMIN);
      if (token) await env.DB.prepare('DELETE FROM admin_sessions WHERE token_digest = ?').bind(await digest(token)).run();
      return json({ ok: true }, 200, cookie(COOKIE_ADMIN, '', 0));
    }
    if (!(await adminSession(env, request))) return fail(403, 'لوحة المتابعة مخصّصة للأدمن.');

    if (route === 'GET /api/admin/report') return report(env, url);
    if (route === 'GET /api/admin/student') {
      const row = await studentById(env, url.searchParams.get('id') || '');
      if (!row) return fail(404, 'الطالب غير موجود.');
      const [progress, messages, suggestions, reminders] = await Promise.all([
        progressRows(env, row.id),
        env.DB.prepare('SELECT * FROM messages WHERE student_id = ? ORDER BY created_at DESC').bind(row.id).all(),
        env.DB.prepare('SELECT * FROM suggestions WHERE student_id = ? ORDER BY created_at DESC').bind(row.id).all(),
        env.DB.prepare('SELECT * FROM reminders WHERE student_id = ? ORDER BY sent_at').bind(row.id).all(),
      ]);
      return json({
        ...profileData(row, progress),
        code: row.code,
        messages: messages.results,
        suggestions: suggestions.results,
        reminders: reminders.results.map(item => ({ stage: item.stage, sentAt: item.sent_at, pressedAt: item.pressed_at })),
      });
    }
    if (route === 'POST /api/admin/student/delete') return deleteStudent(env, await readBody(request));
    if (route === 'POST /api/admin/message') {
      const data = await readBody(request);
      const id = String(data?.studentId || '');
      const row = await studentById(env, id);
      if (!row) return fail(404, 'الطالب غير موجود.');
      const kind = ['congrats', 'motivate', 'warn'].includes(data?.kind) ? data.kind : 'motivate';
      const title = textFrom(data?.title, 120);
      const body = textFrom(data?.body, 1200);
      if (!title || !body) return fail(400, 'اكتب عنوان الرسالة ونصها.');
      const messageId = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO messages (id, student_id, kind, title, body, created_at) VALUES (?, ?, ?, ?, ?, ?)')
        .bind(messageId, id, kind, title, body, Date.now()).run();
      return json({ id: messageId });
    }
    if (route === 'POST /api/admin/message/delete') {
      const data = await readBody(request);
      await env.DB.prepare('DELETE FROM messages WHERE id = ?').bind(String(data?.id || '')).run();
      return json({ deleted: true });
    }
    if (route === 'POST /api/admin/suggestion/read') {
      const data = await readBody(request);
      await env.DB.prepare('UPDATE suggestions SET read_at = COALESCE(read_at, ?) WHERE id = ?')
        .bind(Date.now(), String(data?.id || '')).run();
      return json({ ok: true });
    }
    if (route === 'GET /api/admin/recoveries') {
      const { results } = await env.DB.prepare(`SELECT r.*, st.name, st.code FROM recoveries AS r
        JOIN students AS st ON st.id = r.student_id ORDER BY r.created_at DESC LIMIT 100`).all();
      return json({ recoveries: results.map(row => ({
        id: row.id, studentId: row.student_id, name: row.name, code: row.code,
        note: row.note, createdAt: row.created_at, status: row.status,
      })) });
    }
    if (route === 'POST /api/admin/recovery') {
      const data = await readBody(request);
      const status = data?.action === 'approve' ? 'approved' : 'rejected';
      const id = String(data?.id || '');
      await env.DB.prepare('UPDATE recoveries SET status = ?, decided_at = ? WHERE id = ?')
        .bind(status, Date.now(), id).run();
      const replied = status === 'approved' ? await sendRecoveryReply(env, id) : false;
      return json({ status, replied });
    }
    if (route === 'POST /api/admin/passcode') {
      if (limited('pass:' + clientKey(request), 10, 60 * 60 * 1000)) return fail(429, 'حاول تاني بعد شوية.');
      const data = await readBody(request);
      const row = await env.DB.prepare('SELECT pass_digest FROM admin LIMIT 1').first();
      if (!row || !(await checkPasscode(String(data?.current || ''), row.pass_digest))) return fail(401, 'الكود الحالي غلط.');
      const next = String(data?.next || '');
      if (!/^\d{6,}$/.test(next)) return fail(400, 'الكود الجديد لازم ٦ أرقام على الأقل.');
      await env.DB.prepare('UPDATE admin SET pass_digest = ?').bind(await makePasscode(next)).run();
      return json({ ok: true });
    }
    if (route === 'POST /api/admin/alert') {
      const data = await readBody(request);
      const title = textFrom(data?.title, 140);
      const body = textFrom(data?.body, 1500);
      const label = textFrom(data?.buttonLabel, 60);
      const target = data?.studentId ? String(data.studentId) : null;
      const mode = data?.mode === 'bell' ? 'bell' : 'gate';
      if (!title || !body || !label) return fail(400, 'اكتب العنوان والنص ونص الزرار.');
      if (target && !(await studentById(env, target))) return fail(404, 'الطالب مش موجود.');
      const id = crypto.randomUUID();
      await env.DB.prepare('INSERT INTO alerts (id, student_id, title, body, button_label, created_at, mode) VALUES (?, ?, ?, ?, ?, ?, ?)')
        .bind(id, target, title, body, label, Date.now(), mode).run();
      return json({ id });
    }
    if (route === 'GET /api/admin/alerts') {
      const [{ results: alerts }, { results: students }, { results: states }] = await env.DB.batch([
        env.DB.prepare('SELECT * FROM alerts ORDER BY created_at DESC LIMIT 50'),
        env.DB.prepare('SELECT id, name FROM students'),
        env.DB.prepare('SELECT * FROM alert_states'),
      ]);
      const names = new Map(students.map((row) => [row.id, row.name]));
      const stateBy = new Map();
      states.forEach((row) => {
        const key = row.alert_id;
        if (!stateBy.has(key)) stateBy.set(key, new Map());
        stateBy.get(key).set(row.student_id, row);
      });
      return json({ alerts: alerts.map((a) => {
        const targets = a.student_id ? [a.student_id] : students.map((row) => row.id);
        return {
          id: a.id, title: a.title, body: a.body, buttonLabel: a.button_label,
          createdAt: a.created_at, forAll: !a.student_id, mode: a.mode || 'gate',
          students: targets.map((id) => {
            const state = stateBy.get(a.id)?.get(id);
            return { id, name: names.get(id) || '—', seenAt: state?.seen_at || null, pressedAt: state?.pressed_at || null };
          }),
        };
      }) });
    }
    if (route === 'GET /api/admin/levels') {
      const templates = await levelTemplates(env);
      const { results: students } = await env.DB.prepare('SELECT id, name FROM students ORDER BY joined ASC').all();
      for (const student of students) await ensureLevelDrafts(env, student);
      const { results: rows } = await env.DB.prepare(`SELECT m.*, st.name, st.joined FROM level_messages AS m
        JOIN students AS st ON st.id = m.student_id ORDER BY m.created_at DESC LIMIT 400`).all();
      const progress = new Map();
      const { results: progressRows } = await env.DB.prepare('SELECT * FROM progress').all();
      const grouped = new Map();
      progressRows.forEach((row) => {
        if (!grouped.has(row.student_id)) grouped.set(row.student_id, []);
        grouped.get(row.student_id).push(row);
      });
      students.forEach((student) => {
        const list = grouped.get(student.id) || [];
        const percent = list.length ? list.reduce((sum, p) => sum
          + (p.duration ? Math.min(100, (p.position / p.duration) * 100) : (p.completed ? 100 : 0)), 0) / PARTS : 0;
        progress.set(student.id, Math.round(percent));
      });
      return json({
        templates,
        students: students.map(s => ({ id: s.id, name: s.name, percent: progress.get(s.id) || 0 })),
        messages: rows.map((row) => ({
          id: row.id, studentId: row.student_id, name: row.name, triggerKey: row.trigger_key,
          band: row.band, title: row.title, body: row.body, buttonLabel: row.button_label,
          status: row.status, createdAt: row.created_at, approvedAt: row.approved_at,
          seenAt: row.seen_at, pressedAt: row.pressed_at,
        })),
      });
    }
    if (route === 'POST /api/admin/level/save') {
      const data = await readBody(request);
      const id = String(data?.id || '');
      const title = textFrom(data?.title, 140);
      const body = textFrom(data?.body, 1200);
      const buttonLabel = textFrom(data?.buttonLabel, 60);
      if (!title || !body || !buttonLabel) return fail(400, 'اكتب العنوان والنص ونص الزرار.');
      await env.DB.prepare('UPDATE level_messages SET title = ?, body = ?, button_label = ? WHERE id = ?')
        .bind(title, body, buttonLabel, id).run();
      return json({ ok: true });
    }
    if (route === 'POST /api/admin/level/approve') {
      const data = await readBody(request);
      const id = String(data?.id || '');
      await env.DB.prepare("UPDATE level_messages SET status = 'approved', approved_at = COALESCE(approved_at, ?) WHERE id = ?")
        .bind(Date.now(), id).run();
      return json({ ok: true });
    }
    if (route === 'POST /api/admin/level/delete') {
      const data = await readBody(request);
      await env.DB.prepare('DELETE FROM level_messages WHERE id = ?').bind(String(data?.id || '')).run();
      return json({ ok: true });
    }
    if (route === 'POST /api/admin/level-template') {
      const data = await readBody(request);
      const band = String(data?.band || '');
      if (!LEVEL_BANDS.some(item => item.key === band)) return fail(400, 'الشريحة مش معروفة.');
      const title = textFrom(data?.title, 140);
      const body = textFrom(data?.body, 1200);
      const buttonLabel = textFrom(data?.buttonLabel, 60);
      if (!title || !body || !buttonLabel) return fail(400, 'اكتب العنوان والنص ونص الزرار.');
      await env.DB.prepare("INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value")
        .bind('level:' + band, JSON.stringify({ title, body, buttonLabel, updatedAt: Date.now() })).run();
      return json({ ok: true });
    }
    if (route === 'POST /api/admin/alert/delete') {
      const data = await readBody(request);
      const id = String(data?.id || '');
      await env.DB.batch([
        env.DB.prepare('DELETE FROM alert_states WHERE alert_id = ?').bind(id),
        env.DB.prepare('DELETE FROM alerts WHERE id = ?').bind(id),
      ]);
      return json({ deleted: true });
    }
    if (route === 'GET /api/admin/chats') {
      const [{ results: students }, { results: messages }] = await env.DB.batch([
        env.DB.prepare('SELECT id, name FROM students'),
        env.DB.prepare('SELECT * FROM chat_messages ORDER BY created_at ASC'),
      ]);
      const names = new Map(students.map((row) => [row.id, row.name]));
      const by = new Map();
      messages.forEach((m) => {
        const item = by.get(m.student_id) || { studentId: m.student_id, name: names.get(m.student_id) || '—', last: '', lastAt: 0, unread: 0, count: 0, drafts: 0 };
        item.last = m.body;
        item.lastAt = m.created_at;
        item.count += 1;
        if (m.from_role === 'student' && !m.read_at) item.unread += 1;
        if (m.from_role === 'admin' && m.status === 'draft') item.drafts = (item.drafts || 0) + 1;
        by.set(m.student_id, item);
      });
      return json({ chats: [...by.values()].sort((a, b) => b.lastAt - a.lastAt) });
    }
    if (route === 'GET /api/admin/chat') {
      const id = url.searchParams.get('studentId') || '';
      const row = await studentById(env, id);
      if (!row) return fail(404, 'الطالب مش موجود.');
      const messages = await chatThread(env, id, { includeDrafts: true });
      await env.DB.prepare("UPDATE chat_messages SET read_at = COALESCE(read_at, ?) WHERE student_id = ? AND from_role = 'student' AND read_at IS NULL")
        .bind(Date.now(), id).run();
      return json({ student: { id: row.id, name: row.name }, messages: messages.map((m) => ({
        id: m.id, from: m.from_role, body: m.body, createdAt: m.created_at,
        status: m.status, sentAt: m.sent_at,
      })) });
    }
    if (route === 'POST /api/admin/chat') {
      const data = await readBody(request);
      const id = String(data?.studentId || '');
      const body = textFrom(data?.body, 1000);
      const row = await studentById(env, id);
      if (!row) return fail(404, 'الطالب مش موجود.');
      if (!body) return fail(400, 'اكتب الرد الأول.');
      const messageId = crypto.randomUUID();
      await env.DB.prepare("INSERT INTO chat_messages (id, student_id, from_role, body, created_at, status) VALUES (?, ?, 'admin', ?, ?, 'draft')")
        .bind(messageId, id, body, Date.now()).run();
      return json({ id: messageId, status: 'draft' });
    }
    if (route === 'GET /api/admin/drafts') {
      const { results } = await env.DB.prepare(`SELECT m.id, m.body, m.created_at, s.id AS student_id, s.name
        FROM chat_messages m JOIN students s ON s.id = m.student_id WHERE m.status = 'draft' ORDER BY m.created_at`).all();
      return json({ drafts: results.map((r) => ({
        id: r.id, body: r.body, createdAt: r.created_at, studentId: r.student_id, studentName: r.name,
      })) });
    }
    if (route === 'POST /api/admin/chat/approve-all') {
      const now = Date.now();
      const res = await env.DB.prepare("UPDATE chat_messages SET status = 'sent', sent_at = ? WHERE status = 'draft'").bind(now).run();
      return json({ ok: true, sent: res?.meta?.changes ?? 0, sentAt: now });
    }
    if (route === 'POST /api/admin/chat/approve') {
      const data = await readBody(request);
      const id = String(data?.id || '');
      const row = await env.DB.prepare("SELECT * FROM chat_messages WHERE id = ? AND from_role = 'admin'").bind(id).first();
      if (!row) return fail(404, 'المسودة مش موجودة.');
      if (row.status === 'sent') return fail(409, 'الرسالة اتبعتت خلاص.');
      await env.DB.prepare("UPDATE chat_messages SET status = 'sent', sent_at = ? WHERE id = ?").bind(Date.now(), id).run();
      return json({ ok: true, sentAt: Date.now() });
    }
    if (route === 'POST /api/admin/chat/delete') {
      const data = await readBody(request);
      const id = String(data?.id || '');
      await env.DB.prepare("DELETE FROM chat_messages WHERE id = ? AND from_role = 'admin' AND status = 'draft'").bind(id).run();
      return json({ deleted: true });
    }
    if (route === 'POST /api/admin/start-reminders') return sendStartReminders(env);
    return fail(404, 'الطلب غير متاح.');
  }

  // student routes
  const token = tokenFrom(request, COOKIE_SESSION);
  if (route === 'POST /api/register') return register(env, request, await readBody(request), token);
  if (route === 'POST /api/register/claim') return claimAccount(env, request, await readBody(request), token);
  if (route === 'POST /api/login') {
    if (limited('login:' + clientKey(request), 20, 10 * 60 * 1000)) return fail(429, 'محاولات كتير. استنى شوية وجرّب تاني.');
    return login(env, await readBody(request), token);
  }
  if (route === 'POST /api/logout') {
    if (token) await env.DB.prepare('DELETE FROM sessions WHERE token_digest = ?').bind(await digest(token)).run();
    return json({ ok: true }, 200, cookie(COOKIE_SESSION, '', 0));
  }
  if (route === 'POST /api/recovery/search') return recoverySearch(env, request, await readBody(request));
  if (route === 'POST /api/recovery/request') return recoveryRequest(env, request, await readBody(request));
  if (route === 'GET /api/recovery/status') return recoveryStatus(env, request, url);

  const student = await session(env, token);
  if (route === 'POST /api/visit') return recordVisit(env, request, student);
  if (!student) return fail(401, 'ادخل بكود حسابك أولاً.');
  if (route === 'GET /api/me') return json(await profile(env, student));
  if (route === 'POST /api/account/delete') {
    const data = await readBody(request);
    if (data?.confirm !== true) return fail(400, 'أكّد حذف حسابك أولًا.');
    if (data.studentId !== student.id) return fail(409, 'الحساب اتغيّر. حدّث الصفحة وجرّب تاني.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM progress WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM sessions WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM messages WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM suggestions WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM reminders WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM student_browsers WHERE student_id = ?').bind(student.id),
      env.DB.prepare('DELETE FROM students WHERE id = ?').bind(student.id),
    ]);
    return json({ deleted: true }, 200, cookie(COOKIE_SESSION, '', 0));
  }
  if (route === 'POST /api/suggestions') {
    const data = await readBody(request);
    const additions = textFrom(data?.additions, 800);
    const subject = textFrom(data?.subject, 200);
    if (!additions || !subject) return fail(400, 'الاقتراح لازم يجاوب على السؤالين.');
    await env.DB.batch([
      env.DB.prepare('INSERT INTO suggestions (id, student_id, additions, subject, created_at) VALUES (?, ?, ?, ?, ?)')
        .bind(crypto.randomUUID(), student.id, additions, subject, Date.now()),
      env.DB.prepare('UPDATE students SET suggestions_done = 1 WHERE id = ?').bind(student.id),
    ]);
    return json({ ok: true });
  }
  if (route === 'GET /api/messages') {
    const { results } = await env.DB.prepare('SELECT * FROM messages WHERE student_id = ? ORDER BY created_at DESC')
      .bind(student.id).all();
    return json({ messages: results.map(row => ({
      id: row.id, kind: row.kind, title: row.title, body: row.body, createdAt: row.created_at, readAt: row.read_at,
    })) });
  }
  if (route === 'POST /api/messages/read') {
    const data = await readBody(request);
    await env.DB.prepare('UPDATE messages SET read_at = COALESCE(read_at, ?) WHERE id = ? AND student_id = ?')
      .bind(Date.now(), String(data?.id || ''), student.id).run();
    return json({ ok: true });
  }
  if (route === 'GET /api/reminders') {
    const reminder = await openReminder(env, student.id);
    return json({ reminder });
  }
  if (route === 'POST /api/reminders/acknowledge') {
    const data = await readBody(request);
    const stage = Number(data?.stage) === 2 ? 2 : 1;
    await env.DB.prepare('UPDATE reminders SET pressed_at = ? WHERE student_id = ? AND stage = ? AND pressed_at IS NULL')
      .bind(Date.now(), student.id, stage).run();
    return json({ reminder: await openReminder(env, student.id) });
  }
  if (route === 'GET /api/alerts') {
    const list = await alertsFor(env, student.id);
    return json({ alerts: list.map((a) => ({
      id: a.id, title: a.title, body: a.body, buttonLabel: a.button_label,
      createdAt: a.created_at, seenAt: a.seen_at, pressedAt: a.pressed_at, mode: a.mode || 'gate',
    })) });
  }
  if (route === 'POST /api/alerts/seen') {
    const data = await readBody(request);
    const ok = await markAlert(env, student.id, String(data?.id || ''), 'seen_at');
    return ok ? json({ ok: true }) : fail(404, 'التنبيه مش موجود.');
  }
  if (route === 'POST /api/alerts/press') {
    const data = await readBody(request);
    const id = String(data?.id || '');
    const ok = await markAlert(env, student.id, id, 'pressed_at');
    if (!ok) return fail(404, 'التنبيه مش موجود.');
    const next = await pendingAlert(env, student.id);
    return json({ ok: true, next: next ? { id: next.id, title: next.title, body: next.body, buttonLabel: next.button_label } : null });
  }
  if (route === 'GET /api/levels') {
    const { results } = await env.DB.prepare('SELECT * FROM level_messages WHERE student_id = ? ORDER BY created_at ASC')
      .bind(student.id).all();
    return json({ levels: results.map((row) => ({
      id: row.id, triggerKey: row.trigger_key, title: row.title, body: row.body,
      buttonLabel: row.button_label, status: row.status, createdAt: row.created_at,
      seenAt: row.seen_at, pressedAt: row.pressed_at,
    })) });
  }
  if (route === 'POST /api/levels/press') {
    const data = await readBody(request);
    const ok = await markLevel(env, student.id, String(data?.id || ''), 'pressed_at');
    if (!ok) return fail(404, 'الرسالة مش موجودة.');
    const next = await pendingLevel(env, student.id);
    return json({ ok: true, next });
  }
  if (route === 'GET /api/chat') {
    const messages = await chatThread(env, student.id);
    await env.DB.prepare("UPDATE chat_messages SET read_at = COALESCE(read_at, ?) WHERE student_id = ? AND from_role = 'admin' AND status = 'sent' AND read_at IS NULL")
      .bind(Date.now(), student.id).run();
    return json({ messages: messages.map((m) => ({ id: m.id, from: m.from_role, body: m.body, createdAt: m.created_at, sentAt: m.sent_at })) });
  }
  if (route === 'POST /api/chat') {
    const data = await readBody(request);
    const body = textFrom(data?.body, 1000);
    if (!body) return fail(400, 'اكتب رسالتك الأول.');
    const id = crypto.randomUUID();
    await env.DB.prepare("INSERT INTO chat_messages (id, student_id, from_role, body, created_at) VALUES (?, ?, 'student', ?, ?)")
      .bind(id, student.id, body, Date.now()).run();
    return json({ id });
  }
  if (route === 'POST /api/progress' || route === 'POST /api/note') {
    const data = await readBody(request);
    if (data?.studentId !== student.id) return fail(409, 'الحساب اتغيّر. حدّث الصفحة وجرّب تاني.');
    const part = data.part;
    if (!Number.isInteger(part) || part < 1 || part > PARTS) return fail(400, 'الجزء غير صالح.');
    const change = pathname.endsWith('/note')
      ? env.DB.prepare(`INSERT INTO progress (student_id, part_id, note_opens, updated_at) VALUES (?, ?, 1, ?)
          ON CONFLICT(student_id, part_id) DO UPDATE SET note_opens = note_opens + 1, updated_at = excluded.updated_at`).bind(student.id, part, Date.now())
      : progressUpdate(env, student.id, part, data);
    await env.DB.batch([
      change,
      env.DB.prepare('UPDATE students SET last_active = MAX(last_active, ?) WHERE id = ?').bind(Date.now(), student.id),
    ]);
    return json({ ok: true });
  }
  return fail(404, 'الطلب غير متاح.');
}

function asset(path, head) {
  const headers = new Headers(PRIVATE);
  headers.set('Content-Type', path.endsWith('.js') ? 'application/javascript; charset=utf-8'
    : path.endsWith('.css') ? 'text/css; charset=utf-8'
      : path.endsWith('.png') ? 'image/png' : 'text/html; charset=utf-8');
  headers.set('Referrer-Policy', 'strict-origin-when-cross-origin');
  headers.set('X-Frame-Options', 'DENY');
  headers.set('Content-Security-Policy', "default-src 'none'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; img-src 'self' https://ahmed-rezq.github.io data:; media-src https://ahmed-rezq.github.io; connect-src 'self'; manifest-src 'self'; frame-src https://www.youtube-nocookie.com; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
  const content = head ? null : ASSETS[path];
  return new Response(content, { headers });
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      if (path.startsWith('/api/')) return await api(request, env, url);
      const head = request.method === 'HEAD';
      if (request.method !== 'GET' && !head) return fail(405, 'الطريقة غير متاحة.');
      if (/^\/assets\/(characters\/[a-z-]+\.png|logo\/[a-z0-9.-]+\.(?:png|ico)|notes\/part[1-5]\.pdf)$/.test(path)) {
        return Response.redirect(MEDIA + path, 302);
      }
      if (path === '/site.webmanifest') return Response.redirect(MEDIA + path, 302);
      if (path === '/admin') return new Response(null, { status: 302, headers: { ...PRIVATE, Location: '/admin.html' } });
      const file = path === '/' ? '/index.html' : path;
      if (Object.hasOwn(ASSETS, file)) return asset(file, head);
      return fail(404, 'الصفحة غير موجودة.');
    } catch (error) {
      return fail(503, 'الخدمة غير متاحة مؤقتًا. جرّب تاني.');
    }
  },
};
