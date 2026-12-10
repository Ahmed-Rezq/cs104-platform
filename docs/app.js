// CS104 platform — static build for GitHub Pages.
// Same look as the Node app, with the data kept in this browser (demo mode).

const PARTS = [
  { id: 1, number: 1, title: 'لغة الآلة', subtitle: 'الجيل الأول من لغات البرمجة: أصفار وآحاد وأوامر المعالج', youtube: 'jNQXAC9IVRw', note: 'cs104-01-machine-code.pdf' },
  { id: 2, number: 2, title: 'لغة التجميع (Assembly)', subtitle: 'الجيل الثاني: أسماء بدل الأرقام، ومعالج لسه قريب', youtube: 'jNQXAC9IVRw', note: 'cs104-02-assembly.pdf' },
  { id: 3, number: 3, title: 'اللغات الإجرائية (Procedural)', subtitle: 'الجيل الثالث: خطوات مرتبة، وكود يشبه الكلام', youtube: 'jNQXAC9IVRw', note: 'cs104-03-procedural.pdf' },
  { id: 4, number: 4, title: 'البرمجة الكائنية (OOP)', subtitle: 'الجيل الرابع: قوالب وكائنات بدل أوامر متفرقة', youtube: 'jNQXAC9IVRw', note: 'cs104-04-oop.pdf' },
  { id: 5, number: 5, title: 'منخفضة المستوى مقابل عالية المستوى', subtitle: 'قريب من الجهاز ولا بعيد عنه، ومين في النص', youtube: 'jNQXAC9IVRw', note: 'cs104-05-levels.pdf' },
];

const KEY = 'cs104-static-v1';
const THEME_KEY = 'cs104-theme';
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

// ---------- state ----------
function load() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { students: {}, current: null }; }
  catch { return { students: {}, current: null }; }
}
function save(s) { try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {} }
let state = load();

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n) => Math.round(Number(n) || 0);
const randCode = () => {
  const pick = (n) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');
  return `CS104-${pick(4)}-${pick(4)}`;
};
const normCode = (s) => String(s || '')
  .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
  .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
  .toUpperCase().replace(/[^A-Z0-9]/g, '');
const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const fmtLong = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600); const m = Math.round((s % 3600) / 60);
  return h ? `${h} س ${m} د` : `${m} د`;
};
const char = (name, cls = '') => `<img class="char ${cls}" src="./assets/characters/${name}.png" alt="" loading="lazy">`;
const bar = (value, cls = '') => {
  const v = Math.max(0, Math.min(100, pct(value)));
  return `<div class="bar ${cls}"><span style="width:${v}%"></span></div>`;
};

function student() {
  return state.current ? state.students[state.current] || null : null;
}
function progressOf(s, partId) {
  return (s && s.progress && s.progress[partId]) || { position: 0, duration: 0, played: 0, completed: false };
}
function overallOf(s) {
  const done = PARTS.filter((p) => progressOf(s, p.id).completed).length;
  return { done, total: PARTS.length, percent: PARTS.length ? (done / PARTS.length) * 100 : 0 };
}

