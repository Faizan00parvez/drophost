import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import worker from '../src/index.js';

const ROOT = path.resolve(import.meta.dirname, '..');

function createMockD1() {
  const db = new DatabaseSync(':memory:');
  const schema = fs.readFileSync(path.join(ROOT, 'schema.sql'), 'utf8');
  db.exec(schema);

  function wrapStmt(sql) {
    let params = [];
    const stmt = {
      bind(...args) {
        params = args.map(v => (v === undefined ? null : v));
        return stmt;
      },
      async first() {
        const s = db.prepare(sql);
        const row = s.get(...params);
        return row === undefined ? null : row;
      },
      async all() {
        const s = db.prepare(sql);
        return { results: s.all(...params) };
      },
      async run() {
        const s = db.prepare(sql);
        const info = s.run(...params);
        return { success: true, meta: info };
      },
    };
    return stmt;
  }

  return {
    db,
    prepare(sql) {
      return wrapStmt(sql);
    },
    async batch(stmts) {
      const out = [];
      for (const st of stmts) {
        out.push(await st.run());
      }
      return out;
    },
  };
}

function createMockAssets() {
  return {
    async fetch(req) {
      const u = new URL(req.url);
      let rel = u.pathname === '/' ? '/index.html' : u.pathname;
      const full = path.join(ROOT, 'public', rel.replace(/^\//, ''));
      if (!fs.existsSync(full) || fs.statSync(full).isDirectory()) {
        return new Response('Not found', { status: 404 });
      }
      const ext = path.extname(full);
      const ct =
        ext === '.css'
          ? 'text/css'
          : ext === '.xml'
          ? 'application/xml'
          : ext === '.svg'
          ? 'image/svg+xml'
          : ext === '.js'
          ? 'application/javascript; charset=utf-8'
          : 'text/html; charset=utf-8';
      return new Response(fs.readFileSync(full, 'utf8'), {
        status: 200,
        headers: { 'Content-Type': ct },
      });
    },
  };
}

function makeEnv(extra = {}) {
  return {
    DB: createMockD1(),
    ASSETS: createMockAssets(),
    APP_URL: 'https://drophost.pages.dev',
    ...extra,
  };
}

function makeCtx(promises = []) {
  return {
    waitUntil(p) {
      promises.push(Promise.resolve(p));
    },
  };
}

test('Static assets, inline scripts, accessibility, OG metadata & worker sync integrity checks', () => {
  const srcWorker = fs.readFileSync(path.join(ROOT, 'src', 'index.js'), 'utf8');
  const pagesWorker = fs.readFileSync(path.join(ROOT, 'public', '_worker.js'), 'utf8');
  assert.equal(srcWorker, pagesWorker, 'src/index.js and public/_worker.js must stay in sync');

  const indexHtml = fs.readFileSync(path.join(ROOT, 'public', 'index.html'), 'utf8');
  assert.equal(indexHtml.includes('PRO-DEMO-2026'), false, 'PRO-DEMO-2026 must not appear in public/index.html');
  assert.equal(indexHtml.includes('2 of 4 slots'), false, 'Unproven sponsor slot counts must be removed');
  assert.equal(indexHtml.includes('$49'), false, 'Sponsor banner pricing must be removed');
  assert.equal(indexHtml.includes('cdn.tailwindcss.com'), false, 'Runtime Tailwind CDN script should not block LCP');
  assert.equal(indexHtml.includes('authModal'), false, 'Sign-in modal must be removed for zero-account UX');
  assert.equal(indexHtml.includes('/api/auth/'), false, 'Auth endpoints must not be called by client UI');
  assert.equal(indexHtml.includes('No 7-day link expiration'), true, 'No 7-day link expiration copy must be present');
  assert.equal(indexHtml.includes('apiDeploySnippet'), true, 'AI/CLI cURL deploy snippet must be present');
  assert.equal(indexHtml.includes('pagePasswordInput'), true, 'Passcode lock field must be present');
  assert.equal(indexHtml.includes('alertWebhookInput'), true, 'Webhook alert field must be present');
  assert.equal(indexHtml.includes('/favicon.svg'), true, 'Custom favicon link must be present');
  assert.equal(indexHtml.includes('demoSandboxForm'), true, 'Interactive live sandbox must replace fake cursor demo');
  assert.equal(indexHtml.includes('Share on X'), false, 'Share on X buttons must not clutter the UI');
  assert.equal(indexHtml.includes('homeTemplatesGrid'), false, 'Duplicate homepage template grid should stay decluttered in favor of /templates');
  assert.equal(indexHtml.includes('Free · No account') && indexHtml.includes('Simple, free hosting with zero setup'), true, 'Clean zero-account positioning and FAQ view must be present');
  assert.equal(indexHtml.includes('folderInput') && indexHtml.includes('selectFolderBtn'), true, 'Folder and codebase upload controls must be present');
  assert.equal(indexHtml.includes('id="view-faq"'), true, 'FAQ view section ID must be view-faq');
  assert.equal(indexHtml.includes('id="deleteConfirmModal"'), true, 'Custom accessible delete confirm modal must exist');
  assert.equal(indexHtml.includes('id="inboxPaginationBar"'), true, 'Inbox pagination bar must exist');
  assert.equal(indexHtml.includes('id="cmdPaletteModal"'), true, 'Quick Actions Cmd+K command palette modal must exist');

  const attendanceHtml = fs.readFileSync(path.join(ROOT, 'public', 'attendance.html'), 'utf8');
  for (const id of ['setup', 'className', 'classDate', 'publish', 'preview', 'notice', 'sessions', 'empty', 'picker', 'sheet', 'manage', 'shareUrl', 'copy', 'toggle', 'reuse', 'count', 'refresh', 'csv', 'records', 'studentStyle']) {
    assert.equal(attendanceHtml.includes(`id="${id}"`), true, `public/attendance.html must preserve id="${id}"`);
  }

  const stylesCss = fs.readFileSync(path.join(ROOT, 'public', 'styles.css'), 'utf8');
  assert.equal(stylesCss.includes('html[data-theme="dark"]'), true, 'Dark mode CSS tokens must exist');
  assert.equal(stylesCss.includes('.prose a.btn-primary'), true, 'Prose CTA contrast override must exist');
  assert.equal(stylesCss.includes('.bmc-pill') && stylesCss.includes('.support-card'), true, 'Buy Me a Coffee component styles must exist');

  assert.equal(indexHtml.includes('PulseAI'), false, 'PulseAI placeholder slop must be removed');
  assert.equal(indexHtml.includes('/templates-data.js'), true, 'index.html must load shared templates-data.js');

  const tplDataSrc = fs.readFileSync(path.join(ROOT, 'public', 'templates-data.js'), 'utf8');
  const win = {};
  new Function('window', tplDataSrc)(win);
  assert.ok(Array.isArray(win.DROPHOST_TEMPLATE_CATALOG) && win.DROPHOST_TEMPLATE_CATALOG.length >= 6, 'At least 6 researched templates must exist');
  assert.ok(win.DROPHOST_TEMPLATES['quick-form'], 'quick-form daily template must exist');
  for (const t of win.DROPHOST_TEMPLATE_CATALOG) {
    assert.ok(t.html.includes('<form>') && t.html.includes('</form>'), `${t.id} must include a <form>`);
    assert.equal(t.html.includes('PulseAI'), false, `${t.id} must not include PulseAI slop`);
  }
  assert.equal(tplDataSrc.includes('Easy-to-print 1-page PDF'), false, 'Unimplemented PDF auto-delivery claim must be removed');

  const templatesHtml = fs.readFileSync(path.join(ROOT, 'public', 'templates.html'), 'utf8');
  assert.equal(templatesHtml.includes('Lead &amp; Surveys'), false, 'Jargony Lead & Surveys category must be removed');
  assert.equal(templatesHtml.includes('Freelance &amp; Hiring'), false, 'Jargony Freelance & Hiring category must be removed');
  assert.equal(templatesHtml.includes('Quick Forms'), true, 'Plain-English Quick Forms category must be present');
  assert.equal(templatesHtml.includes('<p><a class="btn btn-primary" href="/attendance">'), false, 'Stray unspaced CTA above .tpl-toolbar must not exist');
  assert.match(stylesCss, /@media\s*\(max-width:\s*639px\)[\s\S]*?\.header-actions\s*>\s*\.btn\s*\{\s*display:\s*none;/, 'Header secondary CTA buttons must hide below 640px so DropHost brand never clips');

  const htmlPagesToAudit = [
    'public/index.html',
    'public/about.html',
    'public/settings.html',
    'public/attendance.html',
    'public/templates.html',
    'public/contact.html',
    'public/privacy.html',
    'public/terms.html',
    'public/refund.html',
    'public/report-abuse.html',
    'public/use-cases/ai-landing-page-hosting.html',
    'public/use-cases/waitlist-form-hosting.html',
    'public/use-cases/freelance-portfolio-hosting.html',
    'public/use-cases/free-zip-site-hosting.html',
  ];

  for (const rel of htmlPagesToAudit) {
    const html = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(html.includes('id="mobileNav"'), true, `${rel} must include #mobileNav`);
    assert.equal(html.includes('id="mobileMenuBtn"'), true, `${rel} must include #mobileMenuBtn`);
    assert.equal(html.includes('property="og:title"'), true, `${rel} must include og:title`);
    assert.equal(html.includes('property="og:image"'), true, `${rel} must include og:image`);
    assert.equal(html.includes('name="twitter:card"'), true, `${rel} must include twitter:card`);
    assert.equal(html.includes('/favicon-192.png'), true, `${rel} must include PNG favicon`);
    assert.equal(html.includes('/site.webmanifest'), true, `${rel} must include webmanifest`);
    assert.equal(html.includes('Refund Policy'), false, `${rel} must not contain stale Refund Policy footer link`);
    assert.equal(html.includes('https://buymeacoffee.com/faizanxbuilds'), true, `${rel} must link to Buy Me a Coffee page`);
    assert.equal(/@gmail\.com/i.test(html), false, `${rel} must not expose personal email publicly`);
    assert.equal(html.includes('—') || html.includes('&mdash;'), false, `${rel} must not contain em dashes`);

    // Validate inline JS syntax AND JSON-LD structured data blocks
    const scriptMatches = html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi);
    let idx = 0;
    for (const m of scriptMatches) {
      const attrs = m[1] || '';
      if (/\bsrc=/i.test(attrs)) continue;
      idx += 1;
      if (/application\/ld\+json/i.test(attrs)) {
        assert.doesNotThrow(() => JSON.parse(m[2]), `${rel} JSON-LD #${idx} must be valid JSON`);
      } else {
        assert.doesNotThrow(() => new Function(m[2]), `${rel} inline <script> #${idx} must have valid JS syntax`);
      }
    }
  }

  assert.equal(indexHtml.includes('application/ld+json'), true, 'index.html must include Schema.org JSON-LD');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'og-image.png')), true, 'og-image.png must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'favicon-192.png')), true, 'favicon-192.png must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'apple-touch-icon.png')), true, 'apple-touch-icon.png must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'site.webmanifest')), true, 'site.webmanifest must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'llms.txt')), true, 'llms.txt must exist');
  assert.equal(fs.existsSync(path.join(ROOT, 'public', 'llms-full.txt')), true, 'llms-full.txt must exist');

  const robotsTxt = fs.readFileSync(path.join(ROOT, 'public', 'robots.txt'), 'utf8');
  assert.equal(robotsTxt.includes('Disallow: /s/') && robotsTxt.includes('Sitemap: https://drophost.site/sitemap.xml'), true, 'robots.txt must protect /s/ crawl budget and declare sitemap.xml');
  assert.equal(robotsTxt.includes('OAI-SearchBot') && robotsTxt.includes('ClaudeBot') && robotsTxt.includes('PerplexityBot'), true, 'robots.txt must welcome AI search crawlers');

  const refundHtml = fs.readFileSync(path.join(ROOT, 'public', 'refund.html'), 'utf8');
  assert.equal(/7-day no-questions-asked|Dodo Payments|Pro Monthly/i.test(refundHtml), false, 'refund.html must not contain stale paid/Dodo text');
  assert.equal(refundHtml.includes('100% free'), true, 'refund.html must clarify DropHost is 100% free');
  assert.equal(refundHtml.includes('noindex, follow'), true, 'refund.html should be noindex');

  const contactHtml = fs.readFileSync(path.join(ROOT, 'public', 'contact.html'), 'utf8');
  assert.equal(/Pro license key|Billing or refund|Faizan Parvez/i.test(contactHtml), false, 'contact.html must not have stale topics or personal author placeholder');

  const privacyHtml = fs.readFileSync(path.join(ROOT, 'public', 'privacy.html'), 'utf8');
  assert.equal(/Dodo Payments|Pro license/i.test(privacyHtml), false, 'privacy.html must not mention Dodo Payments or Pro licenses');

  const sitemapXml = fs.readFileSync(path.join(ROOT, 'public', 'sitemap.xml'), 'utf8');
  assert.equal(sitemapXml.includes('/refund'), false, 'sitemap.xml should not list retired /refund page');
  assert.equal(sitemapXml.includes('https://drophost.site/templates'), true, 'sitemap.xml must include /templates');
  assert.equal(sitemapXml.includes('https://drophost.site/use-cases/free-zip-site-hosting'), true, 'sitemap.xml must include /use-cases/free-zip-site-hosting');

  for (const rel of ['public/index.html', 'public/terms.html', 'public/refund.html', 'README.md']) {
    const doc = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/700\s*KB|3\s*MB|60\s*files/i.test(doc), false, `${rel} must not contain stale 700 KB / 3 MB / 60 files limit copy`);
  }
  assert.equal(indexHtml.includes('10 MB') && indexHtml.includes('25 MB') && indexHtml.includes('150 files'), true, 'index.html must advertise updated 150 files / 10 MB / 25 MB limits');

  const noEmDashFiles = [
    ...htmlPagesToAudit,
    'public/templates-data.js',
    'public/theme.js',
    'public/styles.css',
    'public/llms.txt',
    'public/llms-full.txt',
    'public/robots.txt',
    'src/index.js',
    'README.md',
  ];
  for (const rel of noEmDashFiles) {
    const content = fs.readFileSync(path.join(ROOT, rel), 'utf8');
    assert.equal(/[\u2014]|&mdash;/i.test(content), false, `${rel} must not contain em dashes`);
  }
});

