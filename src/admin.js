// CS104 — owner panel.
const PARTS = CS104DB.PARTS;
const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const pct = (n) => Math.round(Number(n) || 0);
const fmtDur = (sec) => {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};
const fmtWhen = (ts) => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleString('ar-EG', { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Africa/Cairo' }); }
  catch { return '—'; }
};
const fmtDay = (ts) => {
  if (!ts) return '—';
  try { return new Date(ts).toLocaleDateString('ar-EG', { dateStyle: 'medium', timeZone: 'Africa/Cairo' }); }
  catch { return '—'; }
};
const KIND = { congrats: 'تهنئة', motivate: 'تحفيز', warn: 'إنذار' };

function partStats(st, part) {
  const pr = (st.progress || {})[part.id] || {};
  const percent = pr.duration ? Math.min(100, (pr.position / pr.duration) * 100) : (pr.completed ? 100 : 0);
  return { position: pr.position || 0, duration: pr.duration || 0, percent, completed: !!pr.completed, notes: pr.noteOpens || 0 };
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

function reminderHistory(rows) {
  if (!rows || !rows.length) return 'مفيش تذكيرات';
  return rows.map((item) => {
    const name = item.stage === 1 ? 'الأول' : 'التاني';
    const status = item.pressedAt ? 'ضغط الزر ' + fmtWhen(item.pressedAt) : 'اتبعت، مستني الضغط';
    return esc(name + ' · ' + status);
  }).join('<br>');
}

function messageFlag(list) {
  if (!list || !list.length) return 'مفيش رسائل';
  const unread = list.filter((m) => !m.read_at).length;
  return `${list.length} رسالة${unread ? ` · ${unread} مش مقروءة` : ' · كلها اتقريت'}`;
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
    <div class="panel-head"><h2>الطلاب (${list.length})</h2><span class="hint">اضغط على اسم الطالب تشوف تفاصيله</span></div>
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>اسم الطالب</th><th>كود الدخول</th><th>سجّل يوم</th><th>آخر نشاط</th><th>الزيارات</th>
          <th>التقدم</th><th>فيديوهات خلّصها</th><th>وقت المشاهدة</th><th>مذكرات</th><th>الرسائل</th><th>حذف</th>
        </tr></thead>
        <tbody>
        ${sorted.map((st) => {
          const s = summary(st);
          return `<tr class="row" data-id="${esc(st.id)}">
            <td><button class="btn ghost" type="button" data-student>${esc(st.name)}</button></td>
            <td><code dir="ltr">${esc(st.code)}</code></td>
            <td>${esc(fmtDay(st.joined))}</td>
            <td>${esc(fmtWhen(st.lastActive))}</td><td>${pct(st.visitCount)}</td>
            <td><div class="cell-prog"><div class="bar"><span style="width:${pct(s.percent)}%"></span></div><span dir="ltr">${pct(s.percent)}%</span></div></td>
            <td dir="ltr">${s.completed} / ${PARTS.length}</td>
            <td dir="ltr">${fmtDur(s.watched)}</td>
            <td>${s.notes}</td>
            <td>${esc(messageFlag(st.messages))}</td>
            <td><button class="mini-btn danger" type="button" data-delete="${esc(st.id)}" data-name="${esc(st.name)}">حذف</button></td>
          </tr>`;
        }).join('')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function suggestionsPanel(list) {
  return `<section class="panel-card">
    <div class="panel-head"><h2>الاقتراحات (${list.length})</h2><span class="hint">اللي الطلبة بيقترحوه</span></div>
    ${list.length ? list.map((item) => `<div class="sugg-card" data-sugg="${esc(item.id)}">
      <h3>${esc(item.name || 'طالب')}</h3>
      <p><b>إضافات:</b> ${esc(item.additions)}</p>
      <p><b>مادة نفسها منصة زيها:</b> ${esc(item.subject)}</p>
      <div class="sugg-meta">
        <span>${esc(fmtWhen(item.created_at))}</span>
        <span class="read-flag ${item.read_at ? 'on' : ''}">${item.read_at ? 'اتقرأ ' + esc(fmtWhen(item.read_at)) : 'جديد'}</span>
        ${item.read_at ? '' : `<button class="mini-btn" type="button" data-read-sugg="${esc(item.id)}">علّمه مقروء</button>`}
      </div>
    </div>`).join('') : '<p class="empty-line">مفيش اقتراحات لسه.</p>'}
  </section>`;
}

function recoveriesPanel(list) {
  const pending = list.filter((r) => r.status === 'pending');
  const others = list.filter((r) => r.status !== 'pending').slice(0, 12);
  const card = (item) => `<div class="rec-req">
    <h3>${esc(item.name)}</h3>
    <p>الكود: <code dir="ltr">${esc(item.code)}</code></p>
    ${item.note ? `<p><b>رسالة الطالب:</b> ${esc(item.note)}</p>` : ''}
    <div class="sugg-meta">
      <span>${esc(fmtWhen(item.createdAt))}</span>
      <span class="read-flag ${item.status === 'approved' ? 'on' : ''}">${item.status === 'pending' ? 'مستني قرارك' : item.status === 'approved' ? 'اتوافق عليه' : 'اترفض'}</span>
      ${item.status === 'pending' ? `<button class="mini-btn" type="button" data-recovery="${esc(item.id)}" data-action="approve">وافق ووريه الكود</button>
      <button class="mini-btn danger" type="button" data-recovery="${esc(item.id)}" data-action="reject">ارفض</button>` : ''}
    </div>
  </div>`;
  return `<section class="panel-card">
    <div class="panel-head"><h2>طلبات استعادة الحساب (${pending.length})</h2><span class="hint">الطالب بياخد الكود بعد موافقتك</span></div>
    ${pending.length ? pending.map(card).join('') : '<p class="empty-line">مفيش طلبات مستنية.</p>'}
    ${others.length ? `<details><summary class="hint">طلبات قديمة</summary>${others.map(card).join('')}</details>` : ''}
  </section>`;
}

function alertsPanel(list, students) {
  const options = students.map((s) => `<option value="${esc(s.id)}">${esc(s.name)}</option>`).join('');
  return `<section class="panel-card">
    <div class="panel-head"><h2>تنبيه جديد</h2><span class="hint">اختار: في الجرس بس، أو إجباري قبل الدخول</span></div>
    <form class="msg-form" id="alert-form">
      <div class="row2">
        <select name="studentId"><option value="">كل الطلاب</option>${options}</select>
        <input name="title" maxlength="140" required placeholder="عنوان التنبيه">
      </div>
      <div class="row2">
        <select name="mode">
          <option value="bell">في الجرس بس</option>
          <option value="gate">إجباري قبل الدخول (صفحة كاملة)</option>
        </select>
        <span class="hint">الجرس: بيظهر في الإشعارات، ولما يدوس الزرار يتحول مقروء. الإجباري: صفحة كاملة بزرار كبير قبل ما يدخل.</span>
      </div>
      <textarea name="body" rows="3" maxlength="1500" required placeholder="نص التنبيه..."></textarea>
      <div class="row2">
        <input name="buttonLabel" maxlength="60" required placeholder="نص الزرار (إنت اللي تكتبه)">
        <div class="row-btns"><button class="btn primary" type="submit">ابعت التنبيه</button><span class="hint" id="alert-status" role="status"></span></div>
      </div>
    </form>
  </section>
  <section class="panel-card">
    <div class="panel-head"><h2>التنبيهات (${list.length})</h2><span class="hint">مين شاف ومين داس</span></div>
    ${list.length ? list.map((item) => `<div class="rec-req">
      <h3>${esc(item.title)} ${item.forAll ? '<span class="read-flag">لكل الطلاب</span>' : ''} ${(item.mode || 'gate') === 'bell' ? '<span class="read-flag">في الجرس بس</span>' : '<span class="read-flag draft">إجباري قبل الدخول</span>'}</h3>
      <p>${esc(item.body).replace(/\n/g, '<br>')}</p>
      <div class="sugg-meta"><span>الزرار: «${esc(item.buttonLabel)}»</span><span>${esc(fmtWhen(item.createdAt))}</span>
      <button class="mini-btn danger" type="button" data-del-alert="${esc(item.id)}">امسح التنبيه</button></div>
      <div class="alert-states">
        ${item.students.map((s) => `<div class="alert-state">
          <b>${esc(s.name)}</b>
          <span class="${s.seenAt ? 'ok' : ''}">شاف: ${s.seenAt ? esc(fmtWhen(s.seenAt)) : 'لسه'}</span>
          <span class="${s.pressedAt ? 'ok' : ''}">داس: ${s.pressedAt ? esc(fmtWhen(s.pressedAt)) : 'لسه'}</span>
        </div>`).join('')}
      </div>
    </div>`).join('') : '<p class="empty-line">مفيش تنبيهات لسه.</p>'}
  </section>`;
}


function levelsPanel(data) {
  if (!data) return '';
  const when = (t) => (t ? fmtWhen(t) : '—');
  const triggerLabel = {
    preset: 'رسالة خاصة', welcome: 'أول زيارة', first_video: 'أول فيديو', first_notes: 'أول مذكرة',
    p25: '٢٥٪', p50: '٥٠٪', p75: '٧٥٪', p100: '١٠٠٪',
  };
  const drafts = data.messages.filter((m) => m.status !== 'approved');
  const approved = data.messages.filter((m) => m.status === 'approved');
  const card = (m) => `<form class="msg-form level-form" data-level-msg="${esc(m.id)}">
    <h3>${esc(m.name)} — ${triggerLabel[m.triggerKey] || esc(m.triggerKey)} ${m.status === 'approved' ? '<span class="read-flag on">معتمدة</span>' : '<span class="read-flag draft">مستنية اعتمادك</span>'}</h3>
    <input name="title" maxlength="140" required value="${esc(m.title)}">
    <textarea name="body" rows="2" maxlength="1200" required>${esc(m.body)}</textarea>
    <div class="row2">
      <input name="buttonLabel" maxlength="60" required value="${esc(m.buttonLabel)}">
      <div class="row-btns">
        <button class="btn primary" type="submit">احفظ التعديل</button>
        ${m.status === 'approved' ? '' : `<button class="btn ghost" type="button" data-level-approve="${esc(m.id)}">اعتمد وخلّيها تظهر</button>`}
        <button class="mini-btn danger" type="button" data-level-delete="${esc(m.id)}">امسح</button>
      </div>
    </div>
    <p class="sugg-meta"><span>شاف: ${m.seenAt ? esc(when(m.seenAt)) : 'لسه'}</span><span>داس: ${m.pressedAt ? esc(when(m.pressedAt)) : 'لسه'}</span></p>
    <span class="hint" data-level-status role="status"></span>
  </form>`;
  return `<section class="panel-card">
    <div class="panel-head"><h2>رسايل الطلاب (${drafts.length} مستنية اعتمادك)</h2><span class="hint">الرسالة بتظهر للطالب بعد اعتمادك بس، وبالنص الكامل باسمه ونسبته</span></div>
    ${drafts.length ? drafts.map(card).join('') : '<p class="empty-line">مفيش رسايل مستنية اعتماد.</p>'}
    ${approved.length ? `<details><summary class="hint">رسايل معتمدة (${approved.length})</summary>${approved.map(card).join('')}</details>` : ''}
  </section>
  <section class="panel-card">
    <div class="panel-head"><h2>نصوص الشرائح الافتراضية</h2><span class="hint">النص بيتولد من الشريحة، وفيه {الاسم} و{النسبة}</span></div>
    <div class="level-forms">
    ${data.templates.map((t) => `<form class="msg-form level-form" data-level-tpl="${esc(t.band)}">
      <h3>${esc(t.label)}</h3>
      <input name="title" maxlength="140" required value="${esc(t.title)}">
      <textarea name="body" rows="2" maxlength="1200" required>${esc(t.body)}</textarea>
      <div class="row2">
        <input name="buttonLabel" maxlength="60" required value="${esc(t.buttonLabel)}">
        <div class="row-btns"><button class="btn primary" type="submit">احفظ</button><span class="hint" data-level-status role="status"></span></div>
      </div>
    </form>`).join('')}
    </div>
  </section>`;
}

function bindLevels() {
  document.querySelectorAll('form[data-level-msg]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const status = form.querySelector('[data-level-status]');
      try {
        await CS104DB.saveLevelMessage(form.dataset.levelMsg, String(data.get('title') || ''), String(data.get('body') || ''), String(data.get('buttonLabel') || ''));
        if (status) status.textContent = 'اتحفظ ✓';
      } catch (error) { if (status) status.textContent = error.message; }
    });
  });
  document.querySelectorAll('form[data-level-tpl]').forEach((form) => {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const data = new FormData(form);
      const status = form.querySelector('[data-level-status]');
      try {
        await CS104DB.saveLevelTemplate(form.dataset.levelTpl, String(data.get('title') || ''), String(data.get('body') || ''), String(data.get('buttonLabel') || ''));
        if (status) status.textContent = 'اتحفظ ✓';
      } catch (error) { if (status) status.textContent = error.message; }
    });
  });
  document.querySelectorAll('[data-level-approve]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await CS104DB.approveLevelMessage(button.dataset.levelApprove); render(); } catch { button.disabled = false; }
    });
  });
  document.querySelectorAll('[data-level-delete]').forEach((button) => {
    button.addEventListener('click', async () => {
      button.disabled = true;
      try { await CS104DB.deleteLevelMessage(button.dataset.levelDelete); render(); } catch { button.disabled = false; }
    });
  });
}

