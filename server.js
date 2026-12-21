/* =====================================================================
   SDG Knowledge Hub - India  |  Backend server (Node.js, zero dependencies)
   Serves the frontend, a REST API, session auth, file uploads, PDF & CSV.
   Run:  node server.js     (then open http://localhost:3000)
   ===================================================================== */
const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const crypto = require('crypto');
const { URL } = require('url');

const { db, hashPassword, verifyPassword, publicUser, seedIfEmpty, DB_LABEL } = require('./server/db');
const { STATES, SDGS, SECTORS, STATUSES } = require('./server/constants');

const PORT = process.env.PORT || 3000;
const ROOT = __dirname;
const PUBLIC = path.join(ROOT, 'public');
/* On Vercel the deployment filesystem is read-only, so uploads live in /tmp
   (per-instance, reset on cold start — fine for this demonstration build). */
const ON_VERCEL = !!process.env.VERCEL;
const UPLOADS = ON_VERCEL ? path.join(os.tmpdir(), 'sdg-uploads') : path.join(PUBLIC, 'uploads');
const DEMO_NOTICE = 'Demonstration data — sample records created for this project; not official government statistics.';

/* ------------------------------------------------------------- bootstrap
   Boot is async (PostgreSQL/Neon connects and creates its schema on first
   use); every request awaits it before touching the database. */
const boot = seedIfEmpty();
boot.catch(err => console.error('[db] boot failed:', (err && err.message) || err));
if (!fs.existsSync(UPLOADS)) fs.mkdirSync(UPLOADS, { recursive: true });

/* ---------------------------------------------------------- small utils */
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.gif': 'image/gif', '.webp': 'image/webp', '.ico': 'image/x-icon', '.pdf': 'application/pdf',
  '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8', '.woff2': 'font/woff2',
  '.xml': 'application/xml; charset=utf-8'
};
const esc = s => String(s == null ? '' : s)
  .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
const inr = n => '₹' + Number(n || 0).toLocaleString('en-IN');

function json(res, data, code = 200) {
  const body = JSON.stringify(data);
  res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Content-Length': Buffer.byteLength(body) });
  res.end(body);
}
function html(res, content, code = 200) {
  res.writeHead(code, { 'Content-Type': 'text/html; charset=utf-8', 'Content-Length': Buffer.byteLength(content) });
  res.end(content);
}
function readBody(req, limit = 8 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > limit) { reject(new Error('Payload too large')); req.destroy(); return; } chunks.push(c); });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}
async function readJson(req) {
  if (req.__parsedBody !== undefined) return req.__parsedBody;
  const buf = await readBody(req);
  let obj = {};
  try { obj = buf.length ? JSON.parse(buf.toString('utf8')) : {}; }
  catch { throw new Error('Invalid JSON payload'); }
  req.__parsedBody = obj;
  return obj;
}

/* -------------------------------------------------------------- sessions */
function parseCookies(req) {
  const out = {};
  (req.headers.cookie || '').split(';').forEach(p => {
    const i = p.indexOf('='); if (i > -1) out[p.slice(0, i).trim()] = decodeURIComponent(p.slice(i + 1).trim());
  });
  return out;
}
async function createSession(res, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + 7 * 24 * 3600 * 1000;
  await await db.prepare('INSERT INTO sessions (token,user_id,expires_at) VALUES (?,?,?)').run(token, userId, expires);
  res.setHeader('Set-Cookie', `sdg_session=${token}; HttpOnly; Path=/; Max-Age=${7 * 24 * 3600}; SameSite=Lax`);
}
async function currentUser(req) {
  const token = parseCookies(req).sdg_session;
  if (!token) return null;
  const row = await await db.prepare(`SELECT u.* FROM sessions s JOIN users u ON u.id=s.user_id
                         WHERE s.token=? AND s.expires_at > ?`).get(token, Date.now());
  return row || null;
}
async function destroySession(req, res) {
  const token = parseCookies(req).sdg_session;
  if (token) await await db.prepare('DELETE FROM sessions WHERE token=?').run(token);
  res.setHeader('Set-Cookie', 'sdg_session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax');
}

/* --------------------------------------------------------- auth helpers */
async function requireAuth(req, res, roles) {
  const u = await currentUser(req);
  if (!u) { json(res, { error: 'Authentication required' }, 401); return null; }
  if (roles && !roles.includes(u.role)) { json(res, { error: 'Insufficient permissions' }, 403); return null; }
  return u;
}

/* -------------------------------------------------------- upload parser */
function parseMultipart(buf, contentType) {
  const m = /boundary=(?:"([^"]+)"|([^;]+))/i.exec(contentType || '');
  if (!m) return { fields: {}, files: [] };
  const boundary = Buffer.from('--' + (m[1] || m[2]).trim());
  const fields = {}; const files = [];
  let start = buf.indexOf(boundary);
  while (start !== -1) {
    const next = buf.indexOf(boundary, start + boundary.length);
    if (next === -1) break;
    let part = buf.slice(start + boundary.length, next);
    // strip leading CRLF and trailing CRLF
    if (part.slice(0, 2).toString() === '\r\n') part = part.slice(2);
    if (part.slice(-2).toString() === '\r\n') part = part.slice(0, -2);
    const headEnd = part.indexOf('\r\n\r\n');
    if (headEnd !== -1) {
      const head = part.slice(0, headEnd).toString('utf8');
      const body = part.slice(headEnd + 4);
      const nameM = /name="([^"]*)"/i.exec(head);
      const fileM = /filename="([^"]*)"/i.exec(head);
      const typeM = /content-type:\s*([^\r\n]+)/i.exec(head);
      const name = nameM ? nameM[1] : '';
      if (fileM && fileM[1]) {
        files.push({ field: name, filename: path.basename(fileM[1]), type: typeM ? typeM[1].trim() : '', data: body });
      } else {
        fields[name] = body.toString('utf8');
      }
    }
    start = next;
  }
  return { fields, files };
}
const SAFE_NAME = n => n.replace(/[^\w.\- ]+/g, '_').replace(/\s+/g, '_').slice(-80);

/* --------------------------------------------------------------- routes */
const routes = [];
const on = (method, pattern, handler) => { const { re, keys } = compile(pattern); routes.push({ method, handler, re, keys }); };
function compile(pattern) {
  const keys = [];
  const re = new RegExp('^' + pattern.replace(/:[^/]+/g, m => { keys.push(m.slice(1)); return '([^/]+)'; }) + '$');
  return { re, keys };
}