test('Public launch pages and ownerless reads bypass database initialization', async () => {
  const databaseCalls = [];
  const env = makeEnv({
    DB: {
      prepare(sql) {
        databaseCalls.push(sql);
        throw new Error('D1 is unavailable');
      },
    },
  });
  for (const route of ['/', '/templates', '/attendance', '/demo', '/api/session', '/api/dashboard']) {
    const response = await worker.fetch(new Request('https://drophost.pages.dev' + route), env, makeCtx());
    assert.equal(response.status, 200, route);
  }
  assert.deepEqual(databaseCalls, []);
});

test('Concurrent requests respect the rate limit and an expired window resets it', async () => {
  const env = makeEnv();
  const submit = () => worker.fetch(new Request('https://drophost.pages.dev/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '192.0.2.1' },
    body: '{}',
  }), env, makeCtx());

  const responses = await Promise.all(Array.from({ length: 8 }, submit));
  assert.equal(responses.filter(response => response.status === 400).length, 5);
  assert.equal(responses.filter(response => response.status === 429).length, 3);
  env.DB.db.prepare('UPDATE rate_limits SET window_start = 0').run();
  assert.equal((await submit()).status, 400);
  assert.equal(Number(env.DB.db.prepare('SELECT count FROM rate_limits').get().count), 1);
});