function chatsPanel(list) {
  return `<section class="panel-card">
    <div class="panel-head"><h2>المحادثات (${list.length})</h2><span class="hint">محادثة خاصة لكل طالب</span></div>
    ${list.length ? list.map((c) => `<div class="rec-req">
      <h3>${esc(c.name)} ${c.unread ? `<span class="read-flag">${c.unread} جديد</span>` : ''} ${c.drafts ? `<span class="read-flag draft">${c.drafts} مسودة مستنية موافقتك</span>` : ''}</h3>
      <p>${esc(c.last).slice(0, 140)}</p>
      <div class="sugg-meta"><span>${esc(fmtWhen(c.lastAt))}</span>
      <button class="mini-btn" type="button" data-chat="${esc(c.studentId)}">افتح المحادثة</button></div>
    </div>`).join('') : '<p class="empty-line">مفيش محادثات لسه.</p>'}
  </section>`;
}

function draftsPanel(list) {
  return `<section class="panel-card">
    <div class="panel-head"><h2>مسودات مستنية موافقة (${list.length})</h2><span class="hint">مفيش رسالة بتوصل للطالب غير لما تعتمدها</span></div>
    ${list.length ? `<button class="btn primary" type="button" id="approve-all-drafts">اعتماد وإرسال للكل (${list.length})</button>
    <p id="drafts-result" role="status"></p>` : '<p class="empty-line">مفيش مسودات مستنية. كل حاجة اتبعتت.</p>'}
    ${list.map((d) => `<div class="rec-req draft-item">
      <h3>${esc(d.studentName)}</h3>
      <p style="white-space:pre-wrap">${esc(d.body)}</p>
      <div class="sugg-meta"><span>${esc(fmtWhen(d.createdAt))}</span>
      <span class="row-btns">
        <button class="mini-btn" type="button" data-approve="${esc(d.id)}">اعتماد وإرسال</button>
        <button class="mini-btn danger" type="button" data-drop="${esc(d.id)}">امسح المسودة</button>
      </span></div>
    </div>`).join('')}
  </section>`;
}

