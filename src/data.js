// CS104 — data layer for the platform (talks to the Worker API).
(function () {
  const PARTS = [
    { id: 1, number: 1, title: 'لغة الآلة', subtitle: 'أصفار وآحاد وأوامر المعالج', yt: 'yNEaarFaQmw', note: 'assets/notes/part1.pdf', pose: 'lesson' },
    { id: 2, number: 2, title: 'لغة التجميع', subtitle: 'أسماء بدل الأرقام، ومعالج لسه قريب', yt: '-ne_yzVRxMQ', note: 'assets/notes/part2.pdf', pose: 'progress' },
    { id: 3, number: 3, title: 'اللغات الإجرائية', subtitle: 'خطوات مرتبة، وكود يشبه الكلام', yt: 'EccCf0VHbA8', note: 'assets/notes/part3.pdf', pose: 'quiz' },
    { id: 4, number: 4, title: 'البرمجة الكائنية', subtitle: 'قوالب وكائنات بدل أوامر متفرقة', yt: 'Yl_n2bmUczo', note: 'assets/notes/part4.pdf', pose: 'quiz-correct' },
    { id: 5, number: 5, title: 'منخفضة وعالية', subtitle: 'قريب من الجهاز ولا بعيد عنه', yt: 'm0D-1ZcuVzU', note: 'assets/notes/part5.pdf', pose: 'course-complete' },
  ];

  async function api(path, body, keepalive = false) {
    const response = await fetch('/api/' + path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: body === undefined ? {} : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      keepalive,
    });
    let data = {};
    try { data = await response.json(); } catch { data = {}; }
    if (!response.ok) throw Object.assign(new Error(data.error || 'حصلت مشكلة. جرّب تاني.'), { status: response.status });
    return data;
  }

  window.CS104DB = {
    PARTS,
    me: () => api('me').catch(error => { if (error.status === 401) return null; throw error; }),
    register: (name, force) => api('register', { name, force: force === true }),
    claimAccount: (studentId, proof, matchId) => api('register/claim', { studentId, proof, matchId }),
    login: code => api('login', { code }),
    logout: () => api('logout', {}),
    deleteAccount: student => api('account/delete', { studentId: student.id, confirm: true }),
    track: (student, part, data) => api('progress', { part, ...data, studentId: student.id }, true),
    note: (student, part) => api('note', { part, studentId: student.id }, true),
    reminder: () => api('reminders'),
    acknowledgeReminder: (student, stage) => api('reminders/acknowledge', { studentId: student.id, stage }),
    recordVisit: () => api('visit', {}, true),
    suggestions: (additions, subject) => api('suggestions', { additions, subject }),
    messages: () => api('messages'),
    alerts: () => api('alerts'),
    alertSeen: id => api('alerts/seen', { id }),
    alertPress: id => api('alerts/press', { id }),
    levels: () => api('levels'),
    levelPress: id => api('levels/press', { id }),
    levelsAdmin: () => api('admin/levels'),
    saveLevelMessage: (id, title, body, buttonLabel) => api('admin/level/save', { id, title, body, buttonLabel }),
    approveLevelMessage: id => api('admin/level/approve', { id }),
    deleteLevelMessage: id => api('admin/level/delete', { id }),
    saveLevelTemplate: (band, title, body, buttonLabel) => api('admin/level-template', { band, title, body, buttonLabel }),
    chat: () => api('chat'),
    sendChat: body => api('chat', { body }),
    readMessage: id => api('messages/read', { id }),
    recoverSearch: name => api('recovery/search', { name }),
    recoverRequest: (studentId, note) => api('recovery/request', { studentId, note }),
    recoverStatus: id => api('recovery/status?id=' + encodeURIComponent(id)),

    adminState: () => api('admin/state?key=' + encodeURIComponent(new URLSearchParams(location.search).get('key') || '')),
    adminSetup: (passcode, key) => api('admin/setup', { passcode, key }),
    adminPasscode: (current, next) => api('admin/passcode', { current, next }),
    adminLogin: passcode => api('admin/login', { passcode }),
    adminLogout: () => api('admin/logout', {}),
    report: page => api('admin/report?page=' + page),
    student: id => api('admin/student?id=' + encodeURIComponent(id)),
    deleteStudent: studentId => api('admin/student/delete', { studentId }),
    sendMessage: (studentId, kind, title, body) => api('admin/message', { studentId, kind, title, body }),
    deleteMessage: id => api('admin/message/delete', { id }),
    readSuggestion: id => api('admin/suggestion/read', { id }),
    recoveries: () => api('admin/recoveries'),
    decideRecovery: (id, action) => api('admin/recovery', { id, action }),
    sendStartReminders: () => api('admin/start-reminders', {}),
    sendAlert: (studentId, title, body, buttonLabel, mode) => api('admin/alert', { studentId, title, body, buttonLabel, mode }),
    alertsAdmin: () => api('admin/alerts'),
    deleteAlert: id => api('admin/alert/delete', { id }),
    chatsAdmin: () => api('admin/chats'),
    chatAdmin: studentId => api('admin/chat?studentId=' + encodeURIComponent(studentId)),
    replyChat: (studentId, body) => api('admin/chat', { studentId, body }),
    draftsAdmin: () => api('admin/drafts'),
    approveAllChats: () => api('admin/chat/approve-all', {}),
    approveChat: id => api('admin/chat/approve', { id }),
    deleteChatDraft: id => api('admin/chat/delete', { id }),
  };
})();