test('Health check and clean static HTML routes', async () => {
  const env = makeEnv();
  const res = await worker.fetch(new Request('https://drophost.pages.dev/api/health'), env, makeCtx());
  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.ok, true);
  assert.equal(data.db, 'ok');

  const favRes = await worker.fetch(new Request('https://drophost.pages.dev/favicon.svg'), env, makeCtx());
  assert.equal(favRes.status, 200);
  assert.equal(favRes.headers.get('Content-Type'), 'image/svg+xml');

  const themeRes = await worker.fetch(new Request('https://drophost.pages.dev/theme.js'), env, makeCtx());
  assert.equal(themeRes.status, 200);

  const tplRes = await worker.fetch(new Request('https://drophost.pages.dev/templates-data.js'), env, makeCtx());
  assert.equal(tplRes.status, 200);

  // GEO / AI-readable endpoints
  for (const llmsPath of ['/llms.txt', '/llms-full.txt']) {
    const llmsRes = await worker.fetch(new Request(`https://drophost.pages.dev${llmsPath}`), env, makeCtx());
    assert.equal(llmsRes.status, 200, `${llmsPath} should return 200`);
    assert.equal(llmsRes.headers.get('Content-Type'), 'text/plain; charset=utf-8', `${llmsPath} must return plain text UTF-8`);
    const body = await llmsRes.text();
    assert.ok(body.includes('DropHost') && body.includes('https://drophost.site'), `${llmsPath} must document DropHost`);
  }

  // Canonical 301 deduplication from .html extension and trailing slashes to clean route
  const canonIdxRes = await worker.fetch(new Request('https://drophost.pages.dev/index.html'), env, makeCtx());
  assert.equal(canonIdxRes.status, 301);
  assert.equal(canonIdxRes.headers.get('Location'), 'https://drophost.pages.dev/');

  const canonTplRes = await worker.fetch(new Request('https://drophost.pages.dev/templates.html?foo=1'), env, makeCtx());
  assert.equal(canonTplRes.status, 301);
  assert.equal(canonTplRes.headers.get('Location'), 'https://drophost.pages.dev/templates?foo=1');

  const trailingSlashRes = await worker.fetch(new Request('https://drophost.pages.dev/about/?utm=1'), env, makeCtx());
  assert.equal(trailingSlashRes.status, 301);
  assert.equal(trailingSlashRes.headers.get('Location'), 'https://drophost.pages.dev/about?utm=1');

  const gscRes = await worker.fetch(new Request('https://drophost.pages.dev/google7d349bacecc7c138.html'), env, makeCtx());
  assert.equal(gscRes.status, 200);
  assert.equal(await gscRes.text(), 'google-site-verification: google7d349bacecc7c138.html');
  assert.equal(
    fs.readFileSync(path.join(ROOT, 'public', 'google7d349bacecc7c138.html'), 'utf8'),
    'google-site-verification: google7d349bacecc7c138.html'
  );

  for (const route of [
    '/about',
    '/privacy',
    '/settings',
    '/terms',
    '/refund',
    '/contact',
    '/report-abuse',
    '/templates',
    '/use-cases/ai-landing-page-hosting',
    '/use-cases/waitlist-form-hosting',
    '/use-cases/freelance-portfolio-hosting',
    '/use-cases/free-zip-site-hosting',
  ]) {
    const pageRes = await worker.fetch(new Request(`https://drophost.pages.dev${route}`), env, makeCtx());
    assert.equal(pageRes.status, 200, `${route} should return 200`);
    assert.equal(pageRes.headers.get('X-Frame-Options'), 'DENY');
    if (route === '/settings' || route === '/refund') {
      assert.equal(pageRes.headers.get('X-Robots-Tag'), 'noindex, follow', `${route} must emit X-Robots-Tag noindex`);
    }
    const html = await pageRes.text();
    assert.equal(html.includes('/favicon.svg'), true, `${route} should link /favicon.svg`);
    assert.equal(html.includes('data-theme-toggle'), true, `${route} should include dark mode toggle`);
    assert.equal(html.includes('/theme.js'), true, `${route} should load /theme.js`);
  }

  // Missing routes return real HTTP 404 status with custom 404.html and noindex
  const notFoundRes = await worker.fetch(new Request('https://drophost.pages.dev/nonexistent-seo-check'), env, makeCtx());
  assert.equal(notFoundRes.status, 404);
  assert.equal(notFoundRes.headers.get('X-Robots-Tag'), 'noindex, follow');
  const notFoundBody = await notFoundRes.text();
  assert.ok(notFoundBody.includes('404') || notFoundBody.toLowerCase().includes('not found'), 'Real 404 response should render 404.html');
});

test('Canonical domain: drophost.pages.dev requests 308 to drophost.site', async () => {
  const env = makeEnv({ APP_URL: 'https://drophost.site' });
  const apiRes = await worker.fetch(new Request('https://drophost.pages.dev/api/health'), env, makeCtx());
  assert.equal(apiRes.status, 308);
  assert.equal(apiRes.headers.get('Location'), 'https://drophost.site/api/health');
  const pageRes = await worker.fetch(new Request('https://drophost.pages.dev/s/quick-form?x=1'), env, makeCtx());
  assert.equal(pageRes.status, 308);
  assert.equal(pageRes.headers.get('Location'), 'https://drophost.site/s/quick-form?x=1');
  const wwwRes = await worker.fetch(new Request('https://www.drophost.site/'), env, makeCtx());
  assert.equal(wwwRes.status, 308);
  assert.equal(wwwRes.headers.get('Location'), 'https://drophost.site/');
  const siteRes = await worker.fetch(new Request('https://drophost.site/api/health'), env, makeCtx());
  assert.equal(siteRes.status, 200);
});

test('Retired billing & license endpoints return 410 Gone', async () => {
  const env = makeEnv();
  const licRes = await worker.fetch(new Request('https://drophost.pages.dev/api/license/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ licenseKey: 'ANY-KEY' }),
  }), env, makeCtx());
  assert.equal(licRes.status, 410);

  const hookRes = await worker.fetch(new Request('https://drophost.pages.dev/api/webhooks/dodo', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type: 'payment.succeeded' }),
  }), env, makeCtx());
  assert.equal(hookRes.status, 410);
});

test('Deploy, 25-site free limit, free passcode/webhook, viral badge, moderation lock, form capture & honeypot', async () => {
  const env = makeEnv();
  const pending = [];
  const ctx = makeCtx(pending);
  const ownerToken = 'owner-token-123';

  for (let i = 1; i <= 25; i++) {
    const dep = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        slug: `page-${i}`,
        title: `Page ${i}`,
        html: '<html><body><form><input name="email" /></form></body></html>',
        pagePassword: i === 2 ? 'free-pass' : '',
        webhookUrl: i === 2 ? 'https://discord.com/api/webhooks/999/xyz' : '',
      }),
    }), env, ctx);
    assert.equal(dep.status, 200);
    const depJson = await dep.json();
    assert.equal(depJson.expiresAt, null, 'Free sites should stay live with no forced 7-day expiration');
    if (i === 2) {
      assert.equal(depJson.hasPassword, true, 'Free deploy must support passcode locks');
    }
  }

  // 26th site blocked at 25-site free limit
  const blocked = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({ slug: 'page-26', title: 'Page 26', html: '<p>hi</p>' }),
  }), env, ctx);
  assert.equal(blocked.status, 402);

  // Serve hosted page
  const hosted = await worker.fetch(new Request('https://drophost.pages.dev/s/page-1'), env, ctx);
  assert.equal(hosted.status, 200);
  const html = await hosted.text();
  assert.ok(html.includes('var slug = "page-1";') && html.includes("origin + '/api/f/' + slug"), 'Form runtime script injected');
  assert.ok(html.includes('Hosted free on DropHost') && html.includes('/?ref=hosted-badge'), 'Viral attribution badge included on free hosted page');
  assert.ok(html.includes('/report-abuse?slug=page-1'), 'Abuse reporting link included in badge');
  assert.ok(hosted.headers.get('Content-Security-Policy').includes("frame-ancestors 'none'"));

  // Form submission + honeypot
  const honeypotRes = await worker.fetch(new Request('https://drophost.pages.dev/api/f/page-1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bot@spam.test', _gotcha: 'filled' }),
  }), env, ctx);
  assert.equal(honeypotRes.status, 200);

  const realSubRes = await worker.fetch(new Request('https://drophost.pages.dev/api/f/page-1', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Alice', email: 'alice@example.com' }),
  }), env, ctx);
  assert.equal(realSubRes.status, 200);

  await Promise.all(pending);

  const dashRes = await worker.fetch(new Request('https://drophost.pages.dev/api/dashboard', {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  const dash = await dashRes.json();
  assert.equal(dash.sites.length, 25);
  assert.equal(dash.submissions.length, 1, 'Honeypot submission should not be stored');
  assert.equal(JSON.parse(dash.submissions[0].payload_json).email, 'alice@example.com');

  // Moderation lock prevents serving, redeploy, and settings edits
  env.DB.db.prepare("UPDATE sites SET status = 'disabled' WHERE slug = 'page-1'").run();
  const disabledServe = await worker.fetch(new Request('https://drophost.pages.dev/s/page-1'), env, ctx);
  assert.equal(disabledServe.status, 410);

  const disabledRedeploy = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({ slug: 'page-1', title: 'Page 1 Retry', html: '<p>override</p>' }),
  }), env, ctx);
  assert.equal(disabledRedeploy.status, 403);

  const disabledPatch = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/page-1', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({ clearPassword: true }),
  }), env, ctx);
  assert.equal(disabledPatch.status, 403);

  // Expiry cleanup cron still handles explicitly expired rows
  env.DB.db.prepare("UPDATE sites SET expires_at = datetime('now', '-1 day') WHERE slug = 'page-3'").run();
  await worker.scheduled({}, env, ctx);
  const row = env.DB.db.prepare("SELECT status FROM sites WHERE slug = 'page-3'").get();
  assert.equal(row.status, 'expired');
});