// ---------- shell ----------
function topbar(active, admin = false) {
  const item = (href, label, key) => `<a class="nav-a ${active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  return `<header class="topbar ${admin ? 'admin' : ''}">
  <div class="topbar-in">
    <a class="brand" href="#/course"><span class="brand-mark">CS</span> <span>${admin ? 'لوحة التحكم' : 'CS104'}</span></a>
    <div class="top-actions">
      <span class="who-name">${esc((student() || {}).name || '')}</span>
      <a class="link-btn" href="#/">خروج</a>
      <button class="theme-btn" type="button" data-theme-toggle>☾</button>
    </div>
    <nav class="nav">
      ${admin
        ? item('#/admin', 'الطلاب', 'students') + item('#/course', 'واجهة الطالب', 'course')
        : item('#/course', 'الكورس', 'course') + item('#/stats', 'إحصائياتي', 'stats') + item('#/admin', 'لوحة التحكم', 'admin')}
    </nav>
  </div>
</header>`;
}

function page(html, { nav = true, active = '', admin = false } = {}) {
  return `${nav ? topbar(active, admin) : '<button class="theme-btn floating" type="button" data-theme-toggle>☾</button>'}
<main class="wrap">${html}</main>
<footer class="foot">CS104 — منصة الكورس · نسخة تجريبية (البيانات محفوظة في المتصفح)</footer>`;
}

// ---------- views ----------
function loginView(error) {
  return `<div class="auth">
  <div class="auth-inner">
    <div class="auth-brand">
      <span class="brand-mark">CS</span>
      <div class="brand-txt"><b>CS104</b><span class="sub">course platform</span></div>
    </div>
    <section class="auth-card">
      <div class="term">
        <span class="dot r"></span><span class="dot y"></span><span class="dot g"></span>
        <span class="cmd">cs104 login --student</span><span class="cursor"></span>
      </div>
      <div class="auth-head">
        <h1>ادخل على الكورس</h1>
        <p>خمس أجزاء، فيديو ومذكرة لكل جزء. اختار إنت جاي أول مرة ولا معاك كود.</p>
      </div>
      <div class="auth-body">
        ${error ? `<div class="alert">${esc(error)}</div>` : ''}
        <div class="seg" data-seg role="tablist" aria-label="طريقة الدخول">
          <button class="seg-btn" type="button" role="tab" data-key="new" aria-selected="true">أول مرة <span class="n" dir="ltr">--new</span></button>
          <button class="seg-btn" type="button" role="tab" data-key="code" aria-selected="false">عندي كود <span class="n" dir="ltr">--code</span></button>
        </div>
        <div class="panel on" data-panel="new" role="tabpanel">
          <form id="join-form" class="stack">
            <label class="field"><span>اسمك</span><input name="name" required maxlength="60" autocomplete="name" placeholder="مثال: أحمد رزق"></label>
            <p class="muted small" style="margin:0">المنصة هتديك كود تحتفظ بيه وتدخل بيه في أي وقت.</p>
            <button class="btn primary wide" type="submit">اعمل حسابي واستلم الكود</button>
          </form>
        </div>
        <div class="panel" data-panel="code" role="tabpanel">
          <form id="login-form" class="stack">
            <label class="field"><span>الكود</span><input name="code" required maxlength="30" placeholder="CS104-XXXX-XXXX" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
            <p class="muted small" style="margin:0">الكود بيبدأ بـ CS104. لو ضيّعته كلّم مستر أحمد.</p>
            <button class="btn wide" type="submit">دخول</button>
          </form>
        </div>
      </div>
    </section>
    <div class="auth-foot"><span class="mono">cs104 · منصة الكورس</span><span>مستر أحمد</span></div>
  </div>
  ${char('hero', 'char-hero')}
</div>`;
}

function codeView(s) {
  return page(`<section class="card center">
  ${char('student-code', 'char-md')}
  <h2>أهلاً ${esc(s.name)}</h2>
  <p class="muted">ده كودك. احفظه، هو اللي هتدخل بيه بعد كده.</p>
  <div class="code-box">${esc(s.code)}</div>
  <p class="muted small">لو نسيت الكود، كلّم مستر أحمد وهو يرجعهولك.</p>
  <div class="row-btns" style="justify-content:center">
    <a class="btn primary" href="#/course">يلا نبدأ</a>
    <button class="btn ghost" type="button" id="copy-code">انسخ الكود</button>
  </div>
  <p class="copy-note" id="copy-note" role="status"></p>
</section>`, { nav: false });
}

function courseView(s) {
  const { done, total, percent } = overallOf(s);
  return page(`<section class="card progress-card">
  <div class="between">
    <div class="course-head">
      ${char(done === total && total ? 'course-complete' : 'progress', 'char-sm')}
      <div>
        <h2>أهلاً ${esc(s.name)}</h2>
        <p class="muted">خلصت ${done} من ${total} أجزاء</p>
      </div>
    </div>
    <div class="big-pct">${pct(percent)}%</div>
  </div>
  ${bar(percent, 'lg')}
</section>

<section class="list">
${PARTS.map((p) => {
  const pr = progressOf(s, p.id);
  const percentPart = pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : (pr.completed ? 100 : 0);
  return `<article class="part-row">
    <div class="part-num">${p.number}</div>
    <div class="part-main">
      <h3>${esc(p.title)}</h3>
      <p class="muted small">${esc(p.subtitle)}</p>
      <div class="part-meta">
        ${bar(percentPart)}
        <span class="pct">${pct(percentPart)}%</span>
        ${pr.completed ? '<span class="pill ok">خلصته</span>' : ''}
        ${pr.noteOpens ? '<span class="pill">المذكرة ✓</span>' : ''}
      </div>
    </div>
    <div class="part-cta"><a class="btn small ${pr.completed ? 'ghost' : 'primary'}" href="#/part/${p.id}">${percentPart > 0 ? 'كمّل' : 'ابدأ'}</a></div>
  </article>`;
}).join('')}
</section>`, { active: 'course' });
}

function partView(s, id) {
  const part = PARTS.find((p) => p.id === Number(id));
  if (!part) return notFound();
  const pr = progressOf(s, part.id);
  const idx = PARTS.findIndex((p) => p.id === part.id);
  const next = PARTS[idx + 1];
  return page(`<a class="back" href="#/course">→ رجوع للكورس</a>
<section class="card">
  <div class="between">
    <div class="part-head">
      ${char(pr.completed ? 'lesson-complete' : (pr.position ? 'lesson-resume' : 'lesson'), 'char-sm')}
      <h2>${esc(part.title)}</h2>
    </div>
    <span class="mono muted small">الجزء ${esc(part.number)}</span>
  </div>
  <div class="player">
    <div class="ratio"><div id="yt-holder"></div></div>
    <div class="player-foot">
      <span class="muted small" id="play-state">${pr.position ? `هيكمّل من ${fmtDur(pr.position)}` : 'لسه ما بدأتش'}</span>
      <span class="mono small" id="play-pct">${pr.completed ? 'خلصته' : `${pct(pr.duration ? (pr.position / pr.duration) * 100 : 0)}%`}</span>
    </div>
  </div>
  ${bar(pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : 0, 'lg')}
  <div class="notes">
    <button class="btn primary" type="button" id="open-note">افتح المذكرة (PDF)</button>
    <span class="muted small" id="note-state">${pr.noteOpens ? `فتحتها ${pr.noteOpens} مرة` : 'لسه ما فتحتهاش'}</span>
  </div>
  <div class="row-btns">
    ${next ? `<a class="btn ghost" href="#/part/${next.id}">الجزء اللي بعده</a>` : ''}
  </div>
</section>`, { active: 'course' });
}

function statsView(s) {
  const { done, total, percent } = overallOf(s);
  const watched = PARTS.reduce((sum, p) => sum + (progressOf(s, p.id).position || 0), 0);
  const noteOpens = PARTS.reduce((sum, p) => sum + (progressOf(s, p.id).noteOpens || 0), 0);
  return page(`<div class="between"><h2 class="page-h">إحصائياتي</h2>${char('progress', 'char-xs')}</div>
<div class="grid four">
  <div class="kpi"><span class="kpi-n">${pct(percent)}%</span><span class="kpi-l">تقدمك الكلي</span></div>
  <div class="kpi"><span class="kpi-n">${fmtLong(watched)}</span><span class="kpi-l">وقت مشاهدة</span></div>
  <div class="kpi"><span class="kpi-n">${done} / ${total}</span><span class="kpi-l">أجزاء خلصتها</span></div>
  <div class="kpi"><span class="kpi-n">${noteOpens}</span><span class="kpi-l">مرة فتحت مذكرات</span></div>
</div>
<section class="card">
  <h3>التفاصيل جزء بجزء</h3>
  <div class="stat-list">
  ${PARTS.map((p) => {
    const pr = progressOf(s, p.id);
    const percentPart = pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : (pr.completed ? 100 : 0);
    return `<div class="stat-row">
      <div class="stat-head"><span>${p.number}. ${esc(p.title)}</span><span class="mono">${pct(percentPart)}%</span></div>
      ${bar(percentPart)}
      <div class="stat-meta">
        <span>وقف عند ${pr.position ? fmtDur(pr.position) : '—'}</span>
        <span>المذكرة ${pr.noteOpens ? `فتحتها ${pr.noteOpens} مرة` : 'ما فتحتهاش'}</span>
        ${pr.completed ? '<span>خلصته ✓</span>' : ''}
      </div>
    </div>`;
  }).join('')}
  </div>
</section>`, { active: 'stats' });
}

function adminView() {
  const list = Object.values(state.students).sort((a, b) => overallOf(b).percent - overallOf(a).percent);
  return page(`<div class="between"><h2 class="page-h">الطلاب (${list.length})</h2>${char('admin', 'char-xs')}</div>
${list.length === 0 ? `<section class="card center">${char('empty-state', 'char-md')}<p class="muted">مفيش طلاب على الجهاز ده لسه. اعمل حساب من صفحة الدخول وشوفه هنا.</p></section>` : ''}
<section class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>الطالب</th><th>الكود</th><th>التقدم</th><th>خلص</th><th>مذكرات</th></tr></thead>
      <tbody>
      ${list.map((st) => {
        const o = overallOf(st);
        const notes = PARTS.reduce((n, p) => n + (progressOf(st, p.id).noteOpens || 0), 0);
        return `<tr>
          <td>${esc(st.name)}</td>
          <td class="mono small">${esc(st.code)}</td>
          <td class="w-140">${bar(o.percent)}<span class="pct">${pct(o.percent)}%</span></td>
          <td class="mono">${o.done}/${o.total}</td>
          <td class="mono">${notes}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>
  <p class="muted small" style="margin-top:12px">في النسخة التجريبية دي، لوحة التحكم بتقرأ بيانات المتصفح اللي إنت شغال عليه بس.</p>
</section>`, { active: 'admin', admin: true });
}

function notFound() {
  return page(`<section class="card center">${char('not-found', 'char-md')}<h2>الصفحة مش موجودة</h2><p class="muted">ارجع للكورس.</p><a class="btn primary" href="#/course">الكورس</a></section>`);
}

// ---------- player ----------
let ytPlayer = null;
let ticker = null;

function loadYouTubeApi() {
  return new Promise((resolve) => {
    if (window.YT && window.YT.Player) return resolve(window.YT);
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.onerror = () => resolve(null);
    window.onYouTubeIframeAPIReady = () => resolve(window.YT);
    document.head.appendChild(tag);
    setTimeout(() => resolve(window.YT || null), 6000);
  });
}

async function mountPlayer(s, part) {
  const holder = document.getElementById('yt-holder');
  if (!holder) return;
  const pr = progressOf(s, part.id);
  const start = Math.max(0, Math.floor(pr.position || 0));
  const yt = await loadYouTubeApi();
  const stateEl = document.getElementById('play-state');
  const pctEl = document.getElementById('play-pct');
  const bars = document.querySelectorAll('.card .bar.lg');

  const persist = (position, duration, completed) => {
    const st = state.students[s.code];
    const prev = progressOf(st, part.id);
    st.progress = st.progress || {};
    st.progress[part.id] = {
      position: Math.max(prev.position || 0, Math.round(position)),
      duration: Math.round(duration || prev.duration || 0),
      played: Math.max(prev.played || 0, Math.round(position)),
      noteOpens: prev.noteOpens || 0,
      completed: completed || prev.completed || false,
    };
    save(state);
  };

  if (!yt || !yt.Player) {
    holder.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${part.youtube}?rel=0" title="${esc(part.title)}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen></iframe>`;
    return;
  }

  ytPlayer = new yt.Player(holder, {
    videoId: part.youtube,
    playerVars: { rel: 0, start, playsinline: 1 },
    events: {
      onReady: (ev) => {
        clearInterval(ticker);
        ticker = setInterval(() => {
          try {
            const pos = ev.target.getCurrentTime();
            const dur = ev.target.getDuration();
            if (!dur) return;
            const done = pos / dur >= 0.9;
            if (stateEl) stateEl.textContent = `واقف عند ${fmtDur(pos)} من ${fmtDur(dur)}`;
            if (pctEl) pctEl.textContent = done ? 'خلصته' : `${pct(Math.min(100, (pos / dur) * 100))}%`;
            bars.forEach((b) => { const sp = b.querySelector('span'); if (sp) sp.style.width = `${Math.min(100, (pos / dur) * 100)}%`; });
            persist(pos, dur, done);
          } catch {}
        }, 5000);
      },
    },
  });
}

// ---------- router ----------
function route() {
  clearInterval(ticker);
  ticker = null;
  if (ytPlayer && ytPlayer.destroy) { try { ytPlayer.destroy(); } catch {} }
  ytPlayer = null;

  const hash = location.hash.replace(/^#\/?/, '');
  const [head, arg] = hash.split('/');
  const app = document.getElementById('app');
  const s = student();

  if (!head) { app.innerHTML = loginView(); bindLogin(); return; }
  if (head === 'admin') { app.innerHTML = adminView(); bindCommon(); return; }
  if (!s) { location.hash = '#/'; return; }
  if (head === 'code') { app.innerHTML = codeView(s); bindCommon(); bindCopy(s); return; }
  if (head === 'course') { app.innerHTML = courseView(s); bindCommon(); return; }
  if (head === 'part') { app.innerHTML = partView(s, arg); bindCommon(); const part = PARTS.find((p) => p.id === Number(arg)); if (part) { mountPlayer(s, part); bindNote(s, part); } return; }
  if (head === 'stats') { app.innerHTML = statsView(s); bindCommon(); return; }
  app.innerHTML = notFound(); bindCommon();
}

function bindCommon() {
  const seg = document.querySelector('[data-seg]');
  if (seg) {
    const buttons = seg.querySelectorAll('.seg-btn');
    const panels = document.querySelectorAll('.panel');
    const show = (key) => {
      buttons.forEach((b) => b.setAttribute('aria-selected', b.getAttribute('data-key') === key ? 'true' : 'false'));
      panels.forEach((p) => p.classList.toggle('on', p.getAttribute('data-panel') === key));
    };
    buttons.forEach((b) => b.addEventListener('click', () => show(b.getAttribute('data-key'))));
  }
  document.querySelectorAll('[data-theme-toggle]').forEach((b) => setThemeIcon(b));
}

function bindLogin() {
  bindCommon();
  const join = document.getElementById('join-form');
  if (join) join.addEventListener('submit', (e) => {
    e.preventDefault();
    const name = String(new FormData(join).get('name') || '').trim();
    if (name.length < 2) return;
    let code = randCode();
    while (state.students[code]) code = randCode();
    state.students[code] = { name, code, progress: {} };
    state.current = code;
    save(state);
    location.hash = '#/code';
  });
  const login = document.getElementById('login-form');
  if (login) login.addEventListener('submit', (e) => {
    e.preventDefault();
    const raw = String(new FormData(login).get('code') || '');
    const digits = normCode(raw);
    const hit = Object.keys(state.students).find((c) => normCode(c) === digits);
    if (!hit) {
      document.getElementById('app').innerHTML = loginView('الكود مش معروف على الجهاز ده. لو أول مرة، اختار «أول مرة».');
      bindLogin();
      return;
    }
    state.current = hit;
    save(state);
    location.hash = '#/course';
  });
}

function bindCopy(s) {
  const btn = document.getElementById('copy-code');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const note = document.getElementById('copy-note');
    navigator.clipboard.writeText(s.code).then(
      () => { note.textContent = 'اتنسخ'; },
      () => { note.textContent = 'اكتبه بإيدك: ' + s.code; },
    );
  });
}

function bindNote(s, part) {
  const btn = document.getElementById('open-note');
  if (!btn) return;
  btn.addEventListener('click', () => {
    const st = state.students[s.code];
    const pr = progressOf(st, part.id);
    st.progress = st.progress || {};
    st.progress[part.id] = { ...pr, noteOpens: (pr.noteOpens || 0) + 1 };
    save(state);
    const el = document.getElementById('note-state');
    if (el) el.textContent = `فتحتها ${st.progress[part.id].noteOpens} مرة`;
    window.open(`data:text/plain;charset=utf-8,${encodeURIComponent('مذكرة ' + part.title + '\n\nدي نسخة تجريبية على GitHub Pages — الملف الحقيقي موجود على السيرفر.')}`, '_blank');
  });
}

// ---------- theme ----------
function setThemeIcon(b) {
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  b.textContent = dark ? '☀' : '☾';
  b.setAttribute('aria-pressed', dark ? 'true' : 'false');
  b.setAttribute('aria-label', dark ? 'الوضع الفاتح' : 'الوضع الليلي');
}
function paint(theme) {
  document.documentElement.setAttribute('data-theme', theme);
  document.querySelectorAll('[data-theme-toggle]').forEach(setThemeIcon);
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest ? e.target.closest('[data-theme-toggle]') : null;
  if (!btn) return;
  const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
  try { localStorage.setItem(THEME_KEY, next); } catch {}
  paint(next);
});

// ---------- code background ----------
(function codebg() {
  const track = document.querySelector('.codebg-track');
  if (!track) return;
  const lines = [
    "const parts = await db.query('select * from parts order by number');",
    "for (const s of students) progress.set(s.id, { done: 0, total: parts.length });",
    "function markComplete(id) { return api.post('/progress/' + id + '/complete'); }",
    "if (watched / duration >= 0.9) emit('complete', { part: id });",
    "db.exec('create table students (id text primary key, code text unique)');",
    "const pct = Math.round((done / total) * 100);",
    "await notes.open(part.note_file, { student: s.id, at: Date.now() });",
    "return { ok: true, students: 47, watched: '12 س 40 د' };",
    "app.use('/assets', serveStatic('./public', { maxAge: '7d' }));",
    "const theme = localStorage.getItem('cs104-theme') || 'light';",
    "students.sort((a, b) => b.percent - a.percent);",
    "// cs104 · lecture 03 · progress sync",
  ];
  const html = lines.map((l) => '<span>' + l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;') + '</span>').join('');
  track.innerHTML = html + html;
})();

// ---------- boot ----------
(function boot() {
  let saved = null;
  try { saved = localStorage.getItem(THEME_KEY); } catch {}
  const initial = saved || (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  paint(initial);
  window.addEventListener('hashchange', route);
  route();
})();
