const APP_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const HOSTED_PAGE_SECURITY_HEADERS = {
  'Content-Type': 'text/html; charset=utf-8',
  'X-Content-Type-Options': 'nosniff',
  'X-Robots-Tag': 'noindex, nofollow',
  'Referrer-Policy': 'no-referrer',
  'Cross-Origin-Opener-Policy': 'same-origin',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), payment=()',
  'Content-Security-Policy': "default-src 'self' https: data: 'unsafe-inline' 'unsafe-eval'; frame-ancestors 'none'; base-uri 'self';",
  'Cache-Control': 'public, max-age=60',
};

const CLEAN_HTML_ROUTES = new Set([
  '/about',
  '/demo',
  '/privacy',
  '/settings',
  '/terms',
  '/refund',
  '/contact',
  '/report-abuse',
  '/templates',
  '/attendance',
  '/use-cases/ai-landing-page-hosting',
  '/use-cases/waitlist-form-hosting',
  '/use-cases/freelance-portfolio-hosting',
  '/use-cases/free-zip-site-hosting',
]);

const NOINDEX_APP_ROUTES = new Set(['/settings', '/refund', '/404', '/404.html']);

const FREE_LIMITS = {
  maxSites: 25,
  maxSubmissionsPerMonth: 1000,
  maxFiles: 150,
  maxTotalBytes: 25_000_000,
  maxFileBytes: 10_000_000,
};

const D1_BINARY_CHUNK_CHARS = 900_000;
const D1_TEXT_CHUNK_CHARS = 450_000;
const INLINE_SITE_HTML_MAX_CHARS = 450_000;

let schemaChecked = false;
let turnstileWarned = false;

async function ensureSchema(env) {
  if (!turnstileWarned && (Boolean(env.TURNSTILE_SECRET_KEY) !== Boolean(env.TURNSTILE_SITE_KEY))) {
    turnstileWarned = true;
    console.warn(JSON.stringify({
      event: 'turnstile_misconfigured',
      hasSecret: Boolean(env.TURNSTILE_SECRET_KEY),
      hasSiteKey: Boolean(env.TURNSTILE_SITE_KEY),
    }));
  }

  if (schemaChecked || !env.DB) return;
  try {
    await env.DB.batch([
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS sites (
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
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        ip_hash TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS rate_limits (
        bucket_key TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 1,
        window_start INTEGER NOT NULL
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS site_files (
        slug TEXT NOT NULL,
        path TEXT NOT NULL,
        content_type TEXT NOT NULL,
        is_base64 INTEGER NOT NULL DEFAULT 0,
        content TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (slug, path)
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS site_assets (
        slug TEXT NOT NULL,
        version TEXT NOT NULL,
        path TEXT NOT NULL,
        content_type TEXT NOT NULL,
        is_base64 INTEGER NOT NULL DEFAULT 0,
        chunk_count INTEGER NOT NULL DEFAULT 0,
        content TEXT NOT NULL,
        size_bytes INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (slug, version, path)
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS site_asset_chunks (
        slug TEXT NOT NULL,
        version TEXT NOT NULL,
        path TEXT NOT NULL,
        chunk_index INTEGER NOT NULL,
        content TEXT NOT NULL,
        PRIMARY KEY (slug, version, path, chunk_index)
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS staged_deploys (
        deploy_version TEXT PRIMARY KEY,
        slug TEXT NOT NULL,
        owner_hash TEXT NOT NULL,
        total_bytes INTEGER NOT NULL DEFAULT 0,
        file_count INTEGER NOT NULL DEFAULT 0,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS monthly_usage (
        owner_hash TEXT NOT NULL,
        month_key TEXT NOT NULL,
        submissions_count INTEGER NOT NULL DEFAULT 0,
        PRIMARY KEY (owner_hash, month_key)
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS abuse_reports (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT,
        url TEXT NOT NULL,
        reason TEXT NOT NULL,
        details TEXT,
        reporter_email TEXT,
        ip_hash TEXT,
        status TEXT NOT NULL DEFAULT 'open',
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
      env.DB.prepare(`CREATE TABLE IF NOT EXISTS contact_messages (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        name TEXT NOT NULL,
        email TEXT NOT NULL,
        subject TEXT,
        message TEXT NOT NULL,
        ip_hash TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      )`),
    ]);

    const siteCols = await env.DB.prepare('PRAGMA table_info(sites)').all();
    const existingSiteCols = new Set((siteCols.results || []).map(c => c.name));
    const missingSiteCols = [
      ['attendance_config', 'TEXT'],
      ['attendance_closed', 'INTEGER NOT NULL DEFAULT 0'],
      ['alert_email', 'TEXT'],
      ['webhook_url', 'TEXT'],
      ['passcode_hash', 'TEXT'],
      ['passcode_version', 'INTEGER NOT NULL DEFAULT 0'],
      ['custom_domain', 'TEXT'],
      ['deploy_version', 'TEXT'],
      ['file_count', 'INTEGER NOT NULL DEFAULT 1'],
      ['total_bytes', 'INTEGER NOT NULL DEFAULT 0'],
      ['expires_at', 'TEXT'],
      ['status', "TEXT NOT NULL DEFAULT 'active'"],
    ];
    for (const [col, def] of missingSiteCols) {
      if (!existingSiteCols.has(col)) {
        await env.DB.prepare(`ALTER TABLE sites ADD COLUMN ${col} ${def}`).run();
      }
    }

    const assetCols = await env.DB.prepare('PRAGMA table_info(site_assets)').all();
    const existingAssetCols = new Set((assetCols.results || []).map(c => c.name));
    if (!existingAssetCols.has('chunk_count')) {
      await env.DB.prepare('ALTER TABLE site_assets ADD COLUMN chunk_count INTEGER NOT NULL DEFAULT 0').run();
    }

    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_submissions_slug ON submissions(slug, id DESC)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_sites_owner ON sites(owner_hash, updated_at DESC)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_site_files_slug ON site_files(slug)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_site_assets_slug_ver ON site_assets(slug, version)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_site_asset_chunks_lookup ON site_asset_chunks(slug, version, path, chunk_index)').run();
    await env.DB.prepare('CREATE INDEX IF NOT EXISTS idx_staged_deploys_created ON staged_deploys(created_at)').run();
    await env.DB.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_sites_custom_domain ON sites(custom_domain) WHERE custom_domain IS NOT NULL').run();

    schemaChecked = true;
  } catch (err) {
    console.error(JSON.stringify({ event: 'schema_check_error', message: err.message }));
  }
}

function json(data, status = 200, extraHeaders = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...APP_SECURITY_HEADERS, ...extraHeaders },
  });
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, m => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[m]));
}

function sanitizeSlug(raw) {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

function isValidEmail(email) {
  const s = String(email || '').trim().toLowerCase();
  return s.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(s);
}

function sanitizeSubdomain(raw) {
  const host = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0]
    .split(':')[0];
  if (!host) return { domain: null, error: null };
  if (!/^[a-z0-9.-]+$/.test(host) || host.length > 180) {
    return { domain: null, error: 'Invalid domain format.' };
  }
  const parts = host.split('.').filter(Boolean);
  if (parts.length < 3) {
    return {
      domain: null,
      error: 'Use a subdomain like www.yourdomain.com or pages.yourdomain.com (bare root domains are not supported).',
    };
  }
  return { domain: host, error: null };
}

function sanitizeWebhookUrl(raw) {
  const val = String(raw || '').trim();
  if (!val) return { url: null, error: null };
  if (val.length > 400) return { url: null, error: 'Webhook URL is too long.' };
  let parsed;
  try {
    parsed = new URL(val);
  } catch (e) {
    return { url: null, error: 'Enter a valid https:// Discord or Slack webhook URL.' };
  }
  if (parsed.protocol !== 'https:') {
    return { url: null, error: 'Webhook URL must start with https://' };
  }
  if (parsed.username || parsed.password) {
    return { url: null, error: 'Webhook URLs cannot include embedded credentials.' };
  }
  const host = parsed.hostname.toLowerCase();
  const isDiscord = (host === 'discord.com' || host === 'discordapp.com') && /^\/api\/webhooks\/[0-9]+\/[A-Za-z0-9_-]+/.test(parsed.pathname);
  const isSlack = host === 'hooks.slack.com' && /^\/services\/[A-Za-z0-9/_-]+$/.test(parsed.pathname);
  if (!isDiscord && !isSlack) {
    return {
      url: null,
      error: 'Only Discord (https://discord.com/api/webhooks/...) and Slack (https://hooks.slack.com/services/...) webhook URLs are supported.',
    };
  }
  return { url: parsed.toString(), error: null };
}

function isIgnoredAssetPath(relPath) {
  const lower = relPath.toLowerCase();
  const base = lower.split('/').pop() || '';
  if (
    lower.startsWith('.git/') ||
    lower.includes('/.git/') ||
    lower.startsWith('node_modules/') ||
    lower.includes('/node_modules/') ||
    lower.startsWith('.next/') ||
    lower.includes('/.next/') ||
    lower.startsWith('__macosx/') ||
    lower.includes('/__macosx/')
  ) {
    return true;
  }
  return base === '.ds_store' || base === 'thumbs.db' || base === '.env' || base.startsWith('.env.');
}

function normalizeAssetPath(rawPath) {
  const cleaned = String(rawPath || '')
    .replace(/\\/g, '/')
    .trim()
    .replace(/^\/+/, '');
  if (!cleaned) return '';
  if (/[\x00-\x1f]/.test(cleaned) || cleaned.length > 240) return null;
  const parts = [];
  for (const seg of cleaned.split('/')) {
    if (!seg || seg === '.') continue;
    if (seg === '..') return null;
    parts.push(seg);
  }
  const normalized = parts.join('/');
  if (!normalized || isIgnoredAssetPath(normalized)) return null;
  return normalized;
}

function inferContentType(filePath, providedType = '') {
  const ext = (String(filePath || '').toLowerCase().match(/\.[a-z0-9]+$/) || [''])[0];
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.htm': 'text/html; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.map': 'application/json; charset=utf-8',
    '.webmanifest': 'application/manifest+json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.gif': 'image/gif',
    '.webp': 'image/webp',
    '.avif': 'image/avif',
    '.ico': 'image/x-icon',
    '.woff': 'font/woff',
    '.woff2': 'font/woff2',
    '.ttf': 'font/ttf',
    '.otf': 'font/otf',
    '.eot': 'application/vnd.ms-fontobject',
    '.txt': 'text/plain; charset=utf-8',
    '.md': 'text/markdown; charset=utf-8',
    '.csv': 'text/csv; charset=utf-8',
    '.xml': 'application/xml; charset=utf-8',
    '.xhtml': 'application/xhtml+xml; charset=utf-8',
    '.pdf': 'application/pdf',
    '.wasm': 'application/wasm',
    '.mp3': 'audio/mpeg',
    '.wav': 'audio/wav',
    '.ogg': 'audio/ogg',
    '.mp4': 'video/mp4',
    '.webm': 'video/webm',
  };
  if (map[ext]) return map[ext];
  const safe = String(providedType || '').split(';')[0].trim().toLowerCase();
  const isDangerousMime =
    !safe ||
    safe.includes('html') ||
    safe.includes('svg') ||
    safe.includes('xml') ||
    safe.includes('javascript') ||
    safe.includes('ecmascript');
  if (!isDangerousMime && /^[a-z0-9.+-]+\/[a-z0-9.+-]+$/.test(safe)) return safe;
  return 'application/octet-stream';
}

function isBinaryContentType(contentType) {
  const lower = String(contentType || '').toLowerCase();
  if (lower.startsWith('text/') || lower.includes('javascript') || lower.includes('json') || lower.includes('xml') || lower.includes('svg')) {
    return false;
  }
  return true;
}

function rewriteMultiFileHtmlPaths(rawHtml, slugPrefix, servedPath = 'index.html') {
  let out = String(rawHtml || '');
  // Rewrite root-relative href="/..." and src="/..." (e.g. from Vite/React/Astro builds) to /s/:slug/...
  out = out.replace(
    /(\b(?:src|href|poster)=["'])\/(?!\/|api\/|s\/)([^"']*["'])/gi,
    (_, attr, rest) => `${attr}${slugPrefix}${rest}`
  );
  // Resolve relative <base> against the served document's directory so sibling assets work both at root and nested paths
  const norm = normalizeAssetPath(servedPath) || 'index.html';
  const lastSlash = norm.lastIndexOf('/');
  const dirPrefix = lastSlash >= 0 ? norm.slice(0, lastSlash + 1) : '';
  const baseHref = `${slugPrefix}${dirPrefix}`;

  if (!/<base\b/i.test(out)) {
    const baseTag = `<base href="${escapeHtml(baseHref)}" />`;
    if (/<head[^>]*>/i.test(out)) {
      out = out.replace(/<head[^>]*>/i, m => `${m}\n  ${baseTag}`);
    } else if (/<html[^>]*>/i.test(out)) {
      out = out.replace(/<html[^>]*>/i, m => `${m}\n<head>${baseTag}</head>`);
    } else {
      out = `${baseTag}\n${out}`;
    }
  }
  return out;
}

function cleanBase64(b64) {
  const str = String(b64 || '');
  return /\s/.test(str) ? str.replace(/\s+/g, '') : str;
}

function isValidBase64(b64) {
  const cleaned = cleanBase64(b64);
  if (!cleaned) return true;
  return cleaned.length % 4 === 0 && /^[A-Za-z0-9+/]+={0,2}$/.test(cleaned);
}

function base64DecodedByteLength(b64) {
  const cleaned = cleanBase64(b64);
  if (!cleaned) return 0;
  if (!isValidBase64(cleaned)) return -1;
  let padding = 0;
  if (cleaned.endsWith('==')) padding = 2;
  else if (cleaned.endsWith('=')) padding = 1;
  return (cleaned.length * 3) / 4 - padding;
}

function decodeBase64Bytes(b64) {
  const cleaned = cleanBase64(b64);
  if (!isValidBase64(cleaned)) {
    throw new Error('Invalid base64 encoding.');
  }
  const bin = atob(cleaned);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) {
    bytes[i] = bin.charCodeAt(i);
  }
  return bytes;
}

function splitStringForD1(content, isBase64) {
  const str = String(content || '');
  const limit = isBase64 ? D1_BINARY_CHUNK_CHARS : D1_TEXT_CHUNK_CHARS;
  if (str.length <= limit) return [str];
  const chunks = [];
  let start = 0;
  while (start < str.length) {
    let end = Math.min(str.length, start + limit);
    if (!isBase64 && end < str.length) {
      const code = str.charCodeAt(end - 1);
      if (code >= 0xd800 && code <= 0xdbff) {
        end -= 1;
      }
    }
    chunks.push(str.slice(start, end));
    start = end;
  }
  return chunks;
}

async function insertAssetRowsWithChunks(env, slug, deployVersion, files) {
  const smallQueue = [];
  let smallQueueChars = 0;

  async function flushSmallQueue() {
    if (!smallQueue.length) return;
    await env.DB.batch(
      smallQueue.map(f =>
        env.DB.prepare(
          'INSERT INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES (?, ?, ?, ?, ?, 0, ?, ?)'
        ).bind(slug, deployVersion, f.path, f.contentType, f.isBase64, f.content, f.sizeBytes)
      )
    );
    smallQueue.length = 0;
    smallQueueChars = 0;
  }

  for (const f of files) {
    const isB64 = Boolean(f.isBase64);
    const cleanedContent = isB64 ? cleanBase64(f.content) : String(f.content ?? '');
    const chunks = splitStringForD1(cleanedContent, isB64);

    if (chunks.length === 1) {
      if (smallQueue.length >= 10 || (smallQueue.length > 0 && smallQueueChars + chunks[0].length > 900_000)) {
        await flushSmallQueue();
      }
      smallQueue.push({ ...f, content: chunks[0] });
      smallQueueChars += chunks[0].length;
      continue;
    }

    await flushSmallQueue();
    await env.DB.prepare(
      'INSERT INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
    ).bind(slug, deployVersion, f.path, f.contentType, isB64 ? 1 : 0, chunks.length, '', f.sizeBytes).run();

    for (let idx = 0; idx < chunks.length; idx += 2) {
      const slice = chunks.slice(idx, idx + 2);
      await env.DB.batch(
        slice.map((chunkStr, offset) =>
          env.DB.prepare(
            'INSERT INTO site_asset_chunks (slug, version, path, chunk_index, content) VALUES (?, ?, ?, ?, ?)'
          ).bind(slug, deployVersion, f.path, idx + offset, chunkStr)
        )
      );
    }
  }

  await flushSmallQueue();
}

async function readJsonBodyLimited(request, maxBytes) {
  if (!request.body) {
    return { data: {}, error: null };
  }
  const reader = request.body.getReader();
  const chunks = [];
  let total = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        total += value.byteLength;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          return { data: null, status: 413, error: `Request exceeds ${Math.round(maxBytes / 1000)} KB limit.` };
        }
        chunks.push(value);
      }
    }
  } catch (err) {
    return { data: null, status: 400, error: 'Failed to read request body.' };
  }
  const combined = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    combined.set(chunk, offset);
    offset += chunk.byteLength;
  }
  const rawText = new TextDecoder().decode(combined);
  if (!rawText.trim()) return { data: {}, error: null };
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { data: null, status: 400, error: 'JSON body must be an object.' };
    }
    return { data: parsed, error: null };
  } catch (e) {
    return { data: null, status: 400, error: 'Invalid JSON.' };
  }
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return Array.from(new Uint8Array(buf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function bytesToHex(bytes) {
  return Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('');
}

async function hashPasscode(slug, password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const saltHex = bytesToHex(salt);
  const keyMat = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(`${slug}:${password}`),
    { name: 'PBKDF2' },
    false,
    ['deriveBits']
  );
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt, iterations: 50000, hash: 'SHA-256' },
    keyMat,
    256
  );
  return `pbkdf2$${saltHex}$${bytesToHex(new Uint8Array(bits))}`;
}