/* ============================== API ============================== */

/* ---- meta ---- */
on('GET', '/api/meta', (ctx) => {
  json(ctx.res, {
    states: STATES, sdgs: SDGS, sectors: SECTORS, statuses: STATUSES, demoNotice: DEMO_NOTICE,
    stateIds: require('./server/constants').STATE_IDS
  });
});

/* ---- stats (homepage + dashboard) ---- */
on('GET', '/api/stats', async (ctx) => {
  const published = (await db.prepare(`SELECT COUNT(*) c FROM solutions WHERE status IN ('approved','published')`).get()).c;
  const total = (await db.prepare('SELECT COUNT(*) c FROM solutions').get()).c;
  const states = (await db.prepare(`SELECT COUNT(DISTINCT state) c FROM solutions WHERE status IN ('approved','published')`).get()).c;
  const goals = (await db.prepare(`SELECT COUNT(DISTINCT sdg_goal) c FROM solutions WHERE status IN ('approved','published')`).get()).c;
  const cs = (await db.prepare(`SELECT COUNT(*) c FROM case_studies WHERE status='published'`).get()).c;
  const ben = (await db.prepare(`SELECT COALESCE(SUM(target_beneficiaries),0) c FROM solutions WHERE status IN ('approved','published')`).get()).c;
  const cost = (await db.prepare(`SELECT COALESCE(SUM(project_cost),0) c FROM solutions WHERE status IN ('approved','published')`).get()).c;
  json(ctx.res, { published, total, states, goals, caseStudies: cs, beneficiaries: ben, totalCost: cost, demoNotice: DEMO_NOTICE });
});

/* ---- dashboard analytics ---- */
on('GET', '/api/dashboard', async (ctx) => {
  const byState = await db.prepare(`SELECT state, COUNT(*) value, COALESCE(SUM(target_beneficiaries),0) beneficiaries,
      COALESCE(SUM(project_cost),0) cost FROM solutions WHERE status IN ('approved','published')
      GROUP BY state ORDER BY value DESC`).all();
  const bySdg = await db.prepare(`SELECT sdg_goal label, COUNT(*) value FROM solutions
      WHERE status IN ('approved','published') GROUP BY sdg_goal ORDER BY sdg_goal`).all();
  const bySector = await db.prepare(`SELECT sector label, COUNT(*) value FROM solutions
      WHERE status IN ('approved','published') GROUP BY sector ORDER BY value DESC`).all();
  const byYear = await db.prepare(`SELECT implementation_year label, COUNT(*) value, COALESCE(SUM(target_beneficiaries),0) beneficiaries
      FROM solutions WHERE status IN ('approved','published') AND implementation_year IS NOT NULL
      GROUP BY implementation_year ORDER BY implementation_year`).all();
  const costBands = await db.prepare(`SELECT CASE
      WHEN project_cost < 200000000 THEN 'Under ₹20 Cr'
      WHEN project_cost < 500000000 THEN '₹20-50 Cr'
      WHEN project_cost < 1000000000 THEN '₹50-100 Cr'
      ELSE 'Over ₹100 Cr' END label, COUNT(*) value
      FROM solutions WHERE status IN ('approved','published') GROUP BY label ORDER BY value DESC`).all();
  const totals = await db.prepare(`SELECT COUNT(*) solutions, COALESCE(SUM(target_beneficiaries),0) beneficiaries,
      COALESCE(SUM(project_cost),0) cost, COUNT(DISTINCT state) states, COUNT(DISTINCT sdg_goal) goals
      FROM solutions WHERE status IN ('approved','published')`).get();
  const statusCounts = await db.prepare('SELECT status label, COUNT(*) value FROM solutions GROUP BY status').all();
  const recent = await db.prepare(`SELECT id,title,state,sdg_goal,sector,implementation_year,status,created_at,views,target_beneficiaries,project_cost,image
      FROM solutions ORDER BY id DESC LIMIT 8`).all();
  json(ctx.res, { byState, bySdg, bySector, byYear, costBands, totals, statusCounts, recent, demoNotice: DEMO_NOTICE });
});

/* ---- solutions list / search / filter ---- */
on('GET', '/api/solutions', async (ctx) => {
  const q = ctx.query;
  const where = []; const params = [];
  const isAdminish = ctx.user && (ctx.user.role === 'admin');
  const vis = q.all === '1' && isAdminish ? '' : `s.status IN ('approved','published')`;
  if (vis) where.push(vis);

  if (q.q) {
    const like = `%${q.q.trim()}%`;
    where.push(`(s.title LIKE ? OR s.description LIKE ? OR s.tags LIKE ? OR s.state LIKE ?
                OR s.district LIKE ? OR s.department LIKE ? OR s.sector LIKE ?
                OR s.methodology LIKE ? OR s.outcomes LIKE ? OR s.technologies LIKE ?)`);
    for (let i = 0; i < 10; i++) params.push(like);
  }
  if (q.state) { where.push('s.state = ?'); params.push(q.state); }
  if (q.district) { where.push('s.district = ?'); params.push(q.district); }
  if (q.sdg) { where.push('s.sdg_goal = ?'); params.push(Number(q.sdg)); }
  if (q.sector) { where.push('s.sector = ?'); params.push(q.sector); }
  if (q.year) { where.push('s.implementation_year = ?'); params.push(Number(q.year)); }
  if (q.yearFrom) { where.push('s.implementation_year >= ?'); params.push(Number(q.yearFrom)); }
  if (q.yearTo) { where.push('s.implementation_year <= ?'); params.push(Number(q.yearTo)); }
  if (q.costMin) { where.push('s.project_cost >= ?'); params.push(Number(q.costMin)); }
  if (q.costMax) { where.push('s.project_cost <= ?'); params.push(Number(q.costMax)); }
  if (q.status) { where.push('s.status = ?'); params.push(q.status); }
  if (q.benefMin) { where.push('s.target_beneficiaries >= ?'); params.push(Number(q.benefMin)); }

  const clause = where.length ? 'WHERE ' + where.join(' AND ') : '';
  const sortMap = {
    newest: 's.id DESC', oldest: 's.id ASC', costHigh: 's.project_cost DESC',
    costLow: 's.project_cost ASC', beneficiaries: 's.target_beneficiaries DESC',
    year: 's.implementation_year DESC', title: 'LOWER(s.title) ASC', popular: 's.views DESC'
  };
  const order = sortMap[q.sort] || 's.id DESC';
  const limit = Math.min(Math.max(parseInt(q.limit || 12, 10), 1), 100);
  const page = Math.max(parseInt(q.page || 1, 10), 1);
  const total = (await db.prepare(`SELECT COUNT(*) c FROM solutions s ${clause}`).get(...params)).c;
  const rows = await db.prepare(`SELECT s.id,s.title,s.description,s.state,s.district,s.department,s.sdg_goal,s.sector,
        s.implementation_year,s.implementation_duration,s.target_beneficiaries,s.project_cost,s.status,
        s.tags,s.image,s.views,s.is_featured,s.created_at,s.technologies,s.outcomes
        FROM solutions s ${clause} ORDER BY ${order} LIMIT ? OFFSET ?`)
    .all(...params, limit, (page - 1) * limit);

  json(ctx.res, { total, page, pages: Math.max(1, Math.ceil(total / limit)), limit, items: rows, demoNotice: DEMO_NOTICE });
});

