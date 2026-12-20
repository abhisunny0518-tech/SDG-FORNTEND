/* =====================================================================
   SDG Knowledge Hub - database layer (dual backend, one async API)
   ---------------------------------------------------------------------
   DATABASE_URL unset            -> local SQLite file (default dev mode)
   DATABASE_URL=postgresql://... -> PostgreSQL on Neon (persistent)
   DATABASE_URL=pglite://        -> embedded PostgreSQL (local testing)

   Every query is async:
       await db.prepare('SELECT ...').all(a, b)
       await db.prepare('SELECT ...').get(a, b)
       await db.prepare('INSERT ...').run(a, b)  -> { changes, lastInsertRowid }
       await db.exec('multiple; statements;')

   SQL strings in the app stay SQLite-flavoured; when the PostgreSQL
   backend is active a small translator rewrites them at runtime:
       ? placeholders        -> $1..$n   (string literals skipped)
       datetime('now')       -> now()
       LIKE                  -> ILIKE   (SQLite LIKE is case-insensitive)
       INSERT INTO <table with id> ... -> appends RETURNING id
   ===================================================================== */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { STATES, SDGS, SECTORS } = require('./constants');

/* Load .env for local runs (DATABASE_URL etc.) - built into Node 20.12+/22 */
try {
  const envFile = path.join(__dirname, '..', '.env');
  if (fs.existsSync(envFile) && typeof process.loadEnvFile === 'function') process.loadEnvFile(envFile);
} catch { /* ignore malformed .env */ }

const RAW_URL = String(process.env.DATABASE_URL || '').trim();
const MODE = /^postgres(?:ql)?:/i.test(RAW_URL) ? 'pg'
  : /^pglite:/i.test(RAW_URL) ? 'pglite'
  : 'sqlite';
if (RAW_URL && MODE === 'sqlite') {
  throw new Error('DATABASE_URL must start with postgresql:// (Neon) or pglite:// - refusing to start with an unknown database URL.');
}

/* ------------------------------------------------------------- backends */
let sqlite = null;
let pool = null;    // node-postgres Pool (Neon)
let pglite = null;  // embedded PostgreSQL (local testing)

const DB_DIR = process.env.VERCEL
  ? path.join(require('os').tmpdir(), 'sdg-hub-db')
  : path.join(__dirname, '..', 'database');
/* SDG_DB_PATH lets the test suite point at an isolated database file */
const DB_PATH = process.env.SDG_DB_PATH || path.join(DB_DIR, 'sdg_hub.db');
if (MODE === 'sqlite') {
  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

/* ------------------------------------------------------------------ schema */
const SQLITE_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  state TEXT DEFAULT '',
  organisation TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at INTEGER NOT NULL
);