test('PBKDF2 passcode lock gates HTML, assets, and form POST /api/f/:slug + SSRF webhook validation', async () => {
  const env = makeEnv({ CUSTOM_DOMAINS_ENABLED: 'true' });
  const ctx = makeCtx();
  const ownerToken = 'owner-sec-token';

  const dep = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'locked-site',
      title: 'Locked Site',
      html: '<form><input name="email"></form><p>Secret Draft</p>',
      pagePassword: 'secret123',
    }),
  }), env, ctx);
  assert.equal(dep.status, 200);

  // Verify PBKDF2 hash format is stored (not legacy sha256)
  const storedSite = env.DB.db.prepare("SELECT passcode_hash FROM sites WHERE slug = 'locked-site'").get();
  assert.ok(storedSite.passcode_hash.startsWith('pbkdf2$') && storedSite.passcode_hash.split('$').length === 3, 'Passcode must be hashed with salted PBKDF2-SHA256');

  // Locked page returns gate instead of HTML
  const lockedRes = await worker.fetch(new Request('https://drophost.pages.dev/s/locked-site'), env, ctx);
  assert.equal(lockedRes.status, 200);
  assert.equal(lockedRes.headers.get('Cache-Control'), 'private, no-store');
  const gateHtml = await lockedRes.text();
  assert.ok(gateHtml.includes('Protected Page') && !gateHtml.includes('Secret Draft'));

  // Form submission blocked when locked without unlock cookie
  const lockedForm = await worker.fetch(new Request('https://drophost.pages.dev/api/f/locked-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email: 'bypass@example.com' }),
  }), env, ctx);
  assert.equal(lockedForm.status, 403, 'Locked site form submission must require valid unlock cookie');

  // Wrong passcode rejected
  const wrongUnlock = await worker.fetch(new Request('https://drophost.pages.dev/api/unlock/locked-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ password: 'wrong' }),
  }), env, ctx);
  assert.equal(wrongUnlock.status, 403);

  // Correct passcode returns scoped unlock cookies
  const rightUnlock = await worker.fetch(new Request('https://drophost.pages.dev/api/unlock/locked-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ password: 'secret123' }),
  }), env, ctx);
  assert.equal(rightUnlock.status, 200);
  const setCookie = rightUnlock.headers.get('Set-Cookie');
  assert.ok(setCookie && setCookie.includes('dh_access_locked-site='));
  const cookiePair = setCookie.split(';')[0];

  // Valid cookie unlocks both hosted HTML and form POST
  const unlockedRes = await worker.fetch(new Request('https://drophost.pages.dev/s/locked-site', {
    headers: { Cookie: cookiePair },
  }), env, ctx);
  assert.equal(unlockedRes.status, 200);
  assert.ok((await unlockedRes.text()).includes('Secret Draft'));

  const unlockedForm = await worker.fetch(new Request('https://drophost.pages.dev/api/f/locked-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Cookie: cookiePair },
    body: JSON.stringify({ email: 'legit@example.com' }),
  }), env, ctx);
  assert.equal(unlockedForm.status, 200);

  // SSRF strict webhook allowlist rejects private IP, embedded creds, and non-Discord/Slack domains
  for (const badWebhook of [
    'https://127.0.0.1/hook',
    'https://hooks.zapier.com/hooks/catch/1/2',
    'https://user:pass@discord.com/api/webhooks/123/abc',
    'http://discord.com/api/webhooks/123/abc',
  ]) {
    const badRes = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/locked-site', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({ webhookUrl: badWebhook }),
    }), env, ctx);
    assert.equal(badRes.status, 400, `Webhook ${badWebhook} must be rejected`);
  }

  // Slack webhook accepted and owner can update custom subdomain when enabled
  const goodPatch = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/locked-site', {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      clearPassword: true,
      webhookUrl: 'https://hooks.slack.com/services/T000/B000/XXXX',
      customDomain: 'pages.example.com',
    }),
  }), env, ctx);
  assert.equal(goodPatch.status, 200);
  assert.equal((await goodPatch.json()).hasPassword, false);

  const customRes = await worker.fetch(new Request('https://pages.example.com/'), env, ctx);
  assert.equal(customRes.status, 200);
  assert.ok((await customRes.text()).includes('Secret Draft'));

  // Another browser cannot delete owner's site
  const otherDel = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/locked-site', {
    method: 'DELETE',
    headers: { 'X-Owner-Token': 'stranger-token' },
  }), env, ctx);
  assert.equal(otherDel.status, 404);
});

test('Multi-file static codebase deploy, atomic asset versioning, nested base href, binary files, and cleanup', async () => {
  const env = makeEnv({ CUSTOM_DOMAINS_ENABLED: 'true' });
  const ctx = makeCtx();
  const ownerToken = 'bundle-owner-token';

  // Reject unbuilt package.json project without index.html
  const pkgOnly = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'unbuilt-vite',
      title: 'Unbuilt Vite',
      files: [
        { path: 'package.json', content: '{"name":"vite-app"}', contentType: 'application/json', isBase64: false },
        { path: 'src/App.jsx', content: 'export default function App(){}', contentType: 'text/plain', isBase64: false },
      ],
    }),
  }), env, ctx);
  assert.equal(pkgOnly.status, 400);
  assert.ok((await pkgOnly.json()).error.includes('npm run build'));

  const pngBytes = new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13]);
  const pngB64 = Buffer.from(pngBytes).toString('base64');

  const bundleDep = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'multi-app',
      title: 'Multi App',
      customDomain: 'app.example.com',
      files: [
        {
          path: 'index.html',
          content: '<html><head><link rel="stylesheet" href="/styles.css"><script src="/assets/app.js"></script></head><body><h1>Home</h1><a href="/about">About</a><img src="assets/logo.png"></body></html>',
          contentType: 'text/html',
          isBase64: false,
        },
        {
          path: 'about.html',
          content: '<html><body><h1>About</h1><form><input name="email"></form></body></html>',
          contentType: 'text/html',
          isBase64: false,
        },
        {
          path: 'docs/guide.html',
          content: '<html><head><link rel="stylesheet" href="guide.css"></head><body><h1>Nested Guide</h1></body></html>',
          contentType: 'text/html',
          isBase64: false,
        },
        {
          path: 'styles.css',
          content: 'body { color: #111; }',
          contentType: 'text/css',
          isBase64: false,
        },
        {
          path: 'assets/app.js',
          content: 'console.log("loaded");',
          contentType: 'application/javascript',
          isBase64: false,
        },
        {
          path: 'assets/logo.png',
          content: pngB64,
          contentType: 'image/png',
          isBase64: true,
        },
        {
          path: '.env',
          content: 'SECRET=123',
          contentType: 'text/plain',
          isBase64: false,
        },
      ],
    }),
  }), env, ctx);
  assert.equal(bundleDep.status, 200);
  const depJson = await bundleDep.json();
  assert.equal(depJson.fileCount, 6, '.env must be filtered out while keeping docs/guide.html');

  // Traversal path in deploy bundle returns 400 and preserves previous live version in site_assets
  const failedUpdate = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'multi-app',
      title: 'Broken Update',
      files: [
        { path: '../secret.txt', content: 'oops', contentType: 'text/plain', isBase64: false },
      ],
    }),
  }), env, ctx);
  assert.equal(failedUpdate.status, 400);

  // Serve root /s/multi-app and nested /s/multi-app/docs/guide.html with depth-accurate <base href>
  const indexRes = await worker.fetch(new Request('https://drophost.pages.dev/s/multi-app'), env, ctx);
  assert.equal(indexRes.status, 200);
  const indexBody = await indexRes.text();
  assert.ok(indexBody.includes('<base href="/s/multi-app/" />'));
  assert.ok(indexBody.includes('href="/s/multi-app/styles.css"'));
  assert.ok(indexBody.includes('src="/s/multi-app/assets/app.js"'));

  const nestedRes = await worker.fetch(new Request('https://drophost.pages.dev/s/multi-app/docs/guide'), env, ctx);
  assert.equal(nestedRes.status, 200);
  const nestedBody = await nestedRes.text();
  assert.ok(nestedBody.includes('<base href="/s/multi-app/docs/" />'), 'Nested subpage must compute directory base href');

  // Serve clean URL & binary PNG
  const aboutRes = await worker.fetch(new Request('https://drophost.pages.dev/s/multi-app/about'), env, ctx);
  assert.equal(aboutRes.status, 200);
  assert.ok((await aboutRes.text()).includes('<h1>About</h1>'));

  const pngRes = await worker.fetch(new Request('https://drophost.pages.dev/s/multi-app/assets/logo.png'), env, ctx);
  assert.equal(pngRes.status, 200);
  assert.deepEqual(new Uint8Array(await pngRes.arrayBuffer()), pngBytes);

  // Custom subdomain preserves root-relative paths
  const customIndex = await worker.fetch(new Request('https://app.example.com/'), env, ctx);
  assert.equal(customIndex.status, 200);
  const customIndexBody = await customIndex.text();
  assert.ok(customIndexBody.includes('href="/styles.css"') && !customIndexBody.includes('<base href="/s/multi-app/"'));

  // Deleting site removes all site_assets rows cleanly
  const delRes = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/multi-app', {
    method: 'DELETE',
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  assert.equal(delRes.status, 200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) as c FROM site_assets WHERE slug = 'multi-app'").get().c, 0);
});