/* ---- single solution ---- */
on('GET', '/api/solutions/:id', async (ctx) => {
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT * FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Solution not found' }, 404);
  const isOwner = ctx.user && (ctx.user.id === s.created_by);
  const isStaff = ctx.user && ['admin', 'contributor'].includes(ctx.user.role);
  if (!['approved', 'published'].includes(s.status) && !isOwner && !isStaff)
    return json(ctx.res, { error: 'Solution not found or not published' }, 404);

  await db.prepare('UPDATE solutions SET views = views + 1 WHERE id=?').run(id);
  const docs = await db.prepare('SELECT id,filename,kind,path FROM documents WHERE solution_id=?').all(id);
  const comments = await db.prepare('SELECT id,name,body,created_at FROM comments WHERE solution_id=? ORDER BY id DESC').all(id);
  const cs = await db.prepare('SELECT slug,title FROM case_studies WHERE solution_id=? AND status=?').get(id, 'published');
  const bookmarked = ctx.user
    ? !!await db.prepare('SELECT 1 FROM bookmarks WHERE user_id=? AND solution_id=?').get(ctx.user.id, id) : false;
  const related = await db.prepare(`SELECT id,title,state,sdg_goal,sector,image,project_cost,target_beneficiaries
      FROM solutions WHERE id<>? AND status IN ('approved','published')
        AND (sdg_goal=? OR sector=? OR state=?) ORDER BY
        CASE WHEN sector=? THEN 0 WHEN sdg_goal=? THEN 1 ELSE 2 END, views DESC LIMIT 4`)
    .all(id, s.sdg_goal, s.sector, s.state, s.sector, s.sdg_goal);
  json(ctx.res, { ...s, views: s.views + 1, documents: docs, comments, caseStudy: cs, bookmarked, related, demoNotice: DEMO_NOTICE });
});

/* ---- create (contributor/admin) ---- */
const SOL_FIELDS = ['title', 'description', 'state', 'district', 'department', 'sdg_goal', 'sector',
  'implementation_year', 'implementation_duration', 'target_beneficiaries', 'challenges', 'methodology',
  'technologies', 'project_cost', 'outcomes', 'results', 'lessons', 'recommendations', 'tags'];

function validateSolution(d) {
  const errors = {};
  /* accept "1,50,00,000" style input - strip separators so numeric checks & inserts see a clean value */
  ['sdg_goal', 'implementation_year', 'target_beneficiaries', 'project_cost'].forEach(k => {
    if (d[k] !== undefined && d[k] !== null && d[k] !== '') d[k] = String(d[k]).replace(/[,\s]/g, '');
  });
  if (!d.title || d.title.trim().length < 8) errors.title = 'Title must be at least 8 characters.';
  if (!d.description || d.description.trim().length < 30) errors.description = 'Description must be at least 30 characters.';
  if (!d.state || !STATES.includes(d.state)) errors.state = 'Please select a valid state / union territory.';
  if (!d.sdg_goal || Number(d.sdg_goal) < 1 || Number(d.sdg_goal) > 17) errors.sdg_goal = 'Select an SDG goal between 1 and 17.';
  if (!d.sector || !SECTORS.includes(d.sector)) errors.sector = 'Please select a valid sector.';
  const y = Number(d.implementation_year);
  if (!y || y < 1950 || y > new Date().getFullYear()) errors.implementation_year = 'Enter a valid implementation year (1950 - ' + new Date().getFullYear() + ').';
  if (d.target_beneficiaries !== '' && (isNaN(Number(d.target_beneficiaries)) || Number(d.target_beneficiaries) < 0))
    errors.target_beneficiaries = 'Target beneficiaries must be a positive number.';
  if (d.project_cost !== '' && (isNaN(Number(d.project_cost)) || Number(d.project_cost) < 0))
    errors.project_cost = 'Project cost must be a positive number.';
  if (!d.methodology || d.methodology.trim().length < 20) errors.methodology = 'Describe the solution methodology (min 20 characters).';
  if (!d.outcomes || d.outcomes.trim().length < 15) errors.outcomes = 'Describe the measurable outcomes (min 15 characters).';
  return errors;
}

on('POST', '/api/solutions', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin', 'contributor']);
  if (!user) return;
  const d = await readJson(ctx.req);
  const errors = validateSolution(d);
  if (Object.keys(errors).length) return json(ctx.res, { errors }, 422);

  const values = SOL_FIELDS.map(f => d[f] === undefined || d[f] === '' ? null : d[f]);
  const numeric = ['sdg_goal', 'implementation_year', 'target_beneficiaries', 'project_cost'];
  numeric.forEach((f, i) => { const idx = SOL_FIELDS.indexOf(f); values[idx] = values[idx] === null ? null : Number(values[idx]); });

  const r = await db.prepare(`INSERT INTO solutions (${SOL_FIELDS.join(',')},status,created_by,created_at,updated_at)
     VALUES (${SOL_FIELDS.map(() => '?').join(',')},?,?,datetime('now'),datetime('now'))`)
    .run(...values, user.role === 'admin' ? 'published' : 'pending', user.id);
  json(ctx.res, { id: r.lastInsertRowid, status: user.role === 'admin' ? 'published' : 'pending',
    message: user.role === 'admin' ? 'Solution published.' : 'Solution submitted for review.', errors: {} }, 201);
});

