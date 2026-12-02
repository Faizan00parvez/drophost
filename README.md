# DropHost

**Drop a page. Live in seconds, with working forms.**

Live site: [drophost.pages.dev](https://drophost.pages.dev)

DropHost is a zero-account static site host with a built-in Form Inbox and class attendance sheets, running on Cloudflare Workers, Cloudflare Pages, and D1. Drop a single HTML file, a website folder, or a `.zip` bundle (including builds from Cursor, Claude, or Lovable), and get an instant live URL where every `<form>` routes directly to your browser inbox.

## What it includes

- **Zero-account publishing:** Ownership uses a locally generated `X-Owner-Token` (no email signup, no credit card, no forced 7-day expiry).
- **Single-file, folder, and `.zip` deploys:** Unpacks `.zip` archives locally in your browser before uploading up to `150` files (`10 MB` per file, `25 MB` total per deploy).
- **Automatic Form Inbox:** Every `<form>` inside uploaded HTML submits to `/api/f/:slug`, saves to D1, and appears in your Form Inbox with spreadsheet-safe CSV export.
- **Instant alerts:** Per-site Discord/Slack webhooks, Telegram bot notifications, and Resend/email alerts with retries.
- **Class Attendance sheets:** Dedicated `/attendance` builder for teachers and labs with customizable fields, open/close toggle, HMAC-signed device check-in locks (`HttpOnly` cookie + `localStorage` + bfcache guard), and 1-click CSV export.
- **Starter Templates & cURL/Agent API:** Ready-to-edit waitlist, quick contact, RSVP, booking, and feedback pages at `/templates`, plus terminal deploys via `POST /api/deploy`.
- **Passcode locks & Settings:** Protect pages with PBKDF2-hashed passcodes (`HttpOnly` scoped unlock cookies), customize defaults and theme in `/settings`, and inspect or wipe local data in `/privacy`.

## Free Limits

- **25 active sites** per browser token
- **150 files / 10 MB per file / 25 MB total** per deployment
- **1,000 form submissions / month** per browser token

## Run it locally

Requirements: Node.js 22+ and npm.

```bash
npm install
npm test      # runs the Node worker & static page audit suite
npm run dev   # syncs src/index.js -> public/_worker.js and starts wrangler pages dev
```

## Deploy to Cloudflare

1. Create a D1 database and authenticate Wrangler:

```bash
npx wrangler login
npx wrangler d1 create drophost-db
```

2. Put the `database_id` from `wrangler d1 create` into `wrangler.toml` and `wrangler.worker.toml`, then initialize the schema:

```bash
npm run db:init
```

3. Set optional runtime secrets (kept out of git):

```bash
npx wrangler pages secret put ADMIN_EMAIL --project-name drophost
npx wrangler pages secret put UNLOCK_SECRET --project-name drophost
npx wrangler pages secret put TELEGRAM_BOT_TOKEN --project-name drophost
npx wrangler pages secret put ADMIN_TELEGRAM_CHAT_ID --project-name drophost
npx wrangler pages secret put RESEND_API_KEY --project-name drophost
npx wrangler pages secret put TURNSTILE_SECRET_KEY --project-name drophost
```

Optional environment vars:
- `HOSTED_ORIGIN`: Isolates `/s/:slug` hosted content onto a separate origin.
- `CUSTOM_DOMAINS_ENABLED=true`: Enables custom subdomain routing (`PATCH /api/sites/:slug`).

4. Deploy live (automatically syncs `src/index.js` to `public/_worker.js`):

```bash
npm run deploy
```

Or deploy as a standalone Worker (`wrangler.worker.toml`):

```bash
npm run deploy:worker
```

## Architecture & Security

```
Browser (no account)
  |-- X-Owner-Token (SHA-256 hashed server-side -> owner_hash)
  |-- Client-side ZIP unpacking & dist/ folder detection
  v
Cloudflare Pages Function / Worker (src/index.js -> public/_worker.js)
  |-- /api/deploy       -> atomic staging via site_assets + size/file guards
  |-- /s/:slug/*        -> served with strict CSP, nosniff, <base href>, SVG/HTML hardening
  |-- /api/f/:slug      -> rate limits, _gotcha honeypot, optional Turnstile, retried webhooks
  |-- /api/unlock/:slug -> PBKDF2 verify + scoped HttpOnly dh_access_<slug> cookie
  v
Cloudflare D1 (schema.sql + migrations/)
  |-- sites, site_assets, submissions, monthly_usage, rate_limits, abuse_reports, contact_messages
```

- **Strict asset & HTML isolation:** Hosted `/s/:slug` pages receive a dedicated Content-Security-Policy, `X-Content-Type-Options: nosniff`, sanitized `<base href>` rewriting, and safe ZIP path normalization.
- **CSV & webhook safety:** CSV exports neutralize spreadsheet formula prefixes (`=`, `+`, `-`, `@`) and include UTF-8 BOM; alert payloads escape markdown/mention syntax.
- **Attendance device lock:** Attendance check-ins set an HMAC-SHA256 signed `HttpOnly` cookie (`dh_att_<slug>`) paired with `localStorage` and a `pageshow` guard so page reloads show the recorded receipt while multiple students on shared school Wi-Fi can still submit from separate devices.

## Key Endpoints

- `GET /`: Publish workspace (`public/index.html`)
- `GET /attendance`, `/templates`, `/about`, `/settings`, `/privacy`, `/terms`, `/contact`, `/report-abuse`, `/use-cases/*`: Static product and editorial pages
- `GET /api/health`: D1 health check
- `GET /api/session`: Free limits, monthly usage, and server config flags
- `POST /api/deploy`: Atomic single-HTML or multi-file deployment
- `GET /s/:slug` and `/s/:slug/*`: Hosted site & static asset serving
- `POST /api/unlock/:slug`: Passcode unlock endpoint
- `POST /api/f/:slug`: Form and attendance submission endpoint
- `GET /api/dashboard` & `GET /api/submissions/export`: Cursor-paginated dashboard data and CSV export
- `GET / PATCH / DELETE /api/sites/:slug` and `DELETE /api/submissions/:id`: Owner management endpoints
- `POST /api/report-abuse`, `POST /api/contact`: Abuse and support intake

## Known Limitations

- **Browser-scoped ownership:** Clearing browser storage without exporting your ownership key in `/settings` removes access to manage previously deployed sites from that browser.
- **Device lock scope:** Attendance duplicate-check protection is browser-cookie and `localStorage` scoped per device so shared classroom Wi-Fi IPs are not blocked; clearing site data resets that browser's lock.
- **Deployment quotas:** Free deployments are capped at `25` active sites, `150` files per site (`10 MB` max per file, `25 MB` total), and `1,000` monthly form submissions per owner token.

## Author & Links

- Built by **Faizan Parvez** ([X @faizanxbuilds](https://x.com/faizanxbuilds))
- Live app: [drophost.pages.dev](https://drophost.pages.dev)
- Support: [Buy me a coffee](https://buymeacoffee.com/faizanxbuilds)

## License

[MIT](LICENSE)
