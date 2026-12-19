/* ============================================================
   SDG Knowledge Hub - shared frontend helpers
   Provides: nav/footer rendering, API client, toasts, cards,
   formatting, compare tray, auth state.
   ============================================================ */
window.SDG = window.SDG || {};

/* ------------------------------------------------------------ API */
SDG.api = async function (path, opts = {}) {
  const res = await fetch(path, {
    headers: { 'Content-Type': 'application/json', ...(opts.headers || {}) },
    ...opts,
    body: opts.body && typeof opts.body !== 'string' ? JSON.stringify(opts.body) : opts.body
  });
  let data = {};
  try { data = await res.json(); } catch (e) { data = { error: 'Unexpected server response' }; }
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status; err.data = data; throw err;
  }
  return data;
};

/* ------------------------------------------------------------ toast */
SDG.toast = function (message, type = 'ok') {
  let stack = document.querySelector('.toast-stack');
  if (!stack) { stack = document.createElement('div'); stack.className = 'toast-stack'; document.body.appendChild(stack); }
  const el = document.createElement('div');
  el.className = 'toast-sdg' + (type === 'err' ? ' err' : '');
  el.innerHTML = `<i class="bi ${type === 'err' ? 'bi-exclamation-circle' : 'bi-check-circle-fill'}"></i> ${SDG.esc(message)}`;
  stack.appendChild(el);
  setTimeout(() => { el.style.opacity = '0'; el.style.transition = 'opacity .3s'; setTimeout(() => el.remove(), 320); }, 3400);
};

