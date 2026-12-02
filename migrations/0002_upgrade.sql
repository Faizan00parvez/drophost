-- Migration for existing DropHost D1 databases
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  email TEXT UNIQUE NOT NULL,
  name TEXT,
  auth_provider TEXT NOT NULL DEFAULT 'email',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS auth_codes (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL,
  code_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS abuse_reports (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT,
  url TEXT NOT NULL,
  reason TEXT NOT NULL,
  details TEXT,
  reporter_email TEXT,
  ip_hash TEXT,
  status TEXT NOT NULL DEFAULT 'open',
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT,
  message TEXT NOT NULL,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

ALTER TABLE sites ADD COLUMN user_id TEXT;
ALTER TABLE sites ADD COLUMN alert_email TEXT;
ALTER TABLE sites ADD COLUMN custom_domain TEXT;
ALTER TABLE sites ADD COLUMN expires_at TEXT;
ALTER TABLE sites ADD COLUMN status TEXT NOT NULL DEFAULT 'active';

ALTER TABLE licenses ADD COLUMN user_id TEXT;
ALTER TABLE licenses ADD COLUMN dodo_payment_id TEXT;

CREATE INDEX IF NOT EXISTS idx_sites_user ON sites(user_id, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_hash, updated_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sites_custom_domain ON sites(custom_domain) WHERE custom_domain IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);
CREATE INDEX IF NOT EXISTS idx_auth_codes_email ON auth_codes(email);