/* ---- update ---- */
on('PUT', '/api/solutions/:id', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin', 'contributor']);
  if (!user) return;
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT * FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  if (user.role !== 'admin' && s.created_by !== user.id) return json(ctx.res, { error: 'You can only edit your own submissions' }, 403);

  const d = await readJson(ctx.req);
  const errors = validateSolution(d);
  if (Object.keys(errors).length) return json(ctx.res, { errors }, 422);

  const sets = SOL_FIELDS.map(f => `${f} = ?`).join(', ');
  const values = SOL_FIELDS.map(f => {
    const v = d[f];
    if (v === undefined || v === '') return null;
    return ['sdg_goal', 'implementation_year', 'target_beneficiaries', 'project_cost'].includes(f) ? Number(v) : v;
  });
  await db.prepare(`UPDATE solutions SET ${sets}, updated_at=datetime('now') WHERE id=?`).run(...values, id);
  json(ctx.res, { message: 'Solution updated.', errors: {} });
});

/* ---- delete ---- */
on('DELETE', '/api/solutions/:id', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']);
  if (!user) return;
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT id,image FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  await db.prepare('DELETE FROM documents WHERE solution_id=?').run(id);
  await db.prepare('DELETE FROM comments WHERE solution_id=?').run(id);
  await db.prepare('DELETE FROM bookmarks WHERE solution_id=?').run(id);
  await db.prepare('DELETE FROM case_studies WHERE solution_id=?').run(id);
  await db.prepare('DELETE FROM solutions WHERE id=?').run(id);
  if (s.image) { const p = path.join(UPLOADS, path.basename(s.image)); if (fs.existsSync(p)) fs.unlinkSync(p); }
  json(ctx.res, { message: 'Solution deleted.' });
});

/* ---- moderation (admin) ---- */
on('POST', '/api/solutions/:id/moderate', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']);
  if (!user) return;
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT id,status FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  const target = ctx.body.action;
  if (!['approved', 'published', 'rejected', 'pending'].includes(target))
    return json(ctx.res, { error: 'Invalid action' }, 400);
  await db.prepare('UPDATE solutions SET status=?, updated_at=datetime(\'now\') WHERE id=?').run(target, id);
  json(ctx.res, { message: `Solution marked as ${target}.`, status: target });
});

on('POST', '/api/solutions/:id/feature', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']);
  if (!user) return;
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT is_featured FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  await db.prepare('UPDATE solutions SET is_featured=? WHERE id=?').run(s.is_featured ? 0 : 1, id);
  json(ctx.res, { message: 'Updated.', is_featured: s.is_featured ? 0 : 1 });
});

/* ---- upload files (images + documents) ---- */
on('POST', '/api/solutions/:id/upload', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin', 'contributor']);
  if (!user) return;
  const id = Number(ctx.params.id);
  const s = await db.prepare('SELECT id,created_by,image FROM solutions WHERE id=?').get(id);
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  if (user.role !== 'admin' && s.created_by !== user.id) return json(ctx.res, { error: 'Forbidden' }, 403);

  const buf = await readBody(ctx.req, 12 * 1024 * 1024);
  const { files } = parseMultipart(buf, ctx.req.headers['content-type']);
  if (!files.length) return json(ctx.res, { error: 'No file received' }, 400);

  const saved = [];
  for (const f of files) {
    const ext = path.extname(f.filename).toLowerCase() || '.bin';
    const isImage = ['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext);
    if (isImage && f.data.length > 5 * 1024 * 1024) return json(ctx.res, { error: 'Image must be under 5 MB' }, 413);
    if (!isImage && f.data.length > 10 * 1024 * 1024) return json(ctx.res, { error: 'Document must be under 10 MB' }, 413);
    const name = `${isImage ? 'img' : 'doc'}_${id}_${crypto.randomBytes(6).toString('hex')}${ext}`;
    fs.writeFileSync(path.join(UPLOADS, name), f.data);
    const rel = '/uploads/' + name;
    if (isImage) {
      await db.prepare('UPDATE solutions SET image=? WHERE id=?').run(rel, id);
    } else {
      await db.prepare('INSERT INTO documents (solution_id,filename,path,kind) VALUES (?,?,?,?)')
        .run(id, SAFE_NAME(f.filename), rel, 'document');
    }
    saved.push({ filename: f.filename, path: rel, image: isImage });
  }
  json(ctx.res, { message: 'Uploaded.', files: saved });
});

/* ---- delete a document ---- */
on('DELETE', '/api/documents/:id', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin', 'contributor']);
  if (!user) return;
  const d = await db.prepare('SELECT d.*,s.created_by FROM documents d JOIN solutions s ON s.id=d.solution_id WHERE d.id=?').get(Number(ctx.params.id));
  if (!d) return json(ctx.res, { error: 'Not found' }, 404);
  if (user.role !== 'admin' && d.created_by !== user.id) return json(ctx.res, { error: 'Forbidden' }, 403);
  await db.prepare('DELETE FROM documents WHERE id=?').run(d.id);
  const p = path.join(UPLOADS, path.basename(d.path));
  if (fs.existsSync(p)) fs.unlinkSync(p);
  json(ctx.res, { message: 'Document removed.' });
});

/* ---- comments ---- */
on('POST', '/api/solutions/:id/comments', async (ctx) => {
  const d = await readJson(ctx.req);
  const body = String(d.body || '').trim();
  const id = Number(ctx.params.id);
  if (!await db.prepare('SELECT id FROM solutions WHERE id=?').get(id)) return json(ctx.res, { error: 'Not found' }, 404);
  if (body.length < 5) return json(ctx.res, { errors: { body: 'Comment must be at least 5 characters.' } }, 422);
  if (body.length > 1200) return json(ctx.res, { errors: { body: 'Comment is too long (max 1200 characters).' } }, 422);
  const name = (ctx.user && ctx.user.name) || String(d.name || '').trim() || 'Anonymous';
  const r = await db.prepare('INSERT INTO comments (solution_id,user_id,name,body) VALUES (?,?,?,?)')
    .run(id, ctx.user ? ctx.user.id : null, name.slice(0, 80), body);
  json(ctx.res, { id: r.lastInsertRowid, name, body, created_at: new Date().toISOString() }, 201);
});

