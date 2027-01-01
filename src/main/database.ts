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
  `ALTER TABLE music_events ADD COLUMN end_date TEXT`,
  `
  CREATE TABLE documents_identities (
    id TEXT PRIMARY KEY,
    number TEXT NOT NULL,
    first_name TEXT NOT NULL,
    last_name TEXT NOT NULL,
    birth_date TEXT,
    birth_place TEXT,
    sex TEXT,
    nationality TEXT,
    parents TEXT,
    address TEXT,
    support_number TEXT,
    issue_date TEXT,
    expiry_date TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE documents_vehicles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('car', 'motorbike', 'van', 'other')),
    plate TEXT NOT NULL,
    vin TEXT,
    registration_date TEXT,
    inspection_date TEXT,
    insurer TEXT,
    policy_number TEXT,
    insurance_expiry TEXT,
    assistance_phone TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE documents_records (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    value TEXT NOT NULL,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  `
  ALTER TABLE documents_vehicles ADD COLUMN current_km INTEGER;
  ALTER TABLE documents_vehicles ADD COLUMN oil_change_date TEXT;
  ALTER TABLE documents_vehicles ADD COLUMN oil_change_km INTEGER;
  ALTER TABLE documents_vehicles ADD COLUMN oil_interval_km INTEGER;
  `,
  `
  CREATE TABLE documents_health_cards (
    id TEXT PRIMARY KEY,
    number TEXT NOT NULL,
    cipsns TEXT,
    cite TEXT,
    social_security_number TEXT,
    issued TEXT,
    expiry_date TEXT,
    doctor TEXT,
    nurse TEXT,
    health_center TEXT,
    appointment_phone TEXT,
    emergency_phone TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
  `,
  `
  CREATE TABLE money_transactions (
    id TEXT PRIMARY KEY,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    amount REAL NOT NULL CHECK (amount > 0),
    concept TEXT NOT NULL,
    date TEXT NOT NULL,
    category TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE money_subscriptions (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    amount REAL NOT NULL CHECK (amount > 0),
    cycle TEXT NOT NULL CHECK (cycle IN ('weekly', 'monthly', 'quarterly', 'biannual', 'yearly')),
    billing_date TEXT NOT NULL,
    account TEXT NOT NULL CHECK (account IN ('revolut', 'bank', 'paypal', 'other')),
    reminder_days INTEGER NOT NULL CHECK (reminder_days BETWEEN 0 AND 30),
    status TEXT NOT NULL CHECK (status IN ('active', 'cancelled')),
    ready_for TEXT,
    notes TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  `ALTER TABLE money_subscriptions ADD COLUMN members TEXT NOT NULL DEFAULT '[]'`,
  `
  ALTER TABLE money_transactions ADD COLUMN source TEXT;
  CREATE UNIQUE INDEX money_transactions_source ON money_transactions (source);
  ALTER TABLE money_subscriptions ADD COLUMN recorded_until TEXT;
  `,
  `
  ALTER TABLE money_transactions ADD COLUMN repeat TEXT
    CHECK (repeat IN ('weekly', 'monthly', 'quarterly', 'biannual', 'yearly'));
  ALTER TABLE money_transactions ADD COLUMN repeat_from TEXT;
  `,
  `
  ALTER TABLE money_transactions ADD COLUMN debtor TEXT;
  ALTER TABLE money_transactions ADD COLUMN debt_amount REAL CHECK (debt_amount > 0);
  `,
  `
  ALTER TABLE money_transactions ADD COLUMN repeat_amount REAL CHECK (repeat_amount > 0);
  ALTER TABLE money_transactions ADD COLUMN repeat_amounts TEXT NOT NULL DEFAULT '{}';
  `,
  `
  CREATE TABLE money_bank_movements (
    id TEXT PRIMARY KEY,
    reference TEXT NOT NULL UNIQUE,
    bank TEXT NOT NULL,
    type TEXT NOT NULL CHECK (type IN ('expense', 'income')),
    amount REAL NOT NULL CHECK (amount > 0),
    concept TEXT NOT NULL,
    date TEXT NOT NULL,
    linked_to TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `,
  `
  CREATE TABLE money_budgets (
    id TEXT PRIMARY KEY,
    category TEXT NOT NULL UNIQUE,
    amount REAL NOT NULL CHECK (amount > 0),
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  `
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