/* ------------------------------------------------------------ utils */
SDG.esc = function (s) {
  return String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
};
SDG.inr = function (n) {
  n = Number(n || 0);
  if (n >= 10000000) return '₹' + (n / 10000000).toFixed(n % 10000000 === 0 ? 0 : 2) + ' Cr';
  if (n >= 100000) return '₹' + (n / 100000).toFixed(n % 100000 === 0 ? 0 : 2) + ' L';
  return '₹' + n.toLocaleString('en-IN');
};
SDG.num = n => Number(n || 0).toLocaleString('en-IN');
SDG.date = d => {
  if (!d) return '—';
  const dt = new Date(String(d).replace(' ', 'T'));
  return isNaN(dt) ? d : dt.toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
SDG.params = obj => {
  const p = new URLSearchParams();
  Object.entries(obj || {}).forEach(([k, v]) => { if (v !== '' && v != null && v !== undefined) p.set(k, v); });
  return p.toString();
};
SDG.qs = (k, fallback = '') => new URLSearchParams(location.search).get(k) || fallback;
SDG.sdgs = [];
SDG.states = [];
SDG.sectors = [];
SDG.stateIds = {};
SDG.user = window.__USER__ || null;

SDG.sdg = id => SDG.sdgs.find(s => Number(s.id) === Number(id)) || { id, name: 'SDG ' + id, color: '#0b4f8a' };
SDG.sdgBadge = id => {
  const g = SDG.sdg(id);
  return `<span class="sdg-chip" style="background:${g.color}"><i class="bi bi-bullseye"></i> SDG ${g.id}</span>`;
};

/* ------------------------------------------------------- compare tray */
SDG.compare = {
  key: 'sdg_compare',
  list() { try { return JSON.parse(localStorage.getItem(this.key) || '[]'); } catch { return []; } },
  has(id) { return this.list().some(x => Number(x.id) === Number(id)); },
  add(item) {
    const l = this.list();
    if (l.some(x => Number(x.id) === Number(item.id))) return SDG.toast('Already in your comparison.', 'err');
    if (l.length >= 4) return SDG.toast('You can compare up to 4 solutions at a time.', 'err');
    l.push(item); localStorage.setItem(this.key, JSON.stringify(l));
    SDG.toast(`Added to compare (${l.length})`); SDG.renderCompareBar();
  },
  remove(id) {
    const l = this.list().filter(x => Number(x.id) !== Number(id));
    localStorage.setItem(this.key, JSON.stringify(l)); SDG.renderCompareBar();
    if (document.body.dataset.page === 'compare') location.reload();
  },
  clear() { localStorage.removeItem(this.key); SDG.renderCompareBar(); if (document.body.dataset.page === 'compare') location.reload(); },
  toggle(item) { this.has(item.id) ? this.remove(item.id) : this.add(item); }
};
SDG.renderCompareBar = function () {
  const l = SDG.compare.list();
  let bar = document.getElementById('compare-tray');
  if (!bar) {
    bar = document.createElement('div');
    bar.id = 'compare-tray';
    bar.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:18px;z-index:1500;background:#062f55;color:#fff;' +
      'border-radius:14px;box-shadow:0 14px 40px rgba(6,47,85,.45);padding:10px 16px;display:none;align-items:center;gap:12px;' +
      'font-size:14px;max-width:94vw;flex-wrap:wrap;justify-content:center;';
    document.body.appendChild(bar);
  }
  if (!l.length) { bar.style.display = 'none'; return; }
  bar.style.display = 'flex';
  bar.innerHTML = `<i class="bi bi-columns-gap"></i> <strong>${l.length}</strong> selected
    <span style="opacity:.7;font-size:12.5px">(${l.map(x => SDG.esc(x.title.slice(0, 18)) + '…').join(', ')})</span>
    <a href="/compare" class="btn btn-green btn-sm">Compare now</a>
    <button class="btn btn-sm btn-ghost" onclick="SDG.compare.clear()">Clear</button>`;
};

/* ------------------------------------------------------- nav + footer */
const NAV_ITEMS = [
  ['/', 'Home'], ['/explore', 'Explore Solutions'], ['/compare', 'Compare'],
  ['/case-studies', 'Case Studies'], ['/map', 'India Map'], ['/add-solution', 'Add Solution'],
  ['/higgsfield', 'Higgsfield AI'], ['/dashboard', 'Dashboard'], ['/about', 'About Us']
];

SDG.renderChrome = function () {
  const active = '/' + (document.body.dataset.page || '');
  const user = SDG.user;
  const nav = document.getElementById('main-nav');
  if (nav) {
    nav.innerHTML = `
    <div class="top-strip">
      <div class="container">
        <span><i class="bi bi-geo-alt-fill"></i> Government of India &middot; Sustainable Development Goals Knowledge Platform</span>
        <span class="demo-badge"><i class="bi bi-flask"></i> Demonstration portal &middot; sample data</span>
      </div>
    </div>
    <nav class="navbar-sdg">
      <div class="container">
        <a class="brand" href="/">
          <span class="brand-mark">SDG</span>
          <span>
            <span class="brand-name">SDG Knowledge Hub</span><br>
            <span class="brand-sub">India &middot; Discover &middot; Compare &middot; Reuse</span>
          </span>
        </a>
        <button class="nav-toggle" aria-label="Menu" onclick="document.getElementById('nav-links').classList.toggle('open')">
          <i class="bi bi-list"></i>
        </button>
        <div class="nav-links" id="nav-links">
          ${NAV_ITEMS.map(([href, label]) => `<a href="${href}" class="${active === href ? 'active' : ''}">${label}</a>`).join('')}
        </div>
        <div class="nav-actions">
          ${user ? `
            ${user.role === 'admin' ? `<a href="/admin" class="btn btn-sm btn-ghost desktop-only"><i class="bi bi-shield-lock"></i> Admin</a>` : ''}
            <div class="dropdown desktop-only">
              <button class="btn btn-ghost btn-sm dropdown-toggle" data-bs-toggle="dropdown" style="display:flex;align-items:center;gap:8px">
                <span class="avatar" style="width:26px;height:26px;flex:0 0 26px;font-size:12px">${SDG.esc(user.name[0])}</span>
                ${SDG.esc(user.name.split(' ')[0])}
              </button>
              <ul class="dropdown-menu dropdown-menu-end">
                <li><a class="dropdown-item" href="/profile"><i class="bi bi-person me-2"></i>My profile</a></li>
                <li><a class="dropdown-item" href="/dashboard"><i class="bi bi-speedometer2 me-2"></i>Dashboard</a></li>
                ${user.role === 'admin' ? `<li><a class="dropdown-item" href="/admin"><i class="bi bi-shield-lock me-2"></i>Admin panel</a></li>` : ''}
                <li><hr class="dropdown-divider"></li>
                <li><a class="dropdown-item" href="#" onclick="SDG.logout();return false"><i class="bi bi-box-arrow-right me-2"></i>Log out</a></li>
              </ul>
            </div>` : `
            <a href="/login" class="btn btn-sm btn-outline-blue desktop-only">Log in</a>
            <a href="/register" class="btn btn-sm btn-blue">Register</a>`}
        </div>
      </div>
    </nav>`;
  }

  const foot = document.getElementById('main-footer');
  if (foot) {
    foot.innerHTML = `
    <footer class="footer-sdg">
      <div class="container">
        <div class="row g-4">
          <div class="col-lg-4 col-md-6">
            <div class="brand mb-3"><span class="brand-mark">SDG</span>
              <span><span class="brand-name" style="color:#fff">SDG Knowledge Hub</span><br>
              <span class="brand-sub" style="color:#93aec7">India</span></span></div>
            <p style="font-size:14px;max-width:340px">A shared knowledge library where Sustainable Development Goal
            solutions and successful initiatives from Indian states can be stored, searched, compared and reused
            by governments, researchers, students and civil society.</p>
            <div class="pill-row mt-2">
              <span class="tag" style="background:rgba(255,255,255,.14);color:#dbe9f7">17 SDG Goals</span>
              <span class="tag" style="background:rgba(255,255,255,.14);color:#dbe9f7">36 States &amp; UTs</span>
              <span class="tag" style="background:rgba(255,255,255,.14);color:#dbe9f7">Open Knowledge</span>
            </div>
          </div>
          <div class="col-lg-2 col-md-6 col-6">
            <h6>Explore</h6>
            <a href="/explore">All solutions</a><a href="/map">India map</a>
            <a href="/case-studies">Case studies</a><a href="/compare">Compare</a>
            <a href="/higgsfield">Higgsfield AI studio</a>
          </div>
          <div class="col-lg-2 col-md-6 col-6">
            <h6>Participate</h6>
            <a href="/add-solution">Add a solution</a><a href="/register">Register</a>
            <a href="/login">Log in</a><a href="/dashboard">Dashboard</a>
          </div>
          <div class="col-lg-2 col-md-6 col-6">
            <h6>Information</h6>
            <a href="/about">About us</a><a href="/about#roles">User roles</a>
            <a href="/about#faq">FAQ</a><a href="/admin">Admin</a>
          </div>
          <div class="col-lg-2 col-md-6 col-6">
            <h6>Contact</h6>
            <a href="mailto:help@sdghub.in"><i class="bi bi-envelope me-2"></i>help@sdghub.in</a>
            <a href="tel:+911140000000"><i class="bi bi-telephone me-2"></i>+91 11 4000 0000</a>
            <span style="font-size:14px;display:block;padding:3.5px 0"><i class="bi bi-clock me-2"></i>Mon-Fri, 9:30-18:00</span>
          </div>
        </div>
        <div class="footer-bottom d-flex justify-content-between flex-wrap gap-2">
          <span>&copy; ${new Date().getFullYear()} SDG Knowledge Hub - India (demonstration project).</span>
          <span><i class="bi bi-info-circle me-1"></i>All solution records on this site are demonstration data.</span>
        </div>
      </div>
    </footer>`;
  }

  const note = document.getElementById('demo-note');
  if (note && !note.innerHTML.trim()) {
    note.innerHTML = `<div class="demo-note"><i class="bi bi-exclamation-triangle-fill me-1"></i>
      <strong>Demonstration data:</strong> every solution, case study, cost and outcome on this portal is sample
      content created to demonstrate the platform. It is not official government data.</div>`;
  }
  SDG.renderCompareBar();
};

SDG.logout = async function () {
  try { await SDG.api('/api/auth/logout', { method: 'POST' }); } catch (e) {}
  SDG.user = null; window.__USER__ = null;
  SDG.toast('You have been logged out.');
  setTimeout(() => location.href = '/', 500);
};

/* -------------------------------------------------------- page pieces */
SDG.solutionCard = function (s, opts = {}) {
  const g = SDG.sdg(s.sdg_goal);
  const img = s.image
    ? `<img src="${SDG.esc(s.image)}" alt="" onerror="this.style.display='none'">`
    : `<div style="font-size:44px;opacity:.5"><i class="bi bi-globe-asia-australia"></i></div>`;
  const inCompare = SDG.compare.has(s.id);
  return `
  <div class="card-solution">
    <div class="card-thumb">
      ${img}
      ${SDG.sdgBadge(s.sdg_goal)}
      ${s.is_featured ? `<span class="sdg-chip" style="background:#f0a202;right:10px;left:auto"><i class="bi bi-star-fill"></i> Featured</span>` : ''}
    </div>
    <div class="card-body">
      <div class="card-meta">
        <span><i class="bi bi-geo-alt-fill"></i>${SDG.esc(s.district ? s.district + ', ' + s.state : s.state)}</span>
        <span><i class="bi bi-calendar3"></i>${SDG.esc(s.implementation_year || '—')}</span>
      </div>
      <h3 class="card-title"><a href="/explore?id=${s.id}">${SDG.esc(s.title)}</a></h3>
      <div class="pill-row">
        <span class="tag tag-green">${SDG.esc(s.sector)}</span>
        ${s.status && !['published', 'approved'].includes(s.status) ? `<span class="tag ${s.status === 'rejected' ? 'tag-red' : 'tag-amber'}">${SDG.esc(s.status)}</span>` : ''}
      </div>
      <p class="card-desc">${SDG.esc(s.description || s.outcomes || '')}</p>
      <div class="card-meta">
        <span title="Target beneficiaries"><i class="bi bi-people-fill"></i>${SDG.num(s.target_beneficiaries)}</span>
        <span title="Project cost"><i class="bi bi-cash-coin"></i>${SDG.inr(s.project_cost)}</span>
        <span title="Views"><i class="bi bi-eye"></i>${SDG.num(s.views || 0)}</span>
      </div>
      <div class="card-foot">
        <a class="btn btn-sm btn-blue" href="/explore?id=${s.id}"><i class="bi bi-eye me-1"></i>View details</a>
        <label class="d-flex align-items-center gap-2" style="font-size:12.6px;color:var(--muted);cursor:pointer">
          <input class="compare-check" type="checkbox" ${inCompare ? 'checked' : ''}
            onchange="SDG.compare.toggle({id:${s.id},title:${JSON.stringify(String(s.title)).replace(/"/g, '&quot;')}})">
          Compare
        </label>
      </div>
    </div>
  </div>`;
};

SDG.loading = (label = 'Loading…') => `<div class="loading"><div class="spinner"></div>${SDG.esc(label)}</div>`;

SDG.empty = (icon = 'bi-inbox', title = 'Nothing here yet', msg = '') => `
  <div class="empty-state"><i class="bi ${icon}"></i>
    <h5 style="color:var(--blue-900)">${SDG.esc(title)}</h5>
    <p class="mb-0">${SDG.esc(msg)}</p></div>`;

SDG.pager = function (page, pages, onPage) {
  if (pages <= 1) return '';
  let out = '<nav><ul class="pagination justify-content-center mb-0">';
  const btn = (p, label, dis, act) => `<li class="page-item ${dis ? 'disabled' : ''}">
    <a class="page-link" href="#" ${act ? `data-p="${p}"` : ''}>${label}</a></li>`;
  out += btn(page - 1, '&laquo;', page <= 1, true);
  for (let i = 1; i <= pages; i++) {
    if (i === 1 || i === pages || Math.abs(i - page) <= 2) out += btn(i, i, false, true);
    else if (Math.abs(i - page) === 3) out += `<li class="page-item disabled"><span class="page-link">…</span></li>`;
  }
  out += btn(page + 1, '&raquo;', page >= pages, true);
  out += '</ul></nav>';
  return out;
};

SDG.initPage = async function (page) {
  document.body.dataset.page = page;
  try {
    const meta = await SDG.api('/api/meta');
    SDG.sdgs = meta.sdgs; SDG.states = meta.states; SDG.sectors = meta.sectors; SDG.stateIds = meta.stateIds || {};
  } catch (e) { console.warn('meta failed', e); }
  try { const me = await SDG.api('/api/auth/me'); SDG.user = me.user; window.__USER__ = me.user; } catch (e) {}
  SDG.renderChrome();
};

window.addEventListener('DOMContentLoaded', () => { if (!document.body.dataset.page) SDG.renderChrome(); });