function chatThreadPanel(data) {
  return `<section class="panel-card">
    <button class="btn ghost" type="button" id="back-chats">→ كل المحادثات</button>
    <div class="detail-top" style="margin-top:12px"><h2>${esc(data.student.name)}</h2></div>
    <div class="chat-box admin-chat">
      ${data.messages.length ? data.messages.map((m) => {
        const isDraft = m.from === 'admin' && m.status === 'draft';
        return `<div class="chat-msg ${m.from === 'admin' ? 'from-admin' : 'from-student'} ${isDraft ? 'draft' : ''}">
          <p>${esc(m.body).replace(/\n/g, '<br>')}</p>
          <span>${m.from === 'admin' ? (isDraft ? 'مسودة — الطالب مش شايفها' : 'اتبعتت للمنصة · ' + esc(fmtWhen(m.sentAt || m.createdAt))) : 'الطالب · ' + esc(fmtWhen(m.createdAt))}</span>
          ${isDraft ? `<div class="row-btns"><button class="mini-btn" type="button" data-approve="${esc(m.id)}">اعتماد وإرسال</button>
            <button class="mini-btn danger" type="button" data-drop="${esc(m.id)}">امسح المسودة</button></div>` : ''}
        </div>`;
      }).join('') : '<p class="hint">مفيش رسايل لسه.</p>'}
    </div>
    <form class="msg-form" id="reply-form" data-student="${esc(data.student.id)}">
      <textarea name="body" rows="2" maxlength="1000" required placeholder="اكتب ردك... (هيتحفظ مسودة لحد ما تعتمده)"></textarea>
      <div class="row-btns"><button class="btn primary" type="submit">احفظ كمسودة</button><span class="hint" id="reply-status" role="status"></span></div>
    </form>
  </section>`;
}