/* ---- bookmarks ---- */
on('GET', '/api/bookmarks', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res); if (!user) return;
  const rows = await db.prepare(`SELECT s.id,s.title,s.state,s.sdg_goal,s.sector,s.image,s.project_cost,s.target_beneficiaries
    FROM bookmarks b JOIN solutions s ON s.id=b.solution_id WHERE b.user_id=? ORDER BY b.created_at DESC`).all(user.id);
  json(ctx.res, { items: rows });
});
on('POST', '/api/bookmarks', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res); if (!user) return;
  const d = await readJson(ctx.req);
  const id = Number(d.solution_id);
  if (!await db.prepare('SELECT id FROM solutions WHERE id=?').get(id)) return json(ctx.res, { error: 'Not found' }, 404);
  const existing = await db.prepare('SELECT 1 FROM bookmarks WHERE user_id=? AND solution_id=?').get(user.id, id);
  if (existing) {
    await db.prepare('DELETE FROM bookmarks WHERE user_id=? AND solution_id=?').run(user.id, id);
    return json(ctx.res, { bookmarked: false, message: 'Removed from bookmarks.' });
  }
  await db.prepare('INSERT INTO bookmarks (user_id,solution_id) VALUES (?,?)').run(user.id, id);
  json(ctx.res, { bookmarked: true, message: 'Bookmarked.' }, 201);
});

/* ---- compare ---- */
on('GET', '/api/compare', async (ctx) => {
  const ids = String(ctx.query.ids || '').split(',').map(Number).filter(Boolean).slice(0, 6);
  if (ids.length < 2) return json(ctx.res, { error: 'Select at least two solutions to compare.' }, 400);
  const rows = (await Promise.all(ids.map(id => db.prepare(`SELECT id,title,state,district,department,sdg_goal,sector,implementation_year,
      implementation_duration,target_beneficiaries,project_cost,methodology,challenges,outcomes,results,
      technologies,lessons,image,status FROM solutions WHERE id=? AND status IN ('approved','published')`).get(id)))).filter(Boolean);
  json(ctx.res, { items: rows, demoNotice: DEMO_NOTICE });
});

/* ---- case studies ---- */
on('GET', '/api/case-studies', async (ctx) => {
  const rows = await db.prepare(`SELECT c.id,c.slug,c.title,c.overview,c.impact,c.status,
      s.state,s.sdg_goal,s.sector,s.image,s.target_beneficiaries,s.project_cost,s.implementation_year
      FROM case_studies c JOIN solutions s ON s.id=c.solution_id
      WHERE c.status='published' ORDER BY c.id DESC`).all();
  json(ctx.res, { items: rows, demoNotice: DEMO_NOTICE });
});
on('GET', '/api/case-studies/:slug', async (ctx) => {
  const c = await db.prepare(`SELECT c.*, s.state,s.district,s.department,s.sdg_goal,s.sector,s.image,
      s.target_beneficiaries,s.project_cost AS sol_cost,s.implementation_year,s.implementation_duration,
      s.tags,s.views FROM case_studies c JOIN solutions s ON s.id=c.solution_id WHERE c.slug=?`).get(ctx.params.slug);
  if (!c) return json(ctx.res, { error: 'Case study not found' }, 404);
  const comments = await db.prepare('SELECT id,name,body,created_at FROM comments WHERE solution_id=? ORDER BY id DESC').all(c.solution_id);
  const related = await db.prepare(`SELECT c.slug,c.title,s.state,s.sdg_goal,s.image FROM case_studies c
      JOIN solutions s ON s.id=c.solution_id WHERE c.id<>? AND c.status='published'
        AND (s.sdg_goal=? OR s.state=? OR s.sector=?) LIMIT 3`).all(c.id, c.sdg_goal, c.state, c.sector);
  json(ctx.res, { ...c, comments, related, demoNotice: DEMO_NOTICE });
});

