-- Migration 0005: Free-only DropHost hardening (atomic site_assets versioning, passcode version, monthly usage tracking)
CREATE TABLE IF NOT EXISTS site_assets (
  slug TEXT NOT NULL,
  version TEXT NOT NULL,
  path TEXT NOT NULL,
  content_type TEXT NOT NULL,
  is_base64 INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, version, path)
);

CREATE TABLE IF NOT EXISTS monthly_usage (
  owner_hash TEXT NOT NULL,
  month_key TEXT NOT NULL,
  submissions_count INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (owner_hash, month_key)
);

CREATE INDEX IF NOT EXISTS idx_site_assets_slug_ver ON site_assets(slug, version);