test('Monthly quota persistence in monthly_usage, cursor-paginated dashboard (>200 rows), and full CSV export', async () => {
  const env = makeEnv();
  const ctx = makeCtx();
  const ownerToken = 'quota-owner';

  await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({ slug: 'quota-site', title: 'Quota Site', html: '<form><input name="email"/></form>' }),
  }), env, ctx);

  // Seed monthly_usage at 999 and insert 215 visible submissions to verify pagination & full export
  const ownerRow = env.DB.db.prepare("SELECT owner_hash FROM sites WHERE slug = 'quota-site'").get();
  const monthKey = new Date().toISOString().slice(0, 7);
  env.DB.db.prepare('INSERT INTO monthly_usage (owner_hash, month_key, submissions_count) VALUES (?, ?, 999)')
    .run(ownerRow.owner_hash, monthKey);

  const insert = env.DB.db.prepare("INSERT INTO submissions (slug, payload_json, ip_hash) VALUES ('quota-site', ?, 'h')");
  for (let i = 1; i <= 215; i++) {
    insert.run(JSON.stringify({ email: `lead${i}@example.com` }));
  }

  // 1000th monthly submission succeeds
  const sub1000 = await worker.fetch(new Request('https://drophost.pages.dev/api/f/quota-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.5' },
    body: JSON.stringify({ email: 'thousand@example.com' }),
  }), env, ctx);
  assert.equal(sub1000.status, 200);

  // 1001st submission hits monthly quota limit
  const sub1001 = await worker.fetch(new Request('https://drophost.pages.dev/api/f/quota-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.6' },
    body: JSON.stringify({ email: 'thousandone@example.com' }),
  }), env, ctx);
  assert.equal(sub1001.status, 429);

  // Deleting a submission does NOT reset monthly_usage
  const lastRow = env.DB.db.prepare("SELECT id FROM submissions WHERE slug = 'quota-site' ORDER BY id DESC LIMIT 1").get();
  const delSub = await worker.fetch(new Request(`https://drophost.pages.dev/api/submissions/${lastRow.id}`, {
    method: 'DELETE',
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  assert.equal(delSub.status, 200);

  const subAfterDel = await worker.fetch(new Request('https://drophost.pages.dev/api/f/quota-site', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'CF-Connecting-IP': '10.0.0.7' },
    body: JSON.stringify({ email: 'stillblocked@example.com' }),
  }), env, ctx);
  assert.equal(subAfterDel.status, 429, 'Deleting submissions must not bypass monthly_usage quota');

  // Cursor-paginated GET /api/dashboard (default limit 100, remaining 215 rows)
  const page1Res = await worker.fetch(new Request('https://drophost.pages.dev/api/dashboard', {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  const page1 = await page1Res.json();
  assert.equal(page1.submissions.length, 100);
  assert.equal(page1.hasMore, true);
  assert.equal(page1.totalSubmissions, 215);
  assert.equal(page1.sites[0].submissions_count, 215);

  const page2Res = await worker.fetch(new Request(`https://drophost.pages.dev/api/dashboard?beforeId=${page1.nextBeforeId}`, {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  const page2 = await page2Res.json();
  assert.equal(page2.submissions.length, 100);
  assert.equal(page2.hasMore, true);

  const page3Res = await worker.fetch(new Request(`https://drophost.pages.dev/api/dashboard?beforeId=${page2.nextBeforeId}`, {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  const page3 = await page3Res.json();
  assert.equal(page3.submissions.length, 15);
  assert.equal(page3.hasMore, false);

  // Full export returns all 215 rows without pagination cap
  const exportRes = await worker.fetch(new Request('https://drophost.pages.dev/api/submissions/export', {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  const exportJson = await exportRes.json();
  assert.equal(exportJson.submissions.length, 215);
});

test('HOSTED_ORIGIN cross-origin isolation redirects /s/*, blocks management APIs on hosted host, and sets SameSite=None CORS', async () => {
  const env = makeEnv({ HOSTED_ORIGIN: 'https://drophost-sites.workers.dev' });
  const ctx = makeCtx();
  const ownerToken = 'iso-owner';

  const depRes = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'iso-page',
      title: 'Isolated Page',
      html: '<form><input name="email"></form><p>Isolated</p>',
      pagePassword: 'pass999',
    }),
  }), env, ctx);
  assert.equal(depRes.status, 200);
  assert.equal((await depRes.json()).liveUrl, 'https://drophost-sites.workers.dev/s/iso-page');

  // App origin redirects /s/:slug to HOSTED_ORIGIN
  const redirectRes = await worker.fetch(new Request('https://drophost.pages.dev/s/iso-page'), env, ctx);
  assert.equal(redirectRes.status, 302);
  assert.equal(redirectRes.headers.get('Location'), 'https://drophost-sites.workers.dev/s/iso-page');

  // Hosted origin blocks management API
  const blockedApi = await worker.fetch(new Request('https://drophost-sites.workers.dev/api/dashboard', {
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  assert.equal(blockedApi.status, 403);

  // Unlock on hosted origin sets SameSite=None; Secure cookies
  const unlockRes = await worker.fetch(new Request('https://drophost-sites.workers.dev/api/unlock/iso-page', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ password: 'pass999' }),
  }), env, ctx);
  assert.equal(unlockRes.status, 200);
  const cookieHeader = unlockRes.headers.get('Set-Cookie');
  assert.ok(cookieHeader.includes('SameSite=None; Secure'));

  // Form CORS allows HOSTED_ORIGIN with credentials
  const corsRes = await worker.fetch(new Request('https://drophost.pages.dev/api/f/iso-page', {
    method: 'OPTIONS',
    headers: { Origin: 'https://drophost-sites.workers.dev' },
  }), env, ctx);
  assert.equal(corsRes.status, 204);
  assert.equal(corsRes.headers.get('Access-Control-Allow-Origin'), 'https://drophost-sites.workers.dev');
  assert.equal(corsRes.headers.get('Access-Control-Allow-Credentials'), 'true');
});

test('Abuse report and contact message persistence and admin email dispatch', async () => {
  const env = makeEnv({
    ADMIN_EMAIL: 'admin@example.com',
    EMAIL_WEBHOOK_URL: 'https://mail-relay.example.com/send',
  });
  const bgPromises = [];
  const ctx = makeCtx(bgPromises);
  const sent = [];
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    sent.push({ url: String(url), body: JSON.parse(init.body) });
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  };

  try {
    const abuseRes = await worker.fetch(new Request('https://drophost.pages.dev/api/report-abuse', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ slug: 'bad', url: 'https://drophost.pages.dev/s/bad', reason: 'Phishing', details: 'Fake login' }),
    }), env, ctx);
    assert.equal(abuseRes.status, 200);

    const contactRes = await worker.fetch(new Request('https://drophost.pages.dev/api/contact', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'Test', email: 'test@example.com', subject: 'Sponsorship', message: 'Hello sponsor' }),
    }), env, ctx);
    assert.equal(contactRes.status, 200);

    await Promise.all(bgPromises);

    assert.equal(env.DB.db.prepare('SELECT COUNT(*) as c FROM abuse_reports').get().c, 1);
    assert.equal(env.DB.db.prepare('SELECT COUNT(*) as c FROM contact_messages').get().c, 1);
    assert.equal(sent.length, 2);
    assert.equal(sent[0].body.to, 'admin@example.com');
    assert.match(sent[0].body.subject, /Abuse/);
    assert.equal(sent[1].body.to, 'admin@example.com');
    assert.equal(sent[1].body.replyTo, 'test@example.com');
    assert.match(sent[1].body.subject, /Sponsorship/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Legacy D1 database auto-migrates cleanly in ensureSchema on fresh isolate', () => {
  const script = `
    import assert from 'node:assert/strict';
    import { DatabaseSync } from 'node:sqlite';
    import worker from './src/index.js';

    const db = new DatabaseSync(':memory:');
    db.exec(\`
      CREATE TABLE sites (
        slug TEXT PRIMARY KEY,
        title TEXT NOT NULL,
        html TEXT NOT NULL,
        owner_hash TEXT NOT NULL,
        auto_wire INTEGER NOT NULL DEFAULT 1,
        hide_badge INTEGER NOT NULL DEFAULT 0,
        alert_telegram_chat_id TEXT,
        created_at TEXT NOT NULL DEFAULT (datetime('now')),
        updated_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE submissions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        slug TEXT NOT NULL,
        payload_json TEXT NOT NULL,
        ip_hash TEXT NOT NULL,
        created_at TEXT NOT NULL DEFAULT (datetime('now'))
      );
      CREATE TABLE rate_limits (
        bucket TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        window_start INTEGER NOT NULL
      );
    \`);

    function wrapStmt(sql) {
      let params = [];
      const stmt = {
        bind(...args) { params = args.map(v => v === undefined ? null : v); return stmt; },
        async first() { const row = db.prepare(sql).get(...params); return row === undefined ? null : row; },
        async all() { return { results: db.prepare(sql).all(...params) }; },
        async run() { return { success: true, meta: db.prepare(sql).run(...params) }; },
      };
      return stmt;
    }

    const env = {
      DB: {
        prepare: wrapStmt,
        async batch(stmts) { const out = []; for (const s of stmts) out.push(await s.run()); return out; },
      },
      ASSETS: { async fetch() { return new Response('ok'); } },
    };

    const res = await worker.fetch(new Request('https://drophost.pages.dev/api/health'), env, { waitUntil() {} });
    assert.equal(res.status, 200);

    const tables = new Set(db.prepare("SELECT name FROM sqlite_master WHERE type='table'").all().map(r => r.name));
    assert.ok(tables.has('site_assets'), 'site_assets table must be auto-created');
    assert.ok(tables.has('site_asset_chunks'), 'site_asset_chunks table must be auto-created');
    assert.ok(tables.has('staged_deploys'), 'staged_deploys table must be auto-created');
    assert.ok(tables.has('monthly_usage'), 'monthly_usage table must be auto-created');

    const assetCols = new Set(db.prepare('PRAGMA table_info(site_assets)').all().map(c => c.name));
    assert.ok(assetCols.has('chunk_count'), 'site_assets.chunk_count must be auto-added');

    const cols = new Set(db.prepare('PRAGMA table_info(sites)').all().map(c => c.name));
    assert.ok(cols.has('passcode_version'), 'passcode_version must be auto-added');
    assert.ok(cols.has('deploy_version'), 'deploy_version must be auto-added');
    assert.ok(cols.has('file_count'), 'file_count must be auto-added');
  `;
  execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: ROOT, stdio: 'pipe' });
});

