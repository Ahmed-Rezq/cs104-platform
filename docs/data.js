// CS104 storage for GitHub Pages and the D1-backed deployment.
(function () {
  const hosted = false; // Set by the Sites build.
  const KEY = 'cs104-static-v1';

  const PARTS = [
    { id: 1, number: 1, title: 'لغة الآلة', subtitle: 'أصفار وآحاد وأوامر المعالج', video: 'assets/videos/part1.mp4', note: 'assets/notes/part1.pdf', poster: 'assets/posters/part1.jpg', pose: 'lesson' },
    { id: 2, number: 2, title: 'لغة التجميع', subtitle: 'أسماء بدل الأرقام، ومعالج لسه قريب', video: 'assets/videos/part2.mp4', note: 'assets/notes/part2.pdf', poster: 'assets/posters/part2.jpg', pose: 'progress' },
    { id: 3, number: 3, title: 'اللغات الإجرائية', subtitle: 'خطوات مرتبة، وكود يشبه الكلام', video: 'assets/videos/part3.mp4', note: 'assets/notes/part3.pdf', poster: 'assets/posters/part3.jpg', pose: 'quiz' },
    { id: 4, number: 4, title: 'البرمجة الكائنية', subtitle: 'قوالب وكائنات بدل أوامر متفرقة', video: 'assets/videos/part4.mp4', note: 'assets/notes/part4.pdf', poster: 'assets/posters/part4.jpg', pose: 'quiz-correct' },
    { id: 5, number: 5, title: 'منخفضة وعالية', subtitle: 'قريب من الجهاز ولا بعيد عنه', video: 'assets/videos/part5.mp4', note: 'assets/notes/part5.pdf', poster: 'assets/posters/part5.jpg', pose: 'course-complete' },
  ];

  function load() {
    try { return JSON.parse(localStorage.getItem(KEY)) || { students: {}, current: null }; }
    catch { return { students: {}, current: null }; }
  }

  function save(data) {
    localStorage.setItem(KEY, JSON.stringify(data));
  }

  async function api(path, body, keepalive = false) {
    const response = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive,
    });
    const data = await response.json();
    if (!response.ok) throw Object.assign(new Error(data.error), { status: response.status });
    return data;
  }

  const randomHex = (size) => Array.from(crypto.getRandomValues(new Uint8Array(size)),
    value => value.toString(16).padStart(2, '0')).join('');
  const normalizeLegacy = value => String(value || '')
    .replace(/[٠-٩]/g, digit => String(digit.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, digit => String(digit.charCodeAt(0) - 0x06F0))
    .toUpperCase().replace(/[^A-Z0-9]/g, '');

  async function me() {
    if (!hosted) {
      const data = load();
      return data.students[data.current] || null;
    }
    try { return await api('me'); }
    catch (error) { if (error.status === 401) return null; throw error; }
  }

  async function register(name) {
    if (hosted) return api('register', { name });
    const data = load();
    let code;
    do {
      const raw = randomHex(4).toUpperCase();
      code = 'CS104-' + raw.slice(0, 4) + '-' + raw.slice(4);
    } while (Object.hasOwn(data.students, code));
    const student = { name, code, progress: {}, joined: Date.now(), lastActive: Date.now() };
    data.students[code] = student;
    data.current = code;
    save(data);
    return student;
  }

  async function login(code) {
    if (hosted) return api('login', { code });
    const data = load();
    const student = Object.values(data.students).find(row => normalizeLegacy(row.code) === normalizeLegacy(code));
    if (!student) throw new Error('الكود مش موجود على المتصفح ده.');
    data.current = student.code;
    save(data);
    return student;
  }

  async function logout() {
    if (hosted) return api('logout', {});
    const data = load();
    data.current = null;
    save(data);
  }

  function saveLegacy(student) {
    const data = load();
    if (!Object.hasOwn(data.students, student.code)) return;
    data.students[student.code] = { ...data.students[student.code], ...student, lastActive: Date.now() };
    save(data);
  }

  function exportProgress(student) {
    const data = load();
    const row = data.students[student.code];
    if (!row) throw new Error('التقدّم غير موجود في المتصفح ده.');
    row.transfer ||= randomHex(32);
    save(data);
    const payload = { name: row.name, joined: row.joined, progress: row.progress || {}, transfer: row.transfer };
    const url = URL.createObjectURL(new Blob([JSON.stringify(payload)], { type: 'application/json' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = 'cs104-progress.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  window.CS104DB = {
    PARTS, hosted, me, register, login, logout, exportProgress,
    importProgress: data => api('import', data),
    track: (student, part, data) => hosted ? api('progress', { part, ...data, studentId: student.id }, true) : saveLegacy(student),
    note: (student, part) => hosted ? api('note', { part, studentId: student.id }, true) : saveLegacy(student),
    recordVisit: () => hosted ? api('visit', {}, true) : null,
    report: page => api('admin/report?page=' + page),
    student: id => api('admin/student?id=' + encodeURIComponent(id)),
  };
})();
