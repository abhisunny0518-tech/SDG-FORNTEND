/* SDG Knowledge Hub - full API smoke test
   Usage: node sdg_smoke.js [sqlite|pglite]
   Boots an isolated server instance, runs the whole feature suite, reports. */
'use strict';
const { spawn } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

const MODE = process.argv[2] || 'sqlite';
const PROJECT = path.resolve(__dirname, '..');
const PORT = MODE === 'pglite' ? 3112 : MODE === 'neon' ? 3113 : 3111;
const BASE = `http://127.0.0.1:${PORT}`;
const TMP_DB = path.join(os.tmpdir(), `sdg_smoke_${MODE}.db`);

let cookie = '';
let pass = 0;
const fails = [];

function A(cond, msg) { if (!cond) throw new Error(msg || 'assertion failed'); return true; }

async function call(method, p, body) {
  const headers = {};
  if (cookie) headers.Cookie = cookie;
  let payload;
  if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }
  const res = await fetch(BASE + p, { method, headers, body: payload, redirect: 'manual' });
  const sc = res.headers.getSetCookie ? res.headers.getSetCookie() : [];
  for (const c of sc) if (c.startsWith('sdg_session=')) cookie = c.split(';')[0];
  const ct = res.headers.get('content-type') || '';
  let data = null;
  if (ct.includes('json')) data = await res.json().catch(() => null);
  else if (ct.includes('pdf')) data = Buffer.from(await res.arrayBuffer());
  else data = await res.text();
  return { status: res.status, data, ct, headers: res.headers };
}
const get = p => call('GET', p);
const post = (p, b) => call('POST', p, b);
const put = (p, b) => call('PUT', p, b);
const del = p => call('DELETE', p);
/* run a request with no session cookie (truly anonymous) */
async function anon(fn) {
  const saved = cookie; cookie = '';
  try { return await fn(); } finally { cookie = saved; }
}

async function t(name, fn) {
  try {
    const ok = await fn();
    if (ok === false) throw new Error('returned false');
    pass++; console.log('  PASS  ' + name);
  } catch (e) {
    fails.push(name + ' :: ' + e.message);
    console.log('  FAIL  ' + name + ' :: ' + e.message);
  }
}

async function waitForServer(child) {
  for (let i = 0; i < 240; i++) {
    if (child.exitCode !== null) throw new Error('server exited early (code ' + child.exitCode + ')');
    try {
      const r = await fetch(BASE + '/api/stats');
      if (r.status === 200) return;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 250));
  }
  throw new Error('server did not become ready in 60s');
}