test('Large >1 MB assets split across D1 chunks, staged chunked deploys, >10 MB limit enforcement, and cleanup', async () => {
  const env = makeEnv();
  const ctx = makeCtx();
  const ownerToken = 'large-owner-token';

  // /api/session exposes updated 10 MB / 25 MB / 150 file limits
  const sessRes = await worker.fetch(new Request('https://drophost.pages.dev/api/session'), env, ctx);
  assert.equal(sessRes.status, 200);
  const sessJson = await sessRes.json();
  assert.deepEqual(sessJson.limits, {
    maxSites: 25,
    maxSubmissionsPerMonth: 1000,
    maxFiles: 150,
    maxTotalBytes: 25_000_000,
    maxFileBytes: 10_000_000,
  });

  // 1. Single-shot deploy with >1 MB data.json and >1 MB binary asset (auto-chunked in D1 & streamed back)
  const bigJsonObj = { items: Array.from({ length: 30000 }, (_, i) => ({ id: i, label: 'dataset-entry-' + i.toString().padStart(6, '0') })) };
  const bigJsonStr = JSON.stringify(bigJsonObj);
  assert.ok(bigJsonStr.length > 1_000_000, 'Test data.json must exceed 1 MB');

  const bigBinBytes = new Uint8Array(1_100_000);
  for (let i = 0; i < bigBinBytes.length; i++) bigBinBytes[i] = (i * 31) & 0xff;
  const bigBinB64 = Buffer.from(bigBinBytes).toString('base64');

  const singleShotRes = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'big-data-site',
      title: 'Big Data Site',
      files: [
        { path: 'index.html', content: '<html><body><h1>Big Data</h1><script>fetch("/data.json")</script></body></html>', contentType: 'text/html', isBase64: false },
        { path: 'data.json', content: bigJsonStr, contentType: 'application/json', isBase64: false },
        { path: 'assets/blob.bin', content: bigBinB64, contentType: 'application/octet-stream', isBase64: true },
      ],
    }),
  }), env, ctx);
  assert.equal(singleShotRes.status, 200);

  const jsonAssetMeta = env.DB.db.prepare(
    "SELECT chunk_count, content FROM site_assets WHERE slug = 'big-data-site' AND path = 'data.json'"
  ).get();
  assert.ok(jsonAssetMeta.chunk_count >= 2, 'Large data.json must be split across site_asset_chunks');
  assert.equal(jsonAssetMeta.content, '', 'Chunked parent row content must stay empty');

  const binAssetMeta = env.DB.db.prepare(
    "SELECT chunk_count FROM site_assets WHERE slug = 'big-data-site' AND path = 'assets/blob.bin'"
  ).get();
  assert.ok(binAssetMeta.chunk_count >= 2, 'Large binary blob must be split across site_asset_chunks');

  // Streamed responses reconstruct exact bytes
  const servedJsonRes = await worker.fetch(new Request('https://drophost.pages.dev/s/big-data-site/data.json'), env, ctx);
  assert.equal(servedJsonRes.status, 200);
  assert.equal(await servedJsonRes.text(), bigJsonStr);

  const servedBinRes = await worker.fetch(new Request('https://drophost.pages.dev/s/big-data-site/assets/blob.bin'), env, ctx);
  assert.equal(servedBinRes.status, 200);
  assert.deepEqual(new Uint8Array(await servedBinRes.arrayBuffer()), bigBinBytes);

  // 2. Staged chunked deploy (stage -> batched small + multi-chunk large text/HTML/binary -> commit)
  const bigHtmlBody = '<p>' + 'A'.repeat(600_000) + '</p>';
  const bigHtml = `<!DOCTYPE html><html><body>${bigHtmlBody}<form><input name="email"></form></body></html>`;
  const bigHtmlBytes = Buffer.byteLength(bigHtml, 'utf8');

  const stageRes = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/stage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'staged-heavy-app',
      fileCount: 3,
      totalBytes: bigHtmlBytes + bigBinBytes.length + 24,
    }),
  }), env, ctx);
  assert.equal(stageRes.status, 200);
  const { deployVersion } = await stageRes.json();
  assert.ok(deployVersion);

  // Wrong owner token cannot upload chunks or commit someone else's staged deploy
  const strangerChunk = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/chunk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': 'stranger-token' },
    body: JSON.stringify({
      deployVersion,
      files: [{ path: 'styles.css', content: 'body{color:#000}', contentType: 'text/css', isBase64: false }],
    }),
  }), env, ctx);
  assert.equal(strangerChunk.status, 404);

  // Batch upload small CSS file
  const cssChunk = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/chunk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      deployVersion,
      files: [{ path: 'styles.css', content: 'body { color: #141413; }', contentType: 'text/css', isBase64: false }],
    }),
  }), env, ctx);
  assert.equal(cssChunk.status, 200);

  // Upload large HTML (>450K chars -> 2 chunks)
  const htmlMid = 450_000;
  for (const [idx, chunk] of [bigHtml.slice(0, htmlMid), bigHtml.slice(htmlMid)].entries()) {
    const r = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/chunk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        deployVersion,
        path: 'index.html',
        contentType: 'text/html; charset=utf-8',
        isBase64: false,
        sizeBytes: bigHtmlBytes,
        chunkIndex: idx,
        chunkCount: 2,
        content: chunk,
      }),
    }), env, ctx);
    assert.equal(r.status, 200);
  }

  // Upload large binary (split on base64 multiple-of-4 boundary = 900,000 chars)
  const b64Cut = 900_000;
  for (const [idx, chunk] of [bigBinB64.slice(0, b64Cut), bigBinB64.slice(b64Cut)].entries()) {
    const r = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/chunk', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
      body: JSON.stringify({
        deployVersion,
        path: 'media/archive.bin',
        contentType: 'application/octet-stream',
        isBase64: true,
        sizeBytes: bigBinBytes.length,
        chunkIndex: idx,
        chunkCount: 2,
        content: chunk,
      }),
    }), env, ctx);
    assert.equal(r.status, 200);
  }

  // Commit staged deploy
  const commitRes = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'staged-heavy-app',
      title: 'Staged Heavy App',
      deployVersion,
    }),
  }), env, ctx);
  assert.equal(commitRes.status, 200);
  const commitJson = await commitRes.json();
  assert.equal(commitJson.fileCount, 3);

  // sites.html should be kept empty for >450K entry HTML so sites row stays compact
  const siteRow = env.DB.db.prepare("SELECT html FROM sites WHERE slug = 'staged-heavy-app'").get();
  assert.equal(siteRow.html, '');

  // Hosted page & chunked binary asset serve properly
  const hostedLargeHtml = await worker.fetch(new Request('https://drophost.pages.dev/s/staged-heavy-app'), env, ctx);
  assert.equal(hostedLargeHtml.status, 200);
  const servedHtmlText = await hostedLargeHtml.text();
  assert.ok(servedHtmlText.includes('A'.repeat(1000)) && servedHtmlText.includes("origin + '/api/f/' + slug"));

  const stagedBinRes = await worker.fetch(new Request('https://drophost.pages.dev/s/staged-heavy-app/media/archive.bin'), env, ctx);
  assert.equal(stagedBinRes.status, 200);
  assert.deepEqual(new Uint8Array(await stagedBinRes.arrayBuffer()), bigBinBytes);

  // Reject >10 MB single file in staged chunk header and direct deploy
  const overLimitStage = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/chunk', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      deployVersion: (await (await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/stage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
        body: JSON.stringify({ slug: 'too-big-site', fileCount: 1, totalBytes: 10_500_000 }),
      }), env, ctx)).json()).deployVersion,
      path: 'huge.bin',
      contentType: 'application/octet-stream',
      isBase64: true,
      sizeBytes: 10_500_000,
      chunkIndex: 0,
      chunkCount: 16,
      content: 'AAAA',
    }),
  }), env, ctx);
  assert.equal(overLimitStage.status, 413);

  const overLimitDirect = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': ownerToken },
    body: JSON.stringify({
      slug: 'too-big-direct',
      title: 'Too Big',
      html: '<p>' + 'X'.repeat(10_050_000) + '</p>',
    }),
  }), env, ctx);
  assert.equal(overLimitDirect.status, 413);

  // Deleting site removes site_asset_chunks rows cleanly
  const delLarge = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/staged-heavy-app', {
    method: 'DELETE',
    headers: { 'X-Owner-Token': ownerToken },
  }), env, ctx);
  assert.equal(delLarge.status, 200);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) as c FROM site_asset_chunks WHERE slug = 'staged-heavy-app'").get().c, 0);

  // Cron cleans up stale (>1h) abandoned staged deploys and their orphan chunks
  env.DB.db.prepare(
    "INSERT INTO staged_deploys (deploy_version, slug, owner_hash, total_bytes, file_count, created_at) VALUES ('stale-ver-1', 'abandoned-site', 'h', 100, 1, datetime('now', '-2 hours'))"
  ).run();
  env.DB.db.prepare(
    "INSERT INTO site_assets (slug, version, path, content_type, is_base64, chunk_count, content, size_bytes) VALUES ('abandoned-site', 'stale-ver-1', 'index.html', 'text/html', 0, 1, '', 100)"
  ).run();
  env.DB.db.prepare(
    "INSERT INTO site_asset_chunks (slug, version, path, chunk_index, content) VALUES ('abandoned-site', 'stale-ver-1', 'index.html', 0, '<p>stale</p>')"
  ).run();
  await worker.scheduled({}, env, ctx);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) as c FROM staged_deploys WHERE deploy_version = 'stale-ver-1'").get().c, 0);
  assert.equal(env.DB.db.prepare("SELECT COUNT(*) as c FROM site_asset_chunks WHERE version = 'stale-ver-1'").get().c, 0);
});