async function verifyPasscode(slug, password, storedHash) {
  if (!storedHash) return false;
  if (storedHash.startsWith('pbkdf2$')) {
    const parts = storedHash.split('$');
    if (parts.length !== 3) return false;
    const [, saltHex, expectedHex] = parts;
    const salt = new Uint8Array(saltHex.match(/.{1,2}/g).map(h => parseInt(h, 16)));
    const keyMat = await crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(`${slug}:${password}`),
      { name: 'PBKDF2' },
      false,
      ['deriveBits']
    );
    const bits = await crypto.subtle.deriveBits(
      { name: 'PBKDF2', salt, iterations: 50000, hash: 'SHA-256' },
      keyMat,
      256
    );
    return timingSafeEqualStr(bytesToHex(new Uint8Array(bits)), expectedHex);
  }
  const legacyHex = await sha256Hex(`${slug}:${password}`);
  return timingSafeEqualStr(legacyHex, storedHash);
}

async function signHmacHex(secret, payload) {
  const key = await crypto.subtle.importKey(
    'raw',
    new TextEncoder().encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign']
  );
  const sigBuf = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload));
  return Array.from(new Uint8Array(sigBuf)).map(b => b.toString(16).padStart(2, '0')).join('');
}

function timingSafeEqualStr(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

function parseCookies(header) {
  const out = {};
  if (!header) return out;
  for (const part of String(header).split(';')) {
    const idx = part.indexOf('=');
    if (idx <= 0) continue;
    const k = part.slice(0, idx).trim();
    const v = part.slice(idx + 1).trim();
    if (k) out[k] = v;
  }
  return out;
}

function getUnlockSigningSecret(env, site) {
  const baseSecret = env.UNLOCK_SECRET || env.SESSION_SECRET || `${site.passcode_hash}:${site.owner_hash}`;
  return `${baseSecret}:${site.passcode_hash}`;
}

async function computeUnlockToken(env, site, expSec) {
  const secret = getUnlockSigningSecret(env, site);
  const ver = Number(site.passcode_version || 0);
  const sigHex = await signHmacHex(secret, `unlock:${site.slug}:${ver}:${expSec}`);
  return `${expSec}.${sigHex}`;
}

async function hasValidUnlockCookie(request, env, site) {
  if (!site.passcode_hash) return true;
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[`dh_access_${site.slug}`];
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const expSec = Number(token.slice(0, dotIdx));
  if (!Number.isInteger(expSec) || expSec <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = await computeUnlockToken(env, site, expSec);
  return timingSafeEqualStr(token, expected);
}

function getAttendanceSigningSecret(env, site) {
  return env.UNLOCK_SECRET || env.SESSION_SECRET || `att:${site.owner_hash}:${site.slug}`;
}

async function computeAttendanceToken(env, site, expSec) {
  const secret = getAttendanceSigningSecret(env, site);
  const sigHex = await signHmacHex(secret, `att:${site.slug}:${expSec}`);
  return `${expSec}.${sigHex}`;
}

async function hasValidAttendanceCookie(request, env, site) {
  if (!site || !site.attendance_config) return false;
  const cookies = parseCookies(request.headers.get('Cookie'));
  const token = cookies[`dh_att_${site.slug}`];
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;
  const expSec = Number(token.slice(0, dotIdx));
  if (!Number.isInteger(expSec) || expSec <= Math.floor(Date.now() / 1000)) {
    return false;
  }
  const expected = await computeAttendanceToken(env, site, expSec);
  return timingSafeEqualStr(token, expected);
}

async function checkRateLimit(env, bucketKey, maxRequests, windowSeconds) {
  const nowSec = Math.floor(Date.now() / 1000);
  const windowCutoff = nowSec - windowSeconds;
  const res = await env.DB.prepare(
    `INSERT INTO rate_limits (bucket_key, count, window_start) VALUES (?, 1, ?)
     ON CONFLICT(bucket_key) DO UPDATE SET
       count = CASE WHEN window_start <= ? THEN 1 ELSE count + 1 END,
       window_start = CASE WHEN window_start <= ? THEN excluded.window_start ELSE window_start END
     WHERE window_start <= ? OR count < ?`
  ).bind(bucketKey, nowSec, windowCutoff, windowCutoff, windowCutoff, maxRequests).run();

  return Boolean(res && res.meta && res.meta.changes === 1);
}

function resolveAppOrigin(env, fallbackOrigin) {
  try {
    return env.APP_URL ? new URL(env.APP_URL).origin : fallbackOrigin;
  } catch (e) {
    return fallbackOrigin;
  }
}

function resolveHostedOrigin(env, fallbackOrigin) {
  try {
    return env.HOSTED_ORIGIN ? new URL(env.HOSTED_ORIGIN).origin : fallbackOrigin;
  } catch (e) {
    return fallbackOrigin;
  }
}

function getCorsFormHeaders(request, env, allowCredentials = false) {
  const reqOrigin = request.headers.get('Origin');
  const headers = {
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Max-Age': '86400',
  };
  if (allowCredentials && reqOrigin) {
    const reqUrlOrigin = new URL(request.url).origin;
    const appOrigin = resolveAppOrigin(env, reqUrlOrigin);
    const hostedOrigin = resolveHostedOrigin(env, reqUrlOrigin);
    if (reqOrigin === reqUrlOrigin || reqOrigin === appOrigin || reqOrigin === hostedOrigin) {
      headers['Access-Control-Allow-Origin'] = reqOrigin;
      headers['Access-Control-Allow-Credentials'] = 'true';
      headers['Vary'] = 'Origin';
      return headers;
    }
  }
  headers['Access-Control-Allow-Origin'] = '*';
  return headers;
}

async function getCurrentMonthUsage(env, ownerHash) {
  if (!ownerHash) return 0;
  const monthKey = new Date().toISOString().slice(0, 7);
  const usageRow = await env.DB.prepare(
    'SELECT submissions_count FROM monthly_usage WHERE owner_hash = ? AND month_key = ?'
  ).bind(ownerHash, monthKey).first();
  if (usageRow) return Number(usageRow.submissions_count || 0);

  const countRow = await env.DB.prepare(
    `SELECT COUNT(*) as c FROM submissions s
     INNER JOIN sites st ON st.slug = s.slug
     WHERE st.owner_hash = ? AND s.created_at >= datetime('now', 'start of month')`
  ).bind(ownerHash).first();
  return countRow ? Number(countRow.c || 0) : 0;
}

async function consumeMonthlySubmissionQuota(env, ownerHash, monthlyLimit) {
  const monthKey = new Date().toISOString().slice(0, 7);
  const existing = await env.DB.prepare(
    'SELECT submissions_count FROM monthly_usage WHERE owner_hash = ? AND month_key = ?'
  ).bind(ownerHash, monthKey).first();

  if (!existing) {
    const seedRow = await env.DB.prepare(
      `SELECT COUNT(*) as c FROM submissions s
       INNER JOIN sites st ON st.slug = s.slug
       WHERE st.owner_hash = ? AND s.created_at >= datetime('now', 'start of month')`
    ).bind(ownerHash).first();
    const initialCount = seedRow ? Number(seedRow.c || 0) : 0;
    await env.DB.prepare(
      'INSERT INTO monthly_usage (owner_hash, month_key, submissions_count) VALUES (?, ?, ?) ON CONFLICT(owner_hash, month_key) DO NOTHING'
    ).bind(ownerHash, monthKey, initialCount).run();
  }

  const updateRes = await env.DB.prepare(
    `UPDATE monthly_usage
     SET submissions_count = submissions_count + 1
     WHERE owner_hash = ? AND month_key = ? AND submissions_count < ?`
  ).bind(ownerHash, monthKey, monthlyLimit).run();

  return Boolean(updateRes && updateRes.meta && updateRes.meta.changes === 1);
}

async function fetchWithRetry(url, init, attempts = 3) {
  let lastErr = null;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, init);
      if (init && init.redirect === 'manual' && res.status >= 300 && res.status < 400) {
        throw new Error(`Redirects blocked (HTTP ${res.status})`);
      }
      if (res.ok || (res.status >= 400 && res.status < 500 && res.status !== 429)) {
        return res;
      }
      lastErr = new Error(`HTTP ${res.status}`);
    } catch (err) {
      lastErr = err;
    }
    if (i < attempts - 1) {
      await new Promise(r => setTimeout(r, 300 * Math.pow(2, i)));
    }
  }
  throw lastErr || new Error('Request failed');
}

async function sendEmail(env, { to, replyTo, subject, text, html }) {
  const from = env.EMAIL_FROM || (env.RESEND_API_KEY ? 'DropHost <onboarding@resend.dev>' : 'DropHost <noreply@drophost.pages.dev>');
  if (env.RESEND_API_KEY) {
    const payload = { from, to: [to], subject, text, html };
    if (replyTo) payload.reply_to = replyTo;
    const res = await fetchWithRetry('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      throw new Error(`Resend failed (${res.status}): ${errText.slice(0, 160)}`);
    }
    return true;
  }
  if (env.EMAIL_WEBHOOK_URL) {
    const headers = { 'Content-Type': 'application/json' };
    if (env.EMAIL_WEBHOOK_SECRET) headers['X-Webhook-Secret'] = env.EMAIL_WEBHOOK_SECRET;
    const res = await fetchWithRetry(env.EMAIL_WEBHOOK_URL, {
      method: 'POST',
      headers,
      body: JSON.stringify({ from, to, replyTo: replyTo || null, subject, text, html }),
    });
    if (!res.ok) throw new Error(`Email webhook failed (${res.status})`);
    return true;
  }
  return false;
}

async function sendAdminNotification(env, { subject, text, html, replyTo, webhookBody }) {
  const jobs = [];
  const adminEmail = String(env.ADMIN_EMAIL || '').trim();
  if (adminEmail && isValidEmail(adminEmail) && (env.RESEND_API_KEY || env.EMAIL_WEBHOOK_URL)) {
    jobs.push(
      sendEmail(env, { to: adminEmail, replyTo, subject, text, html }).catch(err =>
        console.error(JSON.stringify({ event: 'admin_email_error', message: err.message }))
      )
    );
  }
  if (env.TELEGRAM_BOT_TOKEN && env.ADMIN_TELEGRAM_CHAT_ID) {
    jobs.push(
      sendTelegramAlert(env.TELEGRAM_BOT_TOKEN, env.ADMIN_TELEGRAM_CHAT_ID, text).catch(err =>
        console.error(JSON.stringify({ event: 'admin_telegram_error', message: err.message }))
      )
    );
  }
  if (env.ADMIN_WEBHOOK_URL) {
    const wh = sanitizeWebhookUrl(env.ADMIN_WEBHOOK_URL);
    if (wh.url) {
      jobs.push(
        fetchWithRetry(wh.url, {
          method: 'POST',
          redirect: 'manual',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(webhookBody || { content: text.slice(0, 1900), text: text.slice(0, 1900) }),
        }).catch(err => console.error(JSON.stringify({ event: 'admin_webhook_error', message: err.message })))
      );
    }
  }
  if (jobs.length) await Promise.all(jobs);
}

