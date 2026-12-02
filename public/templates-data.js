(function () {
  const CATALOG = [
    {
      id: 'quick-form',
      category: 'quick-forms',
      categoryLabel: 'Quick Forms',
      badge: 'Most popular',
      featured: true,
      name: 'Quick Form to Share',
      title: 'Send Me a Quick Note',
      slug: 'quick-form',
      summary: 'A simple form link you can drop in a chat or email whenever you need a quick answer, contact info, or request.',
      fields: ['Name', 'Email or phone', 'Topic', 'Message'],
      preset: {
        slug: 'quick-form',
        title: 'Send Me a Quick Note',
        sub: 'Fill out this short form and I will get back to you soon.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Rohan Patel',
        emailDefault: 'rohan@example.com',
        btnText: 'Send Message'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Send Me a Quick Note</title>
  <style>
    :root { --bg:#FAF9F5; --card:#FFFFFF; --ink:#141413; --muted:#5D5C57; --line:#E5E3DC; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); min-height:100vh; display:flex; align-items:center; justify-content:center; padding:28px 18px; line-height:1.5; }
    .card { max-width:500px; width:100%; background:var(--card); border:1px solid var(--line); border-radius:16px; padding:28px; }
    .eyebrow { display:inline-block; font-size:12px; font-weight:600; padding:4px 10px; border-radius:999px; background:#EFECE4; color:var(--ink); margin-bottom:12px; }
    h1 { margin:0 0 6px; font-size:26px; line-height:1.15; letter-spacing:-0.02em; }
    .sub { margin:0 0 22px; font-size:14px; color:var(--muted); }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, select, textarea { width:100%; padding:10px 12px; border:1px solid #D5D2C8; border-radius:8px; margin-bottom:14px; font-family:inherit; font-size:14px; background:#FCFBF8; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    button:hover { opacity:0.92; }
  </style>
</head>
<body>
  <main class="card">
    <span class="eyebrow">Quick Form</span>
    <h1>Send me a quick message</h1>
    <p class="sub">Share your details or question below and I will get back to you soon.</p>
    <form>
      <label for="q-name">Your name</label>
      <input id="q-name" type="text" name="name" required placeholder="Alex Rivera" />
      <label for="q-contact">Email or phone number (so I can reply)</label>
      <input id="q-contact" type="text" name="contact" required placeholder="alex@example.com" />
      <label for="q-topic">What is this about?</label>
      <select id="q-topic" name="topic">
        <option value="Quick question">Quick question</option>
        <option value="Request or favor">Request or favor</option>
        <option value="Share details">Sharing details</option>
        <option value="Something else">Something else</option>
      </select>
      <label for="q-msg">Your message</label>
      <textarea id="q-msg" name="message" rows="4" required placeholder="Write anything you would like me to know..."></textarea>
      <button type="submit">Send Message</button>
    </form>
  </main>
</body>
</html>`
    },
    {
      id: 'event-rsvp',
      category: 'events',
      categoryLabel: 'Events & Invites',
      badge: 'Daily favorite',
      featured: true,
      name: 'Event & Meetup RSVP',
      title: 'Saturday Meetup RSVP',
      slug: 'weekend-rsvp',
      summary: 'Share an invite link in a group chat to see who is coming, how many guests they are bringing, and any food notes.',
      fields: ['Name', 'Email', 'Going?', 'Guests', 'Notes'],
      preset: {
        slug: 'weekend-rsvp',
        title: 'Saturday Meetup RSVP',
        sub: 'Sat, 6:00 PM at Green Park Cafe. Let us know if you can make it.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Kabir Verma (2 people)',
        emailDefault: 'kabir@example.com',
        btnText: 'Confirm RSVP'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Saturday Meetup RSVP</title>
  <style>
    :root { --bg:#FAF9F5; --card:#FFFFFF; --ink:#141413; --muted:#5D5C57; --line:#E5E3DC; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; padding:32px 18px 64px; }
    .wrap { max-width:820px; margin:0 auto; display:grid; grid-template-columns:1.05fr 0.95fr; gap:28px; align-items:start; }
    .chips { display:flex; flex-wrap:wrap; gap:8px; margin-bottom:14px; }
    .chip { font-size:12px; padding:4px 10px; border-radius:999px; border:1px solid var(--line); background:var(--card); color:var(--muted); font-weight:600; }
    .chip--hot { border-color:rgba(200,54,16,0.35); color:var(--accent); background:#FFF5F2; }
    h1 { font-size:clamp(28px,4vw,38px); line-height:1.12; letter-spacing:-0.025em; margin:0 0 12px; }
    .details { display:grid; gap:10px; margin-top:20px; }
    .detail-box { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px 16px; }
    .detail-box strong { display:block; font-size:14px; margin-bottom:2px; }
    .detail-box span { font-size:13px; color:var(--muted); }
    .rsvp-box { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:24px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, select, textarea { width:100%; padding:10px 12px; border:1px solid #D5D2C8; border-radius:8px; margin-bottom:12px; font-family:inherit; font-size:14px; background:#FCFBF8; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    @media (max-width:740px) { .wrap { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <main class="wrap">
    <section>
      <div class="chips">
        <span class="chip chip--hot">You're Invited</span>
        <span class="chip">Saturday, 6:00 PM</span>
        <span class="chip">Green Park Cafe</span>
      </div>
      <h1>Saturday Dinner &amp; Catch-Up</h1>
      <p style="margin:0;color:var(--muted);font-size:15px;">We are getting everyone together this weekend for good food and easy conversation. Drop your reply here so we can save enough seats.</p>
      <div class="details">
        <div class="detail-box">
          <strong>When</strong>
          <span>Saturday, 6:00 PM to 9:30 PM</span>
        </div>
        <div class="detail-box">
          <strong>Where</strong>
          <span>Green Park Cafe, Patio Table (near the main gate)</span>
        </div>
        <div class="detail-box">
          <strong>Good to know</strong>
          <span>Feel free to bring a friend or partner. Just add them in the form.</span>
        </div>
      </div>
    </section>
    <section class="rsvp-box">
      <h2 style="margin:0 0 4px;font-size:19px;">Are you coming?</h2>
      <p style="margin:0 0 18px;font-size:13px;color:var(--muted);">Takes 10 seconds to let us know.</p>
      <form>
        <label for="e-name">Your name</label>
        <input id="e-name" type="text" name="name" required placeholder="Kabir Verma" />
        <label for="e-email">Email or phone</label>
        <input id="e-email" type="text" name="email" required placeholder="kabir@example.com" />
        <label for="e-status">Response</label>
        <select id="e-status" name="attending">
          <option value="Yes, I will be there">Yes, I will be there</option>
          <option value="Maybe">Maybe</option>
          <option value="Sorry, cannot make it">Sorry, cannot make it</option>
        </select>
        <label for="e-guests">Total people (including you)</label>
        <select id="e-guests" name="guests">
          <option value="1 person">Just me (1)</option>
          <option value="2 people">Me + 1 guest (2)</option>
          <option value="3+ people">3 or more</option>
        </select>
        <label for="e-note">Food notes or message (optional)</label>
        <textarea id="e-note" name="note" rows="2" placeholder="Vegetarian, running 15 mins late, etc."></textarea>
        <button type="submit">Send RSVP</button>
      </form>
    </section>
  </main>
</body>
</html>`
    },
    {
      id: 'bio-link',
      category: 'personal',
      categoryLabel: 'Personal & Links',
      badge: 'Popular',
      featured: true,
      name: 'My Links & Contact Box',
      title: 'Maya Desai: Links & Contact',
      slug: 'my-links',
      summary: 'One clean page for all your important links plus a simple message box so people can reach you without hunting for your email.',
      fields: ['Name', 'Email', 'Topic', 'Message'],
      preset: {
        slug: 'my-links',
        title: 'Message Maya Desai',
        sub: 'All my links in one place, plus a direct message box.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Vikram Nair',
        emailDefault: 'vikram@example.com',
        btnText: 'Send Message'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Maya Desai: Links &amp; Contact</title>
  <style>
    :root { --bg:#F6F5F1; --card:#FFFFFF; --ink:#151513; --muted:#5F5E59; --line:#E4E2DA; --live:#15803D; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); padding:36px 18px 68px; }
    .col { max-width:540px; margin:0 auto; display:grid; gap:18px; }
    .profile { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:24px; }
    .top { display:flex; align-items:center; gap:14px; margin-bottom:12px; }
    .avatar { width:52px; height:52px; border-radius:14px; background:#151513; color:#fff; display:grid; place-items:center; font-weight:700; font-size:17px; flex-shrink:0; }
    .status { display:inline-flex; align-items:center; gap:6px; font-size:12px; font-weight:600; color:var(--live); background:rgba(21,128,61,0.1); padding:4px 10px; border-radius:999px; margin-bottom:12px; }
    .dot { width:7px; height:7px; border-radius:50%; background:var(--live); }
    .links { display:grid; gap:10px; }
    .link-card { display:flex; justify-content:space-between; align-items:center; gap:12px; background:var(--card); border:1px solid var(--line); border-radius:12px; padding:14px 18px; text-decoration:none; color:var(--ink); }
    .link-card:hover { border-color:#151513; }
    .link-card small { display:block; color:var(--muted); font-size:12px; margin-top:2px; }
    .form-box { background:var(--card); border:1px solid var(--line); border-radius:16px; padding:24px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, select, textarea { width:100%; padding:10px 12px; border:1px solid #D6D3CA; border-radius:8px; margin-bottom:12px; font-family:inherit; font-size:14px; background:#FAF9F5; color:var(--ink); }
    button { width:100%; padding:11px; border:0; border-radius:8px; background:#151513; color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
  </style>
</head>
<body>
  <main class="col">
    <section class="profile">
      <div class="status"><span class="dot"></span> Open to chat &amp; new projects</div>
      <div class="top">
        <div class="avatar">MD</div>
        <div>
          <h1 style="margin:0;font-size:22px;letter-spacing:-0.02em;">Maya Desai</h1>
          <p style="margin:2px 0 0;font-size:14px;color:var(--muted);">Designer &amp; Maker, Bengaluru</p>
        </div>
      </div>
      <p style="margin:0;font-size:14px;line-height:1.6;color:#2E2E2B;">Hi! Here are my main links, recent work, and a simple form if you want to reach out directly.</p>
    </section>

    <section class="links" aria-label="Quick contact options">
      <a class="link-card" href="#contact">
        <div>
          <strong>Message About My Work</strong>
          <small>Ask for recent samples or availability</small>
        </div>
        <span>↗</span>
      </a>
      <a class="link-card" href="#contact">
        <div>
          <strong>Request a 15-Min Call</strong>
          <small>Send your preferred day for a quick chat</small>
        </div>
        <span>↗</span>
      </a>
      <a class="link-card" href="#contact">
        <div>
          <strong>Ask for Weekly Notes</strong>
          <small>Get short Sunday emails on what I am building</small>
        </div>
        <span>↗</span>
      </a>
    </section>

    <section id="contact" class="form-box">
      <h2 style="margin:0 0 4px;font-size:18px;">Send me a message</h2>
      <p style="margin:0 0 16px;font-size:13px;color:var(--muted);">No need to copy an email address. Just write here.</p>
      <form>
        <label for="b-name">Your name</label>
        <input id="b-name" type="text" name="name" required placeholder="Vikram Nair" />
        <label for="b-email">Your email</label>
        <input id="b-email" type="email" name="email" required placeholder="vikram@example.com" />
        <label for="b-topic">Reason for reaching out</label>
        <select id="b-topic" name="topic">
          <option value="Work together">Work together</option>
          <option value="Quick question">Quick question</option>
          <option value="Just saying hello">Just saying hello</option>
        </select>
        <label for="b-msg">Message</label>
        <textarea id="b-msg" name="message" rows="3" required placeholder="Write your message here..."></textarea>
        <button type="submit">Send Message</button>
      </form>
    </section>
  </main>
</body>
</html>`
    },
    {
      id: 'feedback-nps',
      category: 'quick-forms',
      categoryLabel: 'Quick Forms',
      badge: '1-min poll',
      featured: false,
      name: 'Quick Feedback & Rating',
      title: 'Quick 1-Minute Feedback',
      slug: 'quick-feedback',
      summary: 'Ask friends, customers, or students for a quick 1-to-5 rating and an honest note after a class, order, call, or event.',
      fields: ['Rating (1-5)', 'What went well', 'Suggestions', 'Name (optional)'],
      preset: {
        slug: 'quick-feedback',
        title: 'Quick 1-Minute Feedback',
        sub: 'Tap a number from 1 to 5 and leave a short note.',
        field1Label: 'Rating & Name',
        field1Name: 'reviewer_name',
        field1Default: '5/5, Neha Kulkarni',
        emailDefault: 'neha@example.com',
        btnText: 'Send Feedback'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Quick 1-Minute Feedback</title>
  <style>
    :root { --bg:#FBFBF9; --card:#FFFFFF; --ink:#111110; --muted:#5C5B57; --line:#E5E5E0; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); min-height:100vh; display:flex; align-items:center; justify-content:center; padding:32px 18px; }
    .card { max-width:500px; width:100%; background:var(--card); border:1px solid var(--line); border-radius:16px; padding:28px; }
    h1 { margin:0 0 6px; font-size:24px; letter-spacing:-0.02em; }
    .sub { margin:0 0 22px; font-size:14px; color:var(--muted); }
    .score-group { display:grid; grid-template-columns:repeat(5,1fr); gap:8px; margin-bottom:16px; }
    .score-pill { position:relative; }
    .score-pill input { position:absolute; opacity:0; width:1px; height:1px; }
    .score-pill span { display:grid; place-items:center; padding:10px 0; border:1px solid #D4D4CE; border-radius:8px; font-weight:700; font-size:14px; cursor:pointer; background:#FAF9F6; }
    .score-pill input:checked + span { background:#111110; color:#fff; border-color:#111110; }
    .score-pill input:focus-visible + span { outline:2px solid var(--accent); outline-offset:2px; }
    label.fl, legend.fl { display:block; font-size:13px; font-weight:600; margin-bottom:6px; padding:0; }
    input[type="text"], textarea { width:100%; padding:10px 12px; border:1px solid #D4D4CE; border-radius:8px; margin-bottom:14px; font-family:inherit; font-size:14px; background:#FAF9F6; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
  </style>
</head>
<body>
  <main class="card">
    <p style="margin:0 0 6px;font-size:12px;font-weight:700;color:var(--accent);text-transform:uppercase;letter-spacing:0.05em;">Quick Check-In</p>
    <h1>How did everything go?</h1>
    <p class="sub">Takes 30 seconds. Your honest thoughts help us make the next one even better.</p>
    <form>
      <fieldset style="border:0;padding:0;margin:0;">
        <legend class="fl">Overall rating (1 = poor, 5 = great)</legend>
        <div class="score-group">
          <label class="score-pill"><input type="radio" name="rating" value="1" required /><span>1</span></label>
          <label class="score-pill"><input type="radio" name="rating" value="2" /><span>2</span></label>
          <label class="score-pill"><input type="radio" name="rating" value="3" /><span>3</span></label>
          <label class="score-pill"><input type="radio" name="rating" value="4" /><span>4</span></label>
          <label class="score-pill"><input type="radio" name="rating" value="5" checked /><span>5</span></label>
        </div>
      </fieldset>
      <label class="fl" for="fb-best">What did you like most?</label>
      <textarea id="fb-best" name="liked" rows="2" required placeholder="What went well or felt helpful?"></textarea>
      <label class="fl" for="fb-fix">Anything we can improve?</label>
      <textarea id="fb-fix" name="improve" rows="2" placeholder="Even one small suggestion helps..."></textarea>
      <label class="fl" for="fb-who">Your name (optional)</label>
      <input id="fb-who" type="text" name="name" placeholder="Leave blank to stay anonymous" />
      <button type="submit">Send Feedback</button>
    </form>
  </main>
</body>
</html>`
    },
    {
      id: 'waitlist',
      category: 'quick-forms',
      categoryLabel: 'Quick Forms',
      badge: 'Simple signup',
      featured: false,
      name: 'Simple Signup & Waitlist',
      title: 'Early Access Signup',
      slug: 'early-signup',
      summary: 'Collect names and emails when you are starting something new like a small shop, community group, app, or club.',
      fields: ['Name', 'Email', 'Note (optional)'],
      preset: {
        slug: 'early-signup',
        title: 'Join the Early List',
        sub: 'Leave your email and we will message you as soon as spots open.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Priya Singh',
        emailDefault: 'priya@example.com',
        btnText: 'Join List'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Early Access: Join the List</title>
  <style>
    :root { --bg:#FAF9F5; --card:#FFFFFF; --ink:#141413; --muted:#5D5C57; --line:#E5E3DC; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; }
    .wrap { max-width:900px; margin:0 auto; padding:28px 20px 64px; }
    nav { display:flex; justify-content:space-between; align-items:center; padding-bottom:20px; border-bottom:1px solid var(--line); }
    .brand { font-weight:700; font-size:17px; }
    .pill { font-size:12px; padding:4px 10px; border-radius:999px; background:#EFECE4; color:var(--ink); font-weight:600; }
    .hero { display:grid; grid-template-columns:1.1fr 0.9fr; gap:32px; align-items:start; padding:44px 0; }
    h1 { font-size:clamp(30px,4.5vw,42px); line-height:1.1; letter-spacing:-0.03em; margin:10px 0 14px; }
    .lead { color:var(--muted); font-size:16px; margin:0 0 20px; }
    .bullets { list-style:none; padding:0; margin:0; display:grid; gap:8px; font-size:14px; }
    .bullets li::before { content:"✓ "; color:var(--accent); font-weight:700; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:24px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, textarea { width:100%; padding:10px 12px; border:1px solid #D5D2C8; border-radius:8px; margin-bottom:14px; font-family:inherit; font-size:14px; background:#FCFBF8; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    @media (max-width:760px) { .hero { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <nav>
      <span class="brand">Sunday Bakery</span>
      <span class="pill">Opening Soon</span>
    </nav>
    <section class="hero">
      <div>
        <span class="pill">Early List</span>
        <h1>Fresh sourdough &amp; pastries, baked every Saturday morning.</h1>
        <p class="lead">We are opening local pre-orders next month. Leave your email below and we will send the first menu before it opens to everyone else.</p>
        <ul class="bullets">
          <li>One message when orders open, no spam</li>
          <li>First pick of weekend pickup slots</li>
          <li>Reply anytime if you want something special</li>
        </ul>
      </div>
      <div class="card">
        <h2 style="margin:0 0 4px;font-size:18px;">Get on the list</h2>
        <p style="margin:0 0 18px;font-size:13px;color:var(--muted);">We will only email when it is ready.</p>
        <form>
          <label for="w-name">Your name</label>
          <input id="w-name" type="text" name="name" required placeholder="Priya Singh" />
          <label for="w-email">Email address</label>
          <input id="w-email" type="email" name="email" required placeholder="priya@example.com" />
          <label for="w-note">Anything you are most excited for? (optional)</label>
          <textarea id="w-note" name="note" rows="2" placeholder="Optional note..."></textarea>
          <button type="submit">Join the List</button>
        </form>
      </div>
    </section>
  </div>
</body>
</html>`
    },
    {
      id: 'booking-quote',
      category: 'services',
      categoryLabel: 'Services & Work',
      badge: 'Everyday services',
      featured: false,
      name: 'Book a Time or Ask Price',
      title: 'Book a Session or Ask Price',
      slug: 'book-a-slot',
      summary: 'Great for tutors, photographers, salons, or home services. List what you offer and let people request a day and time.',
      fields: ['Name', 'Email or phone', 'Service', 'Preferred date', 'Notes'],
      preset: {
        slug: 'book-a-slot',
        title: 'Book a Session or Ask Price',
        sub: 'Clear prices and quick replies for your preferred day.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Meera Joshi (Portrait Session)',
        emailDefault: 'meera@example.com',
        btnText: 'Request Time'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Oakwood Studio: Services &amp; Booking</title>
  <style>
    :root { --bg:#F7F6F2; --card:#FFFFFF; --ink:#171715; --muted:#5D5C57; --line:#E2E0D8; --accent:#1E4E3D; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; }
    .wrap { max-width:860px; margin:0 auto; padding:26px 20px 64px; }
    .topbar { display:flex; flex-wrap:wrap; justify-content:space-between; gap:10px; padding-bottom:18px; border-bottom:1px solid var(--line); font-size:13px; }
    .hero { padding:34px 0 24px; }
    h1 { font-size:clamp(26px,4vw,36px); line-height:1.15; letter-spacing:-0.025em; margin:0 0 10px; }
    .services { display:grid; grid-template-columns:repeat(2,1fr); gap:12px; margin:22px 0 32px; }
    .srv { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:16px; display:flex; justify-content:space-between; gap:12px; }
    .srv h3 { margin:0 0 4px; font-size:15px; }
    .srv p { margin:0; font-size:13px; color:var(--muted); }
    .price-tag { font-weight:700; font-size:15px; white-space:nowrap; color:var(--accent); }
    .book-card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:24px; }
    .grid2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, select, textarea { width:100%; padding:10px 12px; border:1px solid #D3D1C8; border-radius:8px; margin-bottom:12px; font-family:inherit; font-size:14px; background:#FAF9F5; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    @media (max-width:720px) { .services, .grid2 { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <div class="topbar">
      <strong>Oakwood Photo &amp; Video</strong>
      <span style="color:var(--muted);">Mon to Sat, 9 AM to 6 PM · Quick confirmation</span>
    </div>
    <section class="hero">
      <h1>Simple bookings with clear prices up front.</h1>
      <p style="margin:0;color:var(--muted);max-width:580px;">Pick what you need below and suggest a day that works for you. I will confirm availability the same day.</p>
    </section>
    <section class="services">
      <div class="srv">
        <div><h3>Quick Portrait Session</h3><p>30 minutes, 10 edited photos</p></div>
        <span class="price-tag">$90</span>
      </div>
      <div class="srv">
        <div><h3>Product Photos</h3><p>Up to 10 items, clean lighting</p></div>
        <span class="price-tag">$150</span>
      </div>
      <div class="srv">
        <div><h3>Short Event Coverage</h3><p>2 hours, same-week gallery</p></div>
        <span class="price-tag">$250</span>
      </div>
      <div class="srv">
        <div><h3>Custom Request</h3><p>Tell me what you need for a price</p></div>
        <span class="price-tag">Ask price</span>
      </div>
    </section>
    <section class="book-card">
      <h2 style="margin:0 0 4px;font-size:19px;">Request a day &amp; time</h2>
      <p style="margin:0 0 18px;font-size:13px;color:var(--muted);">No payment needed now. Just send your request.</p>
      <form>
        <div class="grid2">
          <div><label for="bk-name">Your name</label><input id="bk-name" type="text" name="name" required placeholder="Meera Joshi" /></div>
          <div><label for="bk-contact">Email or WhatsApp</label><input id="bk-contact" type="text" name="contact" required placeholder="meera@example.com" /></div>
        </div>
        <div class="grid2">
          <div>
            <label for="bk-service">What are you booking?</label>
            <select id="bk-service" name="service">
              <option value="Quick Portrait Session">Quick Portrait Session</option>
              <option value="Product Photos">Product Photos</option>
              <option value="Short Event Coverage">Short Event Coverage</option>
              <option value="Custom Request">Custom Request</option>
            </select>
          </div>
          <div><label for="bk-date">Preferred date</label><input id="bk-date" type="date" name="preferred_date" /></div>
        </div>
        <label for="bk-notes">Any details or questions?</label>
        <textarea id="bk-notes" name="details" rows="3" required placeholder="Location, morning/evening preference, or anything helpful..."></textarea>
        <button type="submit">Send Booking Request</button>
      </form>
    </section>
  </div>
</body>
</html>`
    },
    {
      id: 'freelance-brief',
      category: 'services',
      categoryLabel: 'Services & Work',
      badge: 'Client requests',
      featured: false,
      name: 'Project & Work Request',
      title: 'Start a Project With Me',
      slug: 'project-request',
      summary: 'Instead of long back-and-forth messages, share one link where someone can tell you what they need, timeline, and budget.',
      fields: ['Name', 'Email', 'What you need', 'Budget', 'Details'],
      preset: {
        slug: 'project-request',
        title: 'Start a Project With Me',
        sub: 'Tell me what you are working on and I will reply with a plan.',
        field1Label: 'Your Name',
        field1Name: 'name',
        field1Default: 'Ananya Rao ($500 to $1,500)',
        emailDefault: 'ananya@example.com',
        btnText: 'Send Request'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Karan Mehta: Work With Me</title>
  <style>
    :root { --bg:#FBFBF9; --card:#FFFFFF; --ink:#111110; --muted:#5C5B57; --line:#E5E5E0; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.55; }
    .wrap { max-width:860px; margin:0 auto; padding:28px 20px 64px; }
    header { display:flex; justify-content:space-between; align-items:center; padding-bottom:18px; border-bottom:1px solid var(--line); }
    .hero { padding:36px 0 28px; border-bottom:1px solid var(--line); }
    h1 { font-size:clamp(28px,4vw,38px); line-height:1.15; letter-spacing:-0.025em; margin:0 0 12px; max-width:640px; }
    .packages { display:grid; grid-template-columns:1fr 1fr; gap:16px; padding:28px 0; border-bottom:1px solid var(--line); }
    .pkg { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:22px; }
    .pkg h3 { margin:0 0 6px; font-size:17px; }
    .pkg .price { font-size:22px; font-weight:700; margin:6px 0 10px; color:var(--accent); }
    .pkg ul { padding-left:18px; margin:0; font-size:13px; display:grid; gap:6px; color:#2F2F2C; }
    .brief { padding-top:32px; display:grid; grid-template-columns:0.85fr 1.15fr; gap:26px; align-items:start; }
    .form-card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:24px; }
    .row2 { display:grid; grid-template-columns:1fr 1fr; gap:12px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input, select, textarea { width:100%; padding:10px 12px; border:1px solid #D4D4CE; border-radius:8px; margin-bottom:12px; font-family:inherit; font-size:14px; background:#FAF9F6; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:var(--accent); color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    @media (max-width:740px) { .packages, .brief, .row2 { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <strong>Karan Mehta · Design &amp; Websites</strong>
      <a href="#brief" style="font-size:13px;font-weight:600;color:var(--accent);text-decoration:none;">Ask about a project →</a>
    </header>
    <section class="hero">
      <h1>Simple, clean websites built for your business or idea.</h1>
      <p style="margin:0;color:var(--muted);max-width:600px;">Tell me what you need below and I will send back a clear price and timeline the same day.</p>
    </section>
    <section class="packages">
      <div class="pkg">
        <h3>One-Page Website</h3>
        <div class="price">$500 · 5 days</div>
        <ul>
          <li>Clean design for desktop and phone</li>
          <li>Working contact or booking form</li>
          <li>Ready to share live link</li>
        </ul>
      </div>
      <div class="pkg">
        <h3>Full Multi-Page Site</h3>
        <div class="price">$1,200 · 2 weeks</div>
        <ul>
          <li>Home, about, services &amp; contact pages</li>
          <li>Custom look matched to your brand</li>
          <li>Revisions and polish included</li>
        </ul>
      </div>
    </section>
    <section id="brief" class="brief">
      <div>
        <h2 style="margin:0 0 8px;font-size:21px;">Tell me what you need</h2>
        <p style="margin:0;font-size:14px;color:var(--muted);">No long calls required. Share a few lines here and I will reply by email with next steps.</p>
      </div>
      <div class="form-card">
        <form>
          <div class="row2">
            <div><label for="f-name">Your name</label><input id="f-name" type="text" name="name" required placeholder="Ananya Rao" /></div>
            <div><label for="f-email">Your email</label><input id="f-email" type="email" name="email" required placeholder="ananya@example.com" /></div>
          </div>
          <div class="row2">
            <div>
              <label for="f-pkg">What do you need?</label>
              <select id="f-pkg" name="need">
                <option value="One-Page Website ($500)">One-Page Website</option>
                <option value="Full Multi-Page Site ($1,200)">Full Multi-Page Site</option>
                <option value="Help fixing an existing site">Help with existing site</option>
              </select>
            </div>
            <div>
              <label for="f-budget">Rough budget</label>
              <select id="f-budget" name="budget">
                <option value="Under $500">Under $500</option>
                <option value="$500 to $1,500">$500 to $1,500</option>
                <option value="$1,500+">$1,500+</option>
              </select>
            </div>
          </div>
          <label for="f-notes">Project details</label>
          <textarea id="f-notes" name="details" rows="3" required placeholder="Briefly describe what your business or project does and when you need it..."></textarea>
          <button type="submit">Send Project Request</button>
        </form>
      </div>
    </section>
  </div>
</body>
</html>`
    },
    {
      id: 'newsletter-lead',
      category: 'personal',
      categoryLabel: 'Personal & Links',
      badge: 'Share a file',
      featured: false,
      name: 'Free Guide & Email List',
      title: 'Free Checklist & Updates',
      slug: 'free-guide',
      summary: 'Give away a helpful PDF, checklist, or guide link when someone enters their email, and grow a simple email list.',
      fields: ['First name', 'Email'],
      preset: {
        slug: 'free-guide',
        title: 'Get the Free Checklist',
        sub: 'Drop your email and I will send the guide plus occasional tips.',
        field1Label: 'First Name',
        field1Name: 'first_name',
        field1Default: 'Siddharth',
        emailDefault: 'sid@example.com',
        btnText: 'Send Me the Guide'
      },
      html: `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Free Checklist &amp; Weekly Notes</title>
  <style>
    :root { --bg:#FAF8F3; --card:#FFFFFF; --ink:#161614; --muted:#5C5B55; --line:#E5E2D9; --accent:#C83610; }
    * { box-sizing:border-box; }
    body { margin:0; font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif; background:var(--bg); color:var(--ink); line-height:1.6; padding:40px 20px 68px; }
    .wrap { max-width:860px; margin:0 auto; display:grid; grid-template-columns:1.1fr 0.9fr; gap:32px; align-items:start; }
    .tag { display:inline-block; font-size:12px; font-weight:700; color:var(--accent); text-transform:uppercase; letter-spacing:0.06em; margin-bottom:10px; }
    h1 { font-size:clamp(28px,4vw,38px); line-height:1.15; letter-spacing:-0.025em; margin:0 0 14px; }
    .inside { background:var(--card); border:1px solid var(--line); border-radius:12px; padding:18px 20px; margin:20px 0; }
    .inside h2 { margin:0 0 10px; font-size:15px; }
    .inside ul { margin:0; padding-left:18px; font-size:14px; color:#2C2C29; display:grid; gap:6px; }
    .card { background:var(--card); border:1px solid var(--line); border-radius:14px; padding:24px; }
    label { display:block; font-size:13px; font-weight:600; margin-bottom:5px; }
    input { width:100%; padding:10px 12px; border:1px solid #D5D2C8; border-radius:8px; margin-bottom:12px; font-size:14px; background:#FCFBF8; color:var(--ink); }
    button { width:100%; padding:12px; border:0; border-radius:8px; background:#161614; color:#fff; font-weight:600; font-size:14px; cursor:pointer; }
    button:hover { background:var(--accent); }
    @media (max-width:760px) { .wrap { grid-template-columns:1fr; } }
  </style>
</head>
<body>
  <main class="wrap">
    <section>
      <span class="tag">Free Guide</span>
      <h1>My Simple 10-Minute Morning &amp; Desk Reset Checklist</h1>
      <p style="color:var(--muted);margin:0;">A clean one-page sheet I use every day to stay organized without complicated apps. Enter your email to get a copy.</p>
      <div class="inside">
        <h2>What you get</h2>
        <ul>
          <li>A copy of the 1-page checklist sent by email</li>
          <li>Simple weekly planning sheet</li>
          <li>Occasional short notes with helpful tips</li>
        </ul>
      </div>
    </section>
    <aside class="card">
      <h2 style="margin:0 0 4px;font-size:19px;">Where should I send it?</h2>
      <p style="margin:0 0 18px;font-size:13px;color:var(--muted);">No spam. Reply anytime if you would rather not get updates.</p>
      <form>
        <label for="n-name">First name</label>
        <input id="n-name" type="text" name="first_name" required placeholder="Siddharth" />
        <label for="n-email">Email address</label>
        <input id="n-email" type="email" name="email" required placeholder="sid@example.com" />
        <button type="submit">Request the Guide</button>
      </form>
    </aside>
  </main>
</body>
</html>`
    }
  ];

  const byId = {};
  CATALOG.forEach(item => {
    byId[item.id] = item;
  });
  // Backward-compatible aliases for existing links (?template=portfolio, ?template=rsvp, etc.)
  byId.portfolio = byId['freelance-brief'];
  byId.rsvp = byId['event-rsvp'];
  byId['job-application'] = byId['freelance-brief'];

  window.DROPHOST_TEMPLATE_CATALOG = CATALOG;
  window.DROPHOST_TEMPLATES = byId;
})();
