/* SDG Knowledge Hub - database layer (SQLite via node:sqlite) */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const { DatabaseSync } = require('node:sqlite');
const { STATES, SDGS, SECTORS } = require('./constants');

const DB_DIR = process.env.VERCEL
  ? path.join(require('os').tmpdir(), 'sdg-hub-db')
  : path.join(__dirname, '..', 'database');
if (!fs.existsSync(DB_DIR)) fs.mkdirSync(DB_DIR, { recursive: true });
const DB_PATH = path.join(DB_DIR, 'sdg_hub.db');

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');

/* ------------------------------------------------------------------ schema */
db.exec(`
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
`);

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

function countSolutions() { return db.prepare('SELECT COUNT(*) c FROM solutions').get().c; }

/* ------------------------------------------------------------- seed check */
function seedIfEmpty() {
  if (countSolutions() > 0) return false;
  require('./seed')(db);
  return true;
}

module.exports = { db, hashPassword, verifyPassword, publicUser, seedIfEmpty, DB_PATH, STATES, SDGS, SECTORS };