/* ---- CSV / Excel export ---- */
on('GET', '/api/export/csv', async (ctx) => {
  const q = ctx.query;
  const where = [`s.status IN ('approved','published')`]; const params = [];
  if (q.q) { where.push('(s.title LIKE ? OR s.tags LIKE ? OR s.state LIKE ? OR s.description LIKE ?)'); const l = `%${q.q}%`; params.push(l, l, l, l); }
  if (q.state) { where.push('s.state=?'); params.push(q.state); }
  if (q.sdg) { where.push('s.sdg_goal=?'); params.push(Number(q.sdg)); }
  if (q.sector) { where.push('s.sector=?'); params.push(q.sector); }
  if (q.yearFrom) { where.push('s.implementation_year>=?'); params.push(Number(q.yearFrom)); }
  if (q.yearTo) { where.push('s.implementation_year<=?'); params.push(Number(q.yearTo)); }
  if (q.costMin) { where.push('s.project_cost>=?'); params.push(Number(q.costMin)); }
  if (q.costMax) { where.push('s.project_cost<=?'); params.push(Number(q.costMax)); }
  const rows = await db.prepare(`SELECT s.title,s.state,s.district,s.department,s.sdg_goal,s.sector,
      s.implementation_year,s.implementation_duration,s.target_beneficiaries,s.project_cost,
      s.outcomes,s.tags,s.status FROM solutions s WHERE ${where.join(' AND ')} ORDER BY s.id DESC`).all(...params);
  const head = ['Solution Title', 'State', 'District', 'Department/Organisation', 'SDG Goal', 'Sector',
    'Implementation Year', 'Duration', 'Target Beneficiaries', 'Project Cost (INR)', 'Outcomes', 'Tags', 'Status'];
  const cell = v => { const s = String(v == null ? '' : v); return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const csv = '\uFEFF' + [head.join(',')].concat(rows.map(r => [
    r.title, r.state, r.district, r.department, `SDG ${r.sdg_goal}`, r.sector, r.implementation_year,
    r.implementation_duration, r.target_beneficiaries, Math.round(r.project_cost), r.outcomes, r.tags, r.status
  ].map(cell).join(','))).join('\r\n');
  res200Csv(ctx.res, csv, `sdg-solutions-export-${new Date().toISOString().slice(0, 10)}.csv`);
});
function res200Csv(res, csv, name) {
  res.writeHead(200, {
    'Content-Type': 'text/csv; charset=utf-8',
    'Content-Disposition': `attachment; filename="${name}"`,
    'Content-Length': Buffer.byteLength(csv)
  });
  res.end(csv);
}

/* ---- PDF export (solution brief) ---- */
on('GET', '/api/solutions/:id/pdf', async (ctx) => {
  const s = await db.prepare('SELECT * FROM solutions WHERE id=?').get(Number(ctx.params.id));
  if (!s) return json(ctx.res, { error: 'Not found' }, 404);
  const pdf = buildPdf(s);
  ctx.res.writeHead(200, {
    'Content-Type': 'application/pdf',
    'Content-Disposition': `attachment; filename="sdg-solution-${s.id}.pdf"`,
    'Content-Length': pdf.length
  });
  ctx.res.end(pdf);
});

/* Minimal PDF generator (Helvetica, multi-page, word-wrapped) */
function buildPdf(sol) {
  const W = 595.28, H = 841.89, M = 54, FS = 10, LH = 14, PAGE_BOTTOM = 60;
  const lines = [];
  const push = (t, size = FS, bold = false, gap = 0) => { if (gap) lines.push({ t: '', size: FS, bold: false }); lines.push({ t, size, bold }); };
  const wrap = (t, maxChars) => {
    const out = []; String(t || '').split(/\n+/).forEach(para => {
      let cur = '';
      para.split(/\s+/).forEach(w => {
        if ((cur + ' ' + w).trim().length > maxChars) { out.push(cur.trim()); cur = w; } else cur += ' ' + w;
      });
      out.push(cur.trim());
    });
    return out;
  };
  const section = (label, value) => {
    if (!value) return;
    push(label, 10.5, true, 6);
    wrap(String(value), 88).forEach(l => push(l));
  };
  push('SDG Knowledge Hub - India', 18, true);
  push('Solution Brief (demonstration data)', 11, false);
  push('Generated on ' + new Date().toLocaleDateString('en-IN'), 9, false, 4);
  push('='.repeat(78), 9, false);
  push(sol.title, 14, true, 8);
  section('State / District', `${sol.state} / ${sol.district}`);
  section('Department / Organisation', sol.department);
  section('SDG Goal', `SDG ${sol.sdg_goal}`);
  section('Sector', sol.sector);
  section('Implementation', `${sol.implementation_year} (${sol.implementation_duration})`);
  section('Target beneficiaries', Number(sol.target_beneficiaries || 0).toLocaleString('en-IN'));
  section('Project cost', inr(sol.project_cost));
  section('Description', sol.description);
  section('Challenges addressed', sol.challenges);
  section('Solution methodology', sol.methodology);
  section('Technologies used', sol.technologies);
  section('Outcomes and measurable results', [sol.outcomes, sol.results].filter(Boolean).join('\n'));
  section('Lessons learned', sol.lessons);
  section('Recommendations for other states', sol.recommendations);
  section('Tags', sol.tags);
  push('', 10, false, 6);
  push('NOTE: This document is generated from demonstration data held in the SDG Knowledge Hub sample database.', 8.5, false);
  push('It is not an official government publication and must not be cited as an authoritative source.', 8.5, false);

  // paginate
  const pages = []; let cur = [], y = H - M;
  lines.forEach(l => { if (y - LH < PAGE_BOTTOM) { pages.push(cur); cur = []; y = H - M; } cur.push(l); y -= LH; });
  if (cur.length) pages.push(cur);

  const enc = s => String(s).replace(/[\\()]/g, c => '\\' + c).replace(/[^\x20-\x7E]/g, '?');
  const fontRegular = 1, fontBold = 2;          // object ids 1 and 2
  const objs = [null,                            // index 0 unused (PDF ids start at 1)
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>'];

  const contentIds = [], pageIds = [];
  pages.forEach(pageLines => {
    let s2 = 'BT'; let yy = H - M;
    pageLines.forEach(l => {
      s2 += ` BT ${l.bold ? '/F2' : '/F1'} ${l.size} Tf 1 0 0 1 ${M} ${yy.toFixed(2)} Tm (${enc(l.t)}) Tj ET`;
      yy -= LH;
    });
    s2 += ' ET';
    contentIds.push(objs.push(`<< /Length ${Buffer.byteLength(s2, 'latin1')} >>\nstream\n${s2}\nendstream`) - 1);
    pageIds.push(objs.push(null) - 1);
  });

  const pagesId = objs.push(null) - 1;
  pageIds.forEach((pid, i) => {
    objs[pid] = `<< /Type /Page /Parent ${pagesId} 0 R /MediaBox [0 0 ${W} ${H}] /Contents ${contentIds[i]} 0 R ` +
      `/Resources << /Font << /F1 ${fontRegular} 0 R /F2 ${fontBold} 0 R >> >> >>`;
  });
  objs[pagesId] = `<< /Type /Pages /Kids [${pageIds.map(id => id + ' 0 R').join(' ')}] /Count ${pageIds.length} >>`;
  const catalogId = objs.push('<< /Type /Catalog /Pages ' + pagesId + ' 0 R >>') - 1;

  let out = '%PDF-1.4\n'; const offsets = [];
  for (let i = 1; i < objs.length; i++) {
    offsets[i] = Buffer.byteLength(out, 'latin1');
    out += `${i} 0 obj\n${objs[i]}\nendobj\n`;
  }
  const xrefPos = Buffer.byteLength(out, 'latin1');
  out += `xref\n0 ${objs.length}\n0000000000 65535 f \n`;
  for (let i = 1; i < objs.length; i++) out += String(offsets[i]).padStart(10, '0') + ' 00000 n \n';
  out += `trailer\n<< /Size ${objs.length} /Root ${catalogId} 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(out, 'latin1');
}

/* ---- auth ---- */
on('POST', '/api/auth/register', async (ctx) => {
  const d = await readJson(ctx.req);
  const errors = {};
  const name = String(d.name || '').trim();
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');
  if (name.length < 2) errors.name = 'Please enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) errors.email = 'Enter a valid email address.';
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (password !== String(d.confirm || '')) errors.confirm = 'Passwords do not match.';
  let role = ['user', 'contributor'].includes(d.role) ? d.role : 'user';
  if (await db.prepare('SELECT id FROM users WHERE email=?').get(email)) errors.email = 'An account with this email already exists.';
  if (Object.keys(errors).length) return json(ctx.res, { errors }, 422);

  const { salt, hash } = hashPassword(password);
  const r = await db.prepare('INSERT INTO users (name,email,password,salt,role,state,organisation) VALUES (?,?,?,?,?,?,?)')
    .run(name, email, hash, salt, role, String(d.state || ''), String(d.organisation || ''));
  await createSession(ctx.res, r.lastInsertRowid);
  const u = await db.prepare('SELECT * FROM users WHERE id=?').get(r.lastInsertRowid);
  json(ctx.res, { user: publicUser(u), message: 'Account created successfully.' }, 201);
});

on('POST', '/api/auth/login', async (ctx) => {
  const d = await readJson(ctx.req);
  const email = String(d.email || '').trim().toLowerCase();
  const password = String(d.password || '');
  const u = await db.prepare('SELECT * FROM users WHERE email=?').get(email);
  if (!u || !verifyPassword(password, u.password)) {
    return json(ctx.res, { errors: { email: 'Invalid email or password.' } }, 401);
  }
  await createSession(ctx.res, u.id);
  json(ctx.res, { user: publicUser(u), message: `Welcome back, ${u.name.split(' ')[0]}!` });
});

on('POST', '/api/auth/logout', async (ctx) => { await destroySession(ctx.req, ctx.res); json(ctx.res, { message: 'Logged out.' }); });

/* ---- password reset -------------------------------------------------- */
on('POST', '/api/auth/forgot', async (ctx) => {
  const d = await readJson(ctx.req);
  const email = String(d.email || '').trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email))
    return json(ctx.res, { errors: { email: 'Enter a valid email address.' } }, 422);

  const u = await db.prepare('SELECT id,name,email FROM users WHERE email=?').get(email);
  // Always answer the same way so the endpoint cannot be used to probe which emails exist.
  const generic = { message: 'If an account exists for that address, a password reset link has been issued. It is valid for 30 minutes.' };
  if (!u) return json(ctx.res, generic);

  // Rate limit: reuse an unexpired token instead of minting a new one every request.
  const active = await db.prepare(`SELECT token FROM password_resets
      WHERE user_id=? AND used=0 AND expires_at > ? ORDER BY created_at DESC LIMIT 1`)
    .get(u.id, Date.now());
  if (active) return json(ctx.res, { ...generic, demoLink: `/reset-password?token=${active.token}` });

  const token = crypto.randomBytes(32).toString('hex');
  const expires = Date.now() + 30 * 60 * 1000;
  await db.prepare('INSERT INTO password_resets (token,user_id,expires_at) VALUES (?,?,?)').run(token, u.id, expires);

  // No SMTP server in this demonstration build, so the link is returned to the caller
  // and written to the server console instead of being emailed.
  console.log(`\n  [password-reset] ${u.email} -> http://localhost:${PORT}/reset-password?token=${token}\n`);
  return json(ctx.res, { ...generic, demoLink: `/reset-password?token=${token}` });
});

on('POST', '/api/auth/reset', async (ctx) => {
  const d = await readJson(ctx.req);
  const token = String(d.token || '').trim();
  const password = String(d.password || '');
  const confirm = String(d.confirm || '');
  const errors = {};

  const row = await db.prepare('SELECT * FROM password_resets WHERE token=?').get(token);
  if (!row || row.used || row.expires_at < Date.now())
    errors.token = 'This reset link is invalid or has expired. Please request a new one.';
  if (password.length < 8) errors.password = 'Password must be at least 8 characters.';
  if (password !== confirm) errors.confirm = 'Passwords do not match.';
  if (Object.keys(errors).length) return json(ctx.res, { errors }, 422);

  const { salt, hash } = hashPassword(password);
  await db.prepare('UPDATE users SET password=?, salt=? WHERE id=?').run(hash, salt, row.user_id);
  await db.prepare('UPDATE password_resets SET used=1 WHERE token=?').run(token);
  // Any other session for this account is invalidated for safety.
  await db.prepare('DELETE FROM sessions WHERE user_id=?').run(row.user_id);
  return json(ctx.res, { message: 'Your password has been reset. You can now log in with the new password.' });
});

/* Validate a reset token so the page can show the form or an expiry message */
on('GET', '/api/auth/reset/:token', async (ctx) => {
  const row = await db.prepare(`SELECT r.token,r.expires_at,r.used,u.email FROM password_resets r
      JOIN users u ON u.id=r.user_id WHERE r.token=?`).get(ctx.params.token);
  if (!row) return json(ctx.res, { valid: false, error: 'This reset link is invalid or has already been used.' });
  if (row.used) return json(ctx.res, { valid: false, error: 'This reset link has already been used. Please request a new one.' });
  if (row.expires_at < Date.now()) return json(ctx.res, { valid: false, error: 'This reset link has expired. Please request a new one.' });
  json(ctx.res, { valid: true, email: row.email, expiresAt: row.expires_at });
});

on('GET', '/api/auth/me', (ctx) => {
  json(ctx.res, { user: ctx.user ? publicUser(ctx.user) : null });
});

on('PUT', '/api/auth/profile', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res); if (!user) return;
  const d = await readJson(ctx.req);
  const errors = {};
  const name = String(d.name || '').trim();
  if (name.length < 2) errors.name = 'Name is too short.';
  if (d.password) {
    if (String(d.password).length < 8) errors.password = 'Password must be at least 8 characters.';
    else if (String(d.password) !== String(d.confirm || '')) errors.confirm = 'Passwords do not match.';
  }
  if (Object.keys(errors).length) return json(ctx.res, { errors }, 422);
  await db.prepare('UPDATE users SET name=?, state=?, organisation=?, bio=? WHERE id=?')
    .run(name, String(d.state || ''), String(d.organisation || ''), String(d.bio || '').slice(0, 500), user.id);
  if (d.password) {
    const { salt, hash } = hashPassword(String(d.password));
    await db.prepare('UPDATE users SET password=?, salt=? WHERE id=?').run(hash, salt, user.id);
  }
  const u = await db.prepare('SELECT * FROM users WHERE id=?').get(user.id);
  json(ctx.res, { user: publicUser(u), message: 'Profile updated.' });
});

