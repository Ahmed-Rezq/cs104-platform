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
      <div class="visit-kpi"><b>${pct((v.browsers || []).length)}</b><span>متصفح مختلف فتحه</span></div>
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
      <p class="empty-line">مفيش طلاب لسه على المتصفح ده. أول ما طالب يدخل من الجهاز ده هيظهر هنا.</p>
    </section>`;
  }
  const sorted = list.slice().sort((a, b) => summary(b).percent - summary(a).percent);
  return `<section class="panel-card">
    <div class="panel-head"><h2>الطلاب (${list.length})</h2><span class="hint">اضغط على أي طالب تشوف تفاصيله</span></div>
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>الطالب</th><th>الكود</th><th>سجّل يوم</th><th>آخر نشاط</th>
          <th>التقدم</th><th>فيديوهات خلّصها</th><th>وقت المشاهدة</th><th>مذكرات</th>
        </tr></thead>
        <tbody>
        ${sorted.map((st) => {
          const s = summary(st);
          return `<tr class="row" data-code="${esc(st.code)}">
            <td>${esc(st.name)}</td>
            <td dir="ltr">${esc(st.code)}</td>
            <td>${esc(fmtDay(st.joined))}</td>
            <td>${esc(fmtWhen(st.lastActive))}</td>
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

let current = null;

async function render() {
  const app = document.getElementById('admin-app');
  const [students, visits] = await Promise.all([CS104DB.students(), CS104DB.visits()]);

  if (current) {
    const st = students.find((x) => x.code === current);
    if (st) {
      app.innerHTML = detailPanel(st);
      document.getElementById('back').addEventListener('click', () => { current = null; render(); });
      return;
    }
    current = null;
  }

  app.innerHTML = visitsPanel(visits) + studentsPanel(students);
  app.querySelectorAll('tr.row').forEach((tr) => {
    tr.addEventListener('click', () => { current = tr.getAttribute('data-code'); render(); });
  });
}

document.getElementById('refresh').addEventListener('click', () => { current = null; render(); });
render();
