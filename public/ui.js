// Small UI layer: theme toggle (persisted), drifting code background, landing tabs.
(function () {
  var KEY = 'cs104-theme';

  function icons(theme) {
    document.querySelectorAll('[data-theme-toggle]').forEach(function (b) {
      b.textContent = theme === 'dark' ? '☀' : '☾';
      b.setAttribute('aria-label', theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الليلي');
      b.setAttribute('title', theme === 'dark' ? 'الوضع الفاتح' : 'الوضع الليلي');
      b.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
    });
  }

  function paint(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    var meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', theme === 'dark' ? '#0b0e15' : '#101322');
    icons(theme);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest ? e.target.closest('[data-theme-toggle]') : null;
    if (!btn) return;
    var next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
    try { localStorage.setItem(KEY, next); } catch (err) {}
    paint(next);
  });

  paint(document.documentElement.getAttribute('data-theme') || 'light');

  // ---- landing tabs ----
  var seg = document.querySelector('[data-seg]');
  if (seg) {
    var buttons = seg.querySelectorAll('.seg-btn');
    var panels = document.querySelectorAll('.panel');
    function show(key) {
      buttons.forEach(function (b) { b.setAttribute('aria-selected', b.getAttribute('data-key') === key ? 'true' : 'false'); });
      panels.forEach(function (p) { p.classList.toggle('on', p.getAttribute('data-panel') === key); });
      var on = document.querySelector('.panel.on input');
      if (on && window.innerWidth > 699) on.focus();
    }
    buttons.forEach(function (b) {
      b.addEventListener('click', function () { show(b.getAttribute('data-key')); });
    });
    var first = document.querySelector('.panel.on') || panels[0];
    if (first) show(first.getAttribute('data-panel'));
  }

  // ---- drifting code background ----
  var track = document.querySelector('.codebg-track');
  if (track && !track.dataset.filled) {
    var lines = [
      "const parts = await db.query('select * from parts order by number');",
      "for (const s of students) progress.set(s.id, { done: 0, total: parts.length });",
      "function markComplete(id) { return api.post('/progress/' + id + '/complete'); }",
      "if (watched / duration >= 0.9) emit('complete', { part: id });",
      "db.exec('create table students (id text primary key, code text unique)');",
      "const pct = Math.round((done / total) * 100);",
      "router.get('/part/:id', auth, (req, res) => render(partPage(req)));",
      "await notes.open(part.note_file, { student: s.id, at: Date.now() });",
      "while (cursor.next()) stats.push({ name: cursor.name, pct: cursor.pct });",
      "return { ok: true, students: 47, watched: '12 س 40 د' };",
      "export async function exportCsv(rows) { return rows.map(join).join('\\n'); }",
      "app.use('/assets', serveStatic('./public', { maxAge: '7d' }));",
      "const theme = localStorage.getItem('cs104-theme') || 'light';",
      "if (e.kind === 'video_open') track(student, part, 'open');",
      "students.sort((a, b) => b.percent - a.percent);",
      "try { await upload(file, part) } catch (err) { log.warn(err.message) }",
      "// cs104 · lecture 03 · progress sync",
      "const token = crypto.randomUUID().replace(/-/g, '').slice(0, 8);"
    ];
    var html = lines.map(function (l) {
      var esc = l.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      return '<span>' + esc + '</span>';
    }).join('');
    track.innerHTML = html + html;
    track.dataset.filled = '1';
  }
})();
