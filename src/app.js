// Portable core: one request handler, no runtime-specific APIs.
// Runs today under node:http (server.js) and can be mounted on Cloudflare Workers + D1 later.

const crypto = require('node:crypto');
const v = require('./views');
const { DDL, SEED_PARTS } = require('./schema');

const CODE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const SESSION_DAYS = 365;

function randCode() {
  const pick = (n) =>
    Array.from({ length: n }, () => CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)]).join('');
  return `CS104-${pick(4)}-${pick(4)}`;
}

const AR_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const normCode = (s) => String(s || '')
  .replace(/[٠-٩]/g, (d) => String(AR_DIGITS.indexOf(d)))
  .replace(/[۰-۹]/g, (d) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(d)))
  .toUpperCase()
  .replace(/[^A-Z0-9]/g, '');

function iso(d = new Date()) { return d.toISOString(); }

function hashPin(pin, salt) {
  return crypto.scryptSync(String(pin), salt, 32).toString('hex');
}

function safeEq(a, b) {
  const A = Buffer.from(String(a)); const B = Buffer.from(String(b));
  if (A.length !== B.length) return false;
  return crypto.timingSafeEqual(A, B);
}

async function createApp({ db, storage, now = iso }) {
  await db.exec(DDL);

  // --- bootstrap -----------------------------------------------------------
  let secret = (await db.get(`SELECT value FROM settings WHERE key='secret'`))?.value;
  if (!secret) {
    secret = crypto.randomBytes(32).toString('hex');
    await db.run(`INSERT INTO settings (key,value) VALUES ('secret',?)`, [secret]);
  }
  const parts0 = await db.get(`SELECT COUNT(*) AS n FROM parts`);
  if (!parts0.n) {
    const t = now();
    for (const p of SEED_PARTS) {
      await db.run(
        `INSERT INTO parts (number,title,subtitle,published,created_at) VALUES (?,?,?,1,?)`,
        [p.number, p.title, p.subtitle, t],
      );
    }
  }

  const sign = (val) => `${val}.${crypto.createHmac('sha256', secret).update(val).digest('base64url')}`;
  const unsign = (raw) => {
    if (!raw || typeof raw !== 'string') return null;
    const i = raw.lastIndexOf('.');
    if (i < 0) return null;
    const val = raw.slice(0, i); const sig = raw.slice(i + 1);
    const want = crypto.createHmac('sha256', secret).update(val).digest('base64url');
    return safeEq(sig, want) ? val : null;
  };

  const cookie = (name, value, days) => {
    const maxAge = days ? `; Max-Age=${days * 86400}` : '';
    return `${name}=${value}; Path=/; HttpOnly; SameSite=Lax${maxAge}`;
  };

  // --- rate limiting (in memory, per process) ------------------------------
  const hits = new Map();
  const limited = (key, max, windowMs) => {
    const t = Date.now();
    const rec = hits.get(key);
    if (!rec || t - rec.start > windowMs) { hits.set(key, { start: t, n: 1 }); return false; }
    rec.n += 1;
    return rec.n > max;
  };

  // --- helpers -------------------------------------------------------------
  const respond = (status, body, headers = {}) => ({
    status,
    headers: { 'content-type': 'text/html; charset=utf-8', ...headers },
    body,
  });
  const redirect = (to, headers = {}) => ({ status: 303, headers: { location: to, ...headers }, body: '' });
  const json = (status, obj, headers = {}) =>
    respond(status, JSON.stringify(obj), { 'content-type': 'application/json; charset=utf-8', ...headers });

  async function currentStudent(req) {
    const id = unsign(req.cookies.cs_sid);
    if (!id) return null;
    const s = await db.get(`SELECT * FROM students WHERE id=?`, [id]);
    return s || null;
  }
  const isAdmin = (req) => unsign(req.cookies.cs_adm) === 'admin';
  const adminPinSet = async () =>
    !!(await db.get(`SELECT value FROM settings WHERE key='admin_pin'`));

  async function logEvent(kind, studentId, partId, meta) {
    await db.run(`INSERT INTO events (student_id,part_id,kind,at,meta) VALUES (?,?,?,?,?)`,
      [studentId || null, partId || null, kind, now(), meta ? JSON.stringify(meta) : null]);
  }

  async function publishedParts() {
    return db.all(`SELECT * FROM parts WHERE published=1 ORDER BY number, id`);
  }
  async function allParts() {
    return db.all(`SELECT * FROM parts ORDER BY number, id`);
  }
  async function progressRows(studentId) {
    return db.all(
      `SELECT pr.part_id, pr.position_s, pr.watched_s, pr.duration_s, pr.percent, pr.completed, pr.updated_at,
              (SELECT COUNT(*) FROM note_opens n WHERE n.student_id=? AND n.part_id=pr.part_id) AS note_opens
       FROM progress pr WHERE pr.student_id=?`,
      [studentId, studentId],
    );
  }
  async function partDetailRows(studentId) {
    return db.all(
      `SELECT p.id AS part_id, p.number, p.title,
              pr.position_s, pr.watched_s, pr.duration_s, pr.percent, pr.completed, pr.updated_at,
              (SELECT COUNT(*) FROM note_opens n WHERE n.student_id=? AND n.part_id=p.id) AS note_opens
       FROM parts p
       LEFT JOIN progress pr ON pr.part_id=p.id AND pr.student_id=?
       WHERE p.published=1 ORDER BY p.number, p.id`,
      [studentId, studentId],
    );
  }

  function totalsFrom(rows, partsCount) {
    const done = rows.filter((r) => r.completed).length;
    const watched = rows.reduce((a, r) => a + (r.watched_s || 0), 0);
    const noteOpens = rows.reduce((a, r) => a + (r.note_opens || 0), 0);
    const overall = partsCount ? rows.reduce((a, r) => a + (r.percent || 0), 0) / partsCount : 0;
    return { done, watched, noteOpens, overall };
  }

  // --- student routes ------------------------------------------------------
  async function home(req) {
    const s = await currentStudent(req);
    if (s) return redirect('/course');
    return respond(200, v.landing({ error: req.query.get('e') }));
  }

  async function join(req) {
    const name = String(req.form.name || '').trim().replace(/\s+/g, ' ');
    if (name.length < 2 || name.length > 60) return redirect('/?e=' + encodeURIComponent('اكتب اسم صحيح (حرفين على الأقل).'));
    let code = randCode();
    for (let i = 0; i < 5; i++) {
      const clash = await db.get(`SELECT 1 AS x FROM students WHERE code=?`, [normCode(code)]);
      if (!clash) break;
      code = randCode();
    }
    const id = 'stu_' + crypto.randomBytes(9).toString('hex');
    const t = now();
    await db.run(`INSERT INTO students (id,name,code,created_at,last_seen_at) VALUES (?,?,?,?,?)`,
      [id, name, normCode(code), t, t]);
    await logEvent('join', id, null, { name });
    const s = await db.get(`SELECT * FROM students WHERE id=?`, [id]);
    return respond(200, v.codePage(s), {
      'set-cookie': cookie('cs_sid', sign(id), SESSION_DAYS),
    });
  }

  async function login(req) {
    const raw = String(req.form.code || '');
    const key = normCode(raw);
    const ip = req.ip || 'x';
    if (limited('login:' + ip, 20, 10 * 60 * 1000)) {
      return respond(429, v.landing({ error: 'محاولات كتير. استنى شوية وجرب تاني.' }));
    }
    const s = await db.get(`SELECT * FROM students WHERE code=?`, [key]);
    if (!s) return respond(401, v.landing({ error: 'الكود مش صح. راجع الكود وجرب تاني.' }));
    await db.run(`UPDATE students SET last_seen_at=? WHERE id=?`, [now(), s.id]);
    await logEvent('login', s.id, null, null);
    return redirect('/course', { 'set-cookie': cookie('cs_sid', sign(s.id), SESSION_DAYS) });
  }

  async function enter(req) {
    const key = normCode(req.query.get('code'));
    const s = await db.get(`SELECT * FROM students WHERE code=?`, [key]);
    if (!s) return respond(401, v.landing({ error: 'اللينك ده مش شغال. اكتب الكود بإيدك.' }));
    await db.run(`UPDATE students SET last_seen_at=? WHERE id=?`, [now(), s.id]);
    return redirect('/course', { 'set-cookie': cookie('cs_sid', sign(s.id), SESSION_DAYS) });
  }

  async function logout(req) {
    return redirect('/', { 'set-cookie': cookie('cs_sid', '', 0) });
  }

  async function course(req, s) {
    const parts = await publishedParts();
    const rows = await progressRows(s.id);
    await db.run(`UPDATE students SET last_seen_at=? WHERE id=?`, [now(), s.id]);
    return respond(200, v.coursePage({ student: s, parts, rows }));
  }

  async function part(req, s, id) {
    const all = await publishedParts();
    const p = all.find((x) => String(x.id) === String(id));
    if (!p) return respond(404, v.notFound());
    const idx = all.indexOf(p);
    const prog = await db.get(`SELECT * FROM progress WHERE student_id=? AND part_id=?`, [s.id, p.id]);
    const opens = await db.get(`SELECT COUNT(*) AS n FROM note_opens WHERE student_id=? AND part_id=?`, [s.id, p.id]);
    await db.run(`UPDATE students SET last_seen_at=? WHERE id=?`, [now(), s.id]);
    if (p.youtube_id || p.video_file) await logEvent('video_open', s.id, p.id, null);
    return respond(200, v.partPage({
      student: s, part: p, prev: all[idx - 1] || null, next: all[idx + 1] || null,
      prog: prog || null, noteOpens: opens.n,
    }));
  }

  async function note(req, s, id) {
    const p = await db.get(`SELECT * FROM parts WHERE id=? AND published=1`, [Number(id)]);
    if (!p || !p.note_file) return respond(404, v.notFound());
    await db.run(`INSERT INTO note_opens (student_id,part_id,opened_at) VALUES (?,?,?)`, [s.id, p.id, now()]);
    await logEvent('note_open', s.id, p.id, null);
    return { status: 200, stream: { name: p.note_file, download: p.note_name || 'note.pdf' } };
  }

  async function apiProgress(req, s) {
    let body;
    try { body = JSON.parse(req.body.toString('utf8') || '{}'); } catch { return json(400, { error: 'bad json' }); }
    const p = await db.get(`SELECT * FROM parts WHERE id=? AND published=1`, [Number(body.partId)]);
    if (!p) return json(404, { error: 'no part' });
    const duration = Math.max(0, Number(body.duration) || 0);
    let position = Math.max(0, Number(body.position) || 0);
    const played = Math.min(120, Math.max(0, Number(body.played) || 0));
    if (duration > 0 && position > duration) position = duration;
    const cur = await db.get(`SELECT * FROM progress WHERE student_id=? AND part_id=?`, [s.id, p.id]);
    const watched = (cur ? cur.watched_s : 0) + played;
    const maxPos = Math.max(cur ? cur.position_s : 0, position);
    const pctv = duration > 0 ? Math.min(100, (maxPos / duration) * 100) : (cur ? cur.percent : 0);
    const completed = pctv >= 90 ? 1 : (cur ? cur.completed : 0);
    const t = now();
    if (cur) {
      await db.run(
        `UPDATE progress SET position_s=?, watched_s=?, duration_s=?, percent=?, completed=?, updated_at=?
         WHERE student_id=? AND part_id=?`,
        [maxPos, watched, duration || cur.duration_s, pctv, completed, t, s.id, p.id],
      );
    } else {
      await db.run(
        `INSERT INTO progress (student_id,part_id,position_s,watched_s,duration_s,percent,completed,updated_at)
         VALUES (?,?,?,?,?,?,?,?)`,
        [s.id, p.id, maxPos, watched, duration, pctv, completed, t],
      );
    }
    if (completed && (!cur || !cur.completed)) await logEvent('complete', s.id, p.id, null);
    await db.run(`UPDATE students SET last_seen_at=? WHERE id=?`, [t, s.id]);
    return json(200, { percent: Math.round(pctv), completed: !!completed });
  }

  async function stats(req, s) {
    const parts = await publishedParts();
    const rows = await partDetailRows(s.id);
    const totals = totalsFrom(rows, parts.length);
    return respond(200, v.studentStats({ student: s, parts, rows, totals }));
  }

  // --- admin routes --------------------------------------------------------
  async function adminHome(req, _s) {
    if (!(await adminPinSet())) return respond(200, v.adminLogin({ setup: true }));
    if (!isAdmin(req)) return respond(200, v.adminLogin({ setup: false, error: req.query.get('e') }));
    return redirect('/admin/overview');
  }

  async function adminSetup(req, _s) {
    if (await adminPinSet()) return redirect('/admin');
    const pin = String(req.form.pin || '');
    const pin2 = String(req.form.pin2 || '');
    if (pin.length < 6) return respond(400, v.adminLogin({ setup: true, error: 'الكود لازم ٦ أرقام على الأقل.' }));
    if (pin !== pin2) return respond(400, v.adminLogin({ setup: true, error: 'الكودين مش زي بعض.' }));
    const salt = crypto.randomBytes(16).toString('hex');
    await db.run(`INSERT INTO settings (key,value) VALUES ('admin_pin',?)`, [`${salt}:${hashPin(pin, salt)}`]);
    return redirect('/admin/overview', { 'set-cookie': cookie('cs_adm', sign('admin'), 30) });
  }

  async function adminLoginPost(req, _s) {
    const rec = await db.get(`SELECT value FROM settings WHERE key='admin_pin'`);
    if (!rec) return redirect('/admin');
    const ip = req.ip || 'x';
    if (limited('admin:' + ip, 8, 10 * 60 * 1000)) {
      return respond(429, v.adminLogin({ setup: false, error: 'محاولات كتير. استنى ١٠ دقايق.' }));
    }
    const [salt, hash] = rec.value.split(':');
    const ok = safeEq(hashPin(String(req.form.pin || ''), salt), hash);
    if (!ok) return respond(401, v.adminLogin({ setup: false, error: 'كود الدخول غلط.' }));
    return redirect('/admin/overview', { 'set-cookie': cookie('cs_adm', sign('admin'), 30) });
  }

  async function adminOverview(req, _s) {
    const parts = await allParts();
    const students = await db.get(`SELECT COUNT(*) AS n FROM students`);
    const weekAgo = new Date(Date.now() - 7 * 864e5).toISOString();
    const active7 = await db.get(`SELECT COUNT(*) AS n FROM students WHERE last_seen_at >= ?`, [weekAgo]);
    const watched = await db.get(`SELECT COALESCE(SUM(watched_s),0) AS n FROM progress`);
    const noteOpens = await db.get(`SELECT COUNT(*) AS n FROM note_opens`);
    const perPart = [];
    for (const p of parts) {
      const a = await db.get(
        `SELECT COUNT(*) AS started, COALESCE(AVG(percent),0) AS avg,
                COALESCE(SUM(completed),0) AS done FROM progress WHERE part_id=?`, [p.id]);
      const n = await db.get(`SELECT COUNT(*) AS n FROM note_opens WHERE part_id=?`, [p.id]);
      perPart.push({ number: p.number, title: p.title, started: a.started, done: a.done, avg: a.avg, note_opens: n.n });
    }
    const recent = await db.all(
      `SELECT e.at, e.kind, s.name AS student_name, p.title AS part_title
       FROM events e
       LEFT JOIN students s ON s.id = e.student_id
       LEFT JOIN parts p ON p.id = e.part_id
       ORDER BY e.id DESC LIMIT 25`);
    return respond(200, v.adminOverview({
      stats: { students: students.n, active7: active7.n, watched: watched.n, noteOpens: noteOpens.n },
      perPart, recent,
    }));
  }

  async function adminStudents(req, _s) {
    const rows = await db.all(
      `SELECT s.id, s.name, s.code, s.last_seen_at,
              COALESCE(SUM(pr.watched_s),0) AS watched,
              COALESCE(AVG(pr.percent),0) AS percent,
              (SELECT COUNT(*) FROM note_opens n WHERE n.student_id=s.id) AS note_opens
       FROM students s LEFT JOIN progress pr ON pr.student_id=s.id
       GROUP BY s.id
       ORDER BY COALESCE(s.last_seen_at,'') DESC`);
    return respond(200, v.adminStudents({ rows }));
  }

  async function adminStudent(req, _s, id) {
    const s = await db.get(`SELECT * FROM students WHERE id=?`, [id]);
    if (!s) return respond(404, v.notFound());
    const parts = await publishedParts();
    const rows = await partDetailRows(s.id);
    const totals = totalsFrom(rows, parts.length);
    return respond(200, v.adminStudent({ student: s, parts, rows, totals }));
  }

  async function adminDeleteStudent(req, _s, id) {
    await db.run(`DELETE FROM progress WHERE student_id=?`, [id]);
    await db.run(`DELETE FROM note_opens WHERE student_id=?`, [id]);
    await db.run(`DELETE FROM students WHERE id=?`, [id]);
    return redirect('/admin/students');
  }


  async function adminExport(req, _s) {
    const parts = await allParts();
    const students = await db.all(`SELECT * FROM students ORDER BY created_at`);
    const head = ['الاسم', 'الكود', 'تاريخ التسجيل', 'آخر دخول', 'التقدم الكلي %', 'وقت المشاهدة (ثانية)', 'مرات فتح المذكرات'];
    for (const p of parts) { head.push(`الجزء ${p.number} %`, `الجزء ${p.number} وقت (ثانية)`, `الجزء ${p.number} مذكرة`); }
    const lines = [head.join(',')];
    for (const st of students) {
      const rows = await partDetailRows(st.id);
      const totals = totalsFrom(rows, parts.length);
      const byId = new Map(rows.map((r) => [r.part_id, r]));
      const cells = [st.name, st.code, st.created_at, st.last_seen_at || '', Math.round(totals.overall),
        Math.round(totals.watched), totals.noteOpens];
      for (const p of parts) {
        const r = byId.get(p.id) || {};
        cells.push(Math.round(r.percent || 0), Math.round(r.watched_s || 0), r.note_opens || 0);
      }
      lines.push(cells.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(','));
    }
    return {
      status: 200,
      headers: {
        'content-type': 'text/csv; charset=utf-8',
        'content-disposition': `attachment; filename="cs104-students.csv"`,
      },
      body: '\ufeff' + lines.join('\r\n'),
    };
  }

  async function adminContent(req, _s) {
    const parts = await allParts();
    return respond(200, v.adminContent({ parts }));
  }

  async function partSave(req, _s, id) {
    const f = req.form;
    const cur = await db.get(`SELECT * FROM parts WHERE id=?`, [Number(id)]);
    if (!cur) return respond(404, v.notFound());
    const youtube = String(f.youtube_id || '').trim();
    const ytId = youtube ? (youtube.match(/[-\w]{11}/)?.[0] || youtube) : null;
    await db.run(
      `UPDATE parts SET number=?, title=?, subtitle=?, youtube_id=?, published=? WHERE id=?`,
      [Number(f.number) || cur.number, String(f.title || cur.title).trim(), String(f.subtitle || '').trim(),
       ytId, f.published ? 1 : 0, cur.id],
    );
    return redirect('/admin/content');
  }

  async function partNew(req, _s) {
    const f = req.form;
    const youtube = String(f.youtube_id || '').trim();
    const ytId = youtube ? (youtube.match(/[-\w]{11}/)?.[0] || youtube) : null;
    await db.run(
      `INSERT INTO parts (number,title,subtitle,youtube_id,published,created_at) VALUES (?,?,?,?,1,?)`,
      [Number(f.number) || 99, String(f.title || 'جزء جديد').trim(), String(f.subtitle || '').trim(), ytId, now()],
    );
    return redirect('/admin/content');
  }

  async function partDelete(req, _s, id) {
    await db.run(`DELETE FROM progress WHERE part_id=?`, [Number(id)]);
    await db.run(`DELETE FROM note_opens WHERE part_id=?`, [Number(id)]);
    await db.run(`DELETE FROM parts WHERE id=?`, [Number(id)]);
    return redirect('/admin/content');
  }

  async function partUpload(req, _s, id) {
    const p = await db.get(`SELECT * FROM parts WHERE id=?`, [Number(id)]);
    if (!p) return respond(404, v.notFound());
    const files = req.files || {};
    let videoFile = p.video_file, noteFile = p.note_file, noteName = p.note_name;
    if (files.video && files.video.buffer && files.video.buffer.length) {
      if (!/^video\//.test(files.video.mime || '') && !/\.mp4$/i.test(files.video.filename || '')) {
        return respond(400, v.adminContent({ parts: await allParts() }));
      }
      videoFile = await storage.put(files.video.filename, files.video.buffer, files.video.mime);
    }
    if (files.note && files.note.buffer && files.note.buffer.length) {
      if (!/pdf/i.test(files.note.mime || '') && !/\.pdf$/i.test(files.note.filename || '')) {
        return respond(400, v.adminContent({ parts: await allParts() }));
      }
      noteFile = await storage.put(files.note.filename, files.note.buffer, files.note.mime);
      noteName = files.note.filename;
    }
    await db.run(`UPDATE parts SET video_file=?, note_file=?, note_name=? WHERE id=?`,
      [videoFile, noteFile, noteName, p.id]);
    return redirect('/admin/content');
  }

  async function adminPinChange(req, _s) {
    const rec = await db.get(`SELECT value FROM settings WHERE key='admin_pin'`);
    const [salt, hash] = rec.value.split(':');
    const ok = safeEq(hashPin(String(req.form.old || ''), salt), hash);
    if (!ok) return respond(401, v.adminSettings({ error: 'الكود الحالي غلط.', storage: storage.describe() }));
    const pin = String(req.form.pin || '');
    if (pin.length < 6) return respond(400, v.adminSettings({ error: 'الكود الجديد لازم ٦ أرقام على الأقل.', storage: storage.describe() }));
    const salt2 = crypto.randomBytes(16).toString('hex');
    await db.run(`UPDATE settings SET value=? WHERE key='admin_pin'`, [`${salt2}:${hashPin(pin, salt2)}`]);
    return respond(200, v.adminSettings({ ok: 'اتغير. الكود الجديد شغال من دلوقتي.', storage: storage.describe() }));
  }

  async function adminSettingsPage(req, _s) {
    return respond(200, v.adminSettings({
      error: req.query.get('e'), ok: req.query.get('ok'), storage: storage.describe(),
    }));
  }

  // --- router --------------------------------------------------------------
  const routes = [
    ['GET', /^\/$/, home],
    ['POST', /^\/join$/, join],
    ['POST', /^\/login$/, login],
    ['GET', /^\/enter$/, enter],
    ['POST', /^\/logout$/, logout],
    ['GET', /^\/course$/, course],
    ['GET', /^\/part\/(\d+)$/, part],
    ['GET', /^\/note\/(\d+)$/, note],
    ['POST', /^\/api\/progress$/, apiProgress],
    ['GET', /^\/stats$/, stats],
    ['GET', /^\/admin$/, adminHome],
    ['POST', /^\/admin\/setup$/, adminSetup],
    ['POST', /^\/admin\/login$/, adminLoginPost],
    ['POST', /^\/admin\/logout$/, (req) => redirect('/admin', { 'set-cookie': cookie('cs_adm', '', 0) })],
    ['GET', /^\/admin\/overview$/, adminOverview, 'admin'],
    ['GET', /^\/admin\/students$/, adminStudents, 'admin'],
    ['GET', /^\/admin\/student\/([\w-]+)$/, adminStudent, 'admin'],
    ['POST', /^\/admin\/student\/([\w-]+)\/delete$/, adminDeleteStudent, 'admin'],
    ['GET', /^\/admin\/content$/, adminContent, 'admin'],
    ['GET', /^\/admin\/export\.csv$/, adminExport, 'admin'],
    ['POST', /^\/admin\/part\/new$/, partNew, 'admin'],
    ['POST', /^\/admin\/part\/(\d+)\/save$/, partSave, 'admin'],
    ['POST', /^\/admin\/part\/(\d+)\/delete$/, partDelete, 'admin'],
    ['POST', /^\/admin\/part\/(\d+)\/upload$/, partUpload, 'admin'],
    ['GET', /^\/admin\/settings$/, adminSettingsPage, 'admin'],
    ['POST', /^\/admin\/pin$/, adminPinChange, 'admin'],
    ['GET', /^\/health$/, () => json(200, { ok: true })],
  ];

  const studentRoutes = new Set([course, part, note, apiProgress, stats]);

  async function handle(req) {
    try {
      for (const [method, re, fn, guard] of routes) {
        if (req.method !== method) continue;
        const m = re.exec(req.path);
        if (!m) continue;
        if (guard === 'admin' && !isAdmin(req)) return redirect('/admin');
        let student = null;
        if (studentRoutes.has(fn)) {
          student = await currentStudent(req);
          if (!student) return redirect('/');
        }
        const args = m.slice(1).map((x) => x);
        return await fn(req, student, ...args);
      }
      return respond(404, v.notFound());
    } catch (err) {
      console.error('handler error', req.method, req.path, err);
      return respond(500, v.layout({
        title: 'خطأ', body: `<section class="card center"><h2>حصلت مشكلة</h2><p class="muted">جرّب تحديث الصفحة.</p></section>`,
      }));
    }
  }

  return { handle };
}

module.exports = { createApp };