test('Accountless attendance validates fields, protects records, closes and reuses a class', async () => {
  const env = makeEnv();
  const ctx = makeCtx();
  const owner = 'class-organizer';
  function call(path, method = 'GET', body, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers['X-Owner-Token'] = token;
    return worker.fetch(new Request(env.APP_URL + path, { method, headers, body: JSON.stringify(body) }), env, ctx);
  }
  const draft = { slug:'biology', title:'Biology', attendance:{className:'Biology',date:'2026-12-02',fields:['Roll number']}, html:'<form data-attendance="1"></form>' };
  assert.equal((await call('/attendance')).status, 200);
  assert.equal((await call('/api/deploy', 'POST', draft, owner)).status, 200);
  assert.equal((await call('/api/f/biology','POST',{Name:'Alex'})).status, 400);
  const student = {Name:'Alex','Roll number':'09'};
  assert.equal((await call('/api/f/biology','POST',student)).status, 200);
  const exported = token => call('/api/submissions/export?slug=biology','GET',undefined,token).then(r => r.json());
  assert.deepEqual((await exported('other-browser')).submissions, []);
  assert.equal((await call('/api/sites/biology','PATCH',{attendanceClosed:true},'other-browser')).status,404);
  assert.equal((await call('/api/sites/biology','PATCH',{attendanceClosed:true},owner)).status,200);
  assert.equal((await call('/api/f/biology','POST',student)).status,410);
  assert.equal((await call('/s/biology')).status,410);
  const records = (await exported(owner)).submissions;
  assert.equal(records.length,1);
  assert.deepEqual(JSON.parse(records[0].payload_json),student);
  assert.equal((await call('/api/deploy','POST',{...draft,slug:'biology-next'},owner)).status,200);
  const next = await (await call('/api/submissions/export?slug=biology-next','GET',undefined,owner)).json();
  assert.deepEqual(next.submissions,[]);
  assert.equal((await call('/api/sites/biology','PATCH',{attendanceClosed:false},owner)).status,200);
  assert.equal((await call('/api/f/biology','POST',student)).status,200);
});