function detailPanel(st) {
  const s = summary(st);
  const messages = (st.messages || []).slice().sort((a, b) => b.created_at - a.created_at);
  return `<section class="panel-card">
    <button class="btn ghost" type="button" id="back">→ كل الطلاب</button>
    <div class="detail-top" style="margin-top:12px">
      <h2>${esc(st.name)}</h2>
      <span class="pill" dir="ltr">${esc(st.code)}</span>
      <button class="mini-btn danger" type="button" id="delete-student" data-id="${esc(st.id)}" data-name="${esc(st.name)}">حذف الحساب</button>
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
    <section class="dpart"><h3>تذكيرات بدء المذاكرة</h3><p>${reminderHistory(st.reminders || [])}</p></section>
    <div class="dpart-list">
      ${PARTS.map((p) => {
        const r = partStats(st, p);
        return `<div class="dpart">
          <div class="dpart-head"><span>${p.number}. ${esc(p.title)}</span><span dir="ltr">${pct(r.percent)}%</span></div>
          <div class="bar"><span style="width:${pct(r.percent)}%"></span></div>
          <div class="dpart-meta">
            <span>وقف عند ${r.position ? fmtDur(r.position) : '—'}${r.duration ? ` من ${fmtDur(r.duration)}` : ''}</span>
            <span>${r.completed ? 'خلص الفيديو ✓' : 'لسه مخلصوش'}</span>
            <span>المذكرة: ${r.notes ? `فتحها ${r.notes} مرة` : 'ما فتحهاش'}</span>
          </div>
        </div>`;
      }).join('')}
    </div>
    <section class="dpart">
      <h3>رسالة للطالب</h3>
      <p class="hint">رسالة بتظهر للطالب جوه المنصة، وتقدر تشوف هو قراها ولا لأ.</p>
      <form class="msg-form" id="message-form" data-student="${esc(st.id)}">
        <div class="row2">
          <select name="kind">
            <option value="congrats">تهنئة 🎉</option>
            <option value="motivate">تحفيز 💪</option>
            <option value="warn">إنذار ⚠️</option>
          </select>
          <input name="title" maxlength="120" required placeholder="عنوان الرسالة">
        </div>
        <textarea name="body" rows="3" maxlength="1200" required placeholder="نص الرسالة…"></textarea>
        <div class="row-btns"><button class="btn primary" type="submit">ابعت الرسالة</button><span class="hint" id="message-status" role="status"></span></div>
      </form>
      <div class="msg-sent">
        ${messages.length ? messages.map((m) => `<div class="item" data-msg="${esc(m.id)}">
          <b>${KIND[m.kind] || 'رسالة'} · ${esc(m.title)} <span class="read-flag ${m.read_at ? 'on' : ''}">${m.read_at ? 'اتقرأت ' + esc(fmtWhen(m.read_at)) : 'لسه ما اتقريتش'}</span></b>
          <div>${esc(m.body).replace(/\n/g, '<br>')}</div>
          <div class="sugg-meta"><span>${esc(fmtWhen(m.created_at))}</span><button class="mini-btn danger" type="button" data-delete-msg="${esc(m.id)}">امسح</button></div>
        </div>`).join('') : '<p class="empty-line">مفيش رسائل اتبعتت للطالب ده.</p>'}
      </div>
    </section>
  </section>`;
}

