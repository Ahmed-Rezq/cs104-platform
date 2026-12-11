// CS104 data layer.
//
// One set of functions, two backends:
//   mode 'local'    — this browser's localStorage (what the live site uses today)
//   mode 'supabase' — a hosted Postgres through Supabase REST + one Edge Function
//
// Nothing outside this file knows which one is in use. To go hosted: create the project,
// run supabase/schema.sql, deploy supabase/functions/admin-read, then fill CONFIG below.
// The admin token is never stored here: the owner types it into admin.html and it lives in
// that tab's sessionStorage only.
(function () {
  const CONFIG = {
    mode: 'local', // 'local' | 'supabase'
    supabase: {
      url: '',      // e.g. https://abcdefgh.supabase.co
      anonKey: '',  // the public anon key (safe in the bundle)
      adminFn: 'admin-read',
    },
  };

  const KEY = 'cs104-static-v1';
  const VISITS_KEY = 'cs104-visits-v1';
  const BROWSER_KEY = 'cs104-browser-id';
  const ADMIN_TOKEN_KEY = 'cs104-admin-token';

  const PARTS = [
    { id: 1, number: 1, title: 'لغة الآلة', subtitle: 'أصفار وآحاد وأوامر المعالج', video: 'assets/videos/part1.mp4', note: 'assets/notes/part1.pdf', poster: 'assets/posters/part1.jpg', pose: 'lesson' },
    { id: 2, number: 2, title: 'لغة التجميع', subtitle: 'أسماء بدل الأرقام، ومعالج لسه قريب', video: 'assets/videos/part2.mp4', note: 'assets/notes/part2.pdf', poster: 'assets/posters/part2.jpg', pose: 'progress' },
    { id: 3, number: 3, title: 'اللغات الإجرائية', subtitle: 'خطوات مرتبة، وكود يشبه الكلام', video: 'assets/videos/part3.mp4', note: 'assets/notes/part3.pdf', poster: 'assets/posters/part3.jpg', pose: 'quiz' },
    { id: 4, number: 4, title: 'البرمجة الكائنية', subtitle: 'قوالب وكائنات بدل أوامر متفرقة', video: 'assets/videos/part4.mp4', note: 'assets/notes/part4.pdf', poster: 'assets/posters/part4.jpg', pose: 'quiz-correct' },
    { id: 5, number: 5, title: 'منخفضة وعالية', subtitle: 'قريب من الجهاز ولا بعيد عنه', video: 'assets/videos/part5.mp4', note: 'assets/notes/part5.pdf', poster: 'assets/posters/part5.jpg', pose: 'course-complete' },
  ];

  const readJSON = (k, fb) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? fb : v; } catch { return fb; } };
  const writeJSON = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch {} };
  const today = () => new Date().toISOString().slice(0, 10);
  const hosted = () => CONFIG.mode === 'supabase' && !!CONFIG.supabase.url && !!CONFIG.supabase.anonKey;

  function browserId() {
    let id = null;
    try { id = localStorage.getItem(BROWSER_KEY); } catch {}
    if (!id) {
      id = 'b-' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(BROWSER_KEY, id); } catch {}
    }
    return id;
  }

  // ---------- hosted plumbing ----------
  async function rpc(fn, args) {
    const { url, anonKey } = CONFIG.supabase;
    const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
      method: 'POST',
      headers: { apikey: anonKey, Authorization: `Bearer ${anonKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(args || {}),
    });
    if (!res.ok) throw new Error(`${fn}: ${res.status}`);
    const text = await res.text();
    return text ? JSON.parse(text) : null;
  }

  function adminToken() {
    try { return sessionStorage.getItem(ADMIN_TOKEN_KEY) || ''; } catch { return ''; }
  }
  function setAdminToken(token) {
    try { token ? sessionStorage.setItem(ADMIN_TOKEN_KEY, token) : sessionStorage.removeItem(ADMIN_TOKEN_KEY); } catch {}
  }

  async function adminReport() {
    if (!hosted()) return null;
    const { url, adminFn } = CONFIG.supabase;
    const res = await fetch(`${url}/functions/v1/${adminFn}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-cs104-admin': adminToken() },
      body: '{}',
    });
    if (res.status === 401) throw new Error('unauthorized');
    if (!res.ok) throw new Error(`admin-read: ${res.status}`);
    return res.json();
  }

  // ---------- student side ----------
  async function register(name) {
    if (hosted()) {
      const rows = await rpc('cs104_register', { p_name: name });
      const row = Array.isArray(rows) ? rows[0] : rows;
      return { name: row.name, code: row.code };
    }
    const st = readJSON(KEY, { students: {}, current: null });
    const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const pick = (n) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
    let code = `CS104-${pick(4)}-${pick(4)}`;
    while (Object.values(st.students).some((x) => x.code === code)) code = `CS104-${pick(4)}-${pick(4)}`;
    st.students[code] = { name, code, progress: {}, joined: Date.now(), lastActive: Date.now() };
    st.current = code;
    writeJSON(KEY, st);
    return { name, code };
  }

  async function state(code) {
    if (hosted()) return rpc('cs104_state', { p_code: code });
    const st = readJSON(KEY, { students: {}, current: null });
    return st.students[code] || null;
  }

  async function track(code, partId, position, duration, finished) {
    if (hosted()) {
      await rpc('cs104_track', {
        p_code: code, p_part: partId, p_position: Math.round(position),
        p_duration: Math.round(duration), p_finished: !!finished,
      });
      return;
    }
    const st = readJSON(KEY, { students: {}, current: null });
    const s = st.students[code];
    if (!s) return;
    s.progress = s.progress || {};
    const prev = s.progress[partId] || {};
    s.progress[partId] = {
      position: Math.max(prev.position || 0, Math.round(position)),
      duration: Math.max(prev.duration || 0, Math.round(duration)),
      played: Math.max(prev.played || 0, Math.round(position)),
      noteOpens: prev.noteOpens || 0,
      completed: !!(prev.completed || finished),
    };
    s.lastActive = Date.now();
    writeJSON(KEY, st);
  }

  async function noteOpened(code, partId) {
    if (hosted()) return rpc('cs104_note_opened', { p_code: code, p_part: partId });
    const st = readJSON(KEY, { students: {}, current: null });
    const s = st.students[code];
    if (!s) return 0;
    s.progress = s.progress || {};
    const prev = s.progress[partId] || {};
    s.progress[partId] = { ...prev, noteOpens: (prev.noteOpens || 0) + 1 };
    s.lastActive = Date.now();
    writeJSON(KEY, st);
    return s.progress[partId].noteOpens;
  }

  async function touch(code) {
    if (hosted()) { await rpc('cs104_touch', { p_code: code }); return; }
    const st = readJSON(KEY, { students: {}, current: null });
    if (st.students[code]) { st.students[code].lastActive = Date.now(); writeJSON(KEY, st); }
  }

  // ---------- visits ----------
  async function recordVisit(path) {
    if (hosted()) { await rpc('cs104_visit', { p_browser_id: browserId(), p_path: path || location.hash || '' }); return null; }
    const v = readJSON(VISITS_KEY, { total: 0, byDay: {}, browsers: [], firstAt: null, lastAt: null });
    v.total = (v.total || 0) + 1;
    v.byDay = v.byDay || {};
    v.byDay[today()] = (v.byDay[today()] || 0) + 1;
    v.browsers = v.browsers || [];
    const id = browserId();
    if (!v.browsers.includes(id)) v.browsers.push(id);
    v.firstAt = v.firstAt || new Date().toISOString();
    v.lastAt = new Date().toISOString();
    writeJSON(VISITS_KEY, v);
    return v;
  }

  async function visits() {
    if (hosted()) return (await adminReport()).visits;
    return readJSON(VISITS_KEY, { total: 0, byDay: {}, browsers: [], firstAt: null, lastAt: null });
  }

  // ---------- owner side ----------
  async function students() {
    if (hosted()) return (await adminReport()).students;
    const s = readJSON(KEY, { students: {} });
    return Object.values(s.students || {});
  }

  async function student(code) {
    const list = await students();
    return list.find((x) => x.code === code) || null;
  }

  window.CS104DB = {
    PARTS, CONFIG,
    hosted,
    register, state, track, noteOpened, touch,
    recordVisit, visits, students, student,
    adminToken, setAdminToken,
  };
})();