CREATE TABLE IF NOT EXISTS solutions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT DEFAULT '',
  department TEXT DEFAULT '',
  sdg_goal INTEGER NOT NULL,
  sector TEXT NOT NULL,
  implementation_year INTEGER,
  implementation_duration TEXT DEFAULT '',
  target_beneficiaries INTEGER DEFAULT 0,
  challenges TEXT DEFAULT '',
  methodology TEXT DEFAULT '',
  technologies TEXT DEFAULT '',
  project_cost REAL DEFAULT 0,
  outcomes TEXT DEFAULT '',
  results TEXT DEFAULT '',
  lessons TEXT DEFAULT '',
  recommendations TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  is_featured INTEGER DEFAULT 0,
  views INTEGER DEFAULT 0,
  tags TEXT DEFAULT '',
  image TEXT DEFAULT '',
  created_by INTEGER,
  created_at TEXT DEFAULT (datetime('now')),
  updated_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS documents (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solution_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  path TEXT NOT NULL,
  kind TEXT DEFAULT 'document',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS case_studies (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solution_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  overview TEXT DEFAULT '',
  problem TEXT DEFAULT '',
  objectives TEXT DEFAULT '',
  location TEXT DEFAULT '',
  steps TEXT DEFAULT '',
  resources TEXT DEFAULT '',
  cost TEXT DEFAULT '',
  tech TEXT DEFAULT '',
  challenges TEXT DEFAULT '',
  impact TEXT DEFAULT '',
  lessons TEXT DEFAULT '',
  recommendations TEXT DEFAULT '',
  status TEXT DEFAULT 'published',
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS comments (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  solution_id INTEGER NOT NULL,
  user_id INTEGER,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TEXT DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id INTEGER NOT NULL,
  solution_id INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, solution_id)
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TEXT DEFAULT (datetime('now')),
  expires_at INTEGER NOT NULL,
  used INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_solutions_state ON solutions(state);
CREATE INDEX IF NOT EXISTS idx_solutions_sdg ON solutions(sdg_goal);
CREATE INDEX IF NOT EXISTS idx_solutions_status ON solutions(status);
CREATE INDEX IF NOT EXISTS idx_comments_sol ON comments(solution_id);
`;

const PG_SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id SERIAL PRIMARY KEY,
  name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  salt TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user',
  state TEXT DEFAULT '',
  organisation TEXT DEFAULT '',
  bio TEXT DEFAULT '',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS sessions (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at BIGINT NOT NULL
);

CREATE TABLE IF NOT EXISTS solutions (
  id SERIAL PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT NOT NULL,
  state TEXT NOT NULL,
  district TEXT DEFAULT '',
  department TEXT DEFAULT '',
  sdg_goal INTEGER NOT NULL,
  sector TEXT NOT NULL,
  implementation_year INTEGER,
  implementation_duration TEXT DEFAULT '',
  target_beneficiaries BIGINT DEFAULT 0,
  challenges TEXT DEFAULT '',
  methodology TEXT DEFAULT '',
  technologies TEXT DEFAULT '',
  project_cost DOUBLE PRECISION DEFAULT 0,
  outcomes TEXT DEFAULT '',
  results TEXT DEFAULT '',
  lessons TEXT DEFAULT '',
  recommendations TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'pending',
  is_featured INTEGER DEFAULT 0,
  views INTEGER DEFAULT 0,
  tags TEXT DEFAULT '',
  image TEXT DEFAULT '',
  created_by INTEGER,
  created_at TIMESTAMPTZ DEFAULT now(),
  updated_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS documents (
  id SERIAL PRIMARY KEY,
  solution_id INTEGER NOT NULL,
  filename TEXT NOT NULL,
  path TEXT NOT NULL,
  kind TEXT DEFAULT 'document',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS case_studies (
  id SERIAL PRIMARY KEY,
  solution_id INTEGER NOT NULL,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  overview TEXT DEFAULT '',
  problem TEXT DEFAULT '',
  objectives TEXT DEFAULT '',
  location TEXT DEFAULT '',
  steps TEXT DEFAULT '',
  resources TEXT DEFAULT '',
  cost TEXT DEFAULT '',
  tech TEXT DEFAULT '',
  challenges TEXT DEFAULT '',
  impact TEXT DEFAULT '',
  lessons TEXT DEFAULT '',
  recommendations TEXT DEFAULT '',
  status TEXT DEFAULT 'published',
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS comments (
  id SERIAL PRIMARY KEY,
  solution_id INTEGER NOT NULL,
  user_id INTEGER,
  name TEXT NOT NULL,
  body TEXT NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now()
);

CREATE TABLE IF NOT EXISTS bookmarks (
  user_id INTEGER NOT NULL,
  solution_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  PRIMARY KEY (user_id, solution_id)
);

CREATE TABLE IF NOT EXISTS password_resets (
  token TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL,
  created_at TIMESTAMPTZ DEFAULT now(),
  expires_at BIGINT NOT NULL,
  used INTEGER DEFAULT 0
);

CREATE INDEX IF NOT EXISTS idx_solutions_state ON solutions(state);
CREATE INDEX IF NOT EXISTS idx_solutions_sdg ON solutions(sdg_goal);
CREATE INDEX IF NOT EXISTS idx_solutions_status ON solutions(status);
CREATE INDEX IF NOT EXISTS idx_comments_sol ON comments(solution_id);
`;

/* ------------------------------------------------------- backend startup */
if (MODE === 'sqlite') {
  const { DatabaseSync } = require('node:sqlite');
  sqlite = new DatabaseSync(DB_PATH);
  sqlite.exec('PRAGMA journal_mode = WAL;');
  sqlite.exec(SQLITE_SCHEMA);
}

async function ensurePg() {
  if (MODE === 'pg' && !pool) {
    let pg;
    try { pg = require('pg'); }
    catch { throw new Error("The 'pg' package is required for PostgreSQL/Neon. Run: npm install"); }
    // COUNT(*) / SUM(bigint) come back as strings by default - the app expects numbers
    pg.types.setTypeParser(20, v => Number(v));   // int8
    pg.types.setTypeParser(1700, v => Number(v)); // numeric
    let url = RAW_URL;
    if (!/sslmode=/i.test(url)) url += (url.includes('?') ? '&' : '?') + 'sslmode=require';
    const opts = { connectionString: url, max: 10, connectionTimeoutMillis: 15000 };
    if (process.env.PG_SSL_INSECURE === '1') opts.ssl = { rejectUnauthorized: false };
    pool = new pg.Pool(opts);
    pool.on('error', e => console.error('[db] idle client error:', e.message));
  }
  if (MODE === 'pglite' && !pglite) {
    let mod;
    try { mod = await import('@electric-sql/pglite'); }
    catch { throw new Error("The '@electric-sql/pglite' package is required for pglite:// mode. Run: npm install -D @electric-sql/pglite"); }
    pglite = new mod.PGlite(); // in-memory PostgreSQL used by the local test suite
  }
}

let schemaReady = null;
async function ensureSchema() {
  if (MODE === 'sqlite') return;
  if (!schemaReady) {
    schemaReady = (async () => {
      await ensurePg();
      if (MODE === 'pg') await pool.query(PG_SCHEMA);
      else await pglite.exec(PG_SCHEMA);
    })();
    schemaReady.catch(() => { schemaReady = null; }); // allow a retry after a failed boot
  }
  return schemaReady;
}

/* ------------------------------------------- SQLite SQL -> PostgreSQL SQL */
function toPostgres(sql, params) {
  let out = String(sql).replace(/datetime\('now'\)/gi, 'now()');
  // '?' placeholders -> $1..$n, skipping anything inside single quotes
  let n = 0; let inStr = false; let res = '';
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (ch === "'") inStr = !inStr;
    if (ch === '?' && !inStr) { n++; res += '$' + n; } else res += ch;
  }
  // SQLite LIKE is case-insensitive for ASCII; PostgreSQL ILIKE matches that behaviour
  out = res.replace(/(?<![A-Za-z])LIKE\b/g, 'ILIKE');
  const values = (params || []).map(v => (v === undefined ? null : v));
  return { text: out, values };
}

/* Tables that own a serial id column - INSERTs into these get RETURNING id
   so run() can keep exposing lastInsertRowid like SQLite did. */
const ID_TABLES = new Set(['users', 'solutions', 'documents', 'case_studies', 'comments']);

/* COUNT/SUM over bigint/numeric arrive as strings; convert them back to numbers
   using the result field types (works for both pg and PGlite). */
function mapRows(result) {
  const fields = result.fields || [];
  const typeOf = {};
  for (const f of fields) typeOf[f.name] = f.dataTypeID;
  return (result.rows || []).map(row => {
    const out = {};
    for (const k of Object.keys(row)) {
      const v = row[k];
      out[k] = (typeof v === 'string' && (typeOf[k] === 20 || typeOf[k] === 1700)) ? Number(v) : v;
    }
    return out;
  });
}

async function pgAll(sql, params) {
  const { text, values } = toPostgres(sql, params);
  const r = MODE === 'pg' ? await pool.query(text, values) : await pglite.query(text, values);
  return mapRows(r);
}

async function pgRun(sql, params) {
  let returningId = false;
  if (/^\s*insert\s+into\s+/i.test(sql) && !/\breturning\b/i.test(sql)) {
    const m = /^\s*insert\s+into\s+"?([a-z_]+)"?/i.exec(sql);
    if (m && ID_TABLES.has(m[1].toLowerCase())) { sql += ' RETURNING id'; returningId = true; }
  }
  const { text, values } = toPostgres(sql, params);
  const r = MODE === 'pg' ? await pool.query(text, values) : await pglite.query(text, values);
  const changes = r.rowCount != null ? r.rowCount : (r.affectedRows != null ? r.affectedRows : 0);
  const row = returningId && r.rows && r.rows[0];
  return { changes, lastInsertRowid: row ? row.id : undefined };
}

async function pgExec(sql) {
  if (MODE === 'pg') await pool.query(sql);
  else await pglite.exec(sql);
}

/* ------------------------------------------------------------------- API */
const db = {
  prepare(sql) {
    if (MODE === 'sqlite') {
      const stmt = sqlite.prepare(sql);
      return {
        all: (...p) => Promise.resolve(stmt.all(...p)),
        get: (...p) => Promise.resolve(stmt.get(...p)),
        run: (...p) => {
          const r = stmt.run(...p);
          return Promise.resolve({ changes: r.changes, lastInsertRowid: r.lastInsertRowid });
        }
      };
    }
    return {
      all: (...p) => pgAll(sql, p),
      get: async (...p) => (await pgAll(sql, p))[0],
      run: (...p) => pgRun(sql, p)
    };
  },
  exec(sql) {
    if (MODE === 'sqlite') { sqlite.exec(sql); return Promise.resolve(); }
    return pgExec(sql);
  }
};

/* ---------------------------------------------------------------- helpers */
function hashPassword(password, salt) {
  salt = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), salt, 64).toString('hex');
  return { salt, hash: `${salt}:${hash}` };
}
function verifyPassword(password, stored) {
  const [salt] = String(stored).split(':');
  if (!salt) return false;
  const { hash } = hashPassword(password, salt);
  return crypto.timingSafeEqual(Buffer.from(hash), Buffer.from(stored));
}
function publicUser(u) {
  if (!u) return null;
  return { id: u.id, name: u.name, email: u.email, role: u.role, state: u.state, organisation: u.organisation, bio: u.bio, created_at: u.created_at };
}

/* ------------------------------------------------------------- seed check */
async function seedIfEmpty() {
  await ensureSchema();
  const row = await db.prepare('SELECT COUNT(*) c FROM solutions').get();
  if (Number(row.c) > 0) return false;
  await require('./seed')(db);
  return true;
}

const DB_LABEL = MODE === 'pg' ? 'Neon PostgreSQL (persistent)'
  : MODE === 'pglite' ? 'PostgreSQL / PGlite (test)'
  : path.relative(path.join(__dirname, '..'), DB_PATH);

module.exports = { db, hashPassword, verifyPassword, publicUser, seedIfEmpty, DB_PATH, DB_LABEL, MODE, STATES, SDGS, SECTORS };
