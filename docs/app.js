const PARTS = CS104DB.PARTS;


// YouTube versions of each part: one Arabic, one English, with channel and length.
const YT = [
  { id: 1, ar: { vid: 'isTd4R-GToc', ch: 'قهوة المبرمجين', dur: '١٦ د' }, en: { vid: 'KUxq0QhzisA', ch: 'Student Notes', dur: '٩ د' } },
  { id: 2, ar: { vid: '0EHtsatTpUI', ch: 'Teeriak', dur: '٦ د' }, en: { vid: 'LdWU8JEfPhg', ch: 'WhiteboardDoodles', dur: '١٣ د' } },
  { id: 3, ar: { vid: 'iziZ1dwyNLU', ch: 'إجرائي ضد كائني', dur: '٧ د' }, en: { vid: '3TdIITPYWt4', ch: 'StudyBeLike', dur: '١٣ د' } },
  { id: 4, ar: { vid: '2iQ5snTVbyQ', ch: 'عبدالرحمن جمال', dur: '٣ د' }, en: { vid: 'pTB0EiLXUC8', ch: 'Programming with Mosh', dur: '٧ د' } },
  { id: 5, ar: { vid: '9GU_CihruBk', ch: 'Teeriak', dur: '٧ د' }, en: { vid: 'usjemTADl_Q', ch: 'Mr Moore', dur: '٤ د' } },
];

const THEME_KEY = 'cs104-theme';
let currentStudent = null;
let accountDeleted = false;
let disposePlayer = null;

const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n) => Math.round(Number(n) || 0);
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

function student() { return currentStudent; }
function progressOf(s, partId) { return (s && s.progress && s.progress[partId]) || { position: 0, duration: 0, played: 0, completed: false }; }
function partPercent(s, p) {
  const pr = progressOf(s, p.id);
  if (pr.duration) return Math.min(100, (pr.position / pr.duration) * 100);
  return pr.completed ? 100 : 0;
}
function overallOf(s) {
  const done = PARTS.filter((p) => progressOf(s, p.id).completed).length;
  return { done, total: PARTS.length, percent: PARTS.length ? (done / PARTS.length) * 100 : 0 };
}

