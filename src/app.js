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
  const percent = PARTS.length ? PARTS.reduce((sum, p) => sum + partPercent(s, p), 0) / PARTS.length : 0;
  return { done, total: PARTS.length, percent };
}

// ---------- shell ----------
function topbar(active) {
  const item = (href, label, key) => `<a class="nav-a ${active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  const unread = Number(student()?.unreadMessages || 0);
  return `<header class="topbar">
  <div class="topbar-in">
    <a class="brand" href="#/course"><img class="platform-logo" src="./assets/logo/cs104-brand.png?v=2" alt=""><span class="brand-txt">CS104</span></a>
    <nav class="nav">${item('#/course', 'الكورس', 'course')}${item('#/stats', 'إحصائياتي', 'stats')}${item('#/messages', `رسايلي${unread ? ` (${unread})` : ''}`, 'messages')}</nav>
    <div class="top-actions">
      <a class="icon-btn bell" href="#/alerts" aria-label="التنبيهات">🔔${Number(student()?.pendingAlerts || 0) ? `<b>${Number(student().pendingAlerts)}</b>` : ''}</a>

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
<footer class="foot">CS104 · منصة الكورس</footer>
${nav && student() ? chatWidget(student()) : ''}`;
}

function chatWidget(s) {
  const unread = Number(s.unreadChat || 0);
  return `<div class="chat-fab-wrap">
  <button class="chat-fab" type="button" id="chat-fab" aria-label="كودي — روبوت المنصة">
    <img class="chat-fab-img" src="${window.CS104_FACE || './assets/characters/lesson.png'}" alt="" aria-hidden="true">
    <b id="chat-badge" ${unread ? '' : 'hidden'}>${unread}</b>
  </button>
  <section class="chat-pop" id="chat-pop" hidden aria-label="كودي — روبوت المنصة">
    <header class="chat-pop-head"><span class="chat-pop-title"><b>كودي</b><small>روبوت المنصة</small></span><button class="chat-x" type="button" id="chat-close" aria-label="إغلاق">×</button></header>
    <div class="chat-pop-body" id="chat-pop-body"><p class="hint">بيتحمّل…</p></div>
    <form id="chat-pop-form" class="chat-pop-form">
      <textarea name="body" rows="2" maxlength="1000" required placeholder="اكتب رسالتك..."></textarea>
      <button class="btn primary" type="submit">ابعت</button>
    </form>
    <p class="hint" id="chat-pop-status" role="status"></p>
  </section>
</div>`;
}

function chatBubbles(list) {
  if (!list.length) return '<p class="hint">اكتب رسالتك وأول ما يوصلك رد هتلاقيه هنا.</p>';
  return list.map((m) => `<div class="chat-msg ${m.from === 'admin' ? 'from-admin' : 'from-student'}">
    <p>${esc(m.body).replace(/\n/g, '<br>')}</p>
    <span>${new Date(m.createdAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</span>
  </div>`).join('');
}

async function openChatPop(s) {
  const pop = document.getElementById('chat-pop');
  const body = document.getElementById('chat-pop-body');
  if (!pop || !body) return;
  pop.hidden = false;
  try {
    const { messages } = await CS104DB.chat();
    body.innerHTML = chatBubbles(messages);
    body.scrollTop = body.scrollHeight;
    s.unreadChat = 0;
    const badge = document.getElementById('chat-badge');
    if (badge) badge.hidden = true;
  } catch {
    body.innerHTML = '<p class="hint">تعذّر تحميل المحادثة. جرّب تاني.</p>';
  }
}

document.addEventListener('click', (event) => {
  if (event.target.closest('#chat-fab')) {
    const s = student();
    if (!s) return;
    const pop = document.getElementById('chat-pop');
    if (!pop) return;
    if (pop.hidden) openChatPop(s);
    else pop.hidden = true;
  } else if (event.target.closest('#chat-close')) {
    const pop = document.getElementById('chat-pop');
    if (pop) pop.hidden = true;
  }
});

document.addEventListener('submit', async (event) => {
  if (event.target.id !== 'chat-pop-form') return;
  event.preventDefault();
  const form = event.target;
  const s = student();
  if (!s) return;
  const button = form.querySelector('button[type="submit"]');
  const status = document.getElementById('chat-pop-status');
  button.disabled = true;
  try {
    await CS104DB.sendChat(String(new FormData(form).get('body') || ''));
    form.reset();
    await openChatPop(s);
    if (status) status.textContent = 'اتبعتت ✓';
  } catch (error) {
    if (status) status.textContent = error.message;
  } finally { button.disabled = false; }
});

function authShell(inner) {
  return `<div class="auth">
  <div class="auth-inner">
    <div class="auth-hero"><img src="./assets/logo/cs104-brand.png?v=2" alt=""></div>
    <div class="auth-brand">
      <div><b>CS104</b><span class="sub">كورس لغات البرمجة</span></div>
    </div>
    ${inner}
  </div>
</div>`;
}

// ---------- auth views ----------
function authHomeView(error) {
  const notice = accountDeleted ? '<p class="hint" role="status">حسابك اتحذف بنجاح.</p>' : '';
  accountDeleted = false;
  return authShell(`<section class="auth-card auth-card-wide">
    <div class="auth-head">
      <h1>أهلاً بيك 👋</h1>
      <p>خمس فيديوهات ومذكرات معاهم، وتقدّمك محفوظ في حسابك من أي جهاز.</p>
    </div>
    ${error ? `<div class="alert">${esc(error)}</div>` : ''}
    <div class="auth-squares">
      <a class="big-square tone-sky" href="#/login">
        <span class="bs-art">${char('login', 'char-sq')}</span>
        <span class="bs-title">تسجيل الدخول</span>
        <span class="bs-sub">معاك كود حسابك؟ ادخل بيه وكمّل من حيث ما وقفت.</span>
      </a>
      <a class="big-square tone-lav" href="#/join">
        <span class="bs-art">${char('register', 'char-sq')}</span>
        <span class="bs-title">إنشاء حساب جديد</span>
        <span class="bs-sub">أول مرة هنا؟ اكتب اسمك والمنصة هتديك كود تحتفظ بيه.</span>
      </a>
    </div>
    <a class="btn ghost wide recover-btn" href="#/recover">نسيت الكود؟ استعيد حسابك بالاسم</a>
    ${notice}
  </section>`);
}

let joinState = {};

// Keep the account hint short: the first two groups of the code and dots.
function shortMask(masked) {
  const parts = String(masked || '').split('-');
  return parts.length >= 2 ? parts[0] + '-' + parts[1] + '-•••' : 'CS104-•••';
}

function joinView() {
  const st = joinState;
  const matching = st.phase === 'match' || st.phase === 'proof';
  const head = matching
    ? `<h1>انت عندك حساب بالفعل</h1>
      <p>في حساب على المنصة بالاسم ده. لو ده حسابك ادخل عليه على طول بدل ما تعمل حساب جديد.</p>`
    : `<h1>حساب جديد</h1>
      <p>اكتب اسمك زي ما بتحب يظهر، والمنصة هتطلعلك كود تدخل بيه بعد كده.</p>`;
  const list = st.phase === 'match' ? `<div class="rec-results">
    ${st.matches.map((m, index) => `<label class="rec-row pick-row">
      <input type="radio" name="pick" value="${esc(m.id)}" ${index === 0 ? 'checked' : ''}>
      <span class="rec-info">
        <b>${esc(m.name)}</b>
        <span class="rec-meta"><bdi dir="ltr">${esc(shortMask(m.maskedCode))}</bdi> · سجّل ${new Date(m.joined).toLocaleDateString('ar-EG', { dateStyle: 'medium', timeZone: 'Africa/Cairo' })}</span>
      </span>
    </label>`).join('')}
  </div>` : '';
  const chosen = st.phase === 'proof'
    ? (st.matches.find((m) => m.id === st.chosen) || st.matches[0])
    : null;
  const body = st.phase === 'match' ? `<div class="stack">
      ${list}
      <button class="btn primary wide" type="button" id="claim-yes">أيوه ده حسابي</button>
      <button class="btn ghost wide" type="button" id="claim-no">لا، ده مش حسابي — كمّل تسجيل جديد</button>
    </div>`
    : st.phase === 'proof' ? `<div class="stack">
      <div class="rec-row"><span class="rec-info"><b>${esc(chosen.name)}</b><span class="rec-meta"><bdi dir="ltr">${esc(shortMask(chosen.maskedCode))}</bdi></span></span></div>
      <form id="join-proof" class="stack">
        <label class="field"><span>آخر ٤ حروف من كودك</span><input name="proof" required maxlength="40" dir="ltr" placeholder="••••" autocomplete="off" spellcheck="false"></label>
        <p class="hint">عشان نتأكد إنه حسابك: اكتب آخر ٤ حروف أو أرقام من الكود اللي بدأ بـ CS104. لو مش معاك الكود، <a href="#/recover">استعيد حسابك بالاسم</a>.</p>
        <button class="btn primary wide" type="submit">دخول لحسابي</button>
        <button class="btn ghost wide" type="button" id="claim-back">رجوع</button>
      </form>
    </div>`
    : `<form id="join-form" class="stack">
        <label class="field"><span>اسمك</span><input name="name" required maxlength="60" autocomplete="name" placeholder="اكتب اسمك"></label>
        <p class="hint">المنصة هتديك كود تحتفظ بيه وتدخل بيه من أي جهاز.</p>
        <button class="btn primary wide" type="submit">اعمل حسابي واستلم الكود</button>
      </form>`;
  return authShell(`<section class="auth-card">
    <a class="back" href="#/">→ رجوع</a>
    <div class="auth-head">${head}</div>
    <div class="auth-body">
      ${body}
      <p class="hint" id="auth-status" role="status"></p>
    </div>
  </section>`);
}

function loginView(error) {
  return authShell(`<section class="auth-card">
    <a class="back" href="#/">→ رجوع</a>
    <div class="auth-head">
      <h1>تسجيل الدخول</h1>
      <p>اكتب كود حسابك اللي بدأ بـ CS104.</p>
    </div>
    <div class="auth-body">
      ${error ? `<div class="alert">${esc(error)}</div>` : ''}
      <form id="login-form" class="stack">
        <label class="field"><span>الكود</span><input name="code" required maxlength="40" placeholder="CS104-…" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false"></label>
        <p class="hint">الكود بيبدأ بـ CS104، احتفظ بيه في مكان آمن.</p>
        <button class="btn primary wide" type="submit">دخول</button>
      </form>
      <a class="btn ghost wide recover-btn" href="#/recover">نسيت الكود؟ استعيده بالاسم</a>
      <p class="hint" id="auth-status" role="status"></p>
    </div>
  </section>`);
}

function recoverView(state = {}) {
  const results = state.matches ? `<div class="rec-results">
    <h3>الحسابات اللي اسمها فيه «${esc(state.query)}»</h3>
    ${state.matches.length ? state.matches.map((m) => `<div class="rec-row">
      <div class="rec-info">
        <b>${esc(m.name)}</b>
        <span class="rec-meta">${esc(m.maskedCode)} · سجّل ${new Date(m.joined).toLocaleDateString('ar-EG', { dateStyle: 'medium', timeZone: 'Africa/Cairo' })} · تقدّمه ${pct(m.percent)}%</span>
      </div>
      <button class="btn ghost" type="button" data-recover="${esc(m.id)}" ${m.sameBrowser ? 'data-instant="1"' : ''}>
        ${m.sameBrowser ? 'ده حسابي — وريني الكود' : 'ده حسابي — اطلب الكود'}
      </button>
    </div>`).join('') : '<p class="hint">مفيش حساب بالاسم ده. جرّب كتابة الاسم بشكل تاني أو اعمل حساب جديد.</p>'}
  </div>` : '';
  const pending = state.pending ? `<div class="rec-pending">
    ${char('student-code', 'char-sm')}
    <div>
      <h3>الطلب اتبعت</h3>
      <p class="muted small">طلب استعادة حساب «${esc(state.pendingName || '')}» وصل لصاحب المنصة. أول ما يوافق، الكود هيظهر هنا في الصفحة دي لوحدها — سيبها مفتوحة.</p>
      <p id="rec-status" class="hint" role="status">مستنيين الموافقة…</p>
    </div>
  </div>` : '';
  const revealed = state.code ? `<div class="code-card">
    ${char('student-code', 'char-md')}
    <h2>الكود بتاعك</h2>
    <div class="code-box" dir="ltr">${esc(state.code)}</div>
    <div class="row-btns">
      <a class="btn primary" href="#/login">دخول بالكود</a>
      <button class="btn ghost" type="button" id="copy-code">انسخ الكود</button>
    </div>
    <p class="copy-note" id="copy-note" role="status"></p>
  </div>` : '';
  return authShell(`<section class="auth-card">
    <a class="back" href="#/">→ رجوع</a>
    <div class="auth-head">
      <h1>استعادة الحساب</h1>
      <p>اكتب اسمك، وهنطلعلك الحسابات اللي بالاسم ده. لو الاسم متكرر اختار حسابك من التاريخ أو التقدّم.</p>
    </div>
    <div class="auth-body">
      ${state.error ? `<div class="alert">${esc(state.error)}</div>` : ''}
      ${revealed || pending || `<form id="recover-form" class="stack">
        <label class="field"><span>اسمك</span><input name="name" required maxlength="60" autocomplete="name" placeholder="اكتب اسمك زي ما سجلت بيه"></label>
        <button class="btn primary wide" type="submit">دوّر على حسابي</button>
      </form>`}
      ${pending ? '' : results}
      <p class="hint">الحسابات محمية: الكود مش بيظهر غير على المتصفح اللي عمل بيه الحساب، أو بعد موافقة صاحب المنصة.</p>
      <p class="hint" id="auth-status" role="status"></p>
    </div>
  </section>`);
}

function codeView(s) {
  return page(`<section class="code-card">
  ${char('student-code', 'char-md')}
  <h2>أهلاً ${esc(s.name)}</h2>
  <p class="muted">ده كودك. احفظه كويس، هو اللي هتدخل بيه بعد كده.</p>
  <div class="code-box" dir="ltr">${esc(s.code)}</div>
  <div class="row-btns">
    <a class="btn primary" href="#/suggest">يلا نبدأ</a>
    <button class="btn ghost" type="button" id="copy-code">انسخ الكود</button>
  </div>
  <p class="copy-note" id="copy-note" role="status"></p>
</section>`, { nav: false });
}

function suggestView(s, error) {
  return page(`<section class="suggest-card">
  <div class="suggest-head">
    ${char('quiz', 'char-md')}
    <div>
      <h2>قبل ما تبدأ، رأيك يهمنا</h2>
      <p class="muted">سؤالين سريعين وبعدها تدخل الكورس على طول. اقتراحك هو اللي هيبني الحاجات الجاية.</p>
    </div>
  </div>
  ${error ? `<div class="alert">${esc(error)}</div>` : ''}
  <form id="suggest-form" class="stack">
    <label class="field"><span>إيه الإضافات اللي نفسك تكون في المنصة؟</span>
      <textarea name="additions" rows="3" required maxlength="800" placeholder="اكتب اقتراحك هنا..."></textarea></label>
    <label class="field"><span>أي مادة نفسك يكون عندك فيها منصة زي دي؟</span>
      <textarea name="subject" rows="2" required maxlength="200" placeholder="اكتب اسم المادة أو المجال اللي نفسك فيه..."></textarea></label>
    <button class="btn primary wide" type="submit">ابعت الاقتراح وادخل الكورس</button>
  </form>
  <p class="hint">الاقتراحات بتوصل لصاحب المنصة ومحدش من الطلبة بيشوفها.</p>
</section>`, { active: '' });
}

function thanksView(s) {
  return page(`<section class="thanks-card">
  <div class="thanks-art">${char('course-complete', 'char-lg')}</div>
  <h2>شكرًا يا ${esc(s.name)} 🌟</h2>
  <p>اقتراحك وصل. إنت كده ساعدتنا نخلي المنصة أحسن ليك ولأصحابك.</p>
  <div class="thanks-hearts" aria-hidden="true"><span>💙</span><span>✨</span><span>💜</span></div>
  <a class="btn primary" href="#/course">ادخل الكورس</a>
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

function unreadBanner(s) {
  const n = Number(s.unreadMessages || 0);
  if (!n) return '';
  return `<a class="msg-banner" href="#/messages">${char('lesson-complete', 'char-xs')}
    <span>عندك ${n === 1 ? 'رسالة جديدة' : n + ' رسائل جديدة'} من صاحب المنصة</span><b>افتحها ←</b></a>`;
}

function reminderView(s) {
  return `<main class="reminder-screen" aria-labelledby="reminder-title"><section class="reminder-card">
    <p class="reminder-course">CS104</p><h1 id="reminder-title" tabindex="-1">تقدّمك صفر</h1>
    <p>لازم تبدأ دراسة.</p>${s.startReminder.stage === 2 ? '<p class="reminder-followup">ده التذكير التاني ببدء المذاكرة.</p>' : ''}
    <button type="button" class="btn primary" id="acknowledge-start">ابدأ مذاكرة</button>
    <p id="sync-status" role="status" hidden></p>
  </section></main>`;
}

function courseView(s) {
  const { percent } = overallOf(s);
  return page(`${brandBanner()}${studentBox(s)}${unreadBanner(s)}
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

function messagesView(s, list) {
  const kindName = { congrats: 'تهنئة 🎉', motivate: 'تحفيز 💪', warn: 'إنذار ⚠️' };
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head"><h2>رسايلي</h2><span class="pill">${list.length}</span></div>
${list.length ? `<div class="msg-list">${list.map((m) => `<article class="msg-card ${m.readAt ? '' : 'unread'} kind-${esc(m.kind)}">
  <div class="msg-top"><span class="msg-kind">${kindName[m.kind] || 'رسالة'}</span><span class="msg-date">${new Date(m.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</span></div>
  <h3>${esc(m.title)}</h3>
  <p>${esc(m.body).replace(/\n/g, '<br>')}</p>
</article>`).join('')}</div>` : `<section class="empty-card tone-mint">${char('empty-state', 'char-md')}<h2>مفيش رسائل لسه</h2><p class="muted">أول ما يوصلك تحفيز أو تهنئة هتلاقيه هنا.</p></section>`}`, { active: 'messages' });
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

function alertPageView(alert) {
  return `<main class="alert-screen"><section class="alert-card">
    ${char('lesson-complete', 'char-md')}
    <h1>${esc(alert.title)}</h1>
    <p class="alert-body">${esc(alert.body).replace(/\n/g, '<br>')}</p>
    <button class="alert-big-btn" type="button" id="alert-press" data-id="${esc(alert.id)}">${esc(alert.buttonLabel)}</button>
    <p class="hint">دوس على الزرار عشان تدخل المنصة.</p>
  </section></main>`;
}


function levelView(m) {
  return `<main class="alert-screen level-screen"><section class="alert-card level-card">
    ${char('lesson-complete', 'char-md')}
    <h1>${esc(m.title)}</h1>
    <p class="alert-body">${esc(m.body).replace(/\n/g, '<br>')}</p>
    <button class="alert-big-btn" type="button" id="level-press" data-id="${esc(m.id)}">${esc(m.buttonLabel)}</button>
  </section></main>`;
}

function bindLevelPress(s, m) {
  const button = document.getElementById('level-press');
  if (!button) return;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const result = await CS104DB.levelPress(m.id);
      s.pendingLevel = result.next || null;
      if (result.next) { route(); } else { location.hash = '#/course'; route(); }
    } catch {
      button.disabled = false;
    }
  });
}

function alertsListView(list) {
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head"><h2>التنبيهات</h2><span class="pill">${list.length}</span></div>
${list.length ? `<div class="msg-list">${list.map((a) => {
    const gate = (a.mode || 'gate') === 'gate';
    const head = `<div class="msg-top"><span class="msg-kind">${a.pressedAt ? 'مقروء' : 'جديد'}</span><span class="msg-date">${new Date(a.createdAt).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</span></div>
  <h3>${esc(a.title)}</h3>
  <p>${esc(a.body).replace(/\n/g, '<br>')}</p>`;
    return gate
      ? `<a class="msg-card ${a.pressedAt ? '' : 'unread'}" href="#/alert/${esc(a.id)}">${head}<span class="alert-open">افتح التنبيه ←</span></a>`
      : `<div class="msg-card ${a.pressedAt ? '' : 'unread'}">${head}
  <div class="row-btns">${a.pressedAt ? '<span class="read-flag on">مقروء ✓</span>' : `<button class="mini-btn" type="button" data-alert-read="${esc(a.id)}">${esc(a.buttonLabel)}</button>`}</div></div>`;
  }).join('')}</div>` : `<section class="empty-card tone-mint">${char('empty-state', 'char-md')}<h2>مفيش تنبيهات</h2><p class="muted">أول ما يوصلك تنبيه هتلاقيه هنا.</p></section>`}`, { active: 'alerts' });
}

function chatView(s, list) {
  const bubble = (m) => `<div class="chat-msg ${m.from === 'admin' ? 'from-admin' : 'from-student'}">
    <p>${esc(m.body).replace(/\n/g, '<br>')}</p>
    <span>${new Date(m.createdAt).toLocaleString('ar-EG', { dateStyle: 'short', timeStyle: 'short', timeZone: 'Africa/Cairo' })}</span>
  </div>`;
  return page(`<a class="back" href="#/course">→ رجوع</a>
<div class="sec-head"><h2>كودي <small class="muted">روبوت المنصة</small></h2>${char('lesson', 'char-xs')}</div>
<div class="chat-box" id="chat-box">
  ${list.length ? list.map(bubble).join('') : `<p class="hint">اكتب رسالتك وأول ما يوصلك رد هتلاقيه هنا.</p>`}
</div>
<form id="chat-form" class="chat-form">
  <textarea name="body" rows="2" maxlength="1000" required placeholder="اكتب رسالتك..."></textarea>
  <button class="btn primary" type="submit">ابعت</button>
</form>
<p class="hint" id="chat-status" role="status"></p>`, { active: 'chat' });
}

function notFound() {
  return page(`<section class="empty-card tone-pink">${char('not-found', 'char-md')}<h2>الصفحة مش موجودة</h2><p class="muted">ارجع للكورس.</p><a class="btn primary" href="#/course">الكورس</a></section>`);
}

// ---------- player ----------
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

  const src = `https://www.youtube-nocookie.com/embed/${part.yt}?enablejsapi=1&rel=0&playsinline=1&origin=${encodeURIComponent(location.origin)}`;
  holder.innerHTML = `<iframe class="yt-lesson" src="${src}" title="${esc(part.title)}"
    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
    referrerpolicy="strict-origin-when-cross-origin" allowfullscreen></iframe>`;
  const frame = holder.querySelector('iframe');
  if (!frame) return;

  let last = -1;
  let duration = 0;
  let position = 0;
  let seeking = false;
  let heard = false;

  const send = (payload) => {
    if (!frame.contentWindow) return;
    frame.contentWindow.postMessage(JSON.stringify({ ...payload, id: 1, channel: 'widget' }), '*');
  };
  const listen = () => send({ event: 'listening' });
  const ping = setInterval(listen, 1500);

  const flush = () => {
    if (duration && position > 0 && position !== last) {
      last = position;
      persist(position, duration, position / duration >= 0.9);
    }
  };

  const onMessage = (event) => {
    if (!/^https:\/\/(www\.)?youtube(-nocookie)?\.com$/.test(event.origin)) return;
    if (!frame.contentWindow || event.source !== frame.contentWindow) return;
    let data = event.data;
    if (typeof data === 'string') { try { data = JSON.parse(data); } catch { return; } }
    if (!data || data.id !== 1) return;
    if (data.event === 'onReady' || data.event === 'initialDelivery') {
      heard = true;
      clearInterval(ping);
    }
    const info = data.info;
    if (!info) return;
    if (typeof info.duration === 'number' && info.duration > 0) duration = info.duration;
    if (typeof info.currentTime === 'number') position = info.currentTime;
    paint(position, duration);
    if (!seeking && start > 2 && duration && start < duration - 5) {
      seeking = true;
      send({ event: 'command', func: 'seekTo', args: [start, true] });
      if (stateEl) stateEl.textContent = `هيكمّل من ${fmtDur(start)}`;
    }
    if (Math.abs(position - last) >= 10) {
      last = position;
      persist(position, duration, position / duration >= 0.9);
    }
    if (info.playerState === 0 && duration) {
      paint(duration, duration);
      persist(duration, duration, true);
    }
  };

  window.addEventListener('message', onMessage);
  window.addEventListener('pagehide', flush);
  frame.addEventListener('load', listen);
  listen();

  disposePlayer = () => {
    clearInterval(ping);
    flush();
    window.removeEventListener('message', onMessage);
    window.removeEventListener('pagehide', flush);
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
let recoverState = {};
let recoverPoll = null;

function stopRecoverPoll() {
  if (recoverPoll) { clearInterval(recoverPoll); recoverPoll = null; }
}

function route() {
  disposePlayer?.();
  const hash = location.hash.replace(/^#\/?/, '');
  const [head, arg] = hash.split('/');
  const app = document.getElementById('app');
  const s = student();

  if (!s) {
    stopRecoverPoll();
    if (!head || head === '') { app.innerHTML = authHomeView(); bindTheme(); return; }
    if (head === 'join') { joinState = {}; app.innerHTML = joinView(); bindAuthForms(); return; }
    if (head === 'login') { app.innerHTML = loginView(); bindAuthForms(); return; }
    if (head === 'recover') { app.innerHTML = recoverView(recoverState); bindRecover(); bindTheme(); return; }
    location.hash = '#/';
    return;
  }

  if (s.startReminder && head !== 'messages') {
    app.innerHTML = reminderView(s);
    document.getElementById('reminder-title').focus();
    return;
  }
  if (!s.suggestionsDone && head !== 'suggest' && head !== 'thanks' && head !== 'code') {
    location.hash = '#/suggest';
    return;
  }
  if (s.pendingAlert && head !== 'alert' && head !== 'alerts') {
    location.hash = '#/alert/' + s.pendingAlert.id;
    return;
  }
  if (s.pendingLevel && head !== 'level' && head !== 'suggest' && head !== 'thanks' && head !== 'code') {
    location.hash = '#/level';
    return;
  }
  if (head === 'code') { app.innerHTML = codeView(s); bindTheme(); bindCopy(s); return; }
  if (head === 'suggest') { app.innerHTML = suggestView(s); bindSuggest(); bindTheme(); return; }
  if (head === 'thanks') { app.innerHTML = thanksView(s); bindTheme(); return; }
  if (!head || head === '') { location.hash = '#/course'; return; }
  if (head === 'course') { app.innerHTML = courseView(s); bindTheme(); return; }
  if (head === 'youtube') { app.innerHTML = youtubeView(); bindTheme(); return; }
  if (head === 'ai' && !arg) { app.innerHTML = aiView(s); bindTheme(); bindNotes(); return; }
  if (head === 'ai') {
    app.innerHTML = partView(s, arg);
    bindTheme();
    const part = PARTS.find((p) => p.id === Number(arg));
    if (part) { mountPlayer(s, part); bindNotePage(part); }
    return;
  }
  if (head === 'stats') { app.innerHTML = statsView(s); bindTheme(); bindDeleteAccount(s); return; }
  if (head === 'messages') { app.innerHTML = messagesView(s, []); bindTheme(); loadMessages(s); return; }
  if (head === 'alert') {
    const alert = s.pendingAlert && s.pendingAlert.id === arg ? s.pendingAlert : null;
    if (alert) {
      app.innerHTML = alertPageView(alert);
      CS104DB.alertSeen(alert.id).catch(() => {});
      bindAlertPress(s, alert);
      return;
    }
    location.hash = '#/alerts';
    return;
  }
  if (head === 'level') {
    if (!s.pendingLevel) { location.hash = '#/course'; return; }
    app.innerHTML = levelView(s.pendingLevel);
    bindTheme();
    bindLevelPress(s, s.pendingLevel);
    return;
  }
  if (head === 'alerts') { app.innerHTML = alertsListView([]); bindTheme(); loadAlerts(s); return; }
  if (head === 'chat') { app.innerHTML = chatView(s, []); bindTheme(); loadChat(s); return; }
  app.innerHTML = notFound(); bindTheme();
}

async function loadMessages(s) {
  try {
    const { messages } = await CS104DB.messages();
    if (student() !== s) return;
    const app = document.getElementById('app');
    app.innerHTML = messagesView(s, messages);
    bindTheme();
    const unread = messages.filter((m) => !m.readAt);
    if (unread.length) {
      await Promise.all(unread.map((m) => CS104DB.readMessage(m.id).catch(() => {})));
      s.unreadMessages = 0;
    }
  } catch {
    const app = document.getElementById('app');
    app.innerHTML = `<section class="empty-card tone-pink">${char('error', 'char-md')}<h2>تعذّر تحميل الرسائل</h2><p class="muted">جرّب تحديث الصفحة.</p></section>`;
    bindTheme();
  }
}

async function loadAlerts(s) {
  try {
    const { alerts } = await CS104DB.alerts();
    if (student() !== s) return;
    document.getElementById('app').innerHTML = alertsListView(alerts);
    bindTheme();
    document.querySelectorAll('[data-alert-read]').forEach((button) => {
      button.onclick = async () => {
        button.disabled = true;
        try {
          await CS104DB.alertPress(button.dataset.alertRead);
          const current = student();
          if (current) current.pendingAlerts = Math.max(0, Number(current.pendingAlerts || 0) - 1);
          await loadAlerts(s);
          const bell = document.querySelector('.icon-btn.bell');
          if (bell) bell.innerHTML = '🔔' + (Number(student()?.pendingAlerts || 0) ? `<b>${Number(student().pendingAlerts)}</b>` : '');
        } catch { button.disabled = false; }
      };
    });
  } catch { /* keep the empty view */ }
}

async function loadChat(s) {
  try {
    const { messages } = await CS104DB.chat();
    if (student() !== s) return;
    document.getElementById('app').innerHTML = chatView(s, messages);
    bindTheme();
    bindChatForm(s);
    const box = document.getElementById('chat-box');
    if (box) box.scrollTop = box.scrollHeight;
    if (s.unreadChat) { s.unreadChat = 0; }
  } catch { /* keep */ }
}

function bindChatForm(s) {
  const form = document.getElementById('chat-form');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('chat-status');
    button.disabled = true;
    try {
      await CS104DB.sendChat(String(data.get('body') || ''));
      const { messages } = await CS104DB.chat();
      if (student() !== s) return;
      document.getElementById('app').innerHTML = chatView(s, messages);
      bindTheme();
      bindChatForm(s);
      const box = document.getElementById('chat-box');
      if (box) box.scrollTop = box.scrollHeight;
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });
}

function bindAlertPress(s, alert) {
  const button = document.getElementById('alert-press');
  if (!button) return;
  button.addEventListener('click', async () => {
    button.disabled = true;
    try {
      const result = await CS104DB.alertPress(alert.id);
      s.pendingAlert = result.next || null;
      s.pendingAlerts = Math.max(0, Number(s.pendingAlerts || 0) - 1);
      location.hash = result.next ? '#/alert/' + result.next.id : '#/course';
      route();
    } catch (error) {
      button.disabled = false;
    }
  });
}

function sync(action) {
  return Promise.resolve().then(action).catch((error) => {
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
  if (!toggle || !panel) return;

  const confirmLabel = confirm.textContent;
  toggle.onclick = () => {
    status.hidden = true;
    panel.showModal();
  };
  panel.oncancel = (event) => { if (confirm.disabled) event.preventDefault(); };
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
      location.hash = '#/';
      route();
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

document.addEventListener('click', async (event) => {
  const control = event.target.closest('#acknowledge-start');
  const s = student();
  if (!control || !s?.startReminder) return;
  control.disabled = true;
  try {
    const { reminder } = await CS104DB.acknowledgeReminder(s, s.startReminder.stage);
    if (student() !== s) return;
    s.startReminder = reminder;
    if (reminder) route();
    else location.hash = '#/ai/1';
  } catch (error) {
    const status = document.getElementById('sync-status');
    if (status) { status.hidden = false; status.textContent = error.message; }
  } finally { control.disabled = false; }
});

function checkOpenReminder() {
  const s = student();
  if (!s || document.visibilityState !== 'visible') return;
  CS104DB.reminder().then(({ reminder }) => {
    if (student() !== s || s.startReminder?.stage === reminder?.stage) return;
    s.startReminder = reminder;
    route();
  }).catch(() => {});
}
document.addEventListener('visibilitychange', checkOpenReminder);
setInterval(checkOpenReminder, 60000);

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

function rerenderJoin() {
  document.getElementById('app').innerHTML = joinView();
  bindAuthForms();
}

function bindAuthForms() {
  bindTheme();
  const status = document.getElementById('auth-status');
  const join = document.getElementById('join-form');
  const login = document.getElementById('login-form');
  const claimYes = document.getElementById('claim-yes');
  const claimNo = document.getElementById('claim-no');
  const claimBack = document.getElementById('claim-back');
  const proof = document.getElementById('join-proof');

  if (join) join.addEventListener('submit', async (event) => {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get('name') || '').trim();
    status.textContent = '';
    const button = join.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      if (name.length < 2) throw new Error('اكتب اسمك الأول.');
      const result = await CS104DB.register(name);
      if (result && result.match) {
        joinState = {
          phase: 'match',
          name,
          matchId: result.matchId,
          matches: result.matches || [],
          chosen: (result.matches && result.matches[0] && result.matches[0].id) || '',
        };
        rerenderJoin();
        return;
      }
      joinState = {};
      currentStudent = result;
      location.hash = '#/code';
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'تعذّر الاتصال. جرّب تاني.' : error.message;
    } finally { button.disabled = false; }
  });

  if (claimYes) claimYes.addEventListener('click', () => {
    const picked = document.querySelector('input[name="pick"]:checked');
    joinState = { ...joinState, phase: 'proof', chosen: picked ? picked.value : joinState.chosen };
    rerenderJoin();
  });

  if (claimBack) claimBack.addEventListener('click', () => {
    joinState = { ...joinState, phase: 'match' };
    rerenderJoin();
  });

  if (claimNo) claimNo.addEventListener('click', async () => {
    status.textContent = '';
    claimNo.disabled = true;
    try {
      const result = await CS104DB.register(joinState.name, true);
      joinState = {};
      currentStudent = result;
      location.hash = '#/code';
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'تعذّر الاتصال. جرّب تاني.' : error.message;
      claimNo.disabled = false;
    }
  });

  if (proof) proof.addEventListener('submit', async (event) => {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get('proof') || '').trim();
    status.textContent = '';
    const button = proof.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      const result = await CS104DB.claimAccount(joinState.chosen, value, joinState.matchId);
      joinState = {};
      currentStudent = result;
      location.hash = '#/course';
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'تعذّر الاتصال. جرّب تاني.' : error.message;
    } finally { button.disabled = false; }
  });

  if (login) login.addEventListener('submit', async (event) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get('code') || '');
    status.textContent = '';
    const button = login.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      currentStudent = await CS104DB.login(code);
      location.hash = '#/course';
    } catch (error) {
      status.textContent = error instanceof TypeError ? 'تعذّر الاتصال. جرّب تاني.' : error.message;
    } finally { button.disabled = false; }
  });
}

