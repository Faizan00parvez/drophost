ALTER TABLE sites ADD COLUMN file_count INTEGER NOT NULL DEFAULT 1;
ALTER TABLE sites ADD COLUMN total_bytes INTEGER NOT NULL DEFAULT 0;

CREATE TABLE IF NOT EXISTS site_files (
  slug TEXT NOT NULL,
  path TEXT NOT NULL,
  content_type TEXT NOT NULL,
  is_base64 INTEGER NOT NULL DEFAULT 0,
  content TEXT NOT NULL,
  size_bytes INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (slug, path)
);

CREATE INDEX IF NOT EXISTS idx_site_files_slug ON site_files(slug);
