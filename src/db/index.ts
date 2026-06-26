import { DatabaseSync } from 'node:sqlite'
import { mkdirSync } from 'node:fs'
import { dirname } from 'node:path'

export type DB = DatabaseSync

/**
 * Open (and migrate) the SQLite database. Pass ':memory:' for tests.
 */
export function initDb(path: string): DB {
  if (path !== ':memory:') {
    mkdirSync(dirname(path), { recursive: true })
  }
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode = WAL;

    CREATE TABLE IF NOT EXISTS merchants (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      email         TEXT    NOT NULL UNIQUE,
      password_hash TEXT    NOT NULL,
      name          TEXT    NOT NULL,
      plan          TEXT    NOT NULL DEFAULT 'trial',
      credits       INTEGER NOT NULL DEFAULT 100,
      created_at    TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id INTEGER NOT NULL,
      token_hash  TEXT    NOT NULL UNIQUE,
      expires_at  TEXT    NOT NULL,
      created_at  TEXT    NOT NULL,
      FOREIGN KEY (merchant_id) REFERENCES merchants(id)
    );

    CREATE TABLE IF NOT EXISTS admin_sessions (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      token_hash  TEXT    NOT NULL UNIQUE,
      expires_at  TEXT    NOT NULL,
      created_at  TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS api_keys (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id INTEGER,
      name        TEXT    NOT NULL,
      key_hash    TEXT    NOT NULL UNIQUE,
      active      INTEGER NOT NULL DEFAULT 1,
      created_at  TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verifications (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      merchant_id  INTEGER,
      api_key_id   INTEGER,
      trans_ref    TEXT,
      sending_bank TEXT,
      payload      TEXT,
      verified     INTEGER NOT NULL DEFAULT 0,
      amount       REAL,
      provider     TEXT,
      status       TEXT,
      result_json  TEXT,
      created_at   TEXT    NOT NULL
    );

    CREATE INDEX IF NOT EXISTS idx_verifications_ref ON verifications (api_key_id, trans_ref);
    CREATE INDEX IF NOT EXISTS idx_verifications_merchant ON verifications (merchant_id, created_at);
  `)

  // lightweight migration for databases created before multi-tenancy
  addColumnIfMissing(db, 'api_keys', 'merchant_id', 'INTEGER')
  addColumnIfMissing(db, 'verifications', 'merchant_id', 'INTEGER')
  addColumnIfMissing(db, 'merchants', 'credits', 'INTEGER NOT NULL DEFAULT 100')

  return db
}

function addColumnIfMissing(db: DB, table: string, column: string, type: string): void {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all() as Array<{ name: string }>
  if (!cols.some((c) => c.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${type}`)
  }
}
