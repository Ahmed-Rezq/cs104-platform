// CS104 — standalone owner panel. Not linked from the student site.
const KEY = 'cs104-static-v1';
const TOTAL_PARTS = 5;

function read() {
  try { return JSON.parse(localStorage.getItem(KEY)) || { students: {}, current: null }; }
  catch { return { students: {}, current: null }; }
}
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n) => Math.round(Number(n) || 0);

function render() {
  const state = read();
  const list = Object.values(state.students || {}).map((st) => {
    const prog = st.progress || {};
    const parts = Object.values(prog);
    const completed = parts.filter((p) => p && p.completed).length;
    const notes = parts.reduce((n, p) => n + ((p && p.noteOpens) || 0), 0);
    const percent = TOTAL_PARTS ? (completed / TOTAL_PARTS) * 100 : 0;
    return { name: st.name || '—', code: st.code || '—', completed, notes, percent };
  }).sort((a, b) => b.percent - a.percent);

  const app = document.getElementById('admin-app');
  if (!list.length) {
    app.innerHTML = `<section class="empty-card tone-lav">
      <img class="char char-md" src="./assets/characters/empty-state.png" alt="">
      <h2>مفيش طلاب لسه</h2>
      <p class="muted">اللوحة دي بتقرأ بيانات المتصفح اللي إنت فاتحها منه. أول ما طالب يدخل من الجهاز ده هيظهر هنا.</p>
    </section>`;
    return;
  }

  app.innerHTML = `<section class="stat-card">
    <h3>الطلاب (${list.length})</h3>
    <div class="table-wrap">
      <table>
        <thead><tr><th>الطالب</th><th>الكود</th><th>التقدم</th><th>خلص</th><th>مذكرات</th></tr></thead>
        <tbody>
        ${list.map((st) => `<tr>
          <td>${esc(st.name)}</td>
          <td>${esc(st.code)}</td>
          <td><div class="prog"><div class="bar"><span style="width:${pct(st.percent)}%"></span></div><span class="small strong" dir="ltr">${pct(st.percent)}%</span></div></td>
          <td dir="ltr">${st.completed} / ${TOTAL_PARTS}</td>
          <td>${st.notes}</td>
        </tr>`).join('')}
        </tbody>
      </table>
    </div>
    <p class="admin-note">في النسخة التجريبية دي، اللوحة بتقرأ بيانات المتصفح اللي إنت شغال عليه بس.</p>
  </section>`;
}

document.getElementById('refresh').addEventListener('click', render);
render();