// ---------- state ----------
let page = 0;
let generation = 0;
let tab = 'students';
const app = document.getElementById('admin-app');

function authScreen(mode, error = '') {
  const isSetup = mode === 'setup';
  return `<section class="panel-card admin-login">
    <div class="panel-head"><h2>${isSetup ? 'حدّد كود دخول لوحة المتابعة' : 'دخول لوحة المتابعة'}</h2></div>
    <p class="hint">${isSetup ? 'الكود ده ليك لوحدك، من ٦ أرقام على الأقل، وهو اللي هتفتح بيه اللوحة بعد كده.' : 'اكتب كود لوحة المتابعة.'}</p>
    <form id="admin-auth" class="stack" style="margin-top:10px">
      <label class="field"><span>${isSetup ? 'كود جديد' : 'الكود'}</span>
        <input name="passcode" type="password" inputmode="numeric" autocomplete="${isSetup ? 'new-password' : 'current-password'}" required minlength="6"></label>
      ${isSetup ? '<label class="field"><span>تأكيد الكود</span><input name="confirm" type="password" inputmode="numeric" autocomplete="new-password" required minlength="6"></label>' : ''}
      ${error ? `<div class="alert">${esc(error)}</div>` : ''}
      <button class="btn primary wide" type="submit">${isSetup ? 'احفظ الكود وادخل' : 'دخول'}</button>
    </form>
  </section>`;
}

function lockedScreen() {
  return `<section class="panel-card admin-login">
    <div class="panel-head"><h2>لوحة المتابعة متظبطة خلاص</h2></div>
    <p class="hint">كود الدخول بيتحدد مرة واحدة من صاحب المنصة. لو إنت صاحبها، ادخل بالكود اللي ظبطته.</p>
    <div class="row-btns"><button class="btn ghost" type="button" id="to-login">عندي كود — دخول</button></div>
  </section>`;
}

function bindAuth(mode) {
  const form = document.getElementById('admin-auth');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const passcode = String(data.get('passcode') || '');
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
      if (mode === 'setup') {
        if (passcode !== String(data.get('confirm') || '')) throw new Error('الكودين مش زي بعض.');
        await CS104DB.adminSetup(passcode, new URLSearchParams(location.search).get('key') || '');
      } else {
        await CS104DB.adminLogin(passcode);
      }
      render();
    } catch (error) {
      app.innerHTML = authScreen(mode, error.message);
      bindAuth(mode);
    }
  });
}

async function render(id) {
  const active = ++generation;
  try {
    const state = await CS104DB.adminState();
    if (active !== generation) return;
    if (!state.configured) {
      if (!state.setupAllowed) {
        app.innerHTML = lockedScreen();
        const toLogin = document.getElementById('to-login');
        if (toLogin) toLogin.onclick = () => { app.innerHTML = authScreen('login'); bindAuth('login'); };
        return;
      }
      app.innerHTML = authScreen('setup');
      bindAuth('setup');
      return;
    }
    if (!state.signedIn) { app.innerHTML = authScreen('login'); bindAuth('login'); return; }
  } catch {
    app.innerHTML = '<p class="empty-line">تعذّر الوصول للسيرفر. حدّث الصفحة.</p>';
    return;
  }

  if (id) {
    app.innerHTML = '<p class="empty-line" role="status">بيتحمّل…</p>';
    try {
      const student = await CS104DB.student(id);
      if (active !== generation) return;
      app.innerHTML = detailPanel(student);
      bindDetail(student);
      return;
    } catch {
      app.innerHTML = '<p class="empty-line">تعذّر تحميل بيانات الطالب.</p>';
      return;
    }
  }

  app.innerHTML = '<p class="empty-line" role="status">بيتحمّل…</p>';
  try {
    const [{ students, visits, hasNext, suggestions }, { recoveries }, { alerts: alertsList }, { chats }, { drafts }, levels] = await Promise.all([
      CS104DB.report(page), CS104DB.recoveries(), CS104DB.alertsAdmin(), CS104DB.chatsAdmin(), CS104DB.draftsAdmin(), CS104DB.levelsAdmin(),
    ]);
    if (active !== generation) return;
    const pendingRecoveries = recoveries.filter((r) => r.status === 'pending').length;
    const levelsPending = levels.messages.filter((m) => m.status !== 'approved').length;
    app.innerHTML = `
      <div class="admin-tabs">
        <button class="admin-tab ${tab === 'students' ? 'on' : ''}" type="button" data-tab="students">الطلاب</button>
        <button class="admin-tab ${tab === 'suggestions' ? 'on' : ''}" type="button" data-tab="suggestions">الاقتراحات (${suggestions.length})</button>
        <button class="admin-tab ${tab === 'alerts' ? 'on' : ''}" type="button" data-tab="alerts">التنبيهات</button>
        <button class="admin-tab ${tab === 'chats' ? 'on' : ''}" type="button" data-tab="chats">المحادثات</button>
        <button class="admin-tab ${tab === 'drafts' ? 'on' : ''}" type="button" data-tab="drafts">مسودات مستنية موافقة${drafts.length ? ` (${drafts.length})` : ''}</button>
        <button class="admin-tab ${tab === 'levels' ? 'on' : ''}" type="button" data-tab="levels">رسايل الطلاب${levelsPending ? ` (${levelsPending})` : ''}</button>
        <button class="admin-tab ${tab === 'recoveries' ? 'on' : ''}" type="button" data-tab="recoveries">استعادة الحساب${pendingRecoveries ? ` (${pendingRecoveries})` : ''}</button>
      </div>
      <section class="panel-card"><div class="panel-head"><h2>تذكير البدء</h2></div>
        <p class="hint">تذكير بعد ٤٨ ساعة من التسجيل، ومتابعة بعد ٤٨ ساعة من أول تذكير لو الطالب لسه ما بدأش.</p>
        <button class="btn primary" type="button" id="send-start-reminders">ابعث تذكير للحسابات المستحقة</button>
        <p id="reminder-result" role="status"></p></section>
      ${tab === 'students' ? visitsPanel(visits) + studentsPanel(students) + passcodePanel() : ''}
      ${tab === 'suggestions' ? suggestionsPanel(suggestions) : ''}
      ${tab === 'alerts' ? alertsPanel(alertsList, students) : ''}
      ${tab === 'chats' ? chatsPanel(chats) : ''}
      ${tab === 'drafts' ? draftsPanel(drafts) : ''}
      ${tab === 'levels' ? levelsPanel(levels) : ''}
      ${tab === 'recoveries' ? recoveriesPanel(recoveries) : ''}
    `;
    bindList(active, students, hasNext);
  } catch {
    if (active !== generation) return;
    app.textContent = 'تعذّر تحميل لوحة المتابعة. جرّب التحديث.';
  }
}

