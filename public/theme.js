(function () {
  var UI_PREFS_KEY = 'drophost_ui_prefs';
  var DEFAULT_UI_PREFS = {
    reducedMotion: false,
    autoWireDefault: true,
    rememberDraft: true,
    confirmBeforeDelete: true
  };

  function getSavedTheme() {
    try {
      var saved = localStorage.getItem('theme');
      if (saved === 'dark' || saved === 'light') return saved;
    } catch (e) {}
    return null;
  }

  function getTheme() {
    var saved = getSavedTheme();
    if (saved) return saved;
    return window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  }

  function getUiPrefs() {
    try {
      var raw = localStorage.getItem(UI_PREFS_KEY);
      if (raw) {
        var parsed = JSON.parse(raw);
        return Object.assign({}, DEFAULT_UI_PREFS, parsed);
      }
    } catch (e) {}
    return Object.assign({}, DEFAULT_UI_PREFS);
  }

  function applyMotionPref(prefs) {
    var p = prefs || getUiPrefs();
    if (p.reducedMotion) {
      document.documentElement.dataset.motion = 'reduced';
    } else {
      delete document.documentElement.dataset.motion;
    }
  }

  function setUiPrefs(patch) {
    var next = Object.assign({}, getUiPrefs(), patch || {});
    try { localStorage.setItem(UI_PREFS_KEY, JSON.stringify(next)); } catch (e) {}
    applyMotionPref(next);
    window.dispatchEvent(new CustomEvent('drophost:prefs-changed', { detail: next }));
    return next;
  }

  function applyTheme(theme) {
    document.documentElement.dataset.theme = theme;
    var buttons = document.querySelectorAll('[data-theme-toggle]');
    buttons.forEach(function (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      btn.setAttribute('title', theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode');
    });
    window.dispatchEvent(new CustomEvent('drophost:theme-changed', {
      detail: { resolved: theme, preference: getSavedTheme() || 'system' }
    }));
  }

  function setThemePreference(mode) {
    try {
      if (mode === 'system') localStorage.removeItem('theme');
      else if (mode === 'dark' || mode === 'light') localStorage.setItem('theme', mode);
    } catch (err) {}
    var resolved = getTheme();
    var reduced = getUiPrefs().reducedMotion || (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
    if (document.startViewTransition && !reduced) {
      document.startViewTransition(function () { applyTheme(resolved); });
    } else {
      applyTheme(resolved);
    }
  }

  window.DropHostTheme = {
    getPreference: function () { return getSavedTheme() || 'system'; },
    setPreference: setThemePreference,
    getResolvedTheme: function () { return document.documentElement.dataset.theme || getTheme(); },
    getUiPrefs: getUiPrefs,
    setUiPrefs: setUiPrefs
  };

  applyTheme(getTheme());
  applyMotionPref();

  if (window.matchMedia) {
    var mq = window.matchMedia('(prefers-color-scheme: dark)');
    var onSchemeChange = function (e) {
      if (!getSavedTheme()) {
        applyTheme(e.matches ? 'dark' : 'light');
      }
    };
    if (mq.addEventListener) mq.addEventListener('change', onSchemeChange);
    else if (mq.addListener) mq.addListener(onSchemeChange);
  }

  document.addEventListener('click', function (e) {
    var btn = e.target.closest && e.target.closest('[data-theme-toggle]');
    if (!btn) return;
    var next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    setThemePreference(next);
  });

  // Shared mobile navigation disclosure across all pages
  document.addEventListener('click', function (e) {
    var menuBtn = e.target.closest && e.target.closest('#mobileMenuBtn');
    if (menuBtn) {
      var nav = document.getElementById('mobileNav');
      if (!nav) return;
      var hidden = nav.classList.toggle('hidden');
      menuBtn.setAttribute('aria-expanded', String(!hidden));
      return;
    }
    var navLink = e.target.closest && e.target.closest('#mobileNav a');
    if (navLink) {
      var mNav = document.getElementById('mobileNav');
      var mBtn = document.getElementById('mobileMenuBtn');
      if (mNav) mNav.classList.add('hidden');
      if (mBtn) mBtn.setAttribute('aria-expanded', 'false');
    }
  });

  // Smooth FAQ accordion
  document.addEventListener('click', function (e) {
    var summary = e.target.closest && e.target.closest('[data-faq] > summary');
    if (!summary) return;
    var details = summary.parentElement;
    var body = details.querySelector('[data-faq-body]');
    if (!body) return;
    e.preventDefault();
    var reduced = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (body.getAnimations) body.getAnimations().forEach(function (a) { a.cancel(); });
    var opening = !details.hasAttribute('data-expanded');
    details.toggleAttribute('data-expanded', opening);
    if (reduced || !body.animate) {
      details.open = opening;
      return;
    }
    var easing = 'cubic-bezier(0.2, 0, 0, 1)';
    if (opening) {
      details.open = true;
      var h = body.scrollHeight;
      body.animate({ height: ['0px', h + 'px'], opacity: [0, 1] }, { duration: 220, easing: easing });
    } else {
      var startH = body.offsetHeight;
      var anim = body.animate({ height: [startH + 'px', '0px'], opacity: [1, 0] }, { duration: 180, easing: easing, fill: 'forwards' });
      anim.onfinish = function () {
        details.open = false;
        anim.cancel();
      };
    }
  });
})();