/* ---- admin: submissions queue + users ---- */
on('GET', '/api/admin/queue', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']); if (!user) return;
  const rows = await db.prepare(`SELECT id,title,state,sdg_goal,sector,status,created_at,implementation_year,
      target_beneficiaries,project_cost,department,created_by FROM solutions ORDER BY
      CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 WHEN 'rejected' THEN 3 ELSE 2 END, id DESC`).all();
  json(ctx.res, { items: rows });
});
on('GET', '/api/admin/users', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']); if (!user) return;
  const rows = await db.prepare(`SELECT u.id,u.name,u.email,u.role,u.state,u.organisation,u.created_at,
      (SELECT COUNT(*) FROM solutions s WHERE s.created_by=u.id) submissions,
      (SELECT COUNT(*) FROM comments c WHERE c.user_id=u.id) comments FROM users u ORDER BY u.id`).all();
  json(ctx.res, { items: rows });
});
on('POST', '/api/admin/users/:id/role', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res, ['admin']); if (!user) return;
  const d = await readJson(ctx.req);
  if (!['admin', 'contributor', 'user'].includes(d.role)) return json(ctx.res, { error: 'Invalid role' }, 400);
  await db.prepare('UPDATE users SET role=? WHERE id=?').run(d.role, Number(ctx.params.id));
  json(ctx.res, { message: 'Role updated.' });
});