test('Attendance device lock blocks refresh re-display and repeat submit while allowing shared Wi-Fi devices', async () => {
  const env = makeEnv();
  const ctx = makeCtx();
  const owner = 'teacher-owner-token';
  const slug = 'class-chem-101';

  const dep = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': owner },
    body: JSON.stringify({
      slug,
      title: 'Chem 101',
      attendance: { className: 'Chem 101', date: '2026-12-02', fields: ['Roll number'] },
      html: '<!DOCTYPE html><html><body><div class="checkin"><form data-attendance="1"><input name="Name" required /><input name="Roll number" required /></form></div></body></html>',
    }),
  }), env, ctx);
  assert.equal(dep.status, 200);

  // Initial load shows the form and device-lock runtime guard
  const firstGet = await worker.fetch(new Request(`https://drophost.pages.dev/s/${slug}`), env, ctx);
  assert.equal(firstGet.status, 200);
  const firstHtml = await firstGet.text();
  assert.match(firstHtml, /<form\b/i);
  assert.match(firstHtml, /'dh_att_done_' \+ slug/);
  assert.match(firstHtml, /isAttendanceSite = true/);
  assert.match(firstHtml, /pageshow/);

  // First submission succeeds and sets signed HttpOnly cookies for both page and endpoint paths
  const firstPost = await worker.fetch(new Request(`https://drophost.pages.dev/api/f/${slug}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Origin': 'https://drophost.pages.dev',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify({ Name: 'Priya', 'Roll number': '14' }),
  }), env, ctx);
  assert.equal(firstPost.status, 200);
  const postJson = await firstPost.json();
  assert.equal(postJson.ok, true);
  assert.equal(firstPost.headers.get('Access-Control-Allow-Origin'), 'https://drophost.pages.dev');
  assert.equal(firstPost.headers.get('Access-Control-Allow-Credentials'), 'true');

  const setCookies = typeof firstPost.headers.getSetCookie === 'function'
    ? firstPost.headers.getSetCookie()
    : [firstPost.headers.get('Set-Cookie') || ''];
  const attCookies = setCookies.filter(c => c.includes(`dh_att_${slug}=`));
  assert.equal(attCookies.length, 2);
  assert.ok(attCookies.some(c => c.includes(`Path=/s/${slug}`)));
  assert.ok(attCookies.some(c => c.includes(`Path=/api/f/${slug}`)));
  const cookiePair = attCookies[0].split(';')[0];

  // Refreshing the page with the valid cookie serves confirmation HTML without any <form>
  const refreshGet = await worker.fetch(new Request(`https://drophost.pages.dev/s/${slug}`, {
    headers: { 'Cookie': cookiePair },
  }), env, ctx);
  assert.equal(refreshGet.status, 200);
  assert.equal(refreshGet.headers.get('Cache-Control'), 'private, no-store');
  assert.equal(refreshGet.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  const refreshHtml = await refreshGet.text();
  assert.match(refreshHtml, /Attendance already recorded/i);
  assert.match(refreshHtml, /Chem 101/);
  assert.doesNotMatch(refreshHtml, /<form\b/i);

  // Tampered cookie is rejected and still renders the normal form
  const forgedGet = await worker.fetch(new Request(`https://drophost.pages.dev/s/${slug}`, {
    headers: { 'Cookie': `dh_att_${slug}=9999999999.deadbeef` },
  }), env, ctx);
  assert.match(await forgedGet.text(), /<form\b/i);

  // Repeat POST from the same device cookie is blocked with 409 Conflict
  const repeatPost = await worker.fetch(new Request(`https://drophost.pages.dev/api/f/${slug}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Cookie': cookiePair,
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify({ Name: 'Proxy Friend', 'Roll number': '99' }),
  }), env, ctx);
  assert.equal(repeatPost.status, 409);
  const repeatJson = await repeatPost.json();
  assert.equal(repeatJson.alreadySubmitted, true);

  // Different device without cookie on same classroom IP can still submit
  const peerPost = await worker.fetch(new Request(`https://drophost.pages.dev/api/f/${slug}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'CF-Connecting-IP': '203.0.113.10',
    },
    body: JSON.stringify({ Name: 'Rohan', 'Roll number': '15' }),
  }), env, ctx);
  assert.equal(peerPost.status, 200);
});

test('Security hardening: asset XSS CSP, CORS untrusted origin, open redirect, </body> injection, large preview, tokens & honeypot', async () => {
  const env = makeEnv();
  const ctx = makeCtx();
  const owner = 'sec-owner-token-123';

  // 1. Weak short X-Owner-Token is rejected on deploy & staged deploy
  const weakDeploy = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': 'abc' },
    body: JSON.stringify({ slug: 'weak-tok', html: '<h1>hi</h1>' }),
  }), env, ctx);
  assert.equal(weakDeploy.status, 400);

  const weakStage = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy/stage', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': 'abc' },
    body: JSON.stringify({ slug: 'weak-tok', fileCount: 1, totalBytes: 10 }),
  }), env, ctx);
  assert.equal(weakStage.status, 400);

  // 2. Non-HTML assets: spoofed Content-Type overridden, SVG & XHTML get strict sandbox CSP + noindex
  const xssBundle = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': owner },
    body: JSON.stringify({
      slug: 'asset-hardening',
      title: 'Asset Hardening',
      files: [
        { path: 'index.html', contentType: 'text/html', isBase64: false, content: '<!doctype html><html><body><script>var marker="</body>";</script><h1>Main</h1></body></html>' },
        { path: 'logo.svg', contentType: 'image/svg+xml', isBase64: false, content: '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>' },
        { path: 'notes.txt', contentType: 'text/html', isBase64: false, content: '<script>alert(2)</script>' },
        { path: 'doc.xhtml', contentType: 'application/xhtml+xml', isBase64: false, content: '<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(3)</script></html>' },
      ],
    }),
  }), env, ctx);
  assert.equal(xssBundle.status, 200);

  // Runtime injection uses last </body> so JS string "</body>" is intact
  const mainRes = await worker.fetch(new Request('https://drophost.pages.dev/s/asset-hardening'), env, ctx);
  const mainHtml = await mainRes.text();
  assert.ok(mainHtml.includes('var marker="</body>";</script><h1>Main</h1>'));

  const svgRes = await worker.fetch(new Request('https://drophost.pages.dev/s/asset-hardening/logo.svg'), env, ctx);
  assert.equal(svgRes.status, 200);
  assert.match(svgRes.headers.get('Content-Security-Policy') || '', /sandbox/i);
  assert.match(svgRes.headers.get('Content-Security-Policy') || '', /script-src 'none'/i);
  assert.equal(svgRes.headers.get('X-Frame-Options'), 'DENY');
  assert.equal(svgRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');

  const txtRes = await worker.fetch(new Request('https://drophost.pages.dev/s/asset-hardening/notes.txt'), env, ctx);
  assert.equal(txtRes.status, 200);
  assert.equal(txtRes.headers.get('Content-Type'), 'text/plain; charset=utf-8');

  const xhtmlRes = await worker.fetch(new Request('https://drophost.pages.dev/s/asset-hardening/doc.xhtml'), env, ctx);
  assert.equal(xhtmlRes.status, 200);
  assert.match(xhtmlRes.headers.get('Content-Security-Policy') || '', /script-src 'none'/i);

  // 3. Untrusted CORS origin never gets Access-Control-Allow-Credentials: true
  const evilPreflight = await worker.fetch(new Request('https://drophost.pages.dev/api/f/asset-hardening', {
    method: 'OPTIONS',
    headers: { 'Origin': 'https://evil.example' },
  }), env, ctx);
  assert.equal(evilPreflight.headers.get('Access-Control-Allow-Origin'), '*');
  assert.equal(evilPreflight.headers.get('Access-Control-Allow-Credentials'), null);

  // 4. Open redirect backslash trick blocked on /api/unlock/:slug
  await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': owner },
    body: JSON.stringify({
      slug: 'locked-redir',
      title: 'Locked Redirect Test',
      pagePassword: 'secret-pass',
      html: '<h1>Unlocked</h1>',
    }),
  }), env, ctx);

  const unlockBody = new URLSearchParams({ password: 'secret-pass', redirect: '/\\evil.com' });
  const unlockRes = await worker.fetch(new Request('https://drophost.pages.dev/api/unlock/locked-redir', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: unlockBody.toString(),
  }), env, ctx);
  assert.equal(unlockRes.status, 303);
  assert.equal(unlockRes.headers.get('Location'), 'https://drophost.pages.dev/s/locked-redir');
  assert.ok((unlockRes.headers.get('Set-Cookie') || '').includes('dh_access_locked-redir='));

  // 5. Large HTML (>450 KB) bundle preview fallback in GET /api/sites/:slug
  const bigHtml = '<!doctype html><html><body>' + 'A'.repeat(460_000) + '</body></html>';
  const bigDep = await worker.fetch(new Request('https://drophost.pages.dev/api/deploy', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Owner-Token': owner },
    body: JSON.stringify({
      slug: 'big-preview-site',
      title: 'Big Preview',
      html: bigHtml,
    }),
  }), env, ctx);
  assert.equal(bigDep.status, 200);
  const siteInfoRes = await worker.fetch(new Request('https://drophost.pages.dev/api/sites/big-preview-site', {
    headers: { 'X-Owner-Token': owner },
  }), env, ctx);
  assert.equal(siteInfoRes.status, 200);
  const siteInfo = await siteInfoRes.json();
  assert.equal(siteInfo.site.html.length, bigHtml.length);

  // 6. _gotcha honeypot silently drops spam without storing DB records on contact and report-abuse
  const spamContact = await worker.fetch(new Request('https://drophost.pages.dev/api/contact', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: 'Bot', email: 'bot@example.com', message: 'buy now', _gotcha: '1' }),
  }), env, ctx);
  assert.equal(spamContact.status, 200);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) as c FROM contact_messages').get().c, 0);

  const spamAbuse = await worker.fetch(new Request('https://drophost.pages.dev/api/report-abuse', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: 'https://drophost.pages.dev/s/x', reason: 'Spam', _gotcha: 'bot' }),
  }), env, ctx);
  assert.equal(spamAbuse.status, 200);
  assert.equal(env.DB.db.prepare('SELECT COUNT(*) as c FROM abuse_reports').get().c, 0);
});
