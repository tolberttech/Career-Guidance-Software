import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, chmodSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { join } from 'node:path';
import { OPPORTUNITIES } from '../data/opportunities.js';

export const OPP_COLS = ['kind', 'title', 'org', 'place', 'county', 'fields', 'deadline', 'usual', 'covers', 'who', 'how', 'url', 'checked'];

export function openDb(dir) {
  let file = ':memory:';
  if (dir) { mkdirSync(dir, { recursive: true, mode: 0o700 }); file = join(dir, 'career-guide.db'); }
  const db = new DatabaseSync(file);
  if (dir) chmodSync(file, 0o600);
  db.exec(`
    PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 4000; PRAGMA secure_delete = ON;
    CREATE TABLE IF NOT EXISTS meta (k TEXT PRIMARY KEY, v TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, login TEXT NOT NULL UNIQUE, name TEXT NOT NULL,
      pass TEXT NOT NULL, recovery TEXT NOT NULL, role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','mentor','admin')),
      county TEXT NOT NULL DEFAULT '', level TEXT NOT NULL DEFAULT '', goal TEXT NOT NULL DEFAULT '',
      quiz TEXT NOT NULL DEFAULT '', cv TEXT NOT NULL DEFAULT '', created TEXT NOT NULL DEFAULT (datetime('now')));
    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, expires INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS saved (
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, kind TEXT NOT NULL, ref TEXT NOT NULL,
      created TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (user_id, kind, ref));
    CREATE TABLE IF NOT EXISTS opportunities (
      id INTEGER PRIMARY KEY, kind TEXT NOT NULL, title TEXT NOT NULL, org TEXT NOT NULL, place TEXT NOT NULL DEFAULT '',
      county TEXT NOT NULL DEFAULT '', fields TEXT NOT NULL DEFAULT '', deadline TEXT, usual TEXT NOT NULL DEFAULT '',
      covers TEXT NOT NULL DEFAULT '', who TEXT NOT NULL DEFAULT '', how TEXT NOT NULL DEFAULT '', url TEXT NOT NULL DEFAULT '',
      checked TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS questions (
      id INTEGER PRIMARY KEY, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, field TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL, share INTEGER NOT NULL DEFAULT 0, answer TEXT NOT NULL DEFAULT '',
      mentor_id INTEGER REFERENCES users(id) ON DELETE SET NULL, public INTEGER NOT NULL DEFAULT 0,
      created TEXT NOT NULL DEFAULT (datetime('now')), answered TEXT);
  `);
  const meta = (k) => db.prepare('SELECT v FROM meta WHERE k = ?').get(k)?.v;
  db.prepare('INSERT OR IGNORE INTO meta VALUES (?, ?)').run('csrf_key', randomBytes(32).toString('hex'));
  // Seed once only, so listings an admin deletes stay deleted.
  if (!meta('seeded')) {
    const add = db.prepare(`INSERT INTO opportunities (${OPP_COLS}) VALUES (${OPP_COLS.map(() => '?')})`);
    db.exec('BEGIN');
    for (const o of OPPORTUNITIES) add.run(...OPP_COLS.map((k) => o[k] ?? null));
    db.prepare('INSERT INTO meta VALUES (?, ?)').run('seeded', '1');
    db.exec('COMMIT');
  }
  const cache = new Map();
  const q = (sql) => cache.get(sql) ?? cache.set(sql, db.prepare(sql)).get(sql);
  return {
    csrfKey: meta('csrf_key'),
    get: (sql, ...a) => q(sql).get(...a),
    all: (sql, ...a) => q(sql).all(...a),
    run: (sql, ...a) => q(sql).run(...a),
    close: () => db.close(),
  };
}