// ---------- shell ----------
function topbar(active) {
  const item = (href, label, key) => `<a class="nav-a ${active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  return `<header class="topbar">
  <div class="topbar-in">
    <a class="brand" href="#/course"><img class="platform-logo" src="./assets/logo/cs104-brand.png?v=2" alt=""><span class="brand-txt">CS104</span></a>
    <nav class="nav">${item('#/course', 'الكورس', 'course')}${item('#/stats', 'إحصائياتي', 'stats')}</nav>
    <div class="top-actions">
      <button class="icon-btn" type="button" data-theme-toggle aria-label="تغيير الوضع">☾</button>
      <button class="icon-btn" id="logout" type="button">خروج</button>
    </div>
  </div>
</header>`;
}

function page(html, { nav = true, active = '' } = {}) {
  return `${nav ? topbar(active) : ''}
<main class="wrap">${html}</main>
<p id="sync-status" class="wrap hint" role="status" hidden></p>
<footer class="foot">CS104 · منصة الكورس</footer>`;
}

// ---------- views ----------
function loginView(error) {
  const notice = accountDeleted ? '<p class="hint" role="status">حسابك اتحذف بنجاح.</p>' : '';
  accountDeleted = false;
  return `<div class="auth">
  <div class="auth-inner">
    <div class="auth-hero"><img src="./assets/logo/cs104-brand.png?v=2" alt=""></div>
    <div class="auth-brand">
      <div><b>CS104</b><span class="sub">كورس لغات البرمجة</span></div>
    </div>
    <section class="auth-card">
      <div class="auth-head">
        <h1>أهلاً بيك 👋</h1>
        <p>خمس فيديوهات ومذكرات معاهم. اختار إنت جاي أول مرة ولا معاك كود.</p>
      </div>
      <div class="auth-body">
        ${error ? `<div class="alert">${esc(error)}</div>` : ''}
        <div class="seg" data-seg role="tablist" aria-label="طريقة الدخول">
          <button class="seg-btn" type="button" role="tab" data-key="new" aria-selected="true">أول مرة</button>
          <button class="seg-btn" type="button" role="tab" data-key="code" aria-selected="false">عندي كود</button>
        </div>
        <div class="panel on" data-panel="new" role="tabpanel">
          <form id="join-form" class="stack">
            <label class="field"><span>اسمك</span><input name="name" required maxlength="60" autocomplete="name" placeholder="اكتب اسمك"></label>
            <p class="hint">${CS104DB.hosted ? 'المنصة هتديك كود تحتفظ بيه وتدخل بيه من أي جهاز.' : 'الكود القديم والتقدّم محفوظين في المتصفح ده.'}</p>
            <button class="btn primary wide" type="submit">اعمل حسابي واستلم الكود</button>
          </form>
        </div>
        <div class="panel" data-panel="code" role="tabpanel">
          <form id="login-form" class="stack">
            <label class="field"><span>الكود</span><input name="code" required maxlength="40" placeholder="CS104-…" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
            <p class="hint">الكود بيبدأ بـ CS104، احتفظ بيه في مكان آمن.</p>
            <button class="btn primary wide" type="submit">دخول</button>
          </form>
        </div>
        ${notice}<p class="hint" id="auth-status" role="status"></p>
      </div>
    </section>
  </div>
</div>`;
}

function codeView(s) {
  return page(`<section class="code-card">
  ${char('student-code', 'char-md')}
  <h2>أهلاً ${esc(s.name)}</h2>
  <p class="muted">ده كودك. احفظه كويس، هو اللي هتدخل بيه بعد كده.</p>
  <div class="code-box" dir="ltr">${esc(s.code)}</div>
  <div class="row-btns">
    <a class="btn primary" href="#/course">يلا نبدأ</a>
    <button class="btn ghost" type="button" id="copy-code">انسخ الكود</button>
  </div>
  <p class="copy-note" id="copy-note" role="status"></p>
</section>`, { nav: false });
}

// Compact Bokasha lockup for the signed-in home screen.
function brandBanner() {
  return `<section class="brand-banner">
    <img class="bb-art" src="./assets/logo/cs104-brand.png?v=2" alt="">
    <div class="bb-txt"><b>CS104</b><span>كورس لغات البرمجة</span></div>
  </section>`;
}
function studentBox(s) {
  const { done, total, percent } = overallOf(s);
  return `<section class="student-box">
    ${char('welcome', 'char-xs')}
    <div class="sb-main">
      <span class="sb-label">بيانات الطالب</span>
      <h2>${esc(s.name)}</h2>
      <div class="sb-code" dir="ltr">${esc(s.code)}</div>
    </div>
    <div class="sb-side">
      <span class="sb-pct">${pct(percent)}%</span>
      <span class="sb-sub">خلصت ${done} من ${total}</span>
      ${bar(percent)}
      <a class="sb-link" href="#/stats">إحصائياتي ←</a>
    </div>
  </section>`;
}

function courseView(s) {
  const { percent } = overallOf(s);
  return page(`${brandBanner()}${studentBox(s)}
<div class="cards home-grid">
  <a class="sq-card tone-sky" href="#/youtube">
    <span class="badge">قسم ١</span>
    <div class="sq-art">${char('welcome', 'char-sq')}</div>
    <div class="sq-txt"><h3>فيديوهات اليوتيوب</h3><p>فيديوهات الكورس على يوتيوب</p></div>
  </a>
  <a class="sq-card tone-lav" href="#/ai">
    <span class="badge">قسم ٢</span>
    <div class="sq-art">${char('lesson', 'char-sq')}</div>
    <div class="sq-txt"><h3>فيديوهات الـ AI</h3><p>٥ فيديوهات ومعاهم المذكرات</p></div>
    <span class="sq-ring">${pct(percent)}%</span>
  </a>
</div>`, { active: 'course' });
}

function youtubeView() {
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head"><h2>فيديوهات اليوتيوب</h2><span class="pill">عربي + English</span></div>
<div class="yt-list">
${PARTS.map((p) => {
  const y = YT.find((x) => x.id === p.id) || {};
  const frame = (v, label) => `<figure class="yt-item">
    <figcaption class="yt-label">${label}</figcaption>
    <div class="yt-frame">
      <iframe src="https://www.youtube-nocookie.com/embed/${v.vid}?rel=0" title="${esc(p.title)} — ${label}"
        loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
        referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>
    </div>
    <div class="yt-meta"><span>${esc(v.ch)}</span><span class="dot">·</span><span>${esc(v.dur)}</span></div>
  </figure>`;
  return `<section class="yt-part">
    <div class="yt-head"><span class="num-badge">${p.number}</span><h3>${esc(p.title)}</h3></div>
    <div class="yt-grid">
      ${frame(y.ar, 'عربي')}
      ${frame(y.en, 'English')}
    </div>
  </section>`;
}).join('')}
</div>`, { active: 'course' });
}