function passcodePanel() {
  return `<section class="panel-card">
    <div class="panel-head"><h2>غيّر كود اللوحة</h2><span class="hint">الكود اللي بتدخل بيه لوحة المتابعة</span></div>
    <form class="msg-form" id="passcode-form">
      <div class="row2">
        <input name="current" type="password" inputmode="numeric" autocomplete="current-password" placeholder="الكود الحالي" required>
        <input name="next" type="password" inputmode="numeric" autocomplete="new-password" placeholder="الكود الجديد (٦ أرقام على الأقل)" required minlength="6">
      </div>
      <div class="row-btns"><button class="btn primary" type="submit">احفظ الكود الجديد</button><span class="hint" id="passcode-status" role="status"></span></div>
    </form>
  </section>`;
}

function bindPasscode() {
  const form = document.getElementById('passcode-form');
  if (!form) return;
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('passcode-status');
    button.disabled = true;
    try {
      await CS104DB.adminPasscode(String(data.get('current')), String(data.get('next')));
      status.textContent = 'اتغيّر ✓';
      form.reset();
    } catch (error) {
      status.textContent = error.message;
    } finally { button.disabled = false; }
  });
}

function bindList(active, students, hasNext) {
  bindPasscode();
  bindLevels();

  const alertForm = document.getElementById('alert-form');
  if (alertForm) alertForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = alertForm.querySelector('button[type="submit"]');
    const status = document.getElementById('alert-status');
    button.disabled = true;
    try {
      await CS104DB.sendAlert(String(data.get('studentId') || ''), String(data.get('title')), String(data.get('body')), String(data.get('buttonLabel')), String(data.get('mode') || 'gate'));
      status.textContent = 'اتبعت ✓';
      render();
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

  app.querySelectorAll('[data-del-alert]').forEach((button) => {
    button.onclick = async () => {
      if (!confirm('مسح التنبيه؟')) return;
      button.disabled = true;
      try { await CS104DB.deleteAlert(button.dataset.delAlert); render(); }
      catch (error) { alert(error.message); button.disabled = false; }
    };
  });

  const approveAll = document.getElementById('approve-all-drafts');
  if (approveAll) approveAll.onclick = async () => {
    const out = document.getElementById('drafts-result');
    if (!confirm('اعتماد كل المسودات وإرسالها للطلبة؟')) return;
    approveAll.disabled = true;
    try {
      const { sent } = await CS104DB.approveAllChats();
      if (out) out.textContent = 'اتبعتت ' + sent + ' رسالة.';
      render();
    } catch (error) { if (out) out.textContent = error.message; approveAll.disabled = false; }
  };

  app.querySelectorAll('[data-chat]').forEach((button) => {
    button.onclick = () => openChat(button.dataset.chat);
  });
  app.querySelectorAll('[data-tab]').forEach((button) => {
    button.onclick = () => { tab = button.dataset.tab; render(); };
  });

  const send = document.getElementById('send-start-reminders');
  if (send) send.onclick = async () => {
    send.disabled = true;
    if (!confirm('إرسال رسالة بدء للحسابات المستحقة على CS104؟')) { send.disabled = false; return; }
    const result = document.getElementById('reminder-result');
    try {
      const { sent } = await CS104DB.sendStartReminders();
      result.textContent = sent ? 'اتبعت ' + sent + ' رسالة.' : 'مفيش تذكير مستحق دلوقتي.';
      if (sent) render();
    } catch (error) { result.textContent = error.message; }
    finally { send.disabled = false; }
  };

  app.querySelectorAll('[data-student]').forEach((button) => {
    button.onclick = () => render(button.closest('[data-id]').dataset.id);
  });

  app.querySelectorAll('[data-delete]').forEach((button) => {
    button.onclick = async (event) => {
      event.stopPropagation();
      const id = button.dataset.delete;
      const name = button.dataset.name;
      if (!confirm(`حذف حساب «${name}» نهائيًا؟ هيتحذف تقدّمه ورسائله واقتراحاته.`)) return;
      button.disabled = true;
      try {
        await CS104DB.deleteStudent(id);
        render();
      } catch (error) {
        alert(error.message);
        button.disabled = false;
      }
    };
  });

  app.querySelectorAll('[data-read-sugg]').forEach((button) => {
    button.onclick = async () => {
      button.disabled = true;
      try { await CS104DB.readSuggestion(button.dataset.readSugg); render(); }
      catch (error) { alert(error.message); button.disabled = false; }
    };
  });

  app.querySelectorAll('[data-recovery]').forEach((button) => {
    button.onclick = async () => {
      const action = button.dataset.action;
      if (action === 'approve' && !confirm('موافقة على استعادة الحساب؟ الكود هيظهر للطالب في المتصفح اللي طلب منه.')) return;
      button.disabled = true;
      try { await CS104DB.decideRecovery(button.dataset.recovery, action); render(); }
      catch (error) { alert(error.message); button.disabled = false; }
    };
  });

  if (page || hasNext) {
    app.insertAdjacentHTML('beforeend', `<div class="row-btns">
      <button type="button" id="previous-page" class="btn ghost" ${page === 0 ? 'disabled' : ''}>السابق</button>
      <button type="button" id="next-page" class="btn ghost" ${!hasNext ? 'disabled' : ''}>التالي</button>
    </div>`);
    document.getElementById('previous-page').onclick = () => { page -= 1; render(); };
    document.getElementById('next-page').onclick = () => { page += 1; render(); };
  }
}

function bindDetail(student) {
  document.getElementById('back').onclick = () => render();

  const del = document.getElementById('delete-student');
  if (del) del.onclick = async () => {
    if (!confirm(`حذف حساب «${student.name}» نهائيًا؟ هيتحذف تقدّمه ورسائله واقتراحاته.`)) return;
    del.disabled = true;
    try { await CS104DB.deleteStudent(student.id); render(); }
    catch (error) { alert(error.message); del.disabled = false; }
  };

  const form = document.getElementById('message-form');
  if (form) form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const button = form.querySelector('button[type="submit"]');
    const status = document.getElementById('message-status');
    button.disabled = true;
    try {
      await CS104DB.sendMessage(student.id, String(data.get('kind')), String(data.get('title')), String(data.get('body')));
      status.textContent = 'اتبعتت ✓';
      render(student.id);
    } catch (error) {
      status.textContent = error.message;
      button.disabled = false;
    }
  });

  app.querySelectorAll('[data-delete-msg]').forEach((button) => {
    button.onclick = async () => {
      if (!confirm('مسح الرسالة دي؟')) return;
      button.disabled = true;
      try { await CS104DB.deleteMessage(button.dataset.deleteMsg); render(student.id); }
      catch (error) { alert(error.message); button.disabled = false; }
    };
  });
}

