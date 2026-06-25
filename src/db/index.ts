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

    CREATE TABLE IF NOT EXISTS api_keys (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      name       TEXT    NOT NULL,
      key_hash   TEXT    NOT NULL UNIQUE,
      active     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL
    );

    CREATE TABLE IF NOT EXISTS verifications (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      api_key_id   INTEGER NOT NULL,
      trans_ref    TEXT,
      sending_bank TEXT,
      payload      TEXT,
      verified     INTEGER NOT NULL DEFAULT 0,
      amount       REAL,
      provider     TEXT,
      status       TEXT,
      result_json  TEXT,
      created_at   TEXT    NOT NULL,
      FOREIGN KEY (api_key_id) REFERENCES api_keys(id)
    );

    CREATE INDEX IF NOT EXISTS idx_verifications_ref
      ON verifications (api_key_id, trans_ref);
  `)
  return db
}