async function suite() {
  const stamp = Date.now();

  /* ---------------------------------------------------------- pages */
  await t('home page renders hero', async () => {
    const r = await get('/');
    A(r.status === 200, 'status ' + r.status);
    A(r.data.includes('Discover. Compare. Reuse. Transform India.'), 'hero missing');
  });
  await t('all page shells return 200', async () => {
    const pages = ['/explore', '/compare', '/case-studies', '/add-solution', '/about', '/login',
      '/register', '/dashboard', '/admin', '/profile', '/map', '/forgot-password', '/reset-password'];
    for (const p of pages) {
      const r = await get(p);
      A(r.status === 200, p + ' -> ' + r.status);
    }
  });
  await t('case-study page shell returns 200', async () => {
    const r = await get('/case-studies/himachal-jal-jeevan-case-study');
    A(r.status === 200, 'status ' + r.status);
  });
  await t('robots.txt allows crawling + points to sitemap', async () => {
    const r = await get('/robots.txt');
    A(r.status === 200, 'status ' + r.status);
    A(r.ct.includes('text/plain'), 'content-type ' + r.ct);
    A(r.data.includes('User-agent: *'), 'no user-agent line');
    A(r.data.includes('Sitemap:'), 'no sitemap line');
    A(r.data.includes('Disallow: /api/'), 'API not disallowed');
  });
  await t('sitemap.xml lists pages + case studies, no utility pages', async () => {
    const r = await get('/sitemap.xml');
    A(r.status === 200, 'status ' + r.status);
    A(r.ct.includes('xml'), 'content-type ' + r.ct);
    A(r.data.includes('<urlset'), 'not a urlset');
    A(r.data.includes('/case-studies/himachal-jal-jeevan-case-study'), 'missing case study');
    A(!r.data.includes('/admin') && !r.data.includes('/login'), 'utility pages listed');
  });
  await t('google-site-verification meta injected from env', async () => {
    const r = await get('/');
    A(r.data.includes('name="google-site-verification"'), 'meta missing');
    A(r.data.includes('content="smoke-verify-token-123"'), 'token missing');
  });
  await t('static assets served', async () => {
    const r = await get('/css/style.css');
    A(r.status === 200 && r.ct.includes('css'), 'style.css ' + r.status);
  });
  await t('unknown path -> 404 page', async () => {
    const r = await get('/definitely-not-a-page');
    A(r.status === 404, 'status ' + r.status);
    const h = await get('/higgsfield');
    A(h.status === 404, 'removed /higgsfield still returns ' + h.status);
  });

  /* ------------------------------------------------------ core API */
  await t('/api/meta returns states, sdgs, sectors, demo notice', async () => {
    const r = await get('/api/meta');
    A(r.status === 200, 'status ' + r.status);
    A(r.data.states.length >= 36, 'states ' + r.data.states.length);
    A(r.data.sdgs.length === 17, 'sdgs ' + r.data.sdgs.length);
    A(r.data.sectors.length > 10, 'sectors');
    A(!!r.data.demoNotice, 'demoNotice');
    A(!!r.data.stateIds, 'stateIds');
  });
  await t('/api/stats returns numeric totals + demo notice', async () => {
    const r = await get('/api/stats');
    A(r.status === 200, 'status ' + r.status);
    for (const k of ['published', 'total', 'states', 'goals', 'caseStudies', 'beneficiaries', 'totalCost'])
      A(typeof r.data[k] === 'number', k + ' is ' + typeof r.data[k] + ' (' + r.data[k] + ')');
    A(r.data.total >= 42, 'total ' + r.data.total);
    A(r.data.caseStudies === 8, 'caseStudies ' + r.data.caseStudies);
    A(!!r.data.demoNotice, 'demoNotice');
  });
  await t('/api/dashboard aggregates (incl. GROUP BY label costBands)', async () => {
    const r = await get('/api/dashboard');
    A(r.status === 200, 'status ' + r.status);
    A(r.data.byState.length > 10, 'byState ' + r.data.byState.length);
    A(r.data.bySdg.length > 5, 'bySdg');
    A(r.data.bySector.length > 5, 'bySector');
    A(r.data.byYear.length > 3, 'byYear');
    A(r.data.costBands.length >= 3, 'costBands ' + r.data.costBands.length);
    A(typeof r.data.totals.beneficiaries === 'number', 'totals.beneficiaries is ' + typeof r.data.totals.beneficiaries);
    A(typeof r.data.totals.cost === 'number', 'totals.cost is ' + typeof r.data.totals.cost);
    A(r.data.statusCounts.length >= 1, 'statusCounts');
    A(r.data.recent.length === 8, 'recent ' + r.data.recent.length);
    A(typeof r.data.recent[0].views === 'number', 'recent views type');
  });
  await t('/api/solutions list + pagination', async () => {
    const r = await get('/api/solutions');
    A(r.status === 200, 'status ' + r.status);
    A(typeof r.data.total === 'number', 'total is ' + typeof r.data.total);
    A(r.data.total >= 42, 'total ' + r.data.total);
    A(r.data.items.length === 12, 'items ' + r.data.items.length);
    A(r.data.pages >= 4, 'pages ' + r.data.pages);
    const r2 = await get('/api/solutions?page=2&limit=12');
    A(r2.status === 200 && r2.data.items.length === 12, 'page 2 items ' + (r2.data.items && r2.data.items.length));
    A(r2.data.items[0].id !== r.data.items[0].id, 'page 2 differs');
    const r3 = await get('/api/solutions?limit=100');
    A(r3.data.items.length === r3.data.total, 'limit=100 got ' + r3.data.items.length + ' of ' + r3.data.total);
  });
  await t('search is case-insensitive (LIKE/ILIKE)', async () => {
    const a = await get('/api/solutions?q=water');
    A(a.status === 200 && a.data.total > 0, 'lower q=water -> ' + a.data.total);
    const b = await get('/api/solutions?q=WATER');
    A(b.data.total > 0, 'upper q=WATER -> ' + b.data.total);
    const c = await get('/api/solutions?q=jal jeevan');
    A(c.data.total >= 1, 'phrase search -> ' + c.data.total);
  });
  await t('filters: state + sdg + sector + year', async () => {
    const r = await get('/api/solutions?state=Kerala&sdg=2');
    A(r.status === 200 && r.data.total >= 1, 'kerala sdg2 -> ' + r.data.total);
    const s = await get('/api/solutions?sector=Energy&yearFrom=2020');
    A(s.data.total >= 1, 'energy since 2020 -> ' + s.data.total);
  });
  await t('sort=title orders case-insensitively', async () => {
    const r = await get('/api/solutions?sort=title&limit=40');
    A(r.status === 200, 'status ' + r.status);
    const titles = r.data.items.map(i => i.title.toLowerCase());
    const sorted = [...titles].sort((x, y) => x.localeCompare(y));
    A(JSON.stringify(titles) === JSON.stringify(sorted), 'not sorted: ' + titles.slice(0, 3).join(' | '));
  });
  await t('GET /api/solutions/1 detail (views, comments, related, types)', async () => {
    const r = await get('/api/solutions/1');
    A(r.status === 200, 'status ' + r.status);
    A(r.data.id === 1, 'id');
    A(typeof r.data.views === 'number', 'views is ' + typeof r.data.views);
    A(typeof r.data.target_beneficiaries === 'number', 'target_beneficiaries is ' + typeof r.data.target_beneficiaries);
    A(typeof r.data.project_cost === 'number', 'project_cost is ' + typeof r.data.project_cost);
    A(typeof r.data.created_at === 'string', 'created_at is ' + typeof r.data.created_at);
    A(Array.isArray(r.data.comments) && r.data.comments.length >= 2, 'comments ' + (r.data.comments || []).length);
    A(Array.isArray(r.data.related) && r.data.related.length >= 1, 'related ' + (r.data.related || []).length);
    A(!!r.data.demoNotice, 'demoNotice');
  });
  await t('GET unknown solution -> 404', async () => {
    const r = await get('/api/solutions/99999999');
    A(r.status === 404, 'status ' + r.status);
  });
  await t('compare endpoint', async () => {
    const r = await get('/api/compare?ids=1,2,3');
    A(r.status === 200 && r.data.items.length === 3, 'items ' + (r.data.items || []).length);
    const bad = await get('/api/compare?ids=1');
    A(bad.status === 400, 'single id -> ' + bad.status);
  });
  await t('case studies list + detail + related', async () => {
    const r = await get('/api/case-studies');
    A(r.status === 200 && r.data.items.length === 8, 'items ' + (r.data.items || []).length);
    const d = await get('/api/case-studies/himachal-jal-jeevan-case-study');
    A(d.status === 200, 'detail ' + d.status);
    A(Array.isArray(d.data.comments), 'comments array');
    A(Array.isArray(d.data.related), 'related array');
    A(!!d.data.overview, 'overview');
  });
  await t('CSV export (+ filter) with BOM and headers', async () => {
    const r = await get('/api/export/csv');
    A(r.status === 200, 'status ' + r.status);
    A(r.ct.includes('csv'), 'content-type ' + r.ct);
    A(r.data.includes('Solution Title') && r.data.includes('Project Cost (INR)'), 'headers missing');
    A(r.data.includes('Jal Jeevan'), 'seed row missing');
    const raw = await fetch(BASE + '/api/export/csv');
    const buf = Buffer.from(await raw.arrayBuffer());
    A(buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf, 'no UTF-8 BOM');
    const k = await get('/api/export/csv?state=Kerala');
    A(k.data.includes('Kerala') && !k.data.includes('Himachal'), 'state filter broken');
  });
  await t('PDF export is a real PDF', async () => {
    const r = await get('/api/solutions/1/pdf');
    A(r.status === 200, 'status ' + r.status);
    A(r.ct.includes('pdf'), 'content-type ' + r.ct);
    A(Buffer.isBuffer(r.data) && r.data.slice(0, 5).toString() === '%PDF-', 'magic ' + (Buffer.isBuffer(r.data) ? r.data.slice(0, 5) : typeof r.data));
  });
  await t('auth-protected endpoints reject anonymous', async () => {
    A((await get('/api/admin/queue')).status === 401, 'queue');
    A((await get('/api/bookmarks')).status === 401, 'bookmarks');
    A((await post('/api/solutions', {})).status === 401, 'create');
    A((await get('/api/my/solutions')).status === 401, 'my solutions');
  });
  await t('invalid reset token -> valid:false', async () => {
    const r = await get('/api/auth/reset/not-a-real-token');
    A(r.status === 200 && r.data.valid === false, 'status ' + r.status + ' valid ' + r.data.valid);
  });

  /* ------------------------------------------------- register / auth */
  const email = `smoke.${stamp}@example.com`;
  const password = 'Smoke@12345';
  let userId = null;
  await t('register creates account + session', async () => {
    const r = await post('/api/auth/register', {
      name: 'Smoke Tester', email, password, confirm: password,
      role: 'contributor', state: 'Karnataka', organisation: 'Automated Test Suite'
    });
    A(r.status === 201, 'status ' + r.status + ' ' + JSON.stringify(r.data));
    A(typeof r.data.user.id === 'number', 'user.id is ' + typeof r.data.user.id);
    userId = r.data.user.id;
    A(cookie.length > 10, 'no session cookie');
    const me = await get('/api/auth/me');
    A(me.data.user && me.data.user.email === email, 'me mismatch');
  });
  await t('duplicate email rejected (422)', async () => {
    const r = await post('/api/auth/register', { name: 'Dup', email, password, confirm: password });
    A(r.status === 422 && r.data.errors.email, 'status ' + r.status);
  });
  await t('weak password rejected (422)', async () => {
    const r = await post('/api/auth/register', { name: 'Weak', email: `w.${stamp}@example.com`, password: 'short', confirm: 'short' });
    A(r.status === 422 && r.data.errors.password, 'status ' + r.status);
  });
  await t('wrong password -> 401', async () => {
    const r = await post('/api/auth/login', { email, password: 'WrongPass@1' });
    A(r.status === 401, 'status ' + r.status);
  });
  await t('logout clears session', async () => {
    const r = await post('/api/auth/logout', {});
    A(r.status === 200, 'status ' + r.status);
    const me = await get('/api/auth/me');
    A(me.data.user === null, 'still logged in');
  });

  /* -------------------------------------------------------- admin */
  await t('login as demo admin', async () => {
    const r = await post('/api/auth/login', { email: 'admin@sdghub.in', password: 'Admin@123' });
    A(r.status === 200 && r.data.user.role === 'admin', 'status ' + r.status);
  });
  await t('admin queue + users (numeric counts)', async () => {
    const q = await get('/api/admin/queue');
    A(q.status === 200 && Array.isArray(q.data.items) && q.data.items.length >= 42, 'queue ' + (q.data.items || []).length);
    const u = await get('/api/admin/users');
    A(u.status === 200 && u.data.items.length >= 4, 'users ' + (u.data.items || []).length);
    const adminRow = u.data.items.find(x => x.email === 'admin@sdghub.in');
    A(!!adminRow, 'admin row missing');
    A(typeof adminRow.submissions === 'number', 'submissions is ' + typeof adminRow.submissions);
    A(typeof adminRow.comments === 'number', 'comments is ' + typeof adminRow.comments);
  });

  const sol = {
    title: 'Test Suite Solar Irrigation Pumping Solution Alpha',
    description: 'A long enough description for the automated test suite to satisfy the thirty character minimum validation rule.',
    state: 'Karnataka', district: 'Mysuru', department: 'Department of Test Energy',
    sdg_goal: 7, sector: 'Energy', implementation_year: 2021, implementation_duration: '2021 - 2024',
    target_beneficiaries: 15000, challenges: 'Challenge text written by the automated test suite.',
    methodology: 'Methodology text that comfortably exceeds the twenty character validation minimum for tests.',
    technologies: 'Solar panels, drip irrigation, IoT flow sensors',
    project_cost: 12500000, outcomes: 'Outcome measurement text above fifteen characters.',
    results: 'Result text from the automated suite.', lessons: 'Lesson learned by the automated suite.',
    recommendations: 'Recommendation text for other states from the suite.', tags: 'test,solar,irrigation'
  };
  let s1 = null;
  await t('admin creates solution (201 + id number + published)', async () => {
    const r = await post('/api/solutions', sol);
    A(r.status === 201, 'status ' + r.status + ' ' + JSON.stringify(r.data));
    A(typeof r.data.id === 'number', 'id is ' + typeof r.data.id);
    A(r.data.status === 'published', 'status ' + r.data.status);
    s1 = r.data.id;
  });
  await t('invalid solution payload -> 422 with field errors', async () => {
    const r = await post('/api/solutions', { ...sol, title: 'short' });
    A(r.status === 422 && r.data.errors.title, 'status ' + r.status);
  });
  await t('created solution readable + view incremented', async () => {
    const r = await get('/api/solutions/' + s1);
    A(r.status === 200, 'status ' + r.status);
    A(r.data.title === sol.title, 'title mismatch');
    A(typeof r.data.views === 'number' && r.data.views >= 1, 'views ' + r.data.views);
    const anon = await get('/api/solutions/' + s1);
    A(anon.data.views === r.data.views + 1, 'view not incremented');
  });
  await t('post comment (RETURNING id) + appears in detail', async () => {
    const r = await post(`/api/solutions/${s1}/comments`, { body: 'A perfectly valid test comment for the suite.' });
    A(r.status === 201, 'status ' + r.status);
    A(typeof r.data.id === 'number', 'comment id is ' + typeof r.data.id);
    const d = await get('/api/solutions/' + s1);
    A(d.data.comments.length === 1 && d.data.comments[0].body.includes('test comment'), 'comment missing');
  });
  await t('short comment rejected (422)', async () => {
    const r = await post(`/api/solutions/${s1}/comments`, { body: 'hi' });
    A(r.status === 422, 'status ' + r.status);
  });
  await t('bookmark toggle on/off + list', async () => {
    const on = await post('/api/bookmarks', { solution_id: s1 });
    A(on.status === 201 && on.data.bookmarked === true, 'on -> ' + on.status);
    const list = await get('/api/bookmarks');
    A(list.status === 200 && list.data.items.some(i => i.id === s1), 'not in list');
    const off = await post('/api/bookmarks', { solution_id: s1 });
    A(off.status === 200 && off.data.bookmarked === false, 'off -> ' + off.status);
    const list2 = await get('/api/bookmarks');
    A(list2.data.items.length === 0, 'still listed');
  });
  await t('update solution (PUT)', async () => {
    const r = await put('/api/solutions/' + s1, { ...sol, title: 'Test Suite Solar Irrigation Pumping Solution Beta' });
    A(r.status === 200, 'status ' + r.status);
    const d = await get('/api/solutions/' + s1);
    A(d.data.title.includes('Beta'), 'title not updated: ' + d.data.title);
  });
  await t('moderate -> rejected hides from public, publish shows again', async () => {
    const r = await post(`/api/solutions/${s1}/moderate`, { action: 'rejected' });
    A(r.status === 200 && r.data.status === 'rejected', 'status ' + r.status);
    const hidden = await anon(() => get('/api/solutions/' + s1));
    A(hidden.status === 404, 'still visible to public ' + hidden.status);
    await post(`/api/solutions/${s1}/moderate`, { action: 'published' });
    const back = await anon(() => get('/api/solutions/' + s1));
    A(back.status === 200, 'not restored ' + back.status);
  });
  await t('feature toggle', async () => {
    const r = await post(`/api/solutions/${s1}/feature`, {});
    A(r.status === 200 && r.data.is_featured === 1, 'status ' + r.status + ' feat ' + r.data.is_featured);
    const r2 = await post(`/api/solutions/${s1}/feature`, {});
    A(r2.data.is_featured === 0, 'toggle back failed');
  });

  /* --------------------------------------------- contributor flows */
  await t('login as demo contributor', async () => {
    const r = await post('/api/auth/login', { email: 'contributor@sdghub.in', password: 'Contrib@123' });
    A(r.status === 200 && r.data.user.role === 'contributor', 'status ' + r.status);
  });
  let s2 = null;
  await t('contributor creates solution -> pending (not public)', async () => {
    const r = await post('/api/solutions', { ...sol, title: 'Contributor Pending Submission Gamma Gamma' });
    A(r.status === 201 && r.data.status === 'pending', 'status ' + r.status + ' ' + r.data.status);
    s2 = r.data.id;
    const hidden = await anon(() => get('/api/solutions/' + s2));
    A(hidden.status === 404, 'pending visible to public! ' + hidden.status);
    const own = await get('/api/solutions/' + s2);
    A(own.status === 200, 'owner cannot see own ' + own.status);
  });
  await t('contributor cannot delete admin solution (403)', async () => {
    const r = await del('/api/solutions/' + s1);
    A(r.status === 403, 'status ' + r.status);
  });
  await t('my submissions list', async () => {
    const r = await get('/api/my/solutions');
    A(r.status === 200 && r.data.items.some(i => i.id === s2), 'missing own submission');
    A(typeof r.data.items[0].id === 'number', 'id type');
  });
  await t('admin approves contributor submission', async () => {
    await post('/api/auth/login', { email: 'admin@sdghub.in', password: 'Admin@123' });
    const r = await post(`/api/solutions/${s2}/moderate`, { action: 'approved' });
    A(r.status === 200 && r.data.status === 'approved', 'status ' + r.status);
    const visible = await anon(() => get('/api/solutions/' + s2));
    A(visible.status === 200, 'not public after approval ' + visible.status);
  });
  await t('admin changes user role + restores it', async () => {
    const r = await post(`/api/admin/users/${userId}/role`, { role: 'contributor' });
    A(r.status === 200, 'status ' + r.status);
    const back = await post(`/api/admin/users/${userId}/role`, { role: 'user' });
    A(back.status === 200, 'restore ' + back.status);
  });

  /* ------------------------------------- profile + password reset */
  await t('profile update (name/bio) persists', async () => {
    await post('/api/auth/login', { email, password });
    const r = await put('/api/auth/profile', { name: 'Smoke Tester Renamed', state: 'Kerala', organisation: 'Suite', bio: 'Updated by smoke test.' });
    A(r.status === 200, 'status ' + r.status);
    const me = await get('/api/auth/me');
    A(me.data.user.name === 'Smoke Tester Renamed', 'name ' + me.data.user.name);
    A(me.data.user.state === 'Kerala', 'state ' + me.data.user.state);
  });
  await t('profile password mismatch -> 422', async () => {
    const r = await put('/api/auth/profile', { name: 'X Y', password: 'NewPass@123', confirm: 'Different@1' });
    A(r.status === 422 && r.data.errors.confirm, 'status ' + r.status);
  });
  let resetToken = null;
  await t('forgot password issues token + validates it', async () => {
    const r = await post('/api/auth/forgot', { email });
    A(r.status === 200 && r.data.demoLink, 'no demoLink: ' + JSON.stringify(r.data));
    resetToken = r.data.demoLink.split('token=')[1];
    A(!!resetToken, 'no token');
    const v = await get('/api/auth/reset/' + resetToken);
    A(v.status === 200 && v.data.valid === true, 'validate ' + JSON.stringify(v.data));
  });
  await t('reset password works, old password dies, new one logs in', async () => {
    const r = await post('/api/auth/reset', { token: resetToken, password: 'BrandNew@999', confirm: 'BrandNew@999' });
    A(r.status === 200, 'reset ' + r.status + ' ' + JSON.stringify(r.data));
    await post('/api/auth/logout', {});
    const old = await post('/api/auth/login', { email, password });
    A(old.status === 401, 'old password still works!');
    const neu = await post('/api/auth/login', { email, password: 'BrandNew@999' });
    A(neu.status === 200, 'new password failed ' + neu.status);
  });

  /* --------------------------------------------------- cleanup */
  await t('admin deletes both test solutions', async () => {
    await post('/api/auth/login', { email: 'admin@sdghub.in', password: 'Admin@123' });
    A((await del('/api/solutions/' + s1)).status === 200, 'delete s1');
    A((await del('/api/solutions/' + s2)).status === 200, 'delete s2');
    A((await get('/api/solutions/' + s1)).status === 404, 's1 still there');
    A((await get('/api/solutions/' + s2)).status === 404, 's2 still there');
  });
  await t('stats still numeric after all operations', async () => {
    const r = await get('/api/stats');
    A(typeof r.data.total === 'number' && r.data.total >= 42, 'total ' + r.data.total + ' (' + typeof r.data.total + ')');
    A(typeof r.data.beneficiaries === 'number', 'beneficiaries type');
    const d = await get('/api/dashboard');
    A(typeof d.data.byState[0].beneficiaries === 'number', 'byState.beneficiaries type');
    A(typeof d.data.byState[0].cost === 'number', 'byState.cost type');
  });
}