async function openChat(studentId) {
  app.innerHTML = '<p class="empty-line" role="status">بيتحمّل…</p>';
  try {
    const data = await CS104DB.chatAdmin(studentId);
    app.innerHTML = chatThreadPanel(data);
    document.getElementById('back-chats').onclick = () => render();
    const form = document.getElementById('reply-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const body = String(new FormData(event.currentTarget).get('body') || '');
      const button = form.querySelector('button[type="submit"]');
      const status = document.getElementById('reply-status');
      button.disabled = true;
      try {
        await CS104DB.replyChat(studentId, body);
        openChat(studentId);
      } catch (error) {
        status.textContent = error.message;
        button.disabled = false;
      }
    });
    app.querySelectorAll('[data-approve]').forEach((button) => {
      button.onclick = async () => {
        if (!confirm('اعتماد الرسالة وإرسالها للطالب دلوقتي؟')) return;
        button.disabled = true;
        try { await CS104DB.approveChat(button.dataset.approve); openChat(studentId); }
        catch (error) { alert(error.message); button.disabled = false; }
      };
    });
    app.querySelectorAll('[data-drop]').forEach((button) => {
      button.onclick = async () => {
        if (!confirm('مسح المسودة؟')) return;
        button.disabled = true;
        try { await CS104DB.deleteChatDraft(button.dataset.drop); openChat(studentId); }
        catch (error) { alert(error.message); button.disabled = false; }
      };
    });
    const box = document.querySelector('.admin-chat');
    if (box) box.scrollTop = box.scrollHeight;
  } catch {
    app.innerHTML = '<p class="empty-line">تعذّر تحميل المحادثة.</p>';
  }
}