function aiView(s) {
  const { done, total } = overallOf(s);
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head">
  <h2>فيديوهات الـ AI</h2>
  <span class="pill">خلصت ${done} من ${total}</span>
</div>
<div class="cards ai-grid">
${PARTS.map((p) => {
  const pp = partPercent(s, p);
  const pr = progressOf(s, p.id);
  return `<div class="lesson-tile">
    <a class="sq-card lesson-card" href="#/ai/${p.id}">
      <span class="num-badge">${p.number}</span>
      <div class="sq-art">${char(pr.completed ? 'course-complete' : p.pose, 'char-sq')}</div>
      <div class="sq-txt"><h3>${esc(p.title)}</h3><p>${esc(p.subtitle)}</p></div>
      ${bar(pp)}
    </a>
    <button class="note-btn" type="button" data-note="${p.id}">
      ${char('pdf-notes', 'char-tiny')} <span>المذكرة</span>
    </button>
  </div>`;
}).join('')}
</div>`, { active: 'course' });
}

function partView(s, id) {
  const part = PARTS.find((p) => p.id === Number(id));
  if (!part) return notFound();
  const pr = progressOf(s, part.id);
  const idx = PARTS.findIndex((p) => p.id === part.id);
  const next = PARTS[idx + 1];
  return page(`<div class="part-wrap">
<a class="back" href="#/ai">→ رجوع لفيديوهات الـ AI</a>
<section class="player-card">
  <div class="part-head">
    <span class="num-badge">${part.number}</span>
    <h2>${esc(part.title)}</h2>
  </div>
  <div class="player">
    <div class="ratio portrait"><div id="video-holder"></div></div>
    <div class="player-foot">
      <span class="muted small" id="play-state">${pr.position ? `هيكمّل من ${fmtDur(pr.position)}` : 'لسه ما بدأتش'}</span>
      <span class="small strong" id="play-pct">${pr.completed ? 'خلصته ✓' : `${pct(pr.duration ? (pr.position / pr.duration) * 100 : 0)}%`}</span>
    </div>
  </div>
  ${bar(pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : 0, 'lg')}
</section>

<section class="note-card">
  <div class="note-in">
    ${char('pdf-notes', 'char-sm')}
    <div>
      <h3>مذكرة الجزء ${part.number}</h3>
      <p class="muted small" id="note-state">${pr.noteOpens ? `فتحتها ${pr.noteOpens} مرة` : 'لسه ما فتحتهاش'}</p>
    </div>
    <button class="btn primary" type="button" id="open-note">افتح المذكرة</button>
  </div>
</section>

<div class="row-btns">
  ${next ? `<a class="btn ghost" href="#/ai/${next.id}">الجزء اللي بعده</a>` : ''}
</div>
</div>`, { active: 'course' });
}

function statsView(s) {
  const { done, total, percent } = overallOf(s);
  const watched = PARTS.reduce((sum, p) => sum + (progressOf(s, p.id).position || 0), 0);
  const noteOpens = PARTS.reduce((sum, p) => sum + (progressOf(s, p.id).noteOpens || 0), 0);
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head"><h2>إحصائياتي</h2>${char('progress', 'char-xs')}</div>
<div class="cards kpi-grid">
  <div class="kpi tone-lav"><span class="kpi-n">${pct(percent)}%</span><span class="kpi-l">تقدمك الكلي</span></div>
  <div class="kpi tone-mint"><span class="kpi-n">${fmtLong(watched)}</span><span class="kpi-l">وقت مشاهدة</span></div>
  <div class="kpi tone-sun"><span class="kpi-n">${done} / ${total}</span><span class="kpi-l">أجزاء خلصتها</span></div>
  <div class="kpi tone-pink"><span class="kpi-n">${noteOpens}</span><span class="kpi-l">مرة فتحت مذكرات</span></div>
</div>
<section class="stat-card">
  <h3>التفاصيل جزء بجزء</h3>
  <div class="stat-list">
  ${PARTS.map((p) => {
    const pr = progressOf(s, p.id);
    const pp = partPercent(s, p);
    return `<div class="stat-row">
      <div class="stat-head"><span>${p.number}. ${esc(p.title)}</span><span class="strong">${pct(pp)}%</span></div>
      ${bar(pp)}
      <div class="stat-meta">
        <span>وقف عند ${pr.position ? fmtDur(pr.position) : '—'}</span>
        <span>المذكرة ${pr.noteOpens ? `فتحتها ${pr.noteOpens} مرة` : 'ما فتحتهاش'}</span>
        ${pr.completed ? '<span>خلصته ✓</span>' : ''}
      </div>
    </div>`;
  }).join('')}
  </div>
</section>
<section class="stat-card">
  <button class="btn ghost" type="button" id="delete-account" aria-haspopup="dialog" aria-controls="delete-confirm">حذف حسابي</button>
  <dialog id="delete-confirm" class="account-dialog" aria-labelledby="delete-title" aria-describedby="delete-description">
    <h3 id="delete-title">حذف الحساب</h3>
    <p class="muted" id="delete-description">لو حذفت حسابك، هيتحذف تقدّمك وكود دخولك نهائيًا.</p>
    <div class="row-btns">
      <button class="btn primary" type="button" id="delete-confirm-button">احذف حسابي نهائيًا</button>
      <button class="btn ghost" type="button" id="delete-cancel" autofocus>إلغاء</button>
    </div>
    <p class="alert" id="delete-status" role="alert" hidden></p>
  </dialog>
</section>`, { active: 'stats' });
}

