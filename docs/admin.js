// CS104 — owner panel. Reads through CS104DB so a hosted store can replace it later.
const PARTS = CS104DB.PARTS;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n) => Math.round(Number(n) || 0);
const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const fmtWhen = (ts) => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short' }); }
  catch { return '—'; }
};
const fmtDay = (ts) => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('ar-EG', { dateStyle: 'medium' }); }
  catch { return '—'; }
};

function partStats(st, part) {
  const pr = (st.progress || {})[part.id] || {};
  const percent = pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : (pr.completed ? 100 : 0);
  return {
    position: pr.position || 0,
    duration: pr.duration || 0,
    percent,
    completed: !!pr.completed,
    notes: pr.noteOpens || 0,
  };
}

function summary(st) {
  const rows = PARTS.map((p) => partStats(st, p));
  const completed = rows.filter((r) => r.completed).length;
  return {
    completed,
    notes: rows.reduce((n, r) => n + r.notes, 0),
    watched: rows.reduce((n, r) => n + r.position, 0),
    percent: PARTS.length ? rows.reduce((n, r) => n + r.percent, 0) / PARTS.length : 0,
    rows,
  };
}

function visitsPanel(v) {
  const days = [];
  for (let i = 13; i >= 0; i -= 1) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const key = d.toISOString().slice(0, 10);
    days.push({ key, n: (v.byDay || {})[key] || 0, label: String(d.getDate()) });
  }
  const max = Math.max(1, ...days.map((d) => d.n));
  return `<section class="panel-card">
    <div class="panel-head">
      <h2>فتحات اللينك</h2>
      <span class="hint">أرقام بس، من غير أسماء</span>
    </div>
    <div class="visit-grid">
      <div class="visit-kpi"><b>${pct(v.total)}</b><span>مرة اتفتح فيها اللينك</span></div>
      <div class="visit-kpi"><b>${pct(v.browsers)}</b><span>متصفح مختلف فتحه</span></div>
      <div class="visit-kpi"><b>${esc(v.lastAt ? fmtDay(v.lastAt) : '—')}</b><span>آخر فتح</span></div>
    </div>
    <div class="chart">
      ${days.map((d) => `<div class="col" title="${d.n} فتحة"><i style="height:${Math.round((d.n / max) * 60)}px"></i><small>${d.label}</small></div>`).join('')}
    </div>
    <p class="hint" style="margin:10px 0 0">آخر ١٤ يوم. أول فتح: ${esc(v.firstAt ? fmtWhen(v.firstAt) : '—')}</p>
  </section>`;
}