async function main() {
  console.log(`\n=== SDG smoke test [${MODE}] on port ${PORT} ===`);
  if (MODE === 'sqlite') { try { fs.unlinkSync(TMP_DB); } catch {} }
  const env = { ...process.env, PORT: String(PORT) };
  let extraArgs = [];
  if (MODE === 'pglite') env.DATABASE_URL = 'pglite://';
  else if (MODE === 'neon') {
    if (!/^postgres(ql)?:\/\//.test(env.DATABASE_URL || '')) {
      console.log('NEON mode needs DATABASE_URL=postgresql://... in the environment');
      process.exit(2);
    }
    /* some local resolvers refuse *.aws.neon.tech - preload a shim that
       resolves those names via 8.8.8.8 */
    extraArgs = ['-r', path.join(__dirname, 'dns_neon_shim.js')];
  } else { delete env.DATABASE_URL; env.SDG_DB_PATH = TMP_DB; }
  env.GOOGLE_SITE_VERIFICATION = 'smoke-verify-token-123';

  const child = spawn(process.execPath, [...extraArgs, 'server.js'], { cwd: PROJECT, env, stdio: ['ignore', 'pipe', 'pipe'] });
  let log = '';
  child.stdout.on('data', d => { log += d; });
  child.stderr.on('data', d => { log += d; });

  let crashed = null;
  try {
    await waitForServer(child);
    await suite();
  } catch (e) {
    crashed = e;
  } finally {
    try { child.kill(); } catch {}
  }

  /* neon runs against the shared persistent DB - remove the rows this suite
     created (test user + their sessions) so repeated runs leave no residue */
  if (MODE === 'neon' && !crashed) {
    try {
      require(path.join(__dirname, 'dns_neon_shim.js')); // local DNS workaround
      const dbMod = require(path.join(PROJECT, 'server', 'db'));
      await dbMod.seedIfEmpty();
      const smokeUsers = await dbMod.db
        .prepare("SELECT id FROM users WHERE email LIKE 'smoke.%@example.com'")
        .all();
      for (const u of smokeUsers) {
        await dbMod.db.prepare('DELETE FROM sessions WHERE user_id=?').run(u.id);
        await dbMod.db.prepare('DELETE FROM bookmarks WHERE user_id=?').run(u.id);
        await dbMod.db.prepare('DELETE FROM comments WHERE user_id=?').run(u.id);
        await dbMod.db.prepare('DELETE FROM users WHERE id=?').run(u.id);
      }
      console.log(`  cleanup: removed ${smokeUsers.length} test user(s) + sessions`);
    } catch (e) {
      console.log('  cleanup warning: ' + e.message);
    }
  }

  console.log(`\n=== RESULT [${MODE}]: ${pass} passed, ${fails.length} failed ===`);
  if (fails.length) fails.forEach(f => console.log('   x ' + f));
  if (crashed) {
    console.log('\nRUNNER ERROR: ' + crashed.message);
    console.log('--- server log (last 60 lines) ---');
    console.log(log.split('\n').slice(-60).join('\n'));
  }
  process.exit(fails.length || crashed ? 1 : 0);
}

main().catch(e => { console.error(e); process.exit(1); });
