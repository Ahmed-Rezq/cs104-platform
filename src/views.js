// Server-rendered HTML. Arabic RTL, mobile first.

const esc = (s) =>
  String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  }[c]));

const TZ = 'Africa/Cairo';

function fmtTime(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return new Intl.DateTimeFormat('ar-EG', {
    timeZone: TZ, day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit',
  }).format(d);
}

function fmtDur(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function fmtLong(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  const h = Math.floor(s / 3600);
  const m = Math.round((s % 3600) / 60);
  if (h) return `${h} س ${m} د`;
  return `${m} د`;
}

const pct = (n) => Math.round(Number(n) || 0);

// Codes are stored without separators; show them grouped.
function fmtCode(code) {
  const c = String(code || '');
  const m = /^CS104([A-Z0-9]{4})([A-Z0-9]{4})$/.exec(c);
  return m ? `CS104-${m[1]}-${m[2]}` : c;
}

function bar(value, cls = '') {
  const v = Math.max(0, Math.min(100, pct(value)));
  return `<div class="bar ${cls}"><span style="width:${v}%"></span></div>`;
}

function layout({ title, body, nav, wide, bare }) {
  return `<!doctype html>
<html lang="ar" dir="rtl" data-theme="light">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="#101322">
<title>${esc(title)}</title>
<script>(function(){try{var t=localStorage.getItem('cs104-theme')||(window.matchMedia&&window.matchMedia('(prefers-color-scheme: dark)').matches?'dark':'light');document.documentElement.setAttribute('data-theme',t);}catch(e){}})();</script>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Cairo:wght@400;600;700;800&family=JetBrains+Mono:wght@400;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="/assets/style.css?v=8">
</head>
<body>
<div class="codebg" aria-hidden="true"><div class="codebg-track"></div></div>
${nav || '<button class="theme-btn floating" type="button" data-theme-toggle>\u263e</button>'}
${bare ? body : `<main class="wrap ${wide ? 'wide' : ''}">\n${body}\n</main>\n<footer class="foot">CS104 — منصة الكورس</footer>`}
<script src="/assets/ui.js?v=1" defer></script>
</body>
</html>`;
}

function studentNav(student, active) {
  const item = (href, label, key) =>
    `<a class="nav-a ${active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  return `<header class="topbar">
  <div class="topbar-in">
    <a class="brand" href="/course"><span class="brand-mark">CS</span> <span>CS104</span></a>
    <div class="top-actions">
      <span class="who-name">${esc(student ? student.name : '')}</span>
      <form method="post" action="/logout"><button class="link-btn" type="submit">خروج</button></form>
      <button class="theme-btn" type="button" data-theme-toggle>\u263e</button>
    </div>
    <nav class="nav">
      ${item('/course', 'الكورس', 'course')}
      ${item('/stats', 'إحصائياتي', 'stats')}
    </nav>
  </div>
</header>`;
}

function adminNav(active) {
  const item = (href, label, key) =>
    `<a class="nav-a ${active === key ? 'on' : ''}" href="${href}">${label}</a>`;
  return `<header class="topbar admin">
  <div class="topbar-in">
    <a class="brand" href="/admin/overview"><span class="brand-mark">CS</span> <span>لوحة التحكم</span></a>
    <div class="top-actions">
      <a class="link-btn who-name" href="/course">واجهة الطالب</a>
      <form method="post" action="/admin/logout"><button class="link-btn" type="submit">خروج</button></form>
      <button class="theme-btn" type="button" data-theme-toggle>\u263e</button>
    </div>
    <nav class="nav">
      ${item('/admin/overview', 'نظرة عامة', 'overview')}
      ${item('/admin/students', 'الطلاب', 'students')}
      ${item('/admin/content', 'المحتوى', 'content')}
      ${item('/admin/settings', 'الإعدادات', 'settings')}
    </nav>
  </div>
</header>`;
}

function landing({ error }) {
  return layout({
    title: 'CS104 — دخول المنصة',
    bare: true,
    body: `
<div class="auth">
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
          <form method="post" action="/join" class="stack">
            <label class="field">
              <span>اسمك</span>
              <input name="name" required maxlength="60" autocomplete="name" placeholder="مثال: أحمد رزق">
            </label>
            <p class="muted small" style="margin:0">المنصة هتديك كود تحتفظ بيه وتدخل بيه في أي وقت.</p>
            <button class="btn primary wide" type="submit">اعمل حسابي واستلم الكود</button>
          </form>
        </div>

        <div class="panel" data-panel="code" role="tabpanel">
          <form method="post" action="/login" class="stack">
            <label class="field">
              <span>الكود</span>
              <input name="code" required maxlength="30" placeholder="CS104-XXXX-XXXX" dir="ltr" autocapitalize="characters" autocomplete="off" spellcheck="false">
            </label>
            <p class="muted small" style="margin:0">الكود بيبدأ بـ CS104. لو ضيّعته كلّم مستر أحمد.</p>
            <button class="btn wide" type="submit">دخول</button>
          </form>
        </div>
      </div>
    </section>

    <div class="auth-foot">
      <span class="mono">cs104 · منصة الكورس</span>
      <span>مستر أحمد</span>
    </div>
  </div>
</div>`,
  });
}

function codePage(student) {
  return layout({
    title: 'كودك — CS104',
    nav: studentNav(student, 'course'),
    body: `
<section class="card center">
  <h2>أهلاً ${esc(student.name)}</h2>
  <p class="muted">ده كودك. احفظه، هو اللي هتدخل بيه بعد كده.</p>
  <div class="code-box" id="code">${esc(fmtCode(student.code))}</div>
  <p class="muted small">لو نسيت الكود، كلّم مستر أحمد وهو يرجعهولك من لوحة التحكم.</p>
  <div class="row-btns">
    <a class="btn primary" href="/course">يلا نبدأ</a>
    <button class="btn ghost" type="button" data-copy="${esc(fmtCode(student.code))}">انسخ الكود</button>
  </div>
  <p class="copy-note" id="copy-note" role="status"></p>
</section>
<script>
document.querySelectorAll('[data-copy]').forEach(function (b) {
  b.addEventListener('click', function () {
    var t = b.getAttribute('data-copy');
    var note = document.getElementById('copy-note');
    try {
      navigator.clipboard.writeText(t).then(function(){ note.textContent = 'اتنسخ'; },
        function(){ note.textContent = 'مقدرتش أنسخ، اكتبه بإيدك: ' + t; });
    } catch (e) { note.textContent = 'اكتبه بإيدك: ' + t; }
  });
});
</script>`,
  });
}

function coursePage({ student, parts, rows }) {
  const byId = new Map(rows.map((r) => [r.part_id, r]));
  const done = parts.filter((p) => (byId.get(p.id) || {}).completed).length;
  const overall = parts.length ? (done / parts.length) * 100 : 0;
  return layout({
    title: 'الكورس — CS104',
    nav: studentNav(student, 'course'),
    body: `
<section class="card progress-card">
  <div class="between">
    <div>
      <h2>أهلاً ${esc(student.name)}</h2>
      <p class="muted">خلصت ${done} من ${parts.length} أجزاء</p>
    </div>
    <div class="big-pct">${pct(overall)}%</div>
  </div>
  ${bar(overall, 'lg')}
</section>

<section class="list">
  ${parts.map((p) => {
    const r = byId.get(p.id);
    const percent = r ? r.percent : 0;
    const isDone = r && r.completed;
    const hasVideo = !!(p.youtube_id || p.video_file);
    return `<article class="part-row">
      <div class="part-num">${esc(p.number)}</div>
      <div class="part-main">
        <h3>${esc(p.title)}</h3>
        <p class="muted small">${esc(p.subtitle || '')}</p>
        <div class="part-meta">
          ${bar(percent)}
          <span class="pct">${pct(percent)}%</span>
          ${isDone ? '<span class="pill ok">خلصته</span>' : ''}
          ${r && r.note_opens ? '<span class="pill">المذكرة ✓</span>' : ''}
          ${!hasVideo ? '<span class="pill warn">الفيديو لسه</span>' : ''}
        </div>
      </div>
      <div class="part-cta">
        <a class="btn small ${isDone ? 'ghost' : 'primary'}" href="/part/${p.id}">${percent > 0 ? 'كمّل' : 'ابدأ'}</a>
      </div>
    </article>`;
  }).join('')}
</section>`,
  });
}

function partPage({ student, part, prev, next, prog, noteOpens }) {
  const hasYt = !!part.youtube_id;
  const hasFile = !!part.video_file;
  const dur = prog ? prog.duration_s : 0;
  const pos = prog ? (dur > 0 ? Math.min(prog.position_s, dur) : prog.position_s) : 0;
  const percent = prog ? prog.percent : 0;
  return layout({
    title: `${part.title} — CS104`,
    nav: studentNav(student, 'course'),
    body: `
<a class="back" href="/course">→ رجوع للكورس</a>
<article class="card">
  <div class="between">
    <div>
      <p class="muted small">الجزء ${esc(part.number)}</p>
      <h2>${esc(part.title)}</h2>
    </div>
    <div class="big-pct small">${pct(percent)}%</div>
  </div>
  ${bar(percent, 'lg')}

  <div class="player" id="player">
    ${
      hasYt
        ? `<div class="ratio"><div id="yt"></div></div>`
        : hasFile
        ? `<div class="ratio"><video id="v" controls playsinline preload="metadata" src="/media/${esc(part.video_file)}"></video></div>`
        : `<div class="ratio empty"><div><p>الفيديو لسه ما اترفعش</p><p class="muted small">هيظهر هنا أول ما مستر أحمد يرفعه.</p></div></div>`
    }
  </div>

  <div class="player-foot">
    <span class="muted small" id="status">${percent > 0 ? `وقفت عند ${fmtDur(pos)} من ${fmtDur(dur)}` : ''}</span>
    ${prog && prog.completed ? '<span class="pill ok" id="done-pill">خلصت الجزء ده</span>' : '<span class="pill ok hidden" id="done-pill">خلصت الجزء ده</span>'}
  </div>

  <div class="notes">
    ${
      part.note_file
        ? `<a class="btn primary wide" href="/note/${part.id}" target="_blank" rel="noopener">افتح المذكرة (PDF)</a>`
        : `<span class="muted small">المذكرة لسه ما اترفعتش</span>`
    }
    ${noteOpens ? `<span class="muted small">فتحتها ${noteOpens} مرة</span>` : ''}
  </div>

  <div class="row-btns">
    ${prev ? `<a class="btn ghost" href="/part/${prev.id}">الجزء السابق</a>` : ''}
    ${next ? `<a class="btn ghost" href="/part/${next.id}">الجزء اللي بعده</a>` : ''}
  </div>
</article>

<div id="player-data"
  data-part-id="${esc(part.id)}"
  data-youtube-id="${esc(part.youtube_id || '')}"
  data-has-file="${hasFile ? '1' : '0'}"
  data-position="${esc(pos)}"
  data-duration="${esc(dur)}"
  data-completed="${prog && prog.completed ? '1' : '0'}"></div>
<script src="/assets/player.js?v=5"></script>`,
  });
}

function studentStats({ student, parts, rows, totals }) {
  const byId = new Map(rows.map((r) => [r.part_id, r]));
  return layout({
    title: 'إحصائياتي — CS104',
    nav: studentNav(student, 'stats'),
    body: `
<h2 class="page-h">إحصائياتي</h2>
<div class="grid three">
  <div class="kpi"><span class="kpi-n">${pct(totals.overall)}%</span><span class="kpi-l">تقدمك الكلي</span></div>
  <div class="kpi"><span class="kpi-n">${fmtLong(totals.watched)}</span><span class="kpi-l">وقت مشاهدة</span></div>
  <div class="kpi"><span class="kpi-n">${totals.done} / ${parts.length}</span><span class="kpi-l">أجزاء خلصتها</span></div>
</div>

<section class="card">
  <h3>التفاصيل جزء بجزء</h3>
  <div class="stat-list">
    ${parts.map((p) => {
      const r = byId.get(p.id) || {};
      return `<div class="stat-row">
        <div class="stat-head">
          <span>${esc(p.number)}. ${esc(p.title)}</span>
          <span class="pct">${pct(r.percent)}%</span>
        </div>
        ${bar(r.percent || 0)}
        <div class="stat-meta">
          <span>شاف ${r.watched_s ? fmtDur(r.watched_s) : '—'}</span>
          <span>وقفت عند ${r.position_s ? fmtDur(r.position_s) : '—'}</span>
          <span>المذكرة ${r.note_opens ? 'فتحتها ✓' : 'ما فتحتهاش'}</span>
          <span>${r.updated_at ? fmtTime(r.updated_at) : ''}</span>
        </div>
      </div>`;
    }).join('')}
  </div>
</section>`,
  });
}

function adminLogin({ setup, error }) {
  return layout({
    title: 'لوحة التحكم — CS104',
    body: `
<section class="card narrow center">
  <h2>${setup ? 'أول إعداد للوحة التحكم' : 'دخول لوحة التحكم'}</h2>
  ${error ? `<div class="alert">${esc(error)}</div>` : ''}
  ${
    setup
      ? `<p class="muted">حدد كود دخول خاص بيك إنت بس (٦ أرقام أو أكتر). متقولوش لحد.</p>
         <form method="post" action="/admin/setup" class="stack">
           <label class="field"><span>كود الدخول</span><input name="pin" type="password" required minlength="6" inputmode="numeric" autocomplete="new-password"></label>
           <label class="field"><span>تأكيد الكود</span><input name="pin2" type="password" required minlength="6" inputmode="numeric" autocomplete="new-password"></label>
           <button class="btn primary" type="submit">احفظ</button>
         </form>`
      : `<form method="post" action="/admin/login" class="stack">
           <label class="field"><span>كود الدخول</span><input name="pin" type="password" required inputmode="numeric" autocomplete="current-password"></label>
           <button class="btn primary" type="submit">دخول</button>
         </form>`
  }
</section>`,
  });
}

function adminOverview({ stats, perPart, recent }) {
  return layout({
    title: 'نظرة عامة — لوحة التحكم',
    nav: adminNav('overview'),
    wide: true,
    body: `
<h2 class="page-h">نظرة عامة</h2>
<div class="grid four">
  <div class="kpi"><span class="kpi-n">${stats.students}</span><span class="kpi-l">طالب مسجل</span></div>
  <div class="kpi"><span class="kpi-n">${stats.active7}</span><span class="kpi-l">نشط آخر ٧ أيام</span></div>
  <div class="kpi"><span class="kpi-n">${fmtLong(stats.watched)}</span><span class="kpi-l">وقت مشاهدة إجمالي</span></div>
  <div class="kpi"><span class="kpi-n">${stats.noteOpens}</span><span class="kpi-l">مرة فتح مذكرات</span></div>
</div>

<section class="card">
  <h3>الأجزاء</h3>
  <div class="table-wrap">
    <table>
      <thead><tr><th>الجزء</th><th>بدأوه</th><th>خلصوه</th><th>متوسط التقدم</th><th>مذكرات</th></tr></thead>
      <tbody>
      ${perPart.map((p) => `<tr>
        <td>${esc(p.number)}. ${esc(p.title)}</td>
        <td>${p.started}</td>
        <td>${p.done}</td>
        <td class="w-160">${bar(p.avg)}<span class="pct">${pct(p.avg)}%</span></td>
        <td>${p.note_opens}</td>
      </tr>`).join('')}
      </tbody>
    </table>
  </div>
</section>

<section class="card">
  <h3>آخر النشاط</h3>
  <div class="table-wrap">
    <table>
      <thead><tr><th>الوقت</th><th>الطالب</th><th>الحاجة</th><th>الجزء</th></tr></thead>
      <tbody>
      ${recent.length ? recent.map((e) => `<tr>
        <td>${fmtTime(e.at)}</td>
        <td>${esc(e.student_name || '—')}</td>
        <td>${esc(kindLabel(e.kind))}</td>
        <td>${esc(e.part_title || '—')}</td>
      </tr>`).join('') : '<tr><td colspan="4" class="muted">مفيش نشاط لسه</td></tr>'}
      </tbody>
    </table>
  </div>
</section>`,
  });
}

function kindLabel(kind) {
  return {
    join: 'عمل حساب',
    login: 'دخل',
    video_open: 'فتح فيديو',
    note_open: 'فتح مذكرة',
    complete: 'خلّص جزء',
  }[kind] || kind;
}

function adminStudents({ rows }) {
  return layout({
    title: 'الطلاب — لوحة التحكم',
    nav: adminNav('students'),
    wide: true,
    body: `
<div class="between">
  <h2 class="page-h">الطلاب (${rows.length})</h2>
  <a class="btn small ghost" href="/admin/export.csv">تنزيل CSV</a>
</div>
<section class="card">
  <div class="table-wrap">
    <table>
      <thead><tr><th>الاسم</th><th>الكود</th><th>التقدم</th><th>وقت مشاهدة</th><th>مذكرات</th><th>آخر دخول</th></tr></thead>
      <tbody>
      ${rows.length ? rows.map((s) => `<tr>
        <td><a href="/admin/student/${esc(s.id)}">${esc(s.name)}</a></td>
        <td><code dir="ltr">${esc(fmtCode(s.code))}</code></td>
        <td class="w-140">${bar(s.percent)}<span class="pct">${pct(s.percent)}%</span></td>
        <td>${fmtLong(s.watched)}</td>
        <td>${s.note_opens}</td>
        <td>${fmtTime(s.last_seen_at)}</td>
      </tr>`).join('') : '<tr><td colspan="6" class="muted">مفيش طلاب لسه</td></tr>'}
      </tbody>
    </table>
  </div>
</section>`,
  });
}

function adminStudent({ student, parts, rows, totals }) {
  const byId = new Map(rows.map((r) => [r.part_id, r]));
  return layout({
    title: `${student.name} — لوحة التحكم`,
    nav: adminNav('students'),
    wide: true,
    body: `
<a class="back" href="/admin/students">→ رجوع للطلاب</a>
<section class="card">
  <div class="between">
    <div>
      <h2>${esc(student.name)}</h2>
      <p class="muted small">الكود: <code dir="ltr">${esc(fmtCode(student.code))}</code> · عمل الحساب ${fmtTime(student.created_at)} · آخر دخول ${fmtTime(student.last_seen_at)}</p>
    </div>
    <div class="big-pct">${pct(totals.overall)}%</div>
  </div>
  <div class="grid three">
    <div class="kpi"><span class="kpi-n">${fmtLong(totals.watched)}</span><span class="kpi-l">وقت مشاهدة</span></div>
    <div class="kpi"><span class="kpi-n">${totals.done} / ${parts.length}</span><span class="kpi-l">أجزاء خلّصها</span></div>
    <div class="kpi"><span class="kpi-n">${totals.noteOpens}</span><span class="kpi-l">فتح مذكرات</span></div>
  </div>
</section>

<section class="card">
  <h3>التفاصيل</h3>
  <div class="table-wrap">
    <table>
      <thead><tr><th>الجزء</th><th>التقدم</th><th>شاف</th><th>آخر موضع</th><th>المذكرة</th><th>آخر تحديث</th></tr></thead>
      <tbody>
      ${parts.map((p) => {
        const r = byId.get(p.id) || {};
        return `<tr>
          <td>${esc(p.number)}. ${esc(p.title)}</td>
          <td class="w-140">${bar(r.percent || 0)}<span class="pct">${pct(r.percent)}%</span></td>
          <td>${r.watched_s ? fmtDur(r.watched_s) : '—'}</td>
          <td>${r.position_s ? fmtDur(r.position_s) : '—'}</td>
          <td>${r.note_opens ? `فتحها ${r.note_opens} مرة` : 'ما فتحهاش'}</td>
          <td>${r.updated_at ? fmtTime(r.updated_at) : '—'}</td>
        </tr>`;
      }).join('')}
      </tbody>
    </table>
  </div>
  <form method="post" action="/admin/student/${esc(student.id)}/delete" class="danger-zone"
        onsubmit="return confirm('متأكد إنك عايز تمسح ${esc(student.name)} وكل تقدمه؟')">
    <button class="btn danger small" type="submit">امسح الطالب</button>
  </form>
</section>`,
  });
}

function adminContent({ parts }) {
  return layout({
    title: 'المحتوى — لوحة التحكم',
    nav: adminNav('content'),
    wide: true,
    body: `
<h2 class="page-h">المحتوى</h2>
${parts.map((p) => `
<section class="card">
  <div class="between">
    <div>
      <h3>${esc(p.number)}. ${esc(p.title)}</h3>
      <p class="muted small">${esc(p.subtitle || '')}</p>
      <p class="small">
        ${p.youtube_id ? `يوتيوب: <code dir="ltr">${esc(p.youtube_id)}</code>` : ''}
        ${p.video_file ? `فيديو مرفوع: <code dir="ltr">${esc(p.video_file)}</code>` : ''}
        ${!p.youtube_id && !p.video_file ? '<span class="pill warn">مفيش فيديو</span>' : ''}
        ${p.note_file ? `· مذكرة: <code dir="ltr">${esc(p.note_name || p.note_file)}</code>` : '· <span class="pill warn">مفيش مذكرة</span>'}
        · ${p.published ? '<span class="pill ok">ظاهر</span>' : '<span class="pill">مخفي</span>'}
      </p>
    </div>
  </div>

  <details class="edit">
    <summary>تعديل بيانات الجزء</summary>
    <form method="post" action="/admin/part/${esc(p.id)}/save" class="stack">
      <div class="grid two">
        <label class="field"><span>الرقم</span><input name="number" type="number" min="1" value="${esc(p.number)}"></label>
        <label class="field"><span>العنوان</span><input name="title" required value="${esc(p.title)}"></label>
      </div>
      <label class="field"><span>وصف قصير</span><input name="subtitle" value="${esc(p.subtitle || '')}"></label>
      <label class="field"><span>معرّف فيديو يوتيوب (اختياري)</span><input name="youtube_id" dir="ltr" placeholder="dQw4w9WgXcQ" value="${esc(p.youtube_id || '')}"></label>
      <label class="check"><input type="checkbox" name="published" ${p.published ? 'checked' : ''}> <span>ظاهر للطلاب</span></label>
      <button class="btn primary small" type="submit">احفظ</button>
    </form>
  </details>

  <details class="edit">
    <summary>رفع فيديو / مذكرة</summary>
    <form method="post" action="/admin/part/${esc(p.id)}/upload" enctype="multipart/form-data" class="stack">
      <label class="field"><span>فيديو (MP4)</span><input name="video" type="file" accept="video/mp4,video/*"></label>
      <label class="field"><span>مذكرة (PDF)</span><input name="note" type="file" accept="application/pdf"></label>
      <button class="btn small" type="submit">ارفع</button>
    </form>
  </details>

  <form method="post" action="/admin/part/${esc(p.id)}/delete"
        onsubmit="return confirm('تمسح الجزء ده؟')">
    <button class="btn danger small" type="submit">امسح الجزء</button>
  </form>
</section>`).join('')}

<section class="card">
  <h3>إضافة جزء جديد</h3>
  <form method="post" action="/admin/part/new" class="stack">
    <div class="grid two">
      <label class="field"><span>الرقم</span><input name="number" type="number" min="1" value="${parts.length + 1}"></label>
      <label class="field"><span>العنوان</span><input name="title" required></label>
    </div>
    <label class="field"><span>وصف قصير</span><input name="subtitle"></label>
    <label class="field"><span>معرّف فيديو يوتيوب (اختياري)</span><input name="youtube_id" dir="ltr"></label>
    <button class="btn primary small" type="submit">ضيف</button>
  </form>
</section>`,
  });
}

function adminSettings({ error, ok, storage }) {
  return layout({
    title: 'الإعدادات — لوحة التحكم',
    nav: adminNav('settings'),
    body: `
<h2 class="page-h">الإعدادات</h2>
${error ? `<div class="alert">${esc(error)}</div>` : ''}
${ok ? `<div class="alert ok">${esc(ok)}</div>` : ''}
<section class="card narrow">
  <h3>تغيير كود الدخول</h3>
  <form method="post" action="/admin/pin" class="stack">
    <label class="field"><span>الكود الحالي</span><input name="old" type="password" required inputmode="numeric"></label>
    <label class="field"><span>الكود الجديد</span><input name="pin" type="password" required minlength="6" inputmode="numeric"></label>
    <button class="btn primary small" type="submit">غيّر</button>
  </form>
</section>
<section class="card narrow">
  <h3>التخزين</h3>
  <p class="muted small">${esc(storage)}</p>
</section>`,
  });
}

function notFound() {
  return layout({
    title: 'مش موجود — CS104',
    body: `<section class="card center"><h2>الصفحة مش موجودة</h2><a class="btn primary" href="/">ارجع للبداية</a></section>`,
  });
}

module.exports = {
  esc, fmtCode, fmtTime, fmtDur, fmtLong, pct, bar, layout,
  landing, codePage, coursePage, partPage, studentStats,
  adminLogin, adminOverview, adminStudents, adminStudent, adminContent, adminSettings,
  notFound, kindLabel, studentNav, adminNav,
};
