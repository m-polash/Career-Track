// ===== CareerTrack auto check =====
// Server chalu rekhe arek terminal e chalao:  npm run check
require('dotenv').config();
const BASE = process.env.BASE || 'http://localhost:' + (process.env.PORT || 3000);
let pass = 0, fail = 0;

function check(name, ok, info) {
  ok ? pass++ : fail++;
  console.log((ok ? '  PASS  ' : '  FAIL  ') + name + (ok ? '' : '   -> ' + (info ?? '')));
}

async function call(method, url, { token, json, form } = {}) {
  const headers = {}; let body;
  if (token) headers.Authorization = 'Bearer ' + token;
  if (json) { headers['Content-Type'] = 'application/json'; body = JSON.stringify(json); }
  if (form) body = form;
  const res = await fetch(BASE + '/api' + url, { method, headers, body });
  const type = res.headers.get('content-type') || '';
  const data = type.includes('json') ? await res.json() : await res.text();
  return { status: res.status, data, type };
}

const day = n => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);

(async () => {
  const sfx = Date.now(), pw = 'test1234';
  const mail = { a: `a${sfx}@test.com`, b: `b${sfx}@test.com`, c: `c${sfx}@test.com` };
  let r;

  console.log('\n== 1. Register / Login ==');
  r = await call('POST', '/register', { json: { email: mail.a, password: pw, role: 'student', name: 'Test A' } });
  check('Student A register', r.status === 200, r.data.error);
  r = await call('POST', '/register', { json: { email: mail.b, password: pw, role: 'student', name: 'Test B' } });
  check('Student B register', r.status === 200, r.data.error);
  r = await call('POST', '/register', { json: { email: mail.c, password: pw, role: 'company', name: 'Test Co' } });
  check('Company register', r.status === 200, r.data.error);
  r = await call('POST', '/register', { json: { email: mail.a, password: pw, role: 'student', name: 'x' } });
  check('Duplicate email blocked', r.status === 409, r.status);
  r = await call('POST', '/register', { json: { email: 'bad-email', password: pw, role: 'student', name: 'x' } });
  check('Wrong email format blocked', r.status === 400, r.status);
  r = await call('POST', '/register', { json: { email: `s${sfx}@t.com`, password: '123', role: 'student', name: 'x' } });
  check('Short password blocked', r.status === 400, r.status);
  r = await call('POST', '/register', { json: { email: `z${sfx}@t.com`, password: pw, role: 'admin', name: 'x' } });
  check('Admin register blocked', r.status === 400, r.status);
  r = await call('POST', '/login', { json: { email: mail.a, password: 'wrongpass' } });
  check('Wrong password login blocked', r.status === 401, r.status);
  r = await call('POST', '/login', { json: { email: 'nobody@test.com', password: pw } });
  check('Unregistered user cannot login', r.status === 401, r.status);
  const A = (await call('POST', '/login', { json: { email: mail.a, password: pw } })).data.token;
  const B = (await call('POST', '/login', { json: { email: mail.b, password: pw } })).data.token;
  const C = (await call('POST', '/login', { json: { email: mail.c, password: pw } })).data.token;
  check('Student A, B and Company login', !!(A && B && C));

  console.log('\n== 2. Role-based access ==');
  r = await call('GET', '/my/applications');
  check('No token -> blocked', r.status === 401, r.status);
  r = await call('GET', '/company/summary', { token: A });
  check('Student cannot open company API', r.status === 403, r.status);
  r = await call('GET', '/admin/users', { token: C });
  check('Company cannot open admin API', r.status === 403, r.status);

  console.log('\n== 3. Company: profile & internship CRUD ==');
  r = await call('PUT', '/company/profile', { token: C, json: { name: 'Test Co', website: 'https://t.co', description: 'short about' } });
  check('Company profile update', r.status === 200, r.data.error);
  const T = n => `T${sfx}-${n}`;
  for (const n of [1, 2, 3, 4]) {
    r = await call('POST', '/internships', { token: C, json: { title: T(n), description: 'd', location: 'Dhaka', skills: 'html,css', vacancies: 1, deadline: day(30) } });
    check('Create internship ' + n, r.status === 200, r.data.error);
  }
  await call('POST', '/internships', { token: C, json: { title: T('past'), description: 'd', location: 'Dhaka', skills: 'html', vacancies: 1, deadline: day(-5) } });
  const mine = (await call('GET', '/my/internships', { token: C })).data;
  const id = n => mine.find(i => i.title === T(n))?.id;
  check('Company sees own internships', mine.length === 5, mine.length);
  r = await call('PUT', '/internships/' + id(2), { token: C, json: { title: T(2), description: 'edited', location: 'Rangpur', skills: 'html,css', vacancies: 1, deadline: day(30) } });
  check('Edit internship', r.status === 200, r.data.error);
  r = await call('GET', '/internships?search=' + T(1));
  check('Search internship', r.data.length === 1, r.data.length);
  r = await call('GET', '/internships?search=' + T(2) + '&location=Rangpur');
  check('Location filter works', r.data.length === 1, r.data.length);

  console.log('\n== 4. Student: CV, recommendation, apply rules ==');
  r = await call('POST', '/apply/' + id(1), { token: A, json: {} });
  check('Apply without CV blocked', r.status === 400, r.status);
  let form = new FormData();
  form.append('skills', 'html');
  form.append('cv', new Blob(['%PDF-1.4 test cv'], { type: 'application/pdf' }), 'cv-a.pdf');
  r = await call('POST', '/student/profile', { token: A, form });
  check('Student A profile + CV upload', r.status === 200, r.data.error);
  form = new FormData(); form.append('skills', 'css');
  form.append('cv', new Blob(['not pdf'], { type: 'text/plain' }), 'bad.txt');
  r = await call('POST', '/student/profile', { token: B, form });
  check('Non-PDF file not saved as CV', (await call('GET', '/my/resumes', { token: B })).data.length === 0);
  form = new FormData(); form.append('skills', 'css');
  form.append('cv', new Blob(['%PDF-1.4 cv b'], { type: 'application/pdf' }), 'cv-b.pdf');
  await call('POST', '/student/profile', { token: B, form });
  check('Student B CV upload', (await call('GET', '/my/resumes', { token: B })).data.length === 1);
  r = await call('GET', '/recommended', { token: A });
  check('Skill-matched internships recommended', r.data.some(i => i.title === T(1)), r.data.length);
  check('Past-deadline internship not recommended', !r.data.some(i => i.title === T('past')));
  r = await call('POST', '/apply/' + mine.find(i => i.title === T('past')).id, { token: A, json: {} });
  check('Apply after deadline blocked', r.status === 400, r.status);
  for (const n of [1, 2, 3]) {
    r = await call('POST', '/apply/' + id(n), { token: A, json: { note: 'note' + n } });
    check('Student A apply ' + n + '/3', r.status === 200, r.data.error);
  }
  r = await call('POST', '/apply/' + id(1), { token: A, json: {} });
  check('Duplicate apply blocked', r.status === 409 || r.status === 400, r.status);
  r = await call('POST', '/apply/' + id(4), { token: A, json: {} });
  check('4th application blocked (max 3)', r.status === 400, r.status);
  let apps = (await call('GET', '/my/applications', { token: A })).data;
  const app3 = apps.find(a => a.title === T(3)).id;
  r = await call('PUT', '/my/applications/' + app3, { token: A, json: { note: 'edited note' } });
  apps = (await call('GET', '/my/applications', { token: A })).data;
  check('Edit application note', apps.find(a => a.title === T(3)).note === 'edited note');
  await call('DELETE', '/my/applications/' + app3, { token: A });
  apps = (await call('GET', '/my/applications', { token: A })).data;
  check('Withdraw application', apps.length === 2, apps.length);
  r = await call('POST', '/apply/' + id(4), { token: A, json: {} });
  check('Can apply again after withdraw', r.status === 200, r.data.error);
  r = await call('POST', '/apply/' + id(1), { token: B, json: {} });
  check('Student B apply', r.status === 200, r.data.error);

  console.log('\n== 5. Company: review & select ==');
  const sum = (await call('GET', '/company/summary', { token: C })).data.find(s => s.title === T(1));
  check('Overview: 2 applications, 2 CVs', sum && sum.applicants === 2 && sum.cvs === 2, JSON.stringify(sum));
  const list = (await call('GET', '/company/applications', { token: C })).data;
  const forI1 = list.filter(a => a.title === T(1));
  check('Company sees both applicants with CV', forI1.length === 2 && forI1.every(a => a.file_path));
  r = await call('GET', '/cv/' + forI1[0].file_path + '?t=' + C);
  check('Company can open CV as PDF', r.status === 200 && r.type.includes('pdf'), r.status + ' ' + r.type);
  r = await call('GET', '/cv/' + forI1[0].file_path + '?t=' + A);
  check('Student cannot open CV link', r.status === 403, r.status);
  const aApp = forI1.find(a => a.email === mail.a).id, bApp = forI1.find(a => a.email === mail.b).id;
  r = await call('PATCH', '/applications/' + aApp, { token: C, json: { status: 'shortlisted' } });
  check('Shortlist', r.status === 200, r.data.error);
  r = await call('PATCH', '/applications/' + aApp, { token: C, json: { status: 'accepted' } });
  check('Accept (vacancy 1)', r.status === 200, r.data.error);
  r = await call('PATCH', '/applications/' + bApp, { token: C, json: { status: 'accepted' } });
  check('Accept beyond vacancy blocked', r.status === 400, r.status);
  r = await call('PATCH', '/applications/' + bApp, { token: C, json: { status: 'rejected' } });
  check('Reject', r.status === 200, r.data.error);
  r = await call('PATCH', '/applications/' + aApp, { token: B, json: { status: 'rejected' } });
  check('Student cannot change status', r.status === 403, r.status);

  console.log('\n== 6. Student sees result ==');
  apps = (await call('GET', '/my/applications', { token: A })).data;
  check('Student A status = accepted', apps.find(a => a.title === T(1)).status === 'accepted');
  r = await call('DELETE', '/my/applications/' + apps.find(a => a.title === T(1)).id, { token: A });
  apps = (await call('GET', '/my/applications', { token: A })).data;
  check('Accepted application cannot be withdrawn', apps.some(a => a.title === T(1)));
  const notes = (await call('GET', '/notifications', { token: A })).data;
  check('Notification received', notes.some(n => n.message.includes('accepted')));

  console.log('\n== 7. Admin ==');
  const ad = await call('POST', '/login', { json: { email: process.env.ADMIN_EMAIL || 'admin@careertrack.com', password: process.env.ADMIN_PASSWORD || 'admin123' } });
  const AD = ad.data.token;
  check('Admin login', !!AD, ad.data.error);
  if (AD) {
    r = await call('GET', '/admin/stats', { token: AD });
    check('Admin stats', r.status === 200 && r.data.students >= 2, JSON.stringify(r.data));
    for (const p of ['users', 'internships', 'applications']) {
      r = await call('GET', '/admin/' + p, { token: AD });
      check('Admin can view all ' + p, r.status === 200 && r.data.length > 0, r.status);
    }
    const users = (await call('GET', '/admin/users', { token: AD })).data;
    for (const u of users.filter(u => Object.values(mail).includes(u.email)))
      await call('DELETE', '/admin/users/' + u.id, { token: AD });
    const left = (await call('GET', '/admin/users', { token: AD })).data.filter(u => Object.values(mail).includes(u.email));
    check('Admin deleted test users (cleanup)', left.length === 0, left.length);
  }

  console.log(`\nRESULT: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error('\nServer chalu ache? ' + BASE + '\n', e.message); process.exit(1); });
