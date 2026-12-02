CREATE TABLE IF NOT EXISTS sites (
  slug TEXT PRIMARY KEY,
  title TEXT NOT NULL,
  html TEXT NOT NULL,
  owner_hash TEXT NOT NULL,
  attendance_config TEXT,
  attendance_closed INTEGER NOT NULL DEFAULT 0,
  auto_wire INTEGER NOT NULL DEFAULT 1,
  hide_badge INTEGER NOT NULL DEFAULT 0,
  alert_telegram_chat_id TEXT,
  alert_email TEXT,
  webhook_url TEXT,
  passcode_hash TEXT,
  passcode_version INTEGER NOT NULL DEFAULT 0,
  custom_domain TEXT,
  deploy_version TEXT,
  views INTEGER NOT NULL DEFAULT 0,
  file_count INTEGER NOT NULL DEFAULT 1,
  total_bytes INTEGER NOT NULL DEFAULT 0,
  expires_at TEXT,
  status TEXT NOT NULL DEFAULT 'active',
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS site_files (
  slug TEXT NOT NULL,
  path TEXT NOT NULL,
  content_type TEXT NOT NULL,
  is_base64 INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, path)
);

CREATE TABLE IF NOT EXISTS site_assets (
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  path TEXT NOT NULL,
  content_type TEXT NOT NULL,
  is_base64 INTEGER NOT NULL DEFAULT 0,
  chunk_count INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, version, path)
);

CREATE TABLE IF NOT EXISTS site_asset_chunks (
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  path TEXT NOT NULL,
  chunk_index INTEGER NOT NULL,
  content TEXT NOT NULL,
  PRIMARY KEY (slug, version, path, chunk_index)
);

CREATE TABLE IF NOT EXISTS staged_deploys (
  deploy_version TEXT PRIMARY KEY,
  slug TEXT NOT NULL,
  owner_hash TEXT NOT NULL,
  total_bytes INTEGER NOT NULL DEFAULT 0,
  file_count INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS submissions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL,
  payload_json TEXT NOT NULL,
  ip_hash TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS monthly_usage (
  owner_hash TEXT NOT NULL,
  month_key TEXT NOT NULL,
  submissions_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_hash, month_key)
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_start INTEGER NOT NULL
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

CREATE INDEX IF NOT EXISTS idx_submissions_slug ON submissions(slug, id DESC);
CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_hash, updated_at DESC);
CREATE INDEX IF NOT EXISTS idx_site_files_slug ON site_files(slug);
CREATE INDEX IF NOT EXISTS idx_site_assets_slug_ver ON site_assets(slug, version);
CREATE INDEX IF NOT EXISTS idx_site_asset_chunks_lookup ON site_asset_chunks(slug, version, path, chunk_index);
CREATE INDEX IF NOT EXISTS idx_staged_deploys_created ON staged_deploys(created_at);
CREATE UNIQUE INDEX IF NOT EXISTS idx_sites_custom_domain ON sites(custom_domain) WHERE custom_domain IS NOT NULL;
