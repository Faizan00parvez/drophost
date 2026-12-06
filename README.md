# DropHost

**Turn an HTML file, static build folder, or ZIP into a live website without creating an account.**

Unlike a file preview, the published URL works on another device. DropHost also handles form submissions, so a waitlist or feedback page doesn't need its own backend.

[Try DropHost](https://drophost.site/) · [Watch the walkthrough](https://drophost.site/demo) · [Try class attendance](https://drophost.site/attendance) · [Browse templates](https://drophost.site/templates)

[![DropHost walkthrough cover. Opens the product demo.](public/demo-poster.jpg)](https://drophost.site/demo)

## Try it in a minute

1. Drop an HTML file or a static build folder into [DropHost](https://drophost.site/).
2. Publish and open the share link on another device.
3. For a form demo, publish a [template](https://drophost.site/templates), submit a sample response, and open **Form Inbox** to see it.

DropHost serves static files. If your project uses a framework, upload the output of its static build, not the source folder or a server runtime.

## What it includes

- **Publish without signup.** Upload HTML, a folder, or a ZIP. ZIPs are unpacked in the browser before the files are uploaded.
- **Collect form replies.** DropHost-hosted forms can send entries to Form Inbox. Export replies as CSV or configure notifications.
- **Take class attendance.** Share one check-in link, close it when class ends, and export the results as CSV.
- **Manage what you publish.** Edit or remove sites from the dashboard, protect them with a passcode, and export an ownership key to use on another device.

Built with Cloudflare Pages, Workers, and D1. For implementation details, see [Architecture & security](#architecture--security) and [Key endpoints](#key-endpoints).

## Free Limits

- **25 active sites** per browser token
- **150 files / 10 MB per file / 25 MB total** per deployment
- **1,000 form submissions / month** per browser token

## Run it locally

Use Node.js 22 or later and npm. You don't need a Cloudflare login to run the local workflow.

```bash
git clone https://github.com/Faizan00parvez/drophost.git
cd drophost
npm ci
npm test
npx wrangler d1 execute drophost-db --local --file=./schema.sql
npm run dev -- --port 8788 --binding APP_URL=http://localhost:8788
```

Open [http://localhost:8788](http://localhost:8788). The test suite uses an in-memory database. The Wrangler command above initializes a separate local D1 database for the browser demo.

## Deploy to Cloudflare

1. Create a D1 database and authenticate Wrangler:

```bash
npx wrangler login
npx wrangler d1 create drophost-db
```

2. Put the `database_id` from `wrangler d1 create` into `wrangler.toml` and `wrangler.worker.toml`, then initialize the schema. This command writes to the **remote** D1 database in your Cloudflare account:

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
- **Attendance device lock:** Attendance check-ins use a signed browser cookie and local browser state to prevent duplicate submissions on that device.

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
- **Device lock scope:** Attendance duplicate-check protection is scoped to the browser. Separate devices on the same Wi-Fi can check in.
- **Deployment quotas:** See [Free limits](#free-limits).

## Author & Links

- Built by **Faizan Parvez** ([X @faizanxbuilds](https://x.com/faizanxbuilds))
- Live app: [drophost.site](https://drophost.site)
- Support: [Buy me a coffee](https://buymeacoffee.com/faizanxbuilds)

## License

[MIT](LICENSE)