function bindSuggest() {
  const form = document.getElementById('suggest-form');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    const s = student();
    try {
      await CS104DB.suggestions(String(data.get('additions') || ''), String(data.get('subject') || ''));
      if (student() !== s) return;
      s.suggestionsDone = true;
      location.hash = '#/thanks';
    } catch (error) {
      button.disabled = false;
      const app = document.getElementById('app');
      app.innerHTML = suggestView(s, error.message);
      bindSuggest();
      bindTheme();
    }
  });
}

function bindRecover() {
  const form = document.getElementById('recover-form');
  const status = document.getElementById('auth-status');
  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const name = String(new FormData(event.currentTarget).get('name') || '').trim();
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      try {
        const { matches } = await CS104DB.recoverSearch(name);
        recoverState = { matches, query: name };
        document.getElementById('app').innerHTML = recoverView(recoverState);
        bindRecover();
        bindTheme();
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    });
  }
  document.querySelectorAll('[data-recover]').forEach((button) => {
    button.addEventListener('click', async () => {
      const id = button.getAttribute('data-recover');
      const match = (recoverState.matches || []).find((m) => m.id === id);
      button.disabled = true;
      try {
        const result = await CS104DB.recoverRequest(id);
        if (result.status === 'instant') {
          recoverState = { code: result.code };
          document.getElementById('app').innerHTML = recoverView(recoverState);
          bindRecover();
          bindTheme();
          return;
        }
        recoverState = { pending: true, requestId: result.requestId, pendingName: match?.name || '' };
        document.getElementById('app').innerHTML = recoverView(recoverState);
        bindRecover();
        bindTheme();
        stopRecoverPoll();
        recoverPoll = setInterval(async () => {
          try {
            const check = await CS104DB.recoverStatus(result.requestId);
            if (check.status === 'approved' && check.code) {
              stopRecoverPoll();
              recoverState = { code: check.code };
              document.getElementById('app').innerHTML = recoverView(recoverState);
              bindRecover();
              bindTheme();
            } else if (check.status === 'rejected') {
              stopRecoverPoll();
              recoverState = { error: 'صاحب المنصة رفض الطلب. كلمه لو الحساب بتاعك فعلًا.' };
              document.getElementById('app').innerHTML = recoverView(recoverState);
              bindRecover();
              bindTheme();
            }
          } catch { /* keep polling */ }
        }, 5000);
      } catch (error) {
        button.disabled = false;
        recoverState = { ...recoverState, error: error.message };
        document.getElementById('app').innerHTML = recoverView(recoverState);
        bindRecover();
        bindTheme();
      }
    });
  });
  const copy = document.getElementById('copy-code');
  if (copy) {
    copy.addEventListener('click', async () => {
      const note = document.getElementById('copy-note');
      try { await navigator.clipboard.writeText(recoverState.code); if (note) note.textContent = 'اتنسخ ✓'; }
      catch { if (note) note.textContent = 'اكتبه بإيدك: ' + recoverState.code; }
    });
  }
}

async function start() {
  window.addEventListener('hashchange', route);
  try { currentStudent = await CS104DB.me(); }
  catch {
    document.getElementById('app').innerHTML = authHomeView('تعذّر تحميل الحساب. حدّث الصفحة وجرّب تاني.');
    bindTheme();
    return;
  }
  route();
  CS104DB.recordVisit().catch(() => {});
}
start();