// ---------- floating chat (admin side) ----------
const chatPop = document.getElementById('admin-chat-pop');
const chatBody = document.getElementById('admin-chat-body');
const chatTitle = document.getElementById('admin-chat-title');

function openChatPanel() {
  chatPop.hidden = false;
  loadChatList();
}

async function loadChatList() {
  chatTitle.textContent = 'محادثات الطلبة';
  chatBody.innerHTML = '<p class="hint">بيتحمّل…</p>';
  try {
    const { chats } = await CS104DB.chatsAdmin();
    chatBody.innerHTML = chats.length ? chats.map((c) => `<button class="chat-row" type="button" data-open-chat="${esc(c.studentId)}">
      <b>${esc(c.name)}</b>
      <span>${esc(String(c.last || '').slice(0, 60))}</span>
      <em>${c.unread ? c.unread + ' جديد' : ''}${c.drafts ? ' · ' + c.drafts + ' مسودة' : ''}</em>
    </button>`).join('') : '<p class="hint">مفيش محادثات لسه.</p>';
    chatBody.querySelectorAll('[data-open-chat]').forEach((button) => {
      button.onclick = () => openChatThread(button.dataset.openChat);
    });
  } catch {
    chatBody.innerHTML = '<p class="hint">تعذّر تحميل المحادثات.</p>';
  }
}

async function openChatThread(studentId) {
  chatTitle.textContent = 'المحادثة';
  chatBody.innerHTML = '<p class="hint">بيتحمّل…</p>';
  try {
    const data = await CS104DB.chatAdmin(studentId);
    chatTitle.textContent = data.student.name;
    chatBody.innerHTML = `<div class="chat-mini-list">
      ${data.messages.length ? data.messages.map((m) => {
        const isDraft = m.from === 'admin' && m.status === 'draft';
        return `<div class="chat-msg ${m.from === 'admin' ? 'from-admin' : 'from-student'} ${isDraft ? 'draft' : ''}">
          <p>${esc(m.body).replace(/\n/g, '<br>')}</p>
          <span>${m.from === 'admin' ? (isDraft ? 'مسودة — مش اتبعتت' : 'اتبعتت') : 'الطالب'} · ${esc(fmtWhen(m.createdAt))}</span>
          ${isDraft ? `<div class="row-btns"><button class="mini-btn" type="button" data-approve="${esc(m.id)}">اعتماد وإرسال</button><button class="mini-btn danger" type="button" data-drop="${esc(m.id)}">امسح</button></div>` : ''}
        </div>`;
      }).join('') : '<p class="hint">مفيش رسايل لسه.</p>'}
    </div>
    <form id="admin-reply" class="chat-pop-form">
      <textarea name="body" rows="2" maxlength="1000" required placeholder="اكتب ردك... (مسودة)"></textarea>
      <button class="btn primary" type="submit">حفظ</button>
    </form>
    <button class="mini-btn" type="button" id="admin-chat-back">→ كل المحادثات</button>`;
    document.getElementById('admin-chat-back').onclick = loadChatList;
    document.getElementById('admin-reply').addEventListener('submit', async (event) => {
      event.preventDefault();
      const body = String(new FormData(event.currentTarget).get('body') || '');
      if (!body.trim()) return;
      try { await CS104DB.replyChat(studentId, body); openChatThread(studentId); }
      catch (error) { alert(error.message); }
    });
    chatBody.querySelectorAll('[data-approve]').forEach((button) => {
      button.onclick = async () => {
        if (!confirm('اعتماد الرسالة وإرسالها للطالب؟')) return;
        try { await CS104DB.approveChat(button.dataset.approve); openChatThread(studentId); }
        catch (error) { alert(error.message); }
      };
    });
    chatBody.querySelectorAll('[data-drop]').forEach((button) => {
      button.onclick = async () => {
        try { await CS104DB.deleteChatDraft(button.dataset.drop); openChatThread(studentId); }
        catch (error) { alert(error.message); }
      };
    });
    const list = chatBody.querySelector('.chat-mini-list');
    if (list) list.scrollTop = list.scrollHeight;
  } catch {
    chatBody.innerHTML = '<p class="hint">تعذّر تحميل المحادثة.</p>';
  }
}

document.getElementById('admin-chat-fab').onclick = () => {
  if (chatPop.hidden) openChatPanel();
  else chatPop.hidden = true;
};
document.getElementById('admin-chat-close').onclick = () => { chatPop.hidden = true; };

// ---------- theme toggle ----------
const THEME_KEY = 'cs104-theme';
const themeBtn = document.getElementById('admin-theme');
function paintThemeBtn() {
  if (!themeBtn) return;
  const dark = document.documentElement.getAttribute('data-theme') === 'dark';
  themeBtn.textContent = dark ? '☀ الوضع النهاري' : '☾ الوضع الليلي';
}
if (themeBtn) {
  themeBtn.onclick = () => {
    const dark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = dark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try { localStorage.setItem(THEME_KEY, next); } catch {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#0B0E1C' : '#FFF7F1');
    paintThemeBtn();
  };
  paintThemeBtn();
}

document.getElementById('refresh').onclick = () => render();
document.getElementById('admin-logout').onclick = async () => {
  try { await CS104DB.adminLogout(); } catch {}
  render();
};
render();
