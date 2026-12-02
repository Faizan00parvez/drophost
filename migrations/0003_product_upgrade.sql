ALTER TABLE sites ADD COLUMN license_hash TEXT;
ALTER TABLE sites ADD COLUMN webhook_url TEXT;
ALTER TABLE sites ADD COLUMN passcode_hash TEXT;
CREATE INDEX IF NOT EXISTS idx_sites_license ON sites(license_hash, updated_at DESC);