function notFound() {
  return page(`<section class="empty-card tone-pink">${char('not-found', 'char-md')}<h2>الصفحة مش موجودة</h2><p class="muted">ارجع للكورس.</p><a class="btn primary" href="#/course">الكورس</a></section>`);
}

// ---------- player ----------
// The parts live on YouTube as unlisted videos, so the lesson player is an embed.
// Progress is read back through the YouTube IFrame API so the bars, the resume
// position and the completion rule stay exactly what they were with the old file player.
let ytApi = null;
function loadYtApi() {
  if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
  if (ytApi) return ytApi;
  ytApi = new Promise((resolve, reject) => {
    const prev = window.onYouTubeIframeAPIReady;
    window.onYouTubeIframeAPIReady = () => {
      if (typeof prev === 'function') prev();
      resolve(window.YT);
    };
    const tag = document.createElement('script');
    tag.src = 'https://www.youtube.com/iframe_api';
    tag.async = true;
    tag.onerror = () => reject(new Error('youtube api failed'));
    document.head.appendChild(tag);
  });
  return ytApi;
}

function mountPlayer(s, part) {
  const holder = document.getElementById('video-holder');
  if (!holder) return;
  const pr = progressOf(s, part.id);
  const start = Math.max(0, Math.floor(pr.position || 0));
  const stateEl = document.getElementById('play-state');
  const pctEl = document.getElementById('play-pct');
  const bars = document.querySelectorAll('.player-card .bar.lg');

  const paint = (pos, dur) => {
    if (!dur) return;
    const share = Math.min(100, (pos / dur) * 100);
    const done = pos / dur >= 0.9;
    if (stateEl) stateEl.textContent = `واقف عند ${fmtDur(pos)} من ${fmtDur(dur)}`;
    if (pctEl) pctEl.textContent = done ? 'خلصته ✓' : `${pct(share)}%`;
    bars.forEach((b) => { const sp = b.querySelector('span'); if (sp) sp.style.width = `${share}%`; });
  };

  const persist = (position, duration, completed) => {
    if (student() !== s) return;
    const st = s;
    const prev = progressOf(st, part.id);
    st.progress = st.progress || {};
    st.progress[part.id] = {
      position: Math.max(prev.position || 0, Math.round(position)),
      duration: Math.round(duration || prev.duration || 0),
      played: Math.max(prev.played || 0, Math.round(position)),
      noteOpens: prev.noteOpens || 0,
      completed: completed || prev.completed || false,
    };
    sync(() => CS104DB.track(st, part.id, st.progress[part.id]));
  };

  let player = null;
  let poll = null;
  let last = -1;
  let disposed = false;
  let settled = false;

  const flush = () => {
    if (!player || typeof player.getCurrentTime !== 'function') return;
    const dur = player.getDuration() || 0;
    const pos = player.getCurrentTime() || 0;
    if (dur && pos > 0 && pos !== last) {
      last = pos;
      persist(pos, dur, pos / dur >= 0.9);
    }
  };

  const plainFrame = () => {
    holder.innerHTML = `<iframe class="yt-lesson" src="https://www.youtube-nocookie.com/embed/${part.yt}?rel=0&playsinline=1"
      title="${esc(part.title)}" loading="lazy" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
      referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
  };

  // If the player API cannot load (blocked script, offline), fall back to a plain
  // embed so the lesson still plays even though progress will not advance.
  const fallback = setTimeout(() => {
    if (settled || disposed) return;
    settled = true;
    plainFrame();
  }, 5000);

  loadYtApi().then((YT) => {
    if (disposed || settled) return;
    settled = true;
    clearTimeout(fallback);
    holder.innerHTML = '<div id="yt-player"></div>';
    player = new YT.Player('yt-player', {
      videoId: part.yt,
      width: '100%',
      height: '100%',
      playerVars: { rel: 0, playsinline: 1, modestbranding: 1, origin: location.origin },
      events: {
        onReady: () => {
          const dur = player.getDuration() || 0;
          if (start > 2 && dur && start < dur - 5) {
            player.seekTo(start, true);
            if (stateEl) stateEl.textContent = `هيكمّل من ${fmtDur(start)}`;
          }
          poll = setInterval(() => {
            if (!player || typeof player.getCurrentTime !== 'function') return;
            const pos = player.getCurrentTime() || 0;
            const d = player.getDuration() || 0;
            paint(pos, d);
            if (Math.abs(pos - last) >= 10) { last = pos; persist(pos, d, pos / d >= 0.9); }
          }, 1000);
        },
        onStateChange: (e) => {
          if (e.data === 0) {
            const d = player.getDuration() || 0;
            if (d) { paint(d, d); persist(d, d, true); }
          } else if (e.data === 1 || e.data === 2) {
            flush();
          }
        },
        onError: () => {
          holder.innerHTML = '<p class="player-err">الفيديو مش راضي يشتغل دلوقتي — جرّب تحديث الصفحة.</p>';
        },
      },
    });
  }).catch(() => {
    if (settled || disposed) return;
    settled = true;
    clearTimeout(fallback);
    plainFrame();
  });

  window.addEventListener('pagehide', flush);
  disposePlayer = () => {
    disposed = true;
    clearTimeout(fallback);
    if (poll) clearInterval(poll);
    flush();
    window.removeEventListener('pagehide', flush);
    if (player && typeof player.destroy === 'function') { try { player.destroy(); } catch { /* already gone */ } }
    player = null;
    disposePlayer = null;
  };
}

// ---------- notes ----------
function openNote(partId) {
  const part = PARTS.find((p) => p.id === Number(partId));
  const s = student();
  if (!part || !s) return;
  const st = s;
  const pr = progressOf(st, part.id);
  st.progress = st.progress || {};
  st.progress[part.id] = { ...pr, noteOpens: (pr.noteOpens || 0) + 1 };
  sync(() => CS104DB.note(st, part.id));
  const el = document.getElementById('note-state');
  if (el) el.textContent = `فتحتها ${st.progress[part.id].noteOpens} مرة`;
  window.open(`./${part.note}`, '_blank', 'noopener');
}

// ---------- router ----------
function route() {
  disposePlayer?.();
  const hash = location.hash.replace(/^#\/?/, '');
  const [head, arg] = hash.split('/');
  const app = document.getElementById('app');
  const s = student();
  if (!head && s) { location.hash = '#/course'; return; }
  if (!head) { app.innerHTML = loginView(); bindLogin(); return; }
  if (!s) { location.hash = '#/'; return; }
  if (head === 'code') { app.innerHTML = codeView(s); bindTheme(); bindCopy(s); return; }
  if (head === 'course') {
    app.innerHTML = courseView(s);
    bindTheme();
    return;
  }
  if (head === 'youtube') { app.innerHTML = youtubeView(); bindTheme(); return; }
  if (head === 'ai' && !arg) { app.innerHTML = aiView(s); bindTheme(); bindNotes(); return; }
  if (head === 'ai') {
    app.innerHTML = partView(s, arg);
    bindTheme();
    const part = PARTS.find((p) => p.id === Number(arg));
    if (part) { mountPlayer(s, part); bindNotePage(part); }
    return;
  }
  if (head === 'stats') { app.innerHTML = statsView(s); bindTheme(); return; }
  app.innerHTML = notFound(); bindTheme();
}

function sync(action) {
  return Promise.resolve().then(action).catch(() => {
    const status = document.getElementById('sync-status');
    if (!status) return;
    status.hidden = false;
    status.textContent = 'تعذّر حفظ آخر تحديث. تحقّق من الاتصال وجرّب تاني.';
  });
}

function bindDeleteAccount(s) {
  const toggle = document.getElementById('delete-account');
  const panel = document.getElementById('delete-confirm');
  const confirm = document.getElementById('delete-confirm-button');
  const cancel = document.getElementById('delete-cancel');
  const status = document.getElementById('delete-status');

  const confirmLabel = confirm.textContent;
  toggle.onclick = () => {
    status.hidden = true;
    panel.showModal();
  };
  panel.oncancel = event => {
    if (confirm.disabled) event.preventDefault();
  };
  cancel.onclick = () => panel.close();
  confirm.onclick = async () => {
    toggle.disabled = confirm.disabled = cancel.disabled = true;
    confirm.textContent = 'جاري الحذف…';
    status.hidden = true;
    try {
      await CS104DB.deleteAccount(s);
      panel.close();
      currentStudent = null;
      accountDeleted = true;
      if (location.hash === '#/') route();
      else location.hash = '#/';
    } catch (error) {
      status.textContent = error.status === 401 ? 'الجلسة انتهت. ادخل بكودك تاني قبل الحذف.'
        : error.status === 409 ? error.message : 'تعذّر حذف الحساب دلوقتي. جرّب تاني.';
      status.hidden = false;
    } finally {
      toggle.disabled = confirm.disabled = cancel.disabled = false;
      confirm.textContent = confirmLabel;
    }
  };
}

function bindTheme() {
  const logout = document.getElementById('logout');
  if (logout) logout.onclick = async () => {
    logout.disabled = true;
    try {
      disposePlayer?.();
      await CS104DB.logout();
      currentStudent = null;
      location.hash = '#/';
      route();
    } catch {
      logout.disabled = false;
      await sync(() => { throw new Error('Logout failed'); });
    }
  };
  const b = document.querySelector('[data-theme-toggle]');
  if (!b) return;
  const paint = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    b.textContent = dark ? '☀' : '☾';
    b.setAttribute('aria-label', dark ? 'الوضع الفاتح' : 'الوضع الليلي');
  };
  paint();
  b.onclick = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    document.documentElement.setAttribute('data-theme', dark ? 'light' : 'dark');
    try { localStorage.setItem(THEME_KEY, dark ? 'light' : 'dark'); } catch {}
    paint();
  };
}

function bindNotes() {
  document.querySelectorAll('[data-note]').forEach((btn) => {
    btn.addEventListener('click', () => openNote(btn.getAttribute('data-note')));
  });
}

function bindNotePage(part) {
  const btn = document.getElementById('open-note');
  if (btn) btn.addEventListener('click', () => openNote(part.id));
}

function bindCopy(s) {
  const btn = document.getElementById('copy-code');
  const note = document.getElementById('copy-note');
  if (!btn) return;
  btn.addEventListener('click', async () => {
    try { await navigator.clipboard.writeText(s.code); if (note) note.textContent = 'اتنسخ ✓'; }
    catch { if (note) note.textContent = 'اكتبه بإيدك: ' + s.code; }
  });
}

function bindLogin() {
  const seg = document.querySelector('[data-seg]');
  if (seg) {
    seg.querySelectorAll('[data-key]').forEach((btn) => {
      btn.addEventListener('click', () => {
        seg.querySelectorAll('[data-key]').forEach((b) => b.setAttribute('aria-selected', String(b === btn)));
        document.querySelectorAll('[data-panel]').forEach((p) => p.classList.toggle('on', p.getAttribute('data-panel') === btn.getAttribute('data-key')));
      });
    });
  }
  bindTheme();

  const status = document.getElementById('auth-status');
  const forms = Array.from(document.querySelectorAll('.auth-body form'));
  const buttons = forms.map(form => form.querySelector('button[type="submit"]'));
  function submit(id, open, target) {
    document.getElementById(id)?.addEventListener('submit', async event => {
      event.preventDefault();
      const data = new FormData(event.currentTarget);
      status.textContent = '';
      buttons.forEach(button => { button.disabled = true; });
      try {
        currentStudent = await open(data);
        if (location.hash === target) route();
        else location.hash = target;
      } catch (error) {
        status.textContent = error instanceof TypeError ? 'تعذّر الاتصال. جرّب تاني.' : error.message;
      } finally {
        buttons.forEach(button => { button.disabled = false; });
      }
    });
  }

  submit('join-form', data => {
    const name = String(data.get('name')).trim();
    if (name.length < 2) throw new Error('اكتب اسمك الأول.');
    return CS104DB.register(name);
  }, '#/code');
  submit('login-form', data => CS104DB.login(String(data.get('code'))), '#/course');
}

async function start() {
  if (!CS104DB.hosted && location.hostname === 'ahmed-rezq.github.io') {
    location.replace('https://cs104-platform.medvo-4145.chatgpt.site/' + location.hash);
    return;
  }
  window.addEventListener('hashchange', route);
  try { currentStudent = await CS104DB.me(); }
  catch {
    const app = document.getElementById('app');
    app.innerHTML = loginView('تعذّر تحميل الحساب. حدّث الصفحة وجرّب تاني.');
    bindLogin();
    return;
  }
  route();
  if (CS104DB.hosted) CS104DB.recordVisit().catch(() => {});
}
start();