/* ---- my submissions ---- */
on('GET', '/api/my/solutions', async (ctx) => {
  const user = await requireAuth(ctx.req, ctx.res); if (!user) return;
  const rows = await db.prepare(`SELECT id,title,state,sdg_goal,sector,status,created_at,views,project_cost,image
      FROM solutions WHERE created_by=? ORDER BY id DESC`).all(user.id);
  json(ctx.res, { items: rows });
});

/* ---- server-side rendered page shells ---- */
const PAGES = {
  '/': 'index.html', '/index.html': 'index.html',
  '/explore': 'explore.html', '/compare': 'compare.html',
  '/case-studies': 'case-studies.html', '/add-solution': 'add-solution.html',
  '/about': 'about.html', '/login': 'login.html', '/register': 'register.html',
  '/dashboard': 'dashboard.html', '/admin': 'admin.html', '/profile': 'profile.html',
  '/map': 'map.html', '/forgot-password': 'forgot-password.html', '/reset-password': 'reset-password.html'
};

/* ------------------------------------------------------------- dispatch */
const handler = async (req, res) => {
  try {
    await boot;
    const u = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    const pathname = decodeURIComponent(u.pathname);
    const query = Object.fromEntries(u.searchParams.entries());
    const ctx = { req, res, query, params: {}, user: await currentUser(req), body: null };

    // API routes
    if (pathname.startsWith('/api/')) {
      for (const r of routes) {
        if (r.method !== req.method) continue;
        const m = r.re.exec(pathname);
        if (!m) continue;
        r.keys.forEach((k, i) => ctx.params[k] = m[i + 1]);
        if (['POST', 'PUT', 'PATCH'].includes(req.method)) {
          const ct = req.headers['content-type'] || '';
          if (ct.includes('application/json')) ctx.body = await readJson(req);
        }
        await r.handler(ctx);
        return;
      }
      return json(res, { error: `Unknown API route: ${req.method} ${pathname}` }, 404);
    }

    // upload static dir
    if (pathname.startsWith('/uploads/')) return serveFile(res, path.join(UPLOADS, path.basename(pathname)));

    // page shells (server-rendered nav-aware)
    let page = PAGES[pathname];
    if (!page && /^\/case-studies\/[^/]+$/.test(pathname)) page = 'case-study.html';
    if (page) {
      const file = path.join(PUBLIC, page);
      if (fs.existsSync(file)) {
        let content = fs.readFileSync(file, 'utf8');
        return html(res, injectUser(content, ctx.user));
      }
    }

    // static assets
    const safe = path.normalize(pathname).replace(/^(\.\.[/\\])+/, '');
    return serveFile(res, path.join(PUBLIC, safe));
  } catch (err) {
    console.error('[error]', err.message);
    if (!res.headersSent) json(res, { error: err.message || 'Server error' }, 500);
    else res.end();
  }
};

/* Helpers used by the Vercel serverless entry (api/[[...path]].js) */
function hasRoute(method, pathname) {
  return routes.some(r => r.method === method && r.re.test(pathname));
}
function isPage(pathname) {
  return !!PAGES[pathname] || /^\/case-studies\/[^/]+$/.test(pathname);
}

const server = http.createServer(handler);
/* Default export MUST be a function (Vercel rejects object default exports);
   metadata is attached as properties so destructuring still works. */
module.exports = Object.assign(handler, { handler, hasRoute, isPage, PUBLIC, UPLOADS });

function serveFile(res, filePath) {
  if (!filePath.startsWith(PUBLIC) && !filePath.startsWith(UPLOADS)) return notFound(res);
  fs.stat(filePath, (err, st) => {
    if (err || !st.isFile()) return notFound(res);
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME[ext] || 'application/octet-stream',
      'Content-Length': st.size,
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=3600'
    });
    fs.createReadStream(filePath).pipe(res);
  });
}
function notFound(res) {
  const f = path.join(PUBLIC, '404.html');
  if (fs.existsSync(f)) return html(res, fs.readFileSync(f, 'utf8'), 404);
  html(res, '<h1>404 Not Found</h1>', 404);
}

/* Inject the signed-in user into the shared nav before sending the page */
function injectUser(content, user) {
  const payload = user ? publicUser(user) : null;
  let head = `<script>window.__USER__=${JSON.stringify(payload)};window.__DEMO__=${JSON.stringify(DEMO_NOTICE)};</script>`;
  /* Google Search Console ownership check - set GOOGLE_SITE_VERIFICATION in
     the environment (Render dashboard) with the value from the HTML-tag method. */
  if (process.env.GOOGLE_SITE_VERIFICATION)
    head = `<meta name="google-site-verification" content="${esc(process.env.GOOGLE_SITE_VERIFICATION)}">\n` + head;
  if (content.includes('</head>')) return content.replace('</head>', head + '\n</head>');
  return head + content;
}

if (require.main === module && !process.env.VERCEL) server.listen(PORT, async () => {
  const wasSeeded = await boot.catch(() => false);
  console.log('\n  ╔══════════════════════════════════════════════════════════╗');
  console.log('  ║  SDG Knowledge Hub - India                              ║');
  console.log(`  ║  Running on http://localhost:${PORT}                       ║`);
  console.log('  ║  Database: ' + String(DB_LABEL).padEnd(47) + '║');
  console.log('  ╚══════════════════════════════════════════════════════════╝');
  if (wasSeeded) console.log('  ✓ First run: database seeded with demonstration data.\n');
  console.log('  Demo logins  ->  admin@sdghub.in / Admin@123 (administrator)');
  console.log('                 contributor@sdghub.in / Contrib@123 (contributor)');
  console.log('                 researcher@sdghub.in / User@1234 (general user)\n');
});