async function sendWebhookAlert(webhookUrl, { slug, title, origin, summaryLines }) {
  const check = sanitizeWebhookUrl(webhookUrl);
  if (check.error || !check.url) {
    throw new Error(check.error || 'Invalid webhook URL');
  }
  const parsed = new URL(check.url);
  const host = parsed.hostname.toLowerCase();
  const pageUrl = `${origin}/s/${slug}`;
  const safeTitle = String(title || slug).replace(/[`\r\n]/g, ' ').trim().slice(0, 80);
  const safeSummary = String(summaryLines || '').replace(/```/g, '`\u200b``');
  let body;

  if (host === 'discord.com' || host === 'discordapp.com') {
    const header = `**New DropHost Lead** (${safeTitle} | ${pageUrl})\n\`\`\`\n`;
    const footer = `\n\`\`\``;
    const maxSummaryLen = 1950 - header.length - footer.length;
    const clippedSummary = safeSummary.slice(0, Math.max(100, maxSummaryLen));
    body = {
      content: `${header}${clippedSummary}${footer}`,
      allowed_mentions: { parse: [] },
    };
  } else {
    const header = `*New DropHost Lead* (${safeTitle} | ${pageUrl})\n\`\`\`\n`;
    const footer = `\n\`\`\``;
    const clippedSummary = safeSummary.slice(0, 3200);
    body = {
      text: `${header}${clippedSummary}${footer}`,
    };
  }

  const res = await fetchWithRetry(check.url, {
    method: 'POST',
    redirect: 'manual',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  if (!res.ok) {
    throw new Error(`Webhook returned HTTP ${res.status}`);
  }
  return true;
}

async function sendTelegramAlert(botToken, chatId, text) {
  const res = await fetchWithRetry(`https://api.telegram.org/bot${botToken}/sendMessage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ chat_id: chatId, text: String(text || '').slice(0, 3800) }),
  });
  if (!res.ok) {
    throw new Error(`Telegram returned HTTP ${res.status}`);
  }
  return true;
}

async function verifyTurnstile(env, token, clientIp) {
  if (!env.TURNSTILE_SECRET_KEY || !env.TURNSTILE_SITE_KEY) return true;
  if (!token) return false;
  try {
    const form = new URLSearchParams();
    form.set('secret', env.TURNSTILE_SECRET_KEY);
    form.set('response', token);
    if (clientIp && clientIp !== 'unknown') form.set('remoteip', clientIp);
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    const data = await res.json();
    return Boolean(data && data.success);
  } catch (err) {
    console.error(JSON.stringify({ event: 'turnstile_error', message: err.message }));
    return false;
  }
}

function isSiteExpired(site) {
  if (!site) return true;
  if (site.status && site.status !== 'active') return true;
  if (!site.expires_at) return false;
  const expMs = new Date(site.expires_at.replace(' ', 'T') + (site.expires_at.endsWith('Z') ? '' : 'Z')).getTime();
  return Number.isFinite(expMs) && expMs <= Date.now();
}

function injectRuntime(rawHtml, slug, autoWire, appOrigin, turnstileSiteKey = '', useCredentials = false, isAttendance = false, apiOrigin = '') {
  const badge =
    `\n<div style="position:fixed;bottom:14px;right:14px;z-index:99999;display:flex;align-items:center;gap:8px;background:#111110;color:#F7F6F2;border:1px solid #2E2E2B;padding:6px 12px;border-radius:8px;font-family:system-ui,sans-serif;font-size:11px;font-weight:600;box-shadow:0 6px 18px rgba(0,0,0,0.2);">` +
    `<a href="${appOrigin}/?ref=hosted-badge" target="_blank" rel="noopener noreferrer" style="color:#F7F6F2;text-decoration:none;">Hosted free on DropHost ↗</a>` +
    `<span style="opacity:0.35;">|</span>` +
    `<a href="${appOrigin}/report-abuse?slug=${encodeURIComponent(slug)}" target="_blank" rel="noopener noreferrer" style="color:#D8D5CC;text-decoration:none;font-weight:500;">Report abuse</a>` +
    `</div>`;

  const turnstileScript = autoWire && turnstileSiteKey
    ? `\n<script src="https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit&onload=__dhTsInit" async defer></script>`
    : '';

  const targetApiOrigin = apiOrigin || appOrigin;
  const formScript = !autoWire
    ? ''
    : `\n<script>
(function(){
  var origin = ${JSON.stringify(targetApiOrigin)};
  var slug = ${JSON.stringify(slug)};
  var tsSiteKey = ${JSON.stringify(turnstileSiteKey || '')};
  var fetchCreds = ${useCredentials ? '"include"' : '"same-origin"'};
  var isAttendanceSite = ${isAttendance ? 'true' : 'false'};
  var attStorageKey = 'dh_att_done_' + slug;

  function isAttendanceForm(f) {
    return Boolean(isAttendanceSite || (f && f.dataset && f.dataset.attendance));
  }

  function isDeviceAttRecorded() {
    try { return localStorage.getItem(attStorageKey) === '1'; } catch (e) { return false; }
  }

  function setDeviceAttRecorded() {
    try { localStorage.setItem(attStorageKey, '1'); } catch (e) {}
  }

  function renderAttLockedBox(f, msg) {
    if (!f) return;
    f.dataset.dhAttLocked = '1';
    f.innerHTML = '<div role="status" style="padding:14px 16px;border-radius:8px;background:#ECFDF5;color:#065F46;font-weight:600;text-align:center;font-family:system-ui,sans-serif;line-height:1.5;">' +
      (msg || 'Attendance already recorded on this device.') +
      '<div style="font-weight:400;font-size:13px;color:#047857;margin-top:4px;">Your response has been saved.</div></div>';
  }

  function prepareForm(f) {
    if (!f || f.tagName !== 'FORM') return;
    if (isAttendanceForm(f) && isDeviceAttRecorded()) {
      if (!f.dataset.dhAttLocked) renderAttLockedBox(f, 'Attendance already recorded on this device.');
      return;
    }
    if (f.dataset.dhPrepared) return;
    f.dataset.dhPrepared = '1';
    if (!f.querySelector('input[name="_gotcha"]')) {
      var hp = document.createElement('input');
      hp.type = 'text';
      hp.name = '_gotcha';
      hp.tabIndex = -1;
      hp.autocomplete = 'off';
      hp.setAttribute('aria-hidden', 'true');
      hp.style.cssText = 'position:absolute;left:-9999px;width:1px;height:1px;opacity:0;';
      f.appendChild(hp);
    }
    if (tsSiteKey && !f.querySelector('.dh-turnstile-slot')) {
      var slot = document.createElement('div');
      slot.className = 'dh-turnstile-slot';
      slot.style.cssText = 'margin:8px 0;';
      var btn = f.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
      if (btn && btn.parentNode) btn.parentNode.insertBefore(slot, btn);
      else f.appendChild(slot);
      renderWidgetForSlot(slot, f);
    }
  }

  function renderWidgetForSlot(slot, f) {
    if (!tsSiteKey || !window.turnstile || slot.dataset.widgetId) return;
    try {
      var wid = window.turnstile.render(slot, { sitekey: tsSiteKey });
      slot.dataset.widgetId = String(wid);
      f.dataset.dhWidgetId = String(wid);
    } catch (e) {}
  }

  window.__dhTsInit = function() {
    document.querySelectorAll('.dh-turnstile-slot').forEach(function(slot){
      renderWidgetForSlot(slot, slot.closest('form'));
    });
  };

  function initAll() {
    document.querySelectorAll('form').forEach(prepareForm);
    if (typeof MutationObserver === 'function' && document.body) {
      new MutationObserver(function(){
        document.querySelectorAll('form').forEach(prepareForm);
      }).observe(document.body, { childList: true, subtree: true });
    }
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initAll);
  } else {
    initAll();
  }
  window.addEventListener('pageshow', function(){
    document.querySelectorAll('form').forEach(prepareForm);
  });

  document.addEventListener('submit', async function(e){
    var f = e.target;
    if (!f || f.tagName !== 'FORM') return;
    e.preventDefault();
    prepareForm(f);
    if (isAttendanceForm(f) && isDeviceAttRecorded()) {
      renderAttLockedBox(f, 'Attendance already recorded on this device.');
      return;
    }

    var prevErr = f.querySelector('[data-dh-error]');
    if (prevErr) prevErr.remove();

    var fileInputs = f.querySelectorAll('input[type="file"]');
    for (var fi = 0; fi < fileInputs.length; fi++) {
      if (fileInputs[fi].files && fileInputs[fi].files.length > 0) {
        var fErr = document.createElement('div');
        fErr.dataset.dhError = '1';
        fErr.setAttribute('role', 'alert');
        fErr.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:8px;background:#FEF2F2;color:#991B1B;font-size:13px;font-family:system-ui,sans-serif;';
        fErr.textContent = 'File attachments are not supported on static DropHost forms. Please paste a link instead.';
        f.appendChild(fErr);
        return;
      }
    }

    var data = {};
    var fd = new FormData(f);
    fd.forEach(function(val, key){
      if (typeof File !== 'undefined' && val instanceof File) return;
      if (Object.prototype.hasOwnProperty.call(data, key)) {
        if (Array.isArray(data[key])) data[key].push(val);
        else data[key] = [data[key], val];
      } else {
        data[key] = val;
      }
    });

    var btn = f.querySelector('button[type="submit"], button:not([type]), input[type="submit"]');
    if (btn) {
      btn.disabled = true;
      btn.dataset.orig = btn.tagName === 'INPUT' ? btn.value : btn.textContent;
      if (btn.tagName === 'INPUT') btn.value = 'Sending...';
      else btn.textContent = 'Sending...';
    }
    try {
      var res = await fetch(origin + '/api/f/' + slug, {
        method: 'POST',
        credentials: fetchCreds,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(data)
      });
      var body = await res.json().catch(function(){ return {}; });
      if (res.status === 409 && body && body.alreadySubmitted) {
        setDeviceAttRecorded();
        renderAttLockedBox(f, 'Attendance already recorded on this device.');
        return;
      }
      if (!res.ok) throw new Error(body.error || 'Submission failed');
      if (isAttendanceForm(f)) {
        setDeviceAttRecorded();
        renderAttLockedBox(f, 'Attendance recorded.');
      } else {
        f.innerHTML = '<div role="status" style="padding:14px;border-radius:8px;background:#ECFDF5;color:#065F46;font-weight:600;text-align:center;font-family:system-ui,sans-serif;">Submitted successfully.</div>';
      }
    } catch (err) {
      if (btn) {
        btn.disabled = false;
        if (btn.tagName === 'INPUT') btn.value = btn.dataset.orig || 'Submit';
        else btn.textContent = btn.dataset.orig || 'Submit';
      }
      if (window.turnstile && f.dataset.dhWidgetId) {
        try { window.turnstile.reset(f.dataset.dhWidgetId); } catch (te) {}
      }
      var errBox = document.createElement('div');
      errBox.dataset.dhError = '1';
      errBox.setAttribute('role', 'alert');
      errBox.style.cssText = 'margin-top:10px;padding:10px 12px;border-radius:8px;background:#FEF2F2;color:#991B1B;font-size:13px;font-family:system-ui,sans-serif;';
      errBox.textContent = err && err.message ? err.message : 'Could not send form. Please try again.';
      f.appendChild(errBox);
    }
  }, true);
})();
</script>`;

  const injection = badge + turnstileScript + formScript;
  const bodyMatches = [...String(rawHtml || '').matchAll(/<\/body\s*>/gi)];
  if (bodyMatches.length > 0) {
    const idx = bodyMatches[bodyMatches.length - 1].index;
    return rawHtml.slice(0, idx) + injection + '\n' + rawHtml.slice(idx);
  }
  return rawHtml + injection;
}

function renderStatusPage(title, heading, message, appOrigin, status = 404) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
  <style>
    body { margin:0; font-family:system-ui,sans-serif; background:#F7F6F2; color:#111110; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; }
    .card { max-width:440px; width:100%; background:#FFFFFF; border:1px solid #E3E1DA; border-radius:12px; padding:28px; }
    h1 { margin:0 0 8px; font-size:22px; }
    p { margin:0 0 20px; color:#5C5B57; font-size:14px; line-height:1.5; }
    a { display:inline-block; padding:10px 16px; border-radius:8px; background:#C83610; color:#FFFFFF; text-decoration:none; font-size:13px; font-weight:600; }
  </style>
</head>
<body>
  <div class="card">
    <h1>${escapeHtml(heading)}</h1>
    <p>${escapeHtml(message)}</p>
    <a href="${escapeHtml(appOrigin)}">Back to DropHost</a>
  </div>
</body>
</html>`;
  return new Response(html, {
    status,
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'X-Robots-Tag': 'noindex, nofollow', ...APP_SECURITY_HEADERS },
  });
}

function renderAttendanceRecordedPage(site, appOrigin) {
  let className = site.title || 'Class Attendance';
  let subtitle = 'Attendance check-in';
  try {
    const parsed = JSON.parse(site.attendance_config || '{}');
    if (parsed.className) className = parsed.className;
    if (parsed.date) {
      const formatted = new Date(`${parsed.date}T12:00:00`).toLocaleDateString('en-US', { dateStyle: 'long' });
      if (formatted && formatted !== 'Invalid Date') subtitle = `Attendance · ${formatted}`;
    }
  } catch (e) {}

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(className)}</title>
  <style>
    body{margin:0;padding:clamp(20px,8vh,80px) 16px;background:#eaf0eb;font-family:system-ui,sans-serif;}
    .checkin{box-sizing:border-box;background:#fff;color:#18372b;border:1px solid #c9d8cd;border-top:5px solid #286246;border-radius:12px;padding:24px;max-width:440px;margin:auto;font:16px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}
    .checkin h1{font:700 28px/1.2 system-ui,sans-serif;margin:0 0 6px}
    .checkin p{margin:0 0 18px;color:#476454}
    .done{padding:14px 16px;border-radius:8px;background:#ECFDF5;color:#065F46;font-weight:600;text-align:center;line-height:1.5}
    .done small{display:block;font-weight:400;font-size:13px;color:#047857;margin-top:4px}
  </style>
</head>
<body>
  <article class="checkin">
    <h1>${escapeHtml(className)}</h1>
    <p>${escapeHtml(subtitle)}</p>
    <div class="done" role="status">
      Attendance already recorded on this device.
      <small>Your response has been saved. You do not need to submit again.</small>
    </div>
  </article>
  <div style="position:fixed;bottom:14px;right:14px;z-index:99999;display:flex;align-items:center;gap:8px;background:#111110;color:#F7F6F2;border:1px solid #2E2E2B;padding:6px 12px;border-radius:8px;font-family:system-ui,sans-serif;font-size:11px;font-weight:600;box-shadow:0 6px 18px rgba(0,0,0,0.2);">
    <a href="${escapeHtml(appOrigin)}/?ref=hosted-badge" target="_blank" rel="noopener noreferrer" style="color:#F7F6F2;text-decoration:none;">Hosted free on DropHost ↗</a>
    <span style="opacity:0.35;">|</span>
    <a href="${escapeHtml(appOrigin)}/report-abuse?slug=${encodeURIComponent(site.slug)}" target="_blank" rel="noopener noreferrer" style="color:#D8D5CC;text-decoration:none;font-weight:500;">Report abuse</a>
  </div>
</body>
</html>`;

  return new Response(html, {
    status: 200,
    headers: {
      ...HOSTED_PAGE_SECURITY_HEADERS,
      'Cache-Control': 'private, no-store',
    },
  });
}

function renderPasswordGate(site, redirectPath, hasError) {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Password Required: ${escapeHtml(site.title || site.slug)}</title>
  <style>
    body { margin:0; font-family:system-ui,-apple-system,sans-serif; background:#FBFBF9; color:#111110; display:flex; min-height:100vh; align-items:center; justify-content:center; padding:24px; }
    .card { max-width:400px; width:100%; background:#FFFFFF; border:1px solid #E3E1DA; border-radius:14px; padding:28px; box-shadow:0 12px 30px rgba(17,17,16,0.06); }
    .eyebrow { font-size:11px; font-weight:700; text-transform:uppercase; letter-spacing:0.06em; color:#C83610; margin:0 0 8px; }
    h1 { margin:0 0 6px; font-size:21px; letter-spacing:-0.02em; }
    p { margin:0 0 18px; color:#5C5B57; font-size:14px; line-height:1.5; }
    label { display:block; font-size:12px; font-weight:600; margin-bottom:6px; color:#111110; }
    input[type="password"] { width:100%; box-sizing:border-box; padding:10px 12px; border:1px solid #D5D2C8; border-radius:8px; font-size:14px; margin-bottom:12px; }
    button { width:100%; padding:10px 16px; border:none; border-radius:8px; background:#C83610; color:#FFFFFF; font-size:14px; font-weight:600; cursor:pointer; }
    .err { background:#FEF2F2; color:#991B1B; border:1px solid #FECACA; padding:9px 12px; border-radius:8px; font-size:13px; margin-bottom:12px; }
  </style>
</head>
<body>
  <div class="card">
    <p class="eyebrow">Protected Page</p>
    <h1>${escapeHtml(site.title || site.slug)}</h1>
    <p>Enter the access passcode shared by the page owner to view this page.</p>
    ${hasError ? '<div class="err" role="alert">Incorrect passcode. Please try again.</div>' : ''}
    <form method="POST" action="/api/unlock/${escapeHtml(site.slug)}">
      <input type="hidden" name="redirect" value="${escapeHtml(redirectPath)}" />
      <label for="dhPassInput">Passcode</label>
      <input id="dhPassInput" name="password" type="password" required autofocus autocomplete="current-password" placeholder="Enter passcode" />
      <button type="submit">Unlock Page</button>
    </form>
  </div>
</body>
</html>`;
  return new Response(html, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'private, no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      ...APP_SECURITY_HEADERS,
    },
  });
}

async function queryAssetPaths(env, slug, deployVersion) {
  if (deployVersion) {
    const vRows = await env.DB.prepare(
      'SELECT path FROM site_assets WHERE slug = ? AND version = ?'
    ).bind(slug, deployVersion).all();
    if (vRows.results && vRows.results.length > 0) {
      return { table: 'site_assets', rows: vRows.results };
    }
  }
  const legacyRows = await env.DB.prepare(
    'SELECT path FROM site_files WHERE slug = ?'
  ).bind(slug).all();
  return { table: 'site_files', rows: legacyRows.results || [] };
}

async function fetchAssetRowByExactPath(env, slug, deployVersion, exactPath, preferTable = null) {
  if (deployVersion && preferTable !== 'site_files') {
    const row = await env.DB.prepare(
      'SELECT path, content_type, is_base64, chunk_count, content, size_bytes FROM site_assets WHERE slug = ? AND version = ? AND path = ?'
    ).bind(slug, deployVersion, exactPath).first();
    if (row) return { ...row, _fromLegacy: false };
  }
  if (preferTable !== 'site_assets') {
    const row = await env.DB.prepare(
      'SELECT path, content_type, is_base64, 0 as chunk_count, content, size_bytes FROM site_files WHERE slug = ? AND path = ?'
    ).bind(slug, exactPath).first();
    if (row) return { ...row, _fromLegacy: true };
  }
  return null;
}

async function findSiteFile(env, slug, assetPathRaw, deployVersion) {
  const rel = normalizeAssetPath(assetPathRaw);
  const candidates = [];
  if (!rel) {
    candidates.push('index.html', 'index.htm');
  } else {
    candidates.push(rel);
    if (!/\.[a-z0-9]+$/i.test(rel)) {
      candidates.push(`${rel}.html`, `${rel}/index.html`, `${rel}/index.htm`);
    }
  }

  for (const candidate of candidates) {
    const row = await fetchAssetRowByExactPath(env, slug, deployVersion, candidate);
    if (row) return row;
  }

  const { table, rows } = await queryAssetPaths(env, slug, deployVersion);
  if (rows.length) {
    const lowerMap = new Map(rows.map(r => [r.path.toLowerCase(), r.path]));
    for (const candidate of candidates) {
      const hitPath = lowerMap.get(candidate.toLowerCase());
      if (hitPath) {
        return fetchAssetRowByExactPath(env, slug, deployVersion, hitPath, table);
      }
    }
    if (rel && !/\.[a-z0-9]+$/i.test(rel)) {
      const spaPath = lowerMap.get('index.html') || lowerMap.get('index.htm');
      if (spaPath) {
        return fetchAssetRowByExactPath(env, slug, deployVersion, spaPath, table);
      }
    }
  }
  return null;
}

async function readAssetFullText(env, slug, deployVersion, fileRow) {
  let raw = fileRow.content || '';
  const chunkCount = !fileRow._fromLegacy ? Number(fileRow.chunk_count || 0) : 0;
  if (chunkCount > 0) {
    const chunksRes = await env.DB.prepare(
      'SELECT content FROM site_asset_chunks WHERE slug = ? AND version = ? AND path = ? ORDER BY chunk_index ASC'
    ).bind(slug, deployVersion, fileRow.path).all();
    raw = (chunksRes.results || []).map(c => c.content).join('');
  }
  return fileRow.is_base64 ? new TextDecoder().decode(decodeBase64Bytes(raw)) : raw;
}

function createChunkedAssetStream(env, slug, deployVersion, fileRow) {
  const totalChunks = Number(fileRow.chunk_count || 0);
  const isBase64 = Boolean(fileRow.is_base64);
  const encoder = isBase64 ? null : new TextEncoder();
  let nextIdx = 0;

  return new ReadableStream({
    async pull(controller) {
      if (nextIdx >= totalChunks) {
        controller.close();
        return;
      }
      const chunkRow = await env.DB.prepare(
        'SELECT content FROM site_asset_chunks WHERE slug = ? AND version = ? AND path = ? AND chunk_index = ?'
      ).bind(slug, deployVersion, fileRow.path, nextIdx).first();
      nextIdx += 1;
      if (!chunkRow) {
        controller.error(new Error('Missing file chunk'));
        return;
      }
      const bytes = isBase64 ? decodeBase64Bytes(chunkRow.content) : encoder.encode(chunkRow.content);
      controller.enqueue(bytes);
    },
  });
}

async function serveHostedSite(request, env, ctx, url, site, appOrigin, assetPathRaw = '', useSlugBase = true, isCrossOrigin = false) {
  const reqRel = normalizeAssetPath(assetPathRaw);
  const hasNonHtmlExt = Boolean(reqRel && /\.[a-z0-9]+$/i.test(reqRel) && !/\.html?$/i.test(reqRel));

  if (site.passcode_hash) {
    const unlocked = await hasValidUnlockCookie(request, env, site);
    if (!unlocked) {
      if (hasNonHtmlExt) {
        return new Response('Passcode required', { status: 403, headers: APP_SECURITY_HEADERS });
      }
      const redirectTarget = url.pathname + (url.searchParams.has('unlock_error') ? '' : url.search);
      return renderPasswordGate(site, redirectTarget || `/s/${site.slug}`, url.searchParams.has('unlock_error'));
    }
  }

  if (site.attendance_closed) return renderStatusPage('Attendance closed', 'Attendance is closed', 'This class is no longer accepting check-ins.', appOrigin, 410);

  if (site.attendance_config && !hasNonHtmlExt && await hasValidAttendanceCookie(request, env, site)) {
    return renderAttendanceRecordedPage(site, appOrigin);
  }

  const fileRow = await findSiteFile(env, site.slug, assetPathRaw, site.deploy_version);
  let htmlToServe = null;
  let servedPath = 'index.html';

  if (fileRow) {
    servedPath = fileRow.path || 'index.html';
    const ct = inferContentType(fileRow.path, fileRow.content_type);
    const isHtml = (ct.toLowerCase().includes('text/html') || /\.html?$/i.test(fileRow.path)) && !/\.xhtml?$/i.test(fileRow.path);
    const chunkCount = !fileRow._fromLegacy ? Number(fileRow.chunk_count || 0) : 0;
    if (!isHtml) {
      const body = chunkCount > 0
        ? createChunkedAssetStream(env, site.slug, site.deploy_version, fileRow)
        : (fileRow.is_base64 ? decodeBase64Bytes(fileRow.content) : fileRow.content);
      const ctLower = ct.toLowerCase();
      const assetHeaders = {
        'Content-Type': ct,
        'X-Content-Type-Options': 'nosniff',
        'X-Robots-Tag': 'noindex, nofollow',
        'Cache-Control': site.passcode_hash ? 'private, no-store' : 'public, max-age=300',
      };
      if (ctLower.includes('svg') || ctLower.includes('xml') || ctLower.includes('html') || ctLower.includes('pdf') || ctLower === 'application/octet-stream') {
        assetHeaders['Content-Security-Policy'] = "sandbox; default-src 'none'; script-src 'none'; object-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none';";
        assetHeaders['X-Frame-Options'] = 'DENY';
      }
      return new Response(body, { status: 200, headers: assetHeaders });
    }
    htmlToServe = await readAssetFullText(env, site.slug, site.deploy_version, fileRow);
  } else if (!reqRel || reqRel === 'index.html' || reqRel === 'index.htm') {
    htmlToServe = site.html;
  } else {
    if (hasNonHtmlExt) {
      return new Response('File not found', { status: 404, headers: APP_SECURITY_HEADERS });
    }
    return renderStatusPage('404: File Not Found', 'Page not found', 'This file does not exist in this DropHost site.', appOrigin, 404);
  }

  ctx.waitUntil(
    env.DB.prepare('UPDATE sites SET views = views + 1 WHERE slug = ?').bind(site.slug).run()
  );

  let preparedHtml = htmlToServe;
  if (useSlugBase && Number(site.file_count || 1) > 1) {
    preparedHtml = rewriteMultiFileHtmlPaths(preparedHtml, `/s/${site.slug}/`, servedPath);
  }

  const tsSiteKey = (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY) ? env.TURNSTILE_SITE_KEY : '';
  const runtimeApiOrigin = isCrossOrigin ? url.origin : appOrigin;
  const rendered = injectRuntime(
    preparedHtml,
    site.slug,
    Boolean(site.auto_wire),
    appOrigin,
    tsSiteKey,
    isCrossOrigin && (Boolean(site.passcode_hash) || Boolean(site.attendance_config)),
    Boolean(site.attendance_config),
    runtimeApiOrigin
  );

  const headers = { ...HOSTED_PAGE_SECURITY_HEADERS };
  if (site.passcode_hash || site.attendance_config) {
    headers['Cache-Control'] = 'private, no-store';
  }
  return new Response(rendered, { headers });
}

function extractSlugFromAbusePayload(rawSlug, reportedUrl) {
  const explicit = sanitizeSlug(rawSlug);
  if (explicit) return explicit;
  const text = String(reportedUrl || '').trim();
  const match = text.match(/\/s\/([a-z0-9-]+)/i);
  if (match && match[1]) return sanitizeSlug(match[1]);
  return sanitizeSlug(text.replace(/^https?:\/\/[^/]+\/?/, ''));
}

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    const path = url.pathname;
    // Canonical domain: drophost.site is the production host. Requests that
    // still arrive on drophost.pages.dev (or on www.drophost.site) move there permanently. 308 keeps
    // the method (and body) for API calls. This only fires when APP_URL names
    // a different host, so local dev and tests that use APP_URL
    // https://drophost.pages.dev keep working unchanged.
    const canonicalHost = env.APP_URL ? new URL(env.APP_URL).hostname.toLowerCase() : '';
    if (canonicalHost && canonicalHost !== 'drophost.pages.dev' && (url.hostname.toLowerCase() === 'drophost.pages.dev' || url.hostname.toLowerCase() === `www.${canonicalHost}`)) {
      return Response.redirect(`https://${canonicalHost}${url.pathname}${url.search}`, 308);
    }
    const appOrigin = resolveAppOrigin(env, url.origin);
    const hostedOrigin = resolveHostedOrigin(env, url.origin);
    const hasIsolatedHost = Boolean(env.HOSTED_ORIGIN && hostedOrigin !== appOrigin);
    const isOnHostedOrigin = hasIsolatedHost && url.origin === hostedOrigin;

    try {
      // 0. Custom Domain Routing (Cloudflare for SaaS fallback origin, supports multi-file routes)
      const reqHost = url.hostname.toLowerCase();
      const appHost = env.APP_URL ? new URL(env.APP_URL).hostname.toLowerCase() : '';
      const hostedHost = env.HOSTED_ORIGIN ? new URL(env.HOSTED_ORIGIN).hostname.toLowerCase() : '';
      const isDefaultHost =
        reqHost === 'localhost' ||
        reqHost === '127.0.0.1' ||
        reqHost === appHost ||
        (hostedHost && reqHost === hostedHost) ||
        reqHost.endsWith('.pages.dev') ||
        reqHost.endsWith('.workers.dev');

      if (!isDefaultHost && !path.startsWith('/api/') && request.method === 'GET') {
        await ensureSchema(env);
        const domainSite = await env.DB.prepare(
          'SELECT slug, title, html, owner_hash, attendance_config, auto_wire, passcode_hash, passcode_version, deploy_version, file_count, attendance_closed, expires_at, status FROM sites WHERE custom_domain = ?'
        ).bind(reqHost).first();

        if (!domainSite || isSiteExpired(domainSite)) {
          return renderStatusPage(
            'Site Not Found',
            'Domain not active',
            'This custom domain is not connected to an active DropHost page.',
            appOrigin,
            404
          );
        }

        const customAssetPath = path.replace(/^\/+/, '');
        return serveHostedSite(request, env, ctx, url, domainSite, appOrigin, customAssetPath, false, true);
      }

      // Isolate app routes when request arrives on dedicated HOSTED_ORIGIN
      if (isOnHostedOrigin) {
        const allowedOnHosted =
          path === '/api/health' ||
          path === '/favicon.svg' ||
          path.startsWith('/s/') ||
          path.startsWith('/api/f/') ||
          path.startsWith('/api/unlock/');
        if (!allowedOnHosted) {
          if (path.startsWith('/api/')) {
            return json({ error: 'Management API is not served on the hosted content origin.' }, 403);
          }
          return Response.redirect(`${appOrigin}${path}${url.search}`, 302);
        }
      }

      // Static assets and ownerless reads do not need D1.
      const ownerlessRead = request.method === 'GET' &&
        (path === '/api/session' || path === '/api/dashboard') &&
        !request.headers.get('X-Owner-Token');
      if ((path.startsWith('/api/') && !ownerlessRead) ||
          (path.startsWith('/s/') && request.method === 'GET' && (!hasIsolatedHost || isOnHostedOrigin))) {
        await ensureSchema(env);
      }
      const ipHash = request.method === 'POST' && path.startsWith('/api/')
        ? await sha256Hex(request.headers.get('CF-Connecting-IP') || 'unknown')
        : '';

      // 1. Health Check
      if (path === '/api/health' && request.method === 'GET') {
        await env.DB.prepare('SELECT 1').first();
        return json({ ok: true, db: 'ok', time: new Date().toISOString() });
      }

      // 2. Free Session & Capability Check (no accounts or payment keys)
      if (path === '/api/session' && request.method === 'GET') {
        const rawOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = rawOwnerToken ? await sha256Hex(rawOwnerToken) : '';
        const monthlySubmissions = await getCurrentMonthUsage(env, ownerHash);

        return json({
          isPro: false,
          plan: 'free',
          limits: FREE_LIMITS,
          usage: { monthlySubmissions },
          config: {
            hostedOrigin,
            turnstileSiteKey: (env.TURNSTILE_SITE_KEY && env.TURNSTILE_SECRET_KEY) ? env.TURNSTILE_SITE_KEY : '',
            customDomainsEnabled: env.CUSTOM_DOMAINS_ENABLED === 'true',
            emailEnabled: Boolean(env.RESEND_API_KEY || env.EMAIL_WEBHOOK_URL),
            telegramEnabled: Boolean(env.TELEGRAM_BOT_TOKEN),
            telegramBotUsername: env.TELEGRAM_BOT_USERNAME || '',
          },
        });
      }

      // 3. Retired Billing / Pro Endpoints (DropHost is 100% free)
      if (path === '/api/license/verify' && request.method === 'POST') {
        return json({ error: 'DropHost is 100% free. Pro license keys are retired and no longer needed.' }, 410);
      }
      if (path === '/api/webhooks/dodo' && request.method === 'POST') {
        return json({ error: 'DropHost is 100% free. Paid billing webhooks are retired.' }, 410);
      }

      // 4. Serve hosted site & multi-file assets at /s/:slug and /s/:slug/*
      if (path.startsWith('/s/') && request.method === 'GET') {
        if (hasIsolatedHost && !isOnHostedOrigin) {
          return Response.redirect(`${hostedOrigin}${path}${url.search}`, 302);
        }

        const afterS = path.slice(3);
        const slashIdx = afterS.indexOf('/');
        const rawSlug = slashIdx === -1 ? afterS : afterS.slice(0, slashIdx);
        const assetPathRaw = slashIdx === -1 ? '' : afterS.slice(slashIdx + 1);
        const slug = sanitizeSlug(rawSlug);
        const site = await env.DB.prepare(
          'SELECT slug, title, html, owner_hash, attendance_config, auto_wire, passcode_hash, passcode_version, deploy_version, file_count, attendance_closed, expires_at, status FROM sites WHERE slug = ?'
        ).bind(slug).first();

        if (!site) {
          return renderStatusPage('404: Page Not Found', 'Page not found', 'This DropHost page does not exist or has been deleted.', appOrigin, 404);
        }
        if (isSiteExpired(site)) {
          const isMod = site.status === 'disabled' || site.status === 'blocked';
          return renderStatusPage(
            isMod ? 'Page Disabled' : 'Link Inactive',
            isMod ? 'This page has been disabled' : 'This DropHost link is inactive',
            isMod ? 'This page was removed for violating DropHost Terms of Service.' : 'This page is no longer active. Open DropHost to publish a new page.',
            appOrigin,
            410
          );
        }

        return serveHostedSite(request, env, ctx, url, site, appOrigin, assetPathRaw, true, hasIsolatedHost);
      }

      // 4b. Unlock password-protected page
      if (path.startsWith('/api/unlock/') && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `unlock:${ipHash}`, 20, 600);
        if (!allowed) return json({ error: 'Too many passcode attempts. Please wait.' }, 429);

        const slug = sanitizeSlug(path.slice('/api/unlock/'.length));
        const site = await env.DB.prepare(
          'SELECT slug, owner_hash, passcode_hash, passcode_version, expires_at, status FROM sites WHERE slug = ?'
        ).bind(slug).first();

        if (!site || isSiteExpired(site)) {
          return renderStatusPage('Page Not Found', 'Page unavailable', 'This page does not exist or is inactive.', appOrigin, 404);
        }

        const ct = request.headers.get('Content-Type') || '';
        let password = '';
        let redirectTarget = isDefaultHost ? `/s/${slug}` : '/';
        const wantsJson = (request.headers.get('Accept') || '').includes('application/json') || ct.includes('application/json');

        if (ct.includes('application/json')) {
          const parsed = await readJsonBodyLimited(request, 8_000);
          if (parsed.error) return json({ error: parsed.error }, parsed.status || 400);
          password = String(parsed.data.password || '');
        } else {
          const form = await request.formData().catch(() => null);
          password = form ? String(form.get('password') || '') : '';
          const reqRedirect = form ? String(form.get('redirect') || '') : '';
          if (reqRedirect.startsWith('/') && !reqRedirect.startsWith('//') && !reqRedirect.includes('\\') && !/[\x00-\x1f]/.test(reqRedirect)) {
            try {
              const candidate = new URL(reqRedirect, url.origin);
              if (candidate.origin === url.origin && candidate.pathname.startsWith('/')) {
                redirectTarget = candidate.pathname || redirectTarget;
              }
            } catch (e) {}
          }
        }

        if (!site.passcode_hash) {
          return wantsJson ? json({ ok: true }) : Response.redirect(`${url.origin}${redirectTarget}`, 303);
        }

        const validPw = await verifyPasscode(slug, password, site.passcode_hash);
        if (!validPw) {
          if (wantsJson) return json({ error: 'Incorrect passcode.' }, 403);
          return Response.redirect(`${url.origin}${redirectTarget}?unlock_error=1`, 303);
        }

        const expSec = Math.floor(Date.now() / 1000) + 604800;
        const token = await computeUnlockToken(env, site, expSec);
        const secureAttr = url.protocol === 'https:' ? '; Secure' : '';
        const sameSiteAttr = (hasIsolatedHost && url.protocol === 'https:') ? 'None' : 'Lax';
        const siteCookiePath = isDefaultHost ? `/s/${slug}` : '/';
        const siteCookie = `dh_access_${slug}=${token}; Path=${siteCookiePath}; Max-Age=604800; HttpOnly; SameSite=${sameSiteAttr}${secureAttr}`;
        const formCookie = `dh_access_${slug}=${token}; Path=/api/f/${slug}; Max-Age=604800; HttpOnly; SameSite=${sameSiteAttr}${secureAttr}`;

        if (wantsJson) {
          const headers = new Headers({
            'Content-Type': 'application/json',
            ...APP_SECURITY_HEADERS,
          });
          headers.append('Set-Cookie', siteCookie);
          headers.append('Set-Cookie', formCookie);
          return new Response(JSON.stringify({ ok: true }), { status: 200, headers });
        }

        const headers = new Headers({
          Location: `${url.origin}${redirectTarget}`,
          ...APP_SECURITY_HEADERS,
        });
        headers.append('Set-Cookie', siteCookie);
        headers.append('Set-Cookie', formCookie);
        return new Response(null, { status: 303, headers });
      }

      // 5. Form Preflight + Submission Capture
      if (path.startsWith('/api/f/') && request.method === 'OPTIONS') {
        return new Response(null, {
          status: 204,
          headers: getCorsFormHeaders(request, env, true),
        });
      }

      if (path.startsWith('/api/f/') && request.method === 'POST') {
        const corsHeaders = getCorsFormHeaders(request, env, true);


        const slug = sanitizeSlug(path.slice(7));
        const site = await env.DB.prepare(
          'SELECT slug, title, owner_hash, attendance_config, attendance_closed, passcode_hash, passcode_version, alert_telegram_chat_id, alert_email, webhook_url, expires_at, status FROM sites WHERE slug = ?'
        ).bind(slug).first();

        const allowed = site?.attendance_config
          ? await checkRateLimit(env, `attendance:${slug}:${ipHash}`, 150, 60)
          : await checkRateLimit(env, `form:${ipHash}`, 15, 60);
        if (!allowed) return json({ error: 'Rate limit exceeded. Try again in a minute.' }, 429, corsHeaders);
        if (!site) return json({ error: 'Site not found' }, 404, corsHeaders);
        if (site.attendance_closed) return json({ error: 'Attendance is closed.' }, 410, corsHeaders);
        if (isSiteExpired(site)) return json({ error: 'This page is inactive.' }, 410, corsHeaders);

        if (site.passcode_hash) {
          const unlocked = await hasValidUnlockCookie(request, env, site);
          if (!unlocked) {
            return json({ error: 'This page is passcode-protected. Unlock the page before submitting.' }, 403, corsHeaders);
          }
        }

        if (site.attendance_config && await hasValidAttendanceCookie(request, env, site)) {
          return json({ error: 'Attendance has already been recorded on this device.', alreadySubmitted: true }, 409, corsHeaders);
        }

        const parsed = await readJsonBodyLimited(request, 16_000);
        if (parsed.error) return json({ error: parsed.error }, parsed.status || 400, corsHeaders);
        const payload = parsed.data;

        if (payload._gotcha) return json({ ok: true, slug }, 200, corsHeaders);

        const turnstileToken = payload['cf-turnstile-response'] || payload._turnstile || '';
        if (env.TURNSTILE_SECRET_KEY && env.TURNSTILE_SITE_KEY) {
          const tsValid = await verifyTurnstile(env, turnstileToken, clientIp);
          if (!tsValid) return json({ error: 'Spam check failed. Please refresh and try again.' }, 403, corsHeaders);
        }

        if (site.attendance_config) {
          let attParsed = null;
          try { attParsed = JSON.parse(site.attendance_config); } catch (e) {}
          const attFields = Array.isArray(attParsed?.fields) ? attParsed.fields : [];
          const fields = ['Name', ...attFields];
          for (const field of fields) {
            const value = payload[field];
            if (typeof value !== 'string' || !value.trim() || value.length > 200 ||
                (field === 'Email' && !isValidEmail(value.trim()))) {
              return json({ error: 'Please check the ' + field + ' field.' }, 400, corsHeaders);
            }
          }
          for (const key of Object.keys(payload)) if (!fields.includes(key)) delete payload[key];
        }
        const withinQuota = await consumeMonthlySubmissionQuota(env, site.owner_hash, FREE_LIMITS.maxSubmissionsPerMonth);
        if (!withinQuota) {
          return json({ error: 'Monthly form submission limit reached (1,000/month).' }, 429, corsHeaders);
        }

        const cleanPayload = {};
        for (const [k, v] of Object.entries(payload)) {
          if (k === '_gotcha' || k === 'cf-turnstile-response' || k === '_turnstile') continue;
          const cleanKey = String(k).slice(0, 80);
          if (Array.isArray(v)) {
            cleanPayload[cleanKey] = v.slice(0, 50).map(item => String(item ?? '').slice(0, 500));
          } else {
            cleanPayload[cleanKey] = String(v ?? '').slice(0, 2000);
          }
        }

        const saved = await env.DB.prepare(
          'INSERT INTO submissions (slug, payload_json, ip_hash) SELECT slug, ?, ? FROM sites WHERE slug = ? AND attendance_closed = 0'
        ).bind(JSON.stringify(cleanPayload), ipHash, slug).run();
        if (!saved.meta.changes) return json({ error: 'This form is closed.' }, 410, corsHeaders);

        const summaryLines = Object.entries(cleanPayload)
          .slice(0, 12)
          .map(([k, v]) => `- ${k}: ${(Array.isArray(v) ? v.join(', ') : String(v)).slice(0, 200)}`)
          .join('\n');

        if (site.webhook_url) {
          ctx.waitUntil(
            sendWebhookAlert(site.webhook_url, {
              slug,
              title: site.title,
              origin: hostedOrigin,
              fields: cleanPayload,
              summaryLines,
            }).catch(err => console.error(JSON.stringify({ event: 'webhook_alert_error', slug, message: err.message })))
          );
        }

        if (env.TELEGRAM_BOT_TOKEN && site.alert_telegram_chat_id) {
          const msg = `New DropHost Lead (${site.title} /s/${slug})\n\n${summaryLines}`;
          ctx.waitUntil(
            sendTelegramAlert(env.TELEGRAM_BOT_TOKEN, site.alert_telegram_chat_id, msg)
              .catch(err => console.error(JSON.stringify({ event: 'telegram_alert_error', slug, message: err.message })))
          );
        }

        if (site.alert_email && isValidEmail(site.alert_email) && (env.RESEND_API_KEY || env.EMAIL_WEBHOOK_URL)) {
          ctx.waitUntil(
            sendEmail(env, {
              to: site.alert_email,
              subject: `New lead on ${site.title} (/s/${slug})`,
              text: `You received a new form submission on ${site.title} (${hostedOrigin}/s/${slug}):\n\n${summaryLines}`,
              html: `<p>You received a new form submission on <strong>${escapeHtml(site.title)}</strong>:</p><pre style="background:#f7f6f2;padding:12px;border-radius:8px;">${escapeHtml(summaryLines)}</pre>`,
            }).catch(err => console.error(JSON.stringify({ event: 'email_alert_error', slug, message: err.message })))
          );
        }

        if (site.attendance_config) {
          const attExpSec = Math.floor(Date.now() / 1000) + 2_592_000;
          const attToken = await computeAttendanceToken(env, site, attExpSec);
          const secureAttr = url.protocol === 'https:' ? '; Secure' : '';
          const sameSiteAttr = (hasIsolatedHost && url.protocol === 'https:') ? 'None' : 'Lax';
          const siteCookiePath = isDefaultHost ? `/s/${slug}` : '/';
          const headers = new Headers({
            'Content-Type': 'application/json',
            'Cache-Control': 'no-store',
            ...APP_SECURITY_HEADERS,
            ...corsHeaders,
          });
          headers.append('Set-Cookie', `dh_att_${slug}=${attToken}; Path=${siteCookiePath}; Max-Age=2592000; HttpOnly; SameSite=${sameSiteAttr}${secureAttr}`);
          headers.append('Set-Cookie', `dh_att_${slug}=${attToken}; Path=/api/f/${slug}; Max-Age=2592000; HttpOnly; SameSite=${sameSiteAttr}${secureAttr}`);
          return new Response(JSON.stringify({ ok: true, slug }), { status: 200, headers });
        }

        return json({ ok: true, slug }, 200, corsHeaders);
      }

      // 6a. Staged Deploy Init (for large multi-file / >1.5 MB browser uploads)
      if (path === '/api/deploy/stage' && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `deploy:${ipHash}`, 40, 600);
        if (!allowed) return json({ error: 'Too many deploys. Please wait.' }, 429);

        const parsedBody = await readJsonBodyLimited(request, 16_000);
        if (parsedBody.error) return json({ error: parsedBody.error }, parsedBody.status || 400);
        const body = parsedBody.data;

        const slug = sanitizeSlug(body.slug);
        if (!slug) return json({ error: 'URL slug is required.' }, 400);

        const fileCount = Number(body.fileCount || 0);
        const totalBytes = Number(body.totalBytes || 0);
        if (!Number.isInteger(fileCount) || fileCount < 1 || fileCount > FREE_LIMITS.maxFiles) {
          return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
        }
        if (!Number.isFinite(totalBytes) || totalBytes < 0 || totalBytes > FREE_LIMITS.maxTotalBytes) {
          return json({
            error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
          }, 413);
        }

        const headerOwnerToken = String(request.headers.get('X-Owner-Token') || '').trim();
        if (headerOwnerToken && headerOwnerToken.length < 8) {
          return json({ error: 'X-Owner-Token must be at least 8 characters.' }, 400);
        }
        const rawOwnerToken = headerOwnerToken || crypto.randomUUID();
        const ownerHash = await sha256Hex(rawOwnerToken);

        const existing = await env.DB.prepare(
          'SELECT owner_hash, status FROM sites WHERE slug = ?'
        ).bind(slug).first();
        if (existing) {
          if (existing.owner_hash !== ownerHash) {
            return json({ error: 'That URL slug is already taken. Try a different URL slug.' }, 409);
          }
          if (existing.status === 'disabled' || existing.status === 'blocked') {
            return json({ error: 'This page was disabled by moderation and cannot be republished.' }, 403);
          }
        }

        const needsActiveSlot = !existing || existing.status !== 'active';
        if (needsActiveSlot) {
          const countRow = await env.DB.prepare(
            "SELECT COUNT(*) as c FROM sites WHERE owner_hash = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))"
          ).bind(ownerHash).first();
          if (countRow && countRow.c >= FREE_LIMITS.maxSites) {
            return json({
              error: `Browser limit reached (${FREE_LIMITS.maxSites} active pages). Delete an old page from My Sites to publish another.`,
              code: 'SITE_LIMIT_REACHED',
            }, 402);
          }
        }

        const deployVersion = crypto.randomUUID();
        await env.DB.prepare(
          'INSERT INTO staged_deploys (deploy_version, slug, owner_hash, total_bytes, file_count) VALUES (?, ?, ?, ?, ?)'
        ).bind(deployVersion, slug, ownerHash, Math.round(totalBytes), fileCount).run();

        return json({
          ok: true,
          slug,
          deployVersion,
          ownerToken: headerOwnerToken || rawOwnerToken,
        });
      }

      // 6b. Staged Deploy Chunk / File Batch Upload (keeps every HTTP request & D1 row <= 1.5 MB)
      if (path === '/api/deploy/chunk' && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `deploy_chunk:${ipHash}`, 400, 600);
        if (!allowed) return json({ error: 'Too many upload chunks. Please wait.' }, 429);

        const parsedBody = await readJsonBodyLimited(request, 2_000_000);
        if (parsedBody.error) return json({ error: parsedBody.error }, parsedBody.status || 400);
        const body = parsedBody.data;

        const deployVersion = String(body.deployVersion || '').trim();
        const headerOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = headerOwnerToken ? await sha256Hex(headerOwnerToken) : '';
        if (!deployVersion || !ownerHash) {
          return json({ error: 'deployVersion and X-Owner-Token are required.' }, 400);
        }

        const staged = await env.DB.prepare(
          'SELECT deploy_version, slug, owner_hash FROM staged_deploys WHERE deploy_version = ? AND owner_hash = ?'
        ).bind(deployVersion, ownerHash).first();
        if (!staged) {
          return json({ error: 'Staged deploy not found or expired.' }, 404);
        }
        const slug = staged.slug;

        const currentTotals = await env.DB.prepare(
          'SELECT COUNT(*) as cnt, COALESCE(SUM(size_bytes), 0) as sum_bytes FROM site_assets WHERE slug = ? AND version = ?'
        ).bind(slug, deployVersion).first();
        let stagedCount = Number(currentTotals?.cnt || 0);
        let stagedBytes = Number(currentTotals?.sum_bytes || 0);

        if (Array.isArray(body.files)) {
          const normalizedBatch = [];
          for (const rawFile of body.files) {
            if (!rawFile || typeof rawFile !== 'object') {
              return json({ error: 'Each file entry must be an object.' }, 400);
            }
            const rawPath = String(rawFile.path || '');
            const cleanedRaw = rawPath.replace(/\\/g, '/').trim().replace(/^\/+/, '');
            if (!cleanedRaw || isIgnoredAssetPath(cleanedRaw)) continue;
            const normPath = normalizeAssetPath(rawPath);
            if (!normPath) return json({ error: `Invalid file path "${rawPath}".` }, 400);

            if (stagedCount + normalizedBatch.length >= FREE_LIMITS.maxFiles) {
              return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
            }

            const contentType = inferContentType(normPath, rawFile.contentType);
            const isB64 = Boolean(rawFile.isBase64) || isBinaryContentType(contentType);
            const rawContent = String(rawFile.content ?? '');
            let sizeBytes = 0;
            if (isB64) {
              sizeBytes = base64DecodedByteLength(rawContent);
              if (sizeBytes < 0) return json({ error: `File "${normPath}" contains invalid base64 content.` }, 400);
            } else {
              sizeBytes = new TextEncoder().encode(rawContent).length;
            }
            if (sizeBytes > FREE_LIMITS.maxFileBytes) {
              return json({ error: `File "${normPath}" exceeds the 10 MB per-file limit.` }, 413);
            }
            stagedBytes += sizeBytes;
            if (stagedBytes > FREE_LIMITS.maxTotalBytes) {
              return json({
                error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
              }, 413);
            }
            normalizedBatch.push({
              path: normPath,
              contentType,
              isBase64: isB64 ? 1 : 0,
              content: rawContent,
              sizeBytes,
            });
          }
          if (normalizedBatch.length > 0) {
            await insertAssetRowsWithChunks(env, slug, deployVersion, normalizedBatch);
          }
          return json({ ok: true, count: normalizedBatch.length });
        }

        const normPath = normalizeAssetPath(body.path);
        if (!normPath) return json({ error: `Invalid file path "${body.path || ''}".` }, 400);
        const contentType = inferContentType(normPath, body.contentType);
        const isB64 = Boolean(body.isBase64) || isBinaryContentType(contentType);
        const chunkIndex = Number(body.chunkIndex ?? 0);
        const chunkCount = Number(body.chunkCount ?? 1);
        const rawChunk = String(body.content ?? '');
        const declaredSizeBytes = Number(body.sizeBytes ?? 0);

        if (!Number.isInteger(chunkCount) || chunkCount < 1 || chunkCount > 40) {
          return json({ error: 'Invalid chunkCount.' }, 400);
        }
        if (!Number.isInteger(chunkIndex) || chunkIndex < 0 || chunkIndex >= chunkCount) {
          return json({ error: 'Invalid chunkIndex.' }, 400);
        }
        if (rawChunk.length > 1_000_000 || new TextEncoder().encode(rawChunk).length > 1_500_000) {
          return json({ error: 'Chunk payload exceeds 1.5 MB D1 safety limit.' }, 413);
        }

        let cleanedChunk = rawChunk;
        if (isB64) {
          cleanedChunk = cleanBase64(rawChunk);
          if (!isValidBase64(cleanedChunk)) {
            return json({ error: `Chunk ${chunkIndex} of "${normPath}" contains invalid base64.` }, 400);
          }
        }

        if (chunkCount === 1) {
          const sizeBytes = isB64 ? base64DecodedByteLength(cleanedChunk) : new TextEncoder().encode(cleanedChunk).length;
          if (sizeBytes > FREE_LIMITS.maxFileBytes) {
            return json({ error: `File "${normPath}" exceeds the 10 MB per-file limit.` }, 413);
          }
          if (stagedCount >= FREE_LIMITS.maxFiles) {
            return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
          }
          if (stagedBytes + sizeBytes > FREE_LIMITS.maxTotalBytes) {
            return json({
              error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
            }, 413);
          }
          await env.DB.prepare(
            'INSERT OR REPLACE INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES (?, ?, ?, ?, ?, 0, ?, ?)'
          ).bind(slug, deployVersion, normPath, contentType, isB64 ? 1 : 0, cleanedChunk, sizeBytes).run();
          return json({ ok: true });
        }

        if (!Number.isFinite(declaredSizeBytes) || declaredSizeBytes < 0 || declaredSizeBytes > FREE_LIMITS.maxFileBytes) {
          return json({ error: `File "${normPath}" exceeds the 10 MB per-file limit.` }, 413);
        }

        if (chunkIndex === 0) {
          if (stagedCount >= FREE_LIMITS.maxFiles) {
            return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
          }
          if (stagedBytes + declaredSizeBytes > FREE_LIMITS.maxTotalBytes) {
            return json({
              error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
            }, 413);
          }
          await env.DB.prepare(
            'INSERT OR REPLACE INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
          ).bind(slug, deployVersion, normPath, contentType, isB64 ? 1 : 0, chunkCount, '', Math.round(declaredSizeBytes)).run();
        } else {
          const parentAsset = await env.DB.prepare(
            'SELECT chunk_count FROM site_assets WHERE slug = ? AND version = ? AND path = ?'
          ).bind(slug, deployVersion, normPath).first();
          if (!parentAsset || Number(parentAsset.chunk_count) !== chunkCount) {
            return json({ error: `Upload header missing for "${normPath}".` }, 400);
          }
        }

        await env.DB.prepare(
          'INSERT OR REPLACE INTO site_asset_chunks (slug, version, path, chunk_index, content) VALUES (?, ?, ?, ?, ?)'
        ).bind(slug, deployVersion, normPath, chunkIndex, cleanedChunk).run();

        return json({ ok: true });
      }

      // 6. Accountless Deploy Endpoint (single HTML, multi-file bundle, or staged deployVersion commit)
      if (path === '/api/deploy' && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `deploy:${ipHash}`, 40, 600);
        if (!allowed) return json({ error: 'Too many deploys. Please wait.' }, 429);

        const parsedBody = await readJsonBodyLimited(request, 18_000_000);
        if (parsedBody.error) return json({ error: parsedBody.error }, parsedBody.status || 400);
        const body = parsedBody.data;

        const slug = sanitizeSlug(body.slug);
        const title = String(body.title || slug).slice(0, 120);
        const headerOwnerToken = request.headers.get('X-Owner-Token') || '';
        if (headerOwnerToken && headerOwnerToken.length < 8) {
          return json({ error: 'Owner token must be at least 8 characters.' }, 400);
        }
        const rawOwnerToken = headerOwnerToken || crypto.randomUUID();
        const ownerHash = await sha256Hex(rawOwnerToken);

        if (!slug) return json({ error: 'URL slug is required.' }, 400);

        let attendanceConfig = null;
        if (body.attendance !== undefined) {
          const config = body.attendance;
          if (!config || typeof config.className !== 'string' || !config.className.trim() || config.className.length > 80 ||
              !/^\d{4}-\d{2}-\d{2}$/.test(config.date) || !Array.isArray(config.fields) ||
              config.fields.length > 3 || !config.fields.every(f => ['Roll number', 'Section', 'Email'].includes(f))) {
            return json({ error: 'Check the class name, date and attendance fields.' }, 400);
          }
          attendanceConfig = JSON.stringify({ className: config.className.trim(), date: config.date, fields: [...new Set(config.fields)] });
        }
        const stagedDeployVersion = body.deployVersion ? String(body.deployVersion).trim() : '';
        const incomingFiles = body.files !== undefined ? body.files : null;
        if (incomingFiles !== null && !Array.isArray(incomingFiles)) {
          return json({ error: 'files must be an array.' }, 400);
        }

        let entryHtml = String(body.html || '').trim();
        let inlineSiteHtml = '';
        const normalizedFiles = [];
        let totalBytes = 0;
        let fileCount = 1;
        let deployVersion = stagedDeployVersion || crypto.randomUUID();
        let isStagedCommit = false;

        if (stagedDeployVersion) {
          const staged = await env.DB.prepare(
            'SELECT deploy_version, slug, owner_hash FROM staged_deploys WHERE deploy_version = ? AND slug = ? AND owner_hash = ?'
          ).bind(stagedDeployVersion, slug, ownerHash).first();
          if (!staged) {
            return json({ error: 'Staged deploy not found or expired. Please try publishing again.' }, 404);
          }

          const stagedAssetsRes = await env.DB.prepare(
            'SELECT path, content_type, is_base64, chunk_count, content, size_bytes FROM site_assets WHERE slug = ? AND version = ?'
          ).bind(slug, deployVersion).all();
          const stagedAssets = stagedAssetsRes.results || [];
          if (!stagedAssets.length) {
            return json({ error: 'No deployable static files found in staged bundle.' }, 400);
          }
          if (stagedAssets.length > FREE_LIMITS.maxFiles) {
            return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
          }

          let hasPackageJson = false;
          const seenPaths = new Set();
          for (const asset of stagedAssets) {
            const pLower = asset.path.toLowerCase();
            if (pLower === 'package.json') hasPackageJson = true;
            seenPaths.add(pLower);
            const sz = Number(asset.size_bytes || 0);
            if (sz > FREE_LIMITS.maxFileBytes) {
              return json({ error: `File "${asset.path}" exceeds the 10 MB per-file limit.` }, 413);
            }
            totalBytes += sz;
            if (Number(asset.chunk_count || 0) > 0) {
              const cRow = await env.DB.prepare(
                'SELECT COUNT(*) as c FROM site_asset_chunks WHERE slug = ? AND version = ? AND path = ?'
              ).bind(slug, deployVersion, asset.path).first();
              if (!cRow || Number(cRow.c || 0) !== Number(asset.chunk_count)) {
                return json({ error: `Upload incomplete for "${asset.path}". Please try publishing again.` }, 400);
              }
            }
          }
          if (totalBytes > FREE_LIMITS.maxTotalBytes) {
            return json({
              error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
            }, 413);
          }

          let indexFile = stagedAssets.find(f => f.path.toLowerCase() === 'index.html' || f.path.toLowerCase() === 'index.htm');
          if (!indexFile) {
            const htmlFiles = stagedAssets.filter(f => /\.html?$/i.test(f.path));
            if (htmlFiles.length === 1) {
              indexFile = htmlFiles[0];
              if (!seenPaths.has('index.html')) {
                if (stagedAssets.length >= FREE_LIMITS.maxFiles) {
                  return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
                }
                if (totalBytes + Number(indexFile.size_bytes || 0) > FREE_LIMITS.maxTotalBytes) {
                  return json({ error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.` }, 413);
                }
                totalBytes += Number(indexFile.size_bytes || 0);
                await env.DB.prepare(
                  'INSERT INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES (?, ?, ?, ?, ?, ?, ?, ?)'
                ).bind(
                  slug, deployVersion, 'index.html', indexFile.content_type, indexFile.is_base64,
                  indexFile.chunk_count, indexFile.content, indexFile.size_bytes
                ).run();
                if (Number(indexFile.chunk_count || 0) > 0) {
                  await env.DB.prepare(
                    `INSERT INTO site_asset_chunks (slug, version, path, chunk_index, content)
                     SELECT slug, version, 'index.html', chunk_index, content
                     FROM site_asset_chunks WHERE slug = ? AND version = ? AND path = ?`
                  ).bind(slug, deployVersion, indexFile.path).run();
                }
                stagedAssets.push({ ...indexFile, path: 'index.html' });
              }
            } else if (hasPackageJson) {
              return json({
                error: 'Found package.json without an index.html. Run "npm run build" first and drop your dist/ or build/ folder.',
              }, 400);
            } else {
              return json({ error: 'Your folder or .zip must include an index.html entry file.' }, 400);
            }
          }

          fileCount = stagedAssets.length;
          if (Number(indexFile.chunk_count || 0) === 0 && String(indexFile.content || '').length <= INLINE_SITE_HTML_MAX_CHARS) {
            inlineSiteHtml = await readAssetFullText(env, slug, deployVersion, { ...indexFile, _fromLegacy: false });
          } else {
            inlineSiteHtml = '';
          }
          isStagedCommit = true;
        } else if (incomingFiles && incomingFiles.length > 0) {
          let hasPackageJson = false;
          const seenPaths = new Set();

          for (const rawFile of incomingFiles) {
            if (!rawFile || typeof rawFile !== 'object') {
              return json({ error: 'Each file entry must be an object with path and content.' }, 400);
            }
            const rawPath = String(rawFile.path || '');
            if (!rawPath.trim()) continue;
            const cleanedRaw = rawPath.replace(/\\/g, '/').trim().replace(/^\/+/, '');
            if (isIgnoredAssetPath(cleanedRaw)) continue;

            const normPath = normalizeAssetPath(rawPath);
            if (!normPath) {
              return json({ error: `Invalid file path "${rawPath}".` }, 400);
            }
            if (normPath.toLowerCase() === 'package.json') hasPackageJson = true;
            if (seenPaths.has(normPath.toLowerCase())) {
              return json({ error: `Duplicate file path "${normPath}" in bundle.` }, 400);
            }

            if (normalizedFiles.length >= FREE_LIMITS.maxFiles) {
              return json({
                error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.`,
              }, 413);
            }

            const contentType = inferContentType(normPath, rawFile.contentType);
            const isB64 = Boolean(rawFile.isBase64) || isBinaryContentType(contentType);
            const rawContent = String(rawFile.content ?? '');
            let sizeBytes = 0;

            if (isB64) {
              sizeBytes = base64DecodedByteLength(rawContent);
              if (sizeBytes < 0) {
                return json({ error: `File "${normPath}" contains invalid base64 content.` }, 400);
              }
            } else {
              sizeBytes = new TextEncoder().encode(rawContent).length;
            }

            if (sizeBytes > FREE_LIMITS.maxFileBytes) {
              return json({ error: `File "${normPath}" exceeds the 10 MB per-file limit.` }, 413);
            }
            totalBytes += sizeBytes;
            if (totalBytes > FREE_LIMITS.maxTotalBytes) {
              return json({
                error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.`,
              }, 413);
            }

            seenPaths.add(normPath.toLowerCase());
            normalizedFiles.push({
              path: normPath,
              contentType,
              isBase64: isB64 ? 1 : 0,
              content: rawContent,
              sizeBytes,
            });
          }

          if (!normalizedFiles.length) {
            return json({ error: 'No deployable static files found in folder or archive.' }, 400);
          }

          let indexFile = normalizedFiles.find(f => f.path.toLowerCase() === 'index.html' || f.path.toLowerCase() === 'index.htm');
          if (!indexFile) {
            const htmlFiles = normalizedFiles.filter(f => /\.html?$/i.test(f.path));
            if (htmlFiles.length === 1) {
              indexFile = htmlFiles[0];
              if (!seenPaths.has('index.html')) {
                if (normalizedFiles.length >= FREE_LIMITS.maxFiles) {
                  return json({ error: `Bundle exceeds ${FREE_LIMITS.maxFiles} files limit.` }, 413);
                }
                if (totalBytes + indexFile.sizeBytes > FREE_LIMITS.maxTotalBytes) {
                  return json({ error: `Total bundle size exceeds ${Math.round(FREE_LIMITS.maxTotalBytes / 1_000_000)} MB limit.` }, 413);
                }
                totalBytes += indexFile.sizeBytes;
                normalizedFiles.push({
                  ...indexFile,
                  path: 'index.html',
                });
              }
            } else if (hasPackageJson) {
              return json({
                error: 'Found package.json without an index.html. Run "npm run build" first and drop your dist/ or build/ folder.',
              }, 400);
            } else {
              return json({ error: 'Your folder or .zip must include an index.html entry file.' }, 400);
            }
          }

          entryHtml = indexFile.isBase64
            ? new TextDecoder().decode(decodeBase64Bytes(indexFile.content))
            : indexFile.content;
          inlineSiteHtml = entryHtml.length <= INLINE_SITE_HTML_MAX_CHARS && totalBytes <= FREE_LIMITS.maxTotalBytes
            ? (new TextEncoder().encode(entryHtml).length <= 900_000 ? entryHtml : '')
            : '';
          fileCount = normalizedFiles.length;
        } else {
          if (!entryHtml) return json({ error: 'Slug and HTML (or folder files) are required.' }, 400);
          totalBytes = new TextEncoder().encode(entryHtml).length;
          if (totalBytes > FREE_LIMITS.maxFileBytes) {
            return json({ error: 'HTML exceeds 10 MB single-file limit.' }, 413);
          }
          if (entryHtml.length <= INLINE_SITE_HTML_MAX_CHARS && totalBytes <= 900_000) {
            inlineSiteHtml = entryHtml;
          } else {
            inlineSiteHtml = '';
            normalizedFiles.push({
              path: 'index.html',
              contentType: 'text/html; charset=utf-8',
              isBase64: 0,
              content: entryHtml,
              sizeBytes: totalBytes,
            });
          }
          fileCount = 1;
        }

        const existing = await env.DB.prepare(
          'SELECT owner_hash, passcode_hash, passcode_version, status FROM sites WHERE slug = ?'
        ).bind(slug).first();

        if (existing) {
          if (attendanceConfig || existing.owner_hash !== ownerHash) {
            return json({ error: 'That URL slug is already taken. Try a different URL slug.' }, 409);
          }
          if (existing.status === 'disabled' || existing.status === 'blocked') {
            return json({ error: 'This page was disabled by moderation and cannot be republished.' }, 403);
          }
        }

        const needsActiveSlot = !existing || existing.status !== 'active';
        if (needsActiveSlot) {
          const countRow = await env.DB.prepare(
            "SELECT COUNT(*) as c FROM sites WHERE owner_hash = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))"
          ).bind(ownerHash).first();

          if (countRow && countRow.c >= FREE_LIMITS.maxSites) {
            return json({
              error: `Browser limit reached (${FREE_LIMITS.maxSites} active pages). Delete an old page from My Sites to publish another.`,
              code: 'SITE_LIMIT_REACHED',
            }, 402);
          }
        }

        const autoWire = body.autoWire === false ? 0 : 1;
        const tgChat = body.alertTelegramChatId ? String(body.alertTelegramChatId).trim().slice(0, 64) : null;
        let alertEmail = null;
        if (body.alertEmail) {
          const trimmedEmail = String(body.alertEmail).trim().toLowerCase();
          if (!isValidEmail(trimmedEmail)) return json({ error: 'Enter a valid alert email address.' }, 400);
          alertEmail = trimmedEmail;
        }

        let webhookUrl = null;
        if (body.webhookUrl) {
          const wh = sanitizeWebhookUrl(body.webhookUrl);
          if (wh.error) return json({ error: wh.error }, 400);
          webhookUrl = wh.url;
        }

        let passcodeHash = null;
        let passcodeVersionBump = 0;
        if (body.pagePassword) {
          const pw = String(body.pagePassword);
          if (pw.length < 3 || pw.length > 100) {
            return json({ error: 'Page passcode must be between 3 and 100 characters.' }, 400);
          }
          passcodeHash = await hashPasscode(slug, pw);
          passcodeVersionBump = 1;
        }

        let customDomain = null;
        if (body.customDomain) {
          if (env.CUSTOM_DOMAINS_ENABLED !== 'true') {
            return json({ error: 'Custom domains are not enabled on this server.' }, 400);
          }
          const parsedDomain = sanitizeSubdomain(body.customDomain);
          if (parsedDomain.error) return json({ error: parsedDomain.error }, 400);
          customDomain = parsedDomain.domain;
        }

        // Stage new versioned assets first so existing live bundle stays intact if writing fails
        try {
          if (!isStagedCommit && normalizedFiles.length > 0) {
            await insertAssetRowsWithChunks(env, slug, deployVersion, normalizedFiles);
          }

          let committed = false;
          if (!existing) {
            const insertRes = await env.DB.prepare(
              `INSERT INTO sites (slug, title, html, owner_hash, auto_wire, hide_badge, alert_telegram_chat_id, alert_email, webhook_url, passcode_hash, passcode_version, custom_domain, deploy_version, file_count, total_bytes, attendance_config, expires_at, status)
               SELECT ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, 'active'
               WHERE NOT EXISTS (SELECT 1 FROM sites WHERE slug = ?)
                 AND (SELECT COUNT(*) FROM sites WHERE owner_hash = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))) < ?`
            ).bind(
              slug, title, inlineSiteHtml, ownerHash, autoWire,
              tgChat, alertEmail, webhookUrl, passcodeHash, passcodeVersionBump, customDomain, deployVersion,
              fileCount, totalBytes, attendanceConfig,
              slug,
              ownerHash, FREE_LIMITS.maxSites
            ).run();
            committed = Boolean(insertRes && insertRes.meta && insertRes.meta.changes === 1);

            if (!committed) {
              await env.DB.batch([
                env.DB.prepare('DELETE FROM site_asset_chunks WHERE slug = ? AND version = ?').bind(slug, deployVersion),
                env.DB.prepare('DELETE FROM site_assets WHERE slug = ? AND version = ?').bind(slug, deployVersion),
                env.DB.prepare('DELETE FROM staged_deploys WHERE deploy_version = ?').bind(deployVersion),
              ]);
              const raceRow = await env.DB.prepare('SELECT slug FROM sites WHERE slug = ?').bind(slug).first();
              if (raceRow) {
                return json({ error: 'That URL slug is already taken. Try a different URL slug.' }, 409);
              }
              return json({
                error: `Browser limit reached (${FREE_LIMITS.maxSites} active pages). Delete an old page from My Sites to publish another.`,
                code: 'SITE_LIMIT_REACHED',
              }, 402);
            }
          } else {
            const updateRes = await env.DB.prepare(
              `UPDATE sites SET
                 title = ?,
                 html = ?,
                 auto_wire = ?,
                 hide_badge = 0,
                 alert_telegram_chat_id = COALESCE(?, alert_telegram_chat_id),
                 alert_email = COALESCE(?, alert_email),
                 webhook_url = COALESCE(?, webhook_url),
                 passcode_hash = COALESCE(?, passcode_hash),
                 passcode_version = passcode_version + ?,
                 custom_domain = COALESCE(?, custom_domain),
                 deploy_version = ?,
                 file_count = ?,
                 total_bytes = ?,
                 expires_at = NULL,
                 status = 'active',
                 updated_at = datetime('now')
               WHERE slug = ? AND owner_hash = ? AND status NOT IN ('disabled', 'blocked')
                 AND (status = 'active' OR (SELECT COUNT(*) FROM sites WHERE owner_hash = ? AND status = 'active' AND (expires_at IS NULL OR expires_at > datetime('now'))) < ?)`
            ).bind(
              title, inlineSiteHtml, autoWire,
              tgChat, alertEmail, webhookUrl, passcodeHash, passcodeVersionBump, customDomain, deployVersion,
              fileCount, totalBytes,
              slug, ownerHash, ownerHash, FREE_LIMITS.maxSites
            ).run();
            committed = Boolean(updateRes && updateRes.meta && updateRes.meta.changes === 1);

            if (!committed) {
              await env.DB.batch([
                env.DB.prepare('DELETE FROM site_asset_chunks WHERE slug = ? AND version = ?').bind(slug, deployVersion),
                env.DB.prepare('DELETE FROM site_assets WHERE slug = ? AND version = ?').bind(slug, deployVersion),
                env.DB.prepare('DELETE FROM staged_deploys WHERE deploy_version = ?').bind(deployVersion),
              ]);
              return json({ error: 'Could not update page due to ownership, moderation, or active site limits.' }, 409);
            }
          }

          // Clean up stale assets from earlier deploy versions after atomic pointer commit
          await env.DB.batch([
            env.DB.prepare('DELETE FROM site_asset_chunks WHERE slug = ? AND version != ?').bind(slug, deployVersion),
            env.DB.prepare('DELETE FROM site_assets WHERE slug = ? AND version != ?').bind(slug, deployVersion),
            env.DB.prepare('DELETE FROM site_files WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM staged_deploys WHERE deploy_version = ?').bind(deployVersion),
          ]);
        } catch (stageErr) {
          await env.DB.batch([
            env.DB.prepare('DELETE FROM site_asset_chunks WHERE slug = ? AND version = ?').bind(slug, deployVersion),
            env.DB.prepare('DELETE FROM site_assets WHERE slug = ? AND version = ?').bind(slug, deployVersion),
            env.DB.prepare('DELETE FROM staged_deploys WHERE deploy_version = ?').bind(deployVersion),
          ]).catch(() => {});
          throw stageErr;
        }

        const saved = await env.DB.prepare('SELECT expires_at, passcode_hash, webhook_url, file_count, total_bytes FROM sites WHERE slug = ?').bind(slug).first();

        return json({
          ok: true,
          slug,
          ownerToken: headerOwnerToken || rawOwnerToken,
          liveUrl: `${hostedOrigin}/s/${slug}`,
          formEndpoint: `${appOrigin}/api/f/${slug}`,
          fileCount: saved ? Number(saved.file_count || 1) : fileCount,
          totalBytes: saved ? Number(saved.total_bytes || totalBytes) : totalBytes,
          expiresAt: saved ? saved.expires_at : null,
          hasPassword: Boolean(saved && saved.passcode_hash),
          webhookUrl: saved?.webhook_url || '',
          isPro: false,
        });
      }

      // 7. Single Site Get / Update / Delete / Test Alert
      if (path.startsWith('/api/sites/')) {
        const subPath = path.slice('/api/sites/'.length);
        const isTestAlert = subPath.endsWith('/test-alert');
        const slug = sanitizeSlug(isTestAlert ? subPath.slice(0, -'/test-alert'.length) : subPath);
        if (!slug) return json({ error: 'Invalid slug' }, 400);

        const rawOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = rawOwnerToken ? await sha256Hex(rawOwnerToken) : '';

        const site = await env.DB.prepare('SELECT * FROM sites WHERE slug = ?').bind(slug).first();
        if (!site || !ownerHash || site.owner_hash !== ownerHash) {
          return json({ error: 'Site not found or access denied.' }, 404);
        }

        if (isTestAlert && request.method === 'POST') {
          const allowed = await checkRateLimit(env, `test_alert:${ipHash}`, 10, 600);
          if (!allowed) return json({ error: 'Too many test alerts. Wait a few minutes.' }, 429);

          const results = { webhook: 'not_set', telegram: 'not_set', email: 'not_set' };
          const summaryLines = '- test: DropHost alert check\n- status: connected';

          if (site.webhook_url) {
            try {
              await sendWebhookAlert(site.webhook_url, {
                slug: site.slug,
                title: site.title,
                origin: hostedOrigin,
                fields: { test: 'DropHost alert check', status: 'connected' },
                summaryLines,
              });
              results.webhook = 'sent';
            } catch (err) {
              results.webhook = `error: ${err.message}`;
            }
          }

          if (site.alert_telegram_chat_id) {
            if (!env.TELEGRAM_BOT_TOKEN) {
              results.telegram = 'bot_not_configured';
            } else {
              try {
                await sendTelegramAlert(
                  env.TELEGRAM_BOT_TOKEN,
                  site.alert_telegram_chat_id,
                  `DropHost Test Alert (${site.title} /s/${site.slug})\nYour Telegram alert is working.`
                );
                results.telegram = 'sent';
              } catch (err) {
                results.telegram = `error: ${err.message}`;
              }
            }
          }

          if (site.alert_email) {
            if (!env.RESEND_API_KEY && !env.EMAIL_WEBHOOK_URL) {
              results.email = 'email_not_configured';
            } else {
              try {
                await sendEmail(env, {
                  to: site.alert_email,
                  subject: `DropHost Test Alert: ${site.title}`,
                  text: `Your DropHost email alert for ${hostedOrigin}/s/${site.slug} is active.`,
                  html: `<p>Your DropHost email alert for <strong>${escapeHtml(site.title)}</strong> is active.</p>`,
                });
                results.email = 'sent';
              } catch (err) {
                results.email = `error: ${err.message}`;
              }
            }
          }

          return json({ ok: true, results });
        }

        if (request.method === 'GET') {
          const filesRes = site.deploy_version
            ? await env.DB.prepare(
                'SELECT path, content_type, size_bytes FROM site_assets WHERE slug = ? AND version = ? ORDER BY path ASC'
              ).bind(slug, site.deploy_version).all()
            : await env.DB.prepare(
                'SELECT path, content_type, size_bytes FROM site_files WHERE slug = ? ORDER BY path ASC'
              ).bind(slug).all();

          let previewHtml = site.html || '';
          if (!previewHtml) {
            const entryRow = await findSiteFile(env, slug, '', site.deploy_version);
            if (entryRow && Number(entryRow.size_bytes || 0) <= 1_500_000) {
              previewHtml = await readAssetFullText(env, slug, site.deploy_version, entryRow);
            }
          }

          return json({
            site: {
              slug: site.slug,
              title: site.title,
              html: previewHtml,
              fileCount: Number(site.file_count || 1),
              totalBytes: Number(site.total_bytes || 0),
              files: (filesRes.results || []).map(f => ({
                path: f.path,
                contentType: f.content_type,
                sizeBytes: f.size_bytes,
              })),
              autoWire: Boolean(site.auto_wire),
              hideBadge: false,
              hasPassword: Boolean(site.passcode_hash),
              attendanceClosed: Boolean(site.attendance_closed),
              alertTelegramChatId: site.alert_telegram_chat_id || '',
              alertEmail: site.alert_email || '',
              webhookUrl: site.webhook_url || '',
              customDomain: site.custom_domain || '',
              views: site.views || 0,
              expiresAt: site.expires_at,
              status: site.status,
              createdAt: site.created_at,
            },
          });
        }

        if (request.method === 'PATCH') {
          if (site.status === 'disabled' || site.status === 'blocked') {
            return json({ error: 'This page was disabled by moderation and cannot be modified.' }, 403);
          }

          const parsed = await readJsonBodyLimited(request, 32_000);
          if (parsed.error) return json({ error: parsed.error }, parsed.status || 400);
          const body = parsed.data;

          const attendanceClosed = (typeof body.attendanceClosed === 'boolean' && site.attendance_config)
            ? (body.attendanceClosed ? 1 : 0)
            : Number(site.attendance_closed || 0);
          const tgChat = body.alertTelegramChatId !== undefined
            ? (String(body.alertTelegramChatId || '').trim().slice(0, 64) || null)
            : site.alert_telegram_chat_id;

          let alertEmail = site.alert_email;
          if (body.alertEmail !== undefined) {
            const rawEmail = String(body.alertEmail || '').trim().toLowerCase();
            if (rawEmail && !isValidEmail(rawEmail)) return json({ error: 'Enter a valid alert email address.' }, 400);
            alertEmail = rawEmail || null;
          }

          let webhookUrl = site.webhook_url;
          if (body.webhookUrl !== undefined) {
            const wh = sanitizeWebhookUrl(body.webhookUrl);
            if (wh.error) return json({ error: wh.error }, 400);
            webhookUrl = wh.url;
          }

          let passcodeHash = site.passcode_hash;
          let passcodeVersionBump = 0;
          if (body.clearPassword === true) {
            passcodeHash = null;
            passcodeVersionBump = 1;
          } else if (body.pagePassword !== undefined && String(body.pagePassword).length > 0) {
            const pw = String(body.pagePassword);
            if (pw.length < 3 || pw.length > 100) {
              return json({ error: 'Page passcode must be between 3 and 100 characters.' }, 400);
            }
            passcodeHash = await hashPasscode(slug, pw);
            passcodeVersionBump = 1;
          }

          let customDomain = site.custom_domain;
          if (body.customDomain !== undefined) {
            if (body.customDomain && env.CUSTOM_DOMAINS_ENABLED !== 'true') {
              return json({ error: 'Custom domains are not enabled on this server.' }, 400);
            }
            const parsedDomain = sanitizeSubdomain(body.customDomain);
            if (parsedDomain.error) return json({ error: parsedDomain.error }, 400);
            customDomain = parsedDomain.domain;
          }

          const autoWire = body.autoWire !== undefined ? (body.autoWire ? 1 : 0) : site.auto_wire;

          await env.DB.prepare(
            `UPDATE sites
             SET alert_telegram_chat_id = ?, alert_email = ?, webhook_url = ?, passcode_hash = ?, passcode_version = passcode_version + ?, custom_domain = ?, hide_badge = 0, auto_wire = ?, attendance_closed = ?, updated_at = datetime('now')
             WHERE slug = ? AND owner_hash = ?`
          ).bind(tgChat, alertEmail, webhookUrl, passcodeHash, passcodeVersionBump, customDomain, autoWire, attendanceClosed, slug, ownerHash).run();

          return json({ ok: true, hasPassword: Boolean(passcodeHash), attendanceClosed: Boolean(attendanceClosed) });
        }

        if (request.method === 'DELETE') {
          await env.DB.batch([
            env.DB.prepare('DELETE FROM site_asset_chunks WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM site_assets WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM site_files WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM staged_deploys WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM submissions WHERE slug = ?').bind(slug),
            env.DB.prepare('DELETE FROM sites WHERE slug = ? AND owner_hash = ?').bind(slug, ownerHash),
          ]);
          return json({ ok: true });
        }
      }

      // 8a. Full CSV/JSON Export Endpoint for Inbox (handles >200 submissions cleanly)
      if (path === '/api/submissions/export' && request.method === 'GET') {
        const rawOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = rawOwnerToken ? await sha256Hex(rawOwnerToken) : '';
        if (!ownerHash) return json({ submissions: [] });

        const slugFilter = sanitizeSlug(url.searchParams.get('slug') || '');
        const rowsRes = slugFilter
          ? await env.DB.prepare(
              `SELECT s.id, s.slug, st.title as site_title, s.payload_json, s.created_at
               FROM submissions s
               INNER JOIN sites st ON st.slug = s.slug
               WHERE st.owner_hash = ? AND s.slug = ?
               ORDER BY s.id DESC`
            ).bind(ownerHash, slugFilter).all()
          : await env.DB.prepare(
              `SELECT s.id, s.slug, st.title as site_title, s.payload_json, s.created_at
               FROM submissions s
               INNER JOIN sites st ON st.slug = s.slug
               WHERE st.owner_hash = ?
               ORDER BY s.id DESC`
            ).bind(ownerHash).all();

        return json({ submissions: rowsRes.results || [] });
      }

      // 8b. Delete Single Submission
      if (path.startsWith('/api/submissions/') && request.method === 'DELETE') {
        const subId = Number(path.slice('/api/submissions/'.length));
        if (!Number.isInteger(subId) || subId <= 0) return json({ error: 'Invalid submission id' }, 400);

        const rawOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = rawOwnerToken ? await sha256Hex(rawOwnerToken) : '';

        const row = await env.DB.prepare(
          `SELECT s.id, st.owner_hash
           FROM submissions s
           INNER JOIN sites st ON st.slug = s.slug
           WHERE s.id = ?`
        ).bind(subId).first();

        if (!row || !ownerHash || row.owner_hash !== ownerHash) {
          return json({ error: 'Submission not found or access denied.' }, 404);
        }

        await env.DB.prepare('DELETE FROM submissions WHERE id = ?').bind(subId).run();
        return json({ ok: true });
      }

      // 9. Browser-Token Dashboard (per-site submission counts + cursor-paginated inbox)
      if (path === '/api/dashboard' && request.method === 'GET') {
        const rawOwnerToken = request.headers.get('X-Owner-Token') || '';
        const ownerHash = rawOwnerToken ? await sha256Hex(rawOwnerToken) : '';

        if (!ownerHash) {
          return json({ sites: [], submissions: [], totalSubmissions: 0, hasMore: false, nextBeforeId: null });
        }

        const beforeIdParam = Number(url.searchParams.get('beforeId') || 0);
        const beforeId = Number.isInteger(beforeIdParam) && beforeIdParam > 0 ? beforeIdParam : null;
        const limitParam = Number(url.searchParams.get('limit') || 100);
        const limit = Math.min(200, Math.max(1, Number.isInteger(limitParam) ? limitParam : 100));
        const slugFilter = sanitizeSlug(url.searchParams.get('slug') || '');

        let subSql = `
          SELECT s.id, s.slug, st.title as site_title, s.payload_json, s.created_at
          FROM submissions s
          INNER JOIN sites st ON st.slug = s.slug
          WHERE st.owner_hash = ?`;
        const subBinds = [ownerHash];
        if (slugFilter) {
          subSql += ' AND s.slug = ?';
          subBinds.push(slugFilter);
        }
        if (beforeId) {
          subSql += ' AND s.id < ?';
          subBinds.push(beforeId);
        }
        subSql += ' ORDER BY s.id DESC LIMIT ?';
        subBinds.push(limit + 1);

        const [sitesRes, subsRes, totalRes] = await Promise.all([
          env.DB.prepare(
            `SELECT st.slug, st.title, st.attendance_config, st.attendance_closed, st.auto_wire, st.hide_badge, st.file_count, st.total_bytes,
                    CASE WHEN st.passcode_hash IS NOT NULL AND st.passcode_hash != '' THEN 1 ELSE 0 END as has_password,
                    st.alert_telegram_chat_id, st.alert_email, st.webhook_url, st.custom_domain,
                    st.views, st.expires_at, st.status, st.created_at,
                    (SELECT COUNT(*) FROM submissions s WHERE s.slug = st.slug) as submissions_count
             FROM sites st
             WHERE st.owner_hash = ?
             ORDER BY st.updated_at DESC`
          ).bind(ownerHash).all(),
          env.DB.prepare(subSql).bind(...subBinds).all(),
          env.DB.prepare(
            `SELECT COUNT(*) as c
             FROM submissions s
             INNER JOIN sites st ON st.slug = s.slug
             WHERE st.owner_hash = ?`
          ).bind(ownerHash).first(),
        ]);

        const rawSubs = subsRes.results || [];
        const hasMore = rawSubs.length > limit;
        const pageSubs = hasMore ? rawSubs.slice(0, limit) : rawSubs;
        const nextBeforeId = pageSubs.length > 0 ? pageSubs[pageSubs.length - 1].id : null;

        return json({
          hostedOrigin,
          sites: sitesRes.results || [],
          submissions: pageSubs,
          totalSubmissions: totalRes ? Number(totalRes.c || 0) : pageSubs.length,
          hasMore,
          nextBeforeId,
        });
      }

      // 11. Abuse Reporting & Contact Endpoints
      if (path === '/api/report-abuse' && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `abuse:${ipHash}`, 5, 600);
        if (!allowed) return json({ error: 'Too many reports submitted. Please wait.' }, 429);

        const parsed = await readJsonBodyLimited(request, 16_000);
        if (parsed.error) return json({ error: parsed.error }, parsed.status || 400);
        const body = parsed.data;
        if (body._gotcha) return json({ ok: true });

        const reportedUrl = String(body.url || '').trim().slice(0, 300);
        const slug = extractSlugFromAbusePayload(body.slug, reportedUrl);
        const reason = String(body.reason || '').trim().slice(0, 80);
        const details = String(body.details || '').trim().slice(0, 2000);
        const reporterEmail = String(body.email || '').trim().slice(0, 200);

        if (!reportedUrl || !reason) {
          return json({ error: 'Page URL and reason are required.' }, 400);
        }
        if (reporterEmail && !isValidEmail(reporterEmail)) {
          return json({ error: 'Enter a valid email address or leave it blank.' }, 400);
        }

        await env.DB.prepare(
          'INSERT INTO abuse_reports (slug, url, reason, details, reporter_email, ip_hash) VALUES (?, ?, ?, ?, ?, ?)'
        ).bind(slug || null, reportedUrl, reason, details || null, reporterEmail || null, ipHash).run();

        const abuseText = [
          'DropHost Abuse Report',
          `URL: ${reportedUrl}`,
          `Slug: ${slug || '-'}`,
          `Reason: ${reason}`,
          reporterEmail ? `Reporter: ${reporterEmail}` : null,
          details ? `Details: ${details.slice(0, 600)}` : null,
        ].filter(Boolean).join('\n');
        const abuseHtml = `
          <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#111110">
            <h2 style="margin:0 0 12px">DropHost Abuse Report</h2>
            <p style="margin:4px 0"><strong>URL:</strong> ${escapeHtml(reportedUrl)}</p>
            <p style="margin:4px 0"><strong>Slug:</strong> ${escapeHtml(slug || '-')}</p>
            <p style="margin:4px 0"><strong>Reason:</strong> ${escapeHtml(reason)}</p>
            ${reporterEmail ? `<p style="margin:4px 0"><strong>Reporter:</strong> ${escapeHtml(reporterEmail)}</p>` : ''}
            ${details ? `<p style="margin:12px 0 4px"><strong>Details:</strong></p><pre style="white-space:pre-wrap;background:#f7f5f1;padding:12px;border-radius:8px;border:1px solid #e4e1db">${escapeHtml(details)}</pre>` : ''}
          </div>`;
        ctx.waitUntil(
          sendAdminNotification(env, {
            subject: `[DropHost Abuse] ${reason}${slug ? ` (${slug})` : ''}`,
            text: abuseText,
            html: abuseHtml,
            replyTo: reporterEmail || undefined,
          }).catch(() => {})
        );

        return json({ ok: true });
      }

      if (path === '/api/contact' && request.method === 'POST') {
        const allowed = await checkRateLimit(env, `contact:${ipHash}`, 5, 600);
        if (!allowed) return json({ error: 'Too many messages sent. Please wait.' }, 429);

        const parsed = await readJsonBodyLimited(request, 16_000);
        if (parsed.error) return json({ error: parsed.error }, parsed.status || 400);
        const body = parsed.data;
        if (body._gotcha) return json({ ok: true });

        const name = String(body.name || '').trim().slice(0, 120);
        const email = String(body.email || '').trim().slice(0, 200);
        const subject = String(body.subject || '').trim().slice(0, 160);
        const message = String(body.message || '').trim().slice(0, 3000);

        if (!name || !isValidEmail(email) || !message) {
          return json({ error: 'Name, valid email, and message are required.' }, 400);
        }

        await env.DB.prepare(
          'INSERT INTO contact_messages (name, email, subject, message, ip_hash) VALUES (?, ?, ?, ?, ?)'
        ).bind(name, email, subject || null, message, ipHash).run();

        const topicLabel = subject || 'General';
        const contactText = `DropHost Contact (${topicLabel})\nFrom: ${name} <${email}>\n\n${message}`;
        const contactHtml = `
          <div style="font-family:system-ui,-apple-system,sans-serif;max-width:560px;color:#111110">
            <h2 style="margin:0 0 12px">DropHost Contact: ${escapeHtml(topicLabel)}</h2>
            <p style="margin:4px 0"><strong>From:</strong> ${escapeHtml(name)} (${escapeHtml(email)})</p>
            <p style="margin:4px 0"><strong>Topic:</strong> ${escapeHtml(topicLabel)}</p>
            <pre style="white-space:pre-wrap;background:#f7f5f1;padding:12px;border-radius:8px;border:1px solid #e4e1db;margin-top:12px">${escapeHtml(message)}</pre>
          </div>`;
        ctx.waitUntil(
          sendAdminNotification(env, {
            subject: `[DropHost Contact] ${topicLabel} from ${name}`,
            text: contactText,
            html: contactHtml,
            replyTo: email,
          }).catch(() => {})
        );

        return json({ ok: true });
      }

      // 12. Serve static app & clean HTML routes (with 301 canonicalization from .html and trailing slashes)
      if (path === '/google7d349bacecc7c138.html') {
        const verifyRes = new Response('google-site-verification: google7d349bacecc7c138.html', {
          status: 200,
          headers: {
            'Content-Type': 'text/html; charset=utf-8',
            'Cache-Control': 'public, max-age=300',
          },
        });
        Object.entries(APP_SECURITY_HEADERS).forEach(([k, v]) => verifyRes.headers.set(k, v));
        return verifyRes;
      }
      if (path === '/index.html') {
        const cleanUrl = new URL(request.url);
        cleanUrl.pathname = '/';
        return Response.redirect(cleanUrl.toString(), 301);
      }
      if (path.endsWith('.html') && CLEAN_HTML_ROUTES.has(path.slice(0, -5))) {
        const cleanUrl = new URL(request.url);
        cleanUrl.pathname = path.slice(0, -5);
        return Response.redirect(cleanUrl.toString(), 301);
      }
      if (path.length > 1 && path.endsWith('/') && CLEAN_HTML_ROUTES.has(path.slice(0, -1))) {
        const cleanUrl = new URL(request.url);
        cleanUrl.pathname = path.slice(0, -1);
        return Response.redirect(cleanUrl.toString(), 301);
      }
      let assetRes = await env.ASSETS.fetch(request);
      if (assetRes.status === 404 && CLEAN_HTML_ROUTES.has(path)) {
        const htmlUrl = new URL(request.url);
        htmlUrl.pathname = path + '.html';
        assetRes = await env.ASSETS.fetch(new Request(htmlUrl.toString(), request));
      }
      if (assetRes.status === 404) {
        const notFoundUrl = new URL(request.url);
        notFoundUrl.pathname = '/404.html';
        const notFoundAsset = await env.ASSETS.fetch(new Request(notFoundUrl.toString(), request));
        if (notFoundAsset.status === 200) {
          const nfRes = new Response(notFoundAsset.body, {
            status: 404,
            headers: notFoundAsset.headers,
          });
          nfRes.headers.set('Content-Type', 'text/html; charset=utf-8');
          nfRes.headers.set('X-Robots-Tag', 'noindex, follow');
          Object.entries(APP_SECURITY_HEADERS).forEach(([k, v]) => nfRes.headers.set(k, v));
          return nfRes;
        }
      }
      const secured = new Response(assetRes.body, assetRes);
      if (path === '/llms.txt' || path === '/llms-full.txt') {
        secured.headers.set('Content-Type', 'text/plain; charset=utf-8');
        secured.headers.set('Cache-Control', 'public, max-age=3600');
      }
      if (NOINDEX_APP_ROUTES.has(path)) {
        secured.headers.set('X-Robots-Tag', 'noindex, follow');
      }
      Object.entries(APP_SECURITY_HEADERS).forEach(([k, v]) => secured.headers.set(k, v));
      return secured;
    } catch (err) {
      console.error(JSON.stringify({ event: 'unhandled_error', path, message: err.message }));
      return json({ error: 'Internal server error' }, 500);
    }
  },

  async scheduled(event, env, ctx) {
    await ensureSchema(env);
    const nowUnix = Math.floor(Date.now() / 1000);
    await env.DB.batch([
      env.DB.prepare("UPDATE sites SET status = 'expired' WHERE expires_at IS NOT NULL AND expires_at <= datetime('now') AND status = 'active'"),
      env.DB.prepare('DELETE FROM rate_limits WHERE window_start < ?').bind(nowUnix - 86400),
      env.DB.prepare("DELETE FROM site_asset_chunks WHERE version IN (SELECT deploy_version FROM staged_deploys WHERE created_at < datetime('now', '-1 hour'))"),
      env.DB.prepare("DELETE FROM site_assets WHERE version IN (SELECT deploy_version FROM staged_deploys WHERE created_at < datetime('now', '-1 hour'))"),
      env.DB.prepare("DELETE FROM staged_deploys WHERE created_at < datetime('now', '-1 hour')"),
    ]);
  },
};
