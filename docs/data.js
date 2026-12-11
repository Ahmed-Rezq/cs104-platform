// CS104 data layer.
// Everything today lives in this browser's localStorage. Every function is async and
// returns plain data, so the same screens can be pointed at a hosted database later by
// replacing the bodies below with calls to an API (e.g. fetch('/api/students')).
(function () {
  const KEY = 'cs104-static-v1';
  const VISITS_KEY = 'cs104-visits-v1';
  const BROWSER_KEY = 'cs104-browser-id';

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

  function browserId() {
    let id = null;
    try { id = localStorage.getItem(BROWSER_KEY); } catch {}
    if (!id) {
      id = 'b-' + Math.random().toString(36).slice(2, 10);
      try { localStorage.setItem(BROWSER_KEY, id); } catch {}
    }
    return id;
  }

  // One entry per page load: how many times the link was opened, and on which days.
  async function recordVisit() {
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
    return readJSON(VISITS_KEY, { total: 0, byDay: {}, browsers: [], firstAt: null, lastAt: null });
  }

  async function students() {
    const s = readJSON(KEY, { students: {} });
    return Object.values(s.students || {});
  }

  async function student(code) {
    const list = await students();
    return list.find((x) => x.code === code) || null;
  }

  // Same shape as the app's own state, so a hosted store can replace it wholesale.
  window.CS104DB = { PARTS, recordVisit, visits, students, student };
})();