function studentsPanel(list) {
  if (!list.length) {
    return `<section class="panel-card">
      <div class="panel-head"><h2>الطلاب</h2></div>
      <p class="empty-line">مفيش طلاب مسجّلين لسه.</p>
    </section>`;
  }
  const sorted = list.slice().sort((a, b) => summary(b).percent - summary(a).percent);
  return `<section class="panel-card">
    <div class="panel-head"><h2>الطلاب (${list.length})</h2><span class="hint">اضغط على أي طالب تشوف تفاصيله</span></div>
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>الطالب</th><th>سجّل يوم</th><th>آخر نشاط</th><th>الزيارات</th>
          <th>التقدم</th><th>فيديوهات خلّصها</th><th>وقت المشاهدة</th><th>مذكرات</th>
        </tr></thead>
        <tbody>
        ${sorted.map((st) => {
          const s = summary(st);
          return `<tr class="row" data-id="${esc(st.id)}">
            <td><button class="btn ghost" type="button" data-student>${esc(st.name)}</button></td>
            <td>${esc(fmtDay(st.joined))}</td>
            <td>${esc(fmtWhen(st.lastActive))}</td><td>${pct(st.visitCount)}</td>
            <td><div class="cell-prog"><div class="bar"><span style="width:${pct(s.percent)}%"></span></div><span dir="ltr">${pct(s.percent)}%</span></div></td>
            <td dir="ltr">${s.completed} / ${PARTS.length}</td>
            <td dir="ltr">${fmtDur(s.watched)}</td>
            <td>${s.notes}</td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function detailPanel(st) {
  const s = summary(st);
  return `<section class="panel-card">
    <button class="btn ghost" type="button" id="back">→ كل الطلاب</button>
    <div class="detail-top" style="margin-top:12px">
      <h2>${esc(st.name)}</h2>
      <span class="pill" dir="ltr">${esc(st.code)}</span>
    </div>
    <div class="detail-meta">
      <span>سجّل: ${esc(fmtWhen(st.joined))}</span>
      <span>آخر نشاط: ${esc(fmtWhen(st.lastActive))}</span>
      <span>الزيارات: ${pct(st.visitCount)}</span>
      <span>آخر زيارة: ${esc(fmtWhen(st.lastVisit))}</span>
      <span>التقدم: ${pct(s.percent)}%</span>
      <span>وقت المشاهدة: ${fmtDur(s.watched)}</span>
      <span>مذكرات: ${s.notes}</span>
    </div>
    <div class="dpart-list">
      ${PARTS.map((p) => {
        const r = partStats(st, p);
        return `<div class="dpart">
          <div class="dpart-head">
            <span>${p.number}. ${esc(p.title)}</span>
            <span dir="ltr">${pct(r.percent)}%</span>
          </div>
          <div class="bar"><span style="width:${pct(r.percent)}%"></span></div>
          <div class="dpart-meta">
            <span>وقف عند ${r.position ? fmtDur(r.position) : '—'}${r.duration ? ` من ${fmtDur(r.duration)}` : ''}</span>
            <span>${r.completed ? 'خلص الفيديو ✓' : 'لسه مخلصوش'}</span>
            <span>المذكرة: ${r.notes ? `فتحها ${r.notes} مرة` : 'ما فتحهاش'}</span>
          </div>
        </div>`;
      }).join('')}
    </div>
  </section>`;
}

let page = 0;
let generation = 0;
const app = document.getElementById('admin-app');

async function render(id) {
  const active = ++generation;
  if (!CS104DB.hosted) {
    app.innerHTML = '<a class="btn ghost" href="https://cs104-platform.medvo-4145.chatgpt.site/admin.html">افتح لوحة الأدمن على المنصة الجديدة</a>';
    return;
  }
  app.innerHTML = '<p class="empty-line" role="status">بيتحمّل…</p>';
  try {
    if (id) {
      const student = await CS104DB.student(id);
      if (active !== generation) return;
      app.innerHTML = detailPanel(student);
      document.getElementById('back').onclick = () => render();
      return;
    }
    const { students, visits, hasNext } = await CS104DB.report(page);
    if (active !== generation) return;
    app.innerHTML = visitsPanel(visits) + studentsPanel(students);
    app.querySelectorAll('[data-student]').forEach(button => {
      button.onclick = () => render(button.closest('[data-id]').dataset.id);
    });
    if (page || hasNext) {
      app.insertAdjacentHTML('beforeend', `<div class="row-btns">
        <button type="button" id="previous-page" class="btn ghost" ${page === 0 ? 'disabled' : ''}>السابق</button>
        <button type="button" id="next-page" class="btn ghost" ${!hasNext ? 'disabled' : ''}>التالي</button>
      </div>`);
      document.getElementById('previous-page').onclick = () => { page -= 1; render(); };
      document.getElementById('next-page').onclick = () => { page += 1; render(); };
    }
  } catch (error) {
    if (active !== generation) return;
    app.textContent = error.status === 403 ? 'حسابك لا يملك صلاحية فتح لوحة المتابعة.' : 'تعذّر تحميل لوحة المتابعة. جرّب التحديث.';
  }
}

document.getElementById('refresh').onclick = () => render();
render();
