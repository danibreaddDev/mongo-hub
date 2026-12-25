import { DatabaseSync } from 'node:sqlite'

/**
 * Cada entrada sube la versión del esquema en uno. No edites una migración ya
 * publicada: añade otra al final.
 */
const MIGRATIONS = [
  `
  CREATE TABLE music_albums (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL,
    artist TEXT NOT NULL,
    format TEXT NOT NULL CHECK (format IN ('vinyl', 'cd', 'digital', 'cassette')),
    year INTEGER,
    genre TEXT,
    label TEXT,
    condition TEXT,
    purchase_date TEXT,
    price REAL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    cover_url TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE music_events (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('concert', 'festival', 'club', 'other')),
    date TEXT NOT NULL,
    artists TEXT,
    venue TEXT,
    city TEXT,
    price REAL,
    rating INTEGER CHECK (rating BETWEEN 1 AND 5),
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  `
  ALTER TABLE music_albums RENAME COLUMN purchase_date TO acquired_date;
  ALTER TABLE music_albums DROP COLUMN condition;
  ALTER TABLE music_albums DROP COLUMN price;
  ALTER TABLE music_albums ADD COLUMN songs TEXT NOT NULL DEFAULT '[]';
  `,
  `ALTER TABLE music_albums DROP COLUMN label`,
  `ALTER TABLE music_events ADD COLUMN end_date TEXT`
]

export function openDatabase(path: string): DatabaseSync {
  const db = new DatabaseSync(path)
  const row = db.prepare('PRAGMA user_version').get() as unknown as { user_version: number }

  for (let version = row.user_version; version < MIGRATIONS.length; version++) {
    db.exec('BEGIN')
    try {
      db.exec(MIGRATIONS[version]!)
      db.exec(`PRAGMA user_version = ${version + 1}`)
      db.exec('COMMIT')
    } catch (error) {
      db.exec('ROLLBACK')
      throw error
    }
  }
  return db
}
