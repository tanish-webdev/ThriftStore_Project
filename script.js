/* ==========================================================
   THRIFT UNCLE — script.js  (Milestone 1 + 2 + 3 + 4 + 5)
   Modules:  CONFIG · DOM · Intro (preloader) · Util/Store/Toast/Layers (shared) · Cloud (Supabase) · Cart
             · Shop (catalogue + grid) · QuickView (photo gallery) · Bag (drawer + WhatsApp checkout)
             · Hero (live drop counter) · DeepLink (?piece=…) · Photo (canvas compressor)
             · Admin (Supabase owner login + inventory manager + cloud status) · Boot
   Dual-mode engine:  Supabase keys filled in → LIVE cloud catalogue + cloud photo storage
                      keys left blank        → LOCAL PREVIEW (localStorage + the seed catalogue below)
   Everything animated is transform/opacity only → GPU friendly.
   ========================================================== */

(() => {
  'use strict';

  /* ---------- CONFIG ---------- */
  const CONFIG = {
    // ▼▼▼ EDIT THESE ▼▼▼ ------------------------------------------------------
    whatsappNumber: '918979460628',   // country code + number, digits only (91 = India). Swap in your friend's number here.
    upiId: '8171204902@axl',             // owner's UPI ID (UPI checkout stays disabled until you change this)
    upiName: 'Thrift Uncle',           // payee display name
    ordersTable: 'orders',
    nextDropISO: '',                   // fallback only, e.g. '2027-01-15T19:00:00+05:30' (Admin → DATA overrides it)
    nextDropLabel: 'NEXT DROP IN',
    googleLogin: false,                // true once Google is enabled in Supabase → Auth → Providers

    // ☁ SUPABASE CLOUD SYNC — paste both values from Supabase → Project Settings → API.
    //   Leave BOTH blank to run in Local Preview Mode (nothing breaks, edits stay on this device only).
    supabaseUrl: 'https://alltqhpxlishuuvoezdb.supabase.co',                  // Project URL, e.g. 'https://abcdxyz.supabase.co'
    supabaseAnonKey: 'sb_publishable_FWC0Jy-pqEZbGF_UM9lMkQ_9hcRa8AO',              // anon/public key; never place a service_role key in browser code
    storageBucket: 'product-images',  // Storage bucket for uploaded photos (must be PUBLIC, see README)
    // ▲▲▲ EDIT THESE ▲▲▲ ------------------------------------------------------

    supabaseTable: 'products',  // table name used by the cloud catalogue
    syncStaleMs: 60000,         // when a customer returns to the tab after this long, quietly re-check the cloud
    dropNumber: 1,              // shown in the hero badge: "DROP #01 LIVE • 6/8 PIECES AVAILABLE" (bump it for your next drop)

    loadDuration: 3.4,          // seconds for the 0 → 100% counter
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,

    // Owner session is kept in localStorage under this key until the owner taps LOCK
    authStorageKey: 'thriftuncle.auth.v1',

    // Admin photo uploads are shrunk on a <canvas> before they are stored (cloud) or saved (localStorage ≈5 MB)
    maxPhotos: 6,               // per item
    photoMaxSide: 900,          // px, longest edge
    photoQuality: 0.7,          // JPEG quality 0–1 in Local Preview Mode (keeps localStorage small)
    photoQualityCloud: 0.82,    // JPEG quality 0–1 when uploading to Supabase Storage

    // localStorage keys (bump the suffix if the product shape ever changes)
    keys: {
      products: 'thriftuncle.products.v1',
      cloudCache: 'thriftuncle.cloudcache.v1',   // last good copy of the cloud catalogue (instant first paint + offline)
      cart: 'thriftuncle.cart.v1',
      customer: 'thriftuncle.customer.v1',
    },
  };

  /* ---------- DOM ---------- */
  const $ = (sel) => document.querySelector(sel);
  const root = document.documentElement;
  const el = {
    loader: $('#loader'),
    curtainL: $('.loader__curtain--left'),
    curtainR: $('.loader__curtain--right'),
    meter: $('#loaderMeter'),
    percent: $('#percent'),
    lineFill: $('#lineFill'),
    dock: $('#dock'),
    tilt: $('#tilt'),
    medal: $('#medal'),
    sheenBar: $('#sheenBar'),
    glare: $('#glare'),
    brandLogo: $('#brandLogo'),
    replay: $('#replay'),
    reveals: document.querySelectorAll('[data-reveal]'),
    cartCount: $('#cartCount'),
    cartBtn: $('#cartBtn'),
  };

  /* ==========================================================
     INTRO / PRELOADER
     ========================================================== */
  const Intro = {
    tl: null,
    tiltX: null, tiltY: null, glareX: null, glareY: null,

    /** Put every animated element back to its starting state (also used by Replay). */
    reset() {
      if (this.tl) this.tl.kill();
      window.scrollTo(0, 0);
      root.classList.add('is-loading');
      root.classList.remove('is-docked');
      el.loader.hidden = false;

      gsap.set(el.curtainL, { xPercent: 0 });
      gsap.set(el.curtainR, { xPercent: 0 });
      gsap.set(el.dock, { x: 0, y: 0, scale: 1, opacity: 1 });
      gsap.set(el.tilt, { rotationX: 0, rotationY: 0 });
      gsap.set(el.medal, { scale: 0.25, rotationY: -540, rotationX: 38, opacity: 0, transformPerspective: 1100 });
      gsap.set(el.sheenBar, { xPercent: -160, skewX: -14 });
      gsap.set(el.glare, { xPercent: 0, yPercent: 0 });
      gsap.set(el.meter, { opacity: 1, y: 0 });
      gsap.set(el.lineFill, { scaleX: 0 });
      el.percent.textContent = '0';
    },

    /** Header position the medallion will dock into (measured at animation time). */
    dockDelta() {
      const from = el.dock.getBoundingClientRect();
      const to = el.brandLogo.getBoundingClientRect();
      return {
        x: (to.left + to.width / 2) - (from.left + from.width / 2),
        y: (to.top + to.height / 2) - (from.top + from.height / 2),
        scale: to.width / from.width,
      };
    },

    /** Master timeline: flip-in → count to 100 → dock + curtain parts → hero reveal. */
    play() {
      if (!window.gsap) return this.skip();
      this.reset();

      const counter = { v: 0 };
      const tl = (this.tl = gsap.timeline({ defaults: { ease: 'power3.out' } }));

      // a) Medallion flips out of the dark with a light sweep
      tl.to(el.medal, { opacity: 1, duration: 0.5, ease: 'power1.out' }, 0.2)
        .to(el.medal, { scale: 1, rotationY: 0, rotationX: 0, duration: 2.1, ease: 'expo.out' }, 0.2)
        .to(el.sheenBar, { xPercent: 380, duration: 1.3, ease: 'power2.inOut' }, 1.0);

      // b) Progress line + percentage counter
      tl.to(counter, {
        v: 100,
        duration: CONFIG.loadDuration,
        ease: 'power2.inOut',
        onUpdate: () => {
          const n = Math.round(counter.v);
          el.percent.textContent = n;
          gsap.set(el.lineFill, { scaleX: counter.v / 100 });
        },
      }, 0.4);

      // c) At 100%: final glint, then dock into header while the curtain parts
      const t100 = 0.4 + CONFIG.loadDuration + 0.15;
      tl.set(el.sheenBar, { xPercent: -160 }, t100 - 0.05)
        .to(el.sheenBar, { xPercent: 380, duration: 0.8, ease: 'power2.inOut' }, t100)
        .to(el.meter, { opacity: 0, y: 12, duration: 0.4, ease: 'power2.in' }, t100 + 0.3)
        .to(el.dock, {
          x: () => this.dockDelta().x,
          y: () => this.dockDelta().y,
          scale: () => this.dockDelta().scale,
          duration: 1.2,
          ease: 'power3.inOut',
        }, t100 + 0.7)
        .to(el.curtainL, { xPercent: -100, duration: 1.2, ease: 'power4.inOut' }, t100 + 0.8)
        .to(el.curtainR, { xPercent: 100, duration: 1.2, ease: 'power4.inOut' }, t100 + 0.8)
        // swap: real header logo appears, flying medal vanishes
        .add(() => {
          root.classList.add('is-docked');
          gsap.set(el.dock, { opacity: 0 });
        }, t100 + 1.9);

      // d) Hero + header copy stagger in (starts as the curtain opens)
      tl.fromTo(el.reveals,
        { y: 26, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.9, stagger: 0.09, ease: 'power3.out' },
        t100 + 1.15
      );

      tl.add(() => this.finish());

      if (CONFIG.reducedMotion) tl.timeScale(3);   // keep Replay usable, just quicker
    },

    /** Cleanup so the live page has no leftover inline styles or hidden layers. */
    finish() {
      root.classList.remove('is-loading');
      root.classList.add('is-docked');
      gsap.set(el.reveals, { clearProps: 'all' });
      el.loader.hidden = true;
      DeepLink.introFinished();                    // shared ?piece= links open now
    },

    /** Fallback: no GSAP (offline / CDN blocked) → show the page immediately. */
    skip() {
      root.classList.remove('is-loading');
      root.classList.add('is-docked');
      el.loader.hidden = true;
      DeepLink.introFinished();
    },

    /** Interactive 3D tilt + shimmer that follows finger / cursor over the loader. */
    bindTilt() {
      if (!window.gsap) return;
      const opts = { duration: 0.6, ease: 'power3.out' };
      this.tiltX = gsap.quickTo(el.tilt, 'rotationX', opts);
      this.tiltY = gsap.quickTo(el.tilt, 'rotationY', opts);
      this.glareX = gsap.quickTo(el.glare, 'xPercent', opts);
      this.glareY = gsap.quickTo(el.glare, 'yPercent', opts);

      const move = (e) => {
        if (el.loader.hidden) return;
        const nx = (e.clientX / window.innerWidth) * 2 - 1;     // -1 … 1
        const ny = (e.clientY / window.innerHeight) * 2 - 1;
        this.tiltY(nx * 24);
        this.tiltX(-ny * 24);
        this.glareX(nx * 30);
        this.glareY(ny * 30);
      };
      const rest = () => { this.tiltX(0); this.tiltY(0); this.glareX(0); this.glareY(0); };

      el.loader.addEventListener('pointermove', move, { passive: true });
      el.loader.addEventListener('pointerleave', rest);
      el.loader.addEventListener('pointerup', rest);
    },
  };


  /* ==========================================================
     SHARED HELPERS  (Util · Store · Toast · Layers)
     ========================================================== */
  const U = {
    price: (n) => '₹' + Number(n).toLocaleString('en-IN'),
    pad2: (n) => String(n).padStart(2, '0'),
    esc: (s) => String(s).replace(/[&<>"']/g, (m) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[m])),
    isVisible: (n) => n.getClientRects().length > 0,
    smooth: () => (CONFIG.reducedMotion ? 'auto' : 'smooth'),

    /** Tactile press-and-settle (transform only, via WAAPI). */
    tap(node) {
      if (CONFIG.reducedMotion || !node || !node.animate) return;
      node.animate(
        [{ transform: 'scale(1)' }, { transform: 'scale(.93)', offset: .3 }, { transform: 'scale(1.03)', offset: .7 }, { transform: 'scale(1)' }],
        { duration: 380, easing: 'cubic-bezier(.22, 1, .36, 1)' }
      );
    },

    /** Delegated image handling: fade in on load, remove on error so the branded placeholder behind stays visible. */
    imageFallback(container) {
      container.addEventListener('load', (e) => { if (e.target.tagName === 'IMG') e.target.classList.add('is-loaded'); }, true);
      container.addEventListener('error', (e) => { if (e.target.tagName === 'IMG') e.target.remove(); }, true);
    },

    /** Clipboard with a fallback for http:// / older browsers. Resolves true/false. */
    async copy(text) {
      try {
        if (navigator.clipboard && window.isSecureContext) { await navigator.clipboard.writeText(text); return true; }
      } catch (_) { /* fall through to the legacy path */ }
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0;font-size:16px';
      document.body.appendChild(ta);
      ta.select();
      ta.setSelectionRange(0, text.length);
      let ok = false;
      try { ok = document.execCommand('copy'); } catch (_) { ok = false; }
      ta.remove();
      return ok;
    },

    /** Trigger a file download from text / Blob. */
    download(filename, data, type = 'text/plain') {
      const blob = data instanceof Blob ? data : new Blob([data], { type });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    },
  };

  /** Safe localStorage wrapper: private-mode / quota / disabled-storage never throw. */
  const Store = {
    read(key, fallback) {
      try { const raw = localStorage.getItem(key); return raw === null ? fallback : JSON.parse(raw); } catch (_) { return fallback; }
    },
    write(key, value) {
      try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (_) { return false; }
    },
    drop(key) { try { localStorage.removeItem(key); } catch (_) { /* ignore */ } },
    size(key) { try { return (localStorage.getItem(key) || '').length; } catch (_) { return 0; } },
  };

  /** One live-region toast. */
  const Toast = {
    node: null, timer: 0,
    show(message, ms = 2400) {
      this.node = this.node || $('#toast');
      if (!this.node) return;
      this.node.textContent = message;
      this.node.classList.add('is-on');
      clearTimeout(this.timer);
      this.timer = setTimeout(() => this.node.classList.remove('is-on'), ms);
    },
  };

  /**
   * Layers: shared open/close logic for the quick-view, bag and admin overlays.
   * Handles scroll-lock, Esc, focus trap + focus return, and backdrop / [data-close] clicks.
   * The slide / fade itself is pure CSS (transform + opacity) driven by the `.is-open` class.
   */
  const Layers = {
    stack: [],
    FOCUSABLE: 'a[href],button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])',

    create(rootEl, hooks = {}) {
      const layer = {
        root: rootEl, hooks, isOpen: false, returnTo: null,
        open: (trigger) => this.open(layer, trigger),
        close: () => this.close(layer),
      };
      rootEl.addEventListener('click', (e) => { if (e.target.closest('[data-close]')) layer.close(); });
      return layer;
    },

    open(layer, trigger) {
      if (layer.isOpen) return;
      layer.isOpen = true;
      layer.returnTo = trigger || document.activeElement;
      this.stack.push(layer);
      layer.root.setAttribute('aria-hidden', 'false');
      layer.root.classList.add('is-open');
      root.classList.add('is-locked');
      if (layer.hooks.onOpen) layer.hooks.onOpen();
      requestAnimationFrame(() => {
        const target = [...layer.root.querySelectorAll('[data-autofocus]')].find(U.isVisible) || layer.root.querySelector('.x');
        if (target) target.focus({ preventScroll: true });
      });
    },

    close(layer) {
      if (!layer.isOpen) return;
      layer.isOpen = false;
      this.stack = this.stack.filter((l) => l !== layer);
      layer.root.classList.remove('is-open');
      layer.root.setAttribute('aria-hidden', 'true');
      if (!this.stack.length) root.classList.remove('is-locked');
      if (layer.hooks.onClose) layer.hooks.onClose();
      const back = layer.returnTo;
      layer.returnTo = null;
      if (back && back.focus && document.contains(back)) back.focus({ preventScroll: true });
    },

    top() { return this.stack[this.stack.length - 1]; },

    init() {
      document.addEventListener('keydown', (e) => {
        const layer = this.top();
        if (!layer) return;
        if (e.key === 'Escape') { e.preventDefault(); layer.close(); }
        else if (e.key === 'Tab') this.trap(e, layer);
      });
    },

    trap(e, layer) {
      const nodes = [...layer.root.querySelectorAll(this.FOCUSABLE)].filter(U.isVisible);
      if (!nodes.length) return;
      const first = nodes[0], last = nodes[nodes.length - 1];
      if (!layer.root.contains(document.activeElement) || (e.shiftKey && document.activeElement === first)) {
        e.preventDefault(); (e.shiftKey ? last : first).focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault(); first.focus();
      }
    },
  };

  /* ==========================================================
     CLOUD  (Supabase: products table + public image bucket)
     - Cloud.enabled  → both keys are filled in CONFIG.
     - Cloud.status   → 'local' (no keys) · 'live' (last request worked) · 'offline' (keys set, but unreachable).
     - Every call returns { ok, data } or { ok:false, msg } with a human-readable message, so the UI never has to
       deal with raw errors. Nothing here ever throws.
     - Table columns:  id · title · category · price · size · condition · fit · images (jsonb) · is_sold_out · created_at
     ========================================================== */
  const Cloud = {
    enabled: false,
    sb: null,
    status: 'local',
    lastSync: null,
    channel: null,
    session: null,         // Supabase Auth session of the signed-in OWNER (null for every customer)
    authReady: Promise.resolve(),

    init() {
      const url = String(CONFIG.supabaseUrl || '').trim().replace(/\/+$/, '');
      const key = String(CONFIG.supabaseAnonKey || '').trim();
      this.enabled = /^https?:\/\//i.test(url) && key.length > 0;
      if (!this.enabled) return;                                   // blank keys → Local Preview Mode
      this.status = 'offline';                                     // until the first request succeeds
      try {
        this.sb = window.supabase.createClient(url, key, {
          // persistSession: the owner stays signed in across refreshes until LOCK. Customers never have a session.
          auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false, storageKey: CONFIG.authStorageKey },
        });
        this.authReady = this.startAuth();
      } catch (err) { console.warn('[Thrift Uncle] Supabase could not start:', err); }
    },

    /* ----- owner auth (Supabase Auth: email + password) ----- */
    /** Restore a saved owner session, then keep `session` in sync with Supabase (refresh / sign-out elsewhere). */
    async startAuth() {
      try {
        const { data } = await this.sb.auth.getSession();
        this.session = (data && data.session) || null;
        if (this.session && (await this.sb.rpc('is_store_owner')).data === false) await this.signOut();
      } catch (_) { this.session = null; }
      this.sb.auth.onAuthStateChange((_event, session) => {
        if (this.verifying) return;                               // not trusted until is_store_owner() passes
        this.session = session || null;
        setTimeout(() => Admin.onAuthChange(), 0);                 // defer: never await Supabase inside this callback
      });
      Admin.onAuthChange();
    },

    async signIn(email, password) {
      if (!this.sb) return { ok: false, msg: 'Cloud library did not load. Check your internet and refresh the page.' };
      this.verifying = true;
      try {
        const { data, error } = await this.timeout(this.sb.auth.signInWithPassword({ email, password }), 15000);
        if (error) throw error;
        const owner = await this.timeout(this.sb.rpc('is_store_owner'), 15000);
        if (owner.data !== true) { await this.signOut(); return { ok: false, msg: 'This account is not a store owner.' }; }
        this.session = data.session;
        return { ok: true };
      } catch (err) { await this.signOut(); return { ok: false, msg: this.explainAuth(err) }; }
      finally { this.verifying = false; }
    },

    /** LOCK: the screen locks instantly; the sign-out request finishes in the background. */
    signOut() {
      this.session = null;
      if (!this.sb) return Promise.resolve();
      const wipe = () => { try { localStorage.removeItem(CONFIG.authStorageKey); } catch (_) { /* ignore */ } };
      // scope:'local' = lock THIS device only (your phone locking won't kick your laptop out)
      return this.timeout(this.sb.auth.signOut({ scope: 'local' }), 8000)
        .then((r) => { if (r && r.error) wipe(); })
        .catch(wipe);                                              // offline? still make sure the saved session is gone
    },

    explainAuth(err) {
      const m = String((err && err.message) || err || '');
      if (/invalid login credentials|invalid email or password/i.test(m)) return 'Wrong email or password.';
      if (/email not confirmed/i.test(m)) return 'This email is not confirmed yet. In Supabase open Authentication → Users and confirm it.';
      if (/rate limit|too many/i.test(m)) return 'Too many attempts. Wait a minute and try again.';
      if (/failed to fetch|networkerror|load failed|timed out/i.test(m)) return 'Could not reach the cloud. Check your internet and try again.';
      return 'Could not sign in: ' + (m || 'unknown error');
    },

    /** Every write needs the owner session. RLS enforces it on the server; this just gives a clean message first. */
    requireOwner() {
      return this.session ? null : { ok: false, msg: 'Your owner session ended. Tap LOCK, then sign in again.' };
    },

    /* ----- plumbing ----- */
    timeout(promise, ms = 12000) {
      let t;
      const clock = new Promise((_, rej) => { t = setTimeout(() => rej(new Error('Timed out. Check your connection.')), ms); });
      return Promise.race([promise, clock]).finally(() => clearTimeout(t));
    },

    /** Run one Supabase request safely. `task` receives the client and returns a { data, error } thenable. */
    async call(task, ms) {
      if (!this.sb) return { ok: false, msg: 'Cloud library did not load. Check your internet and refresh the page.' };
      try {
        const { data, error } = await this.timeout(task(this.sb), ms);
        if (error) throw error;
        return { ok: true, data };
      } catch (err) {
        console.warn('[Thrift Uncle] cloud error:', err);
        return { ok: false, msg: this.explain(err) };
      }
    },

    /** Turn Supabase / network errors into one plain sentence for the owner. */
    explain(err) {
      const m = String((err && err.message) || err || '');
      const code = String((err && (err.code || err.statusCode)) || '');
      if (code === '23505') return 'That item ID already exists. Refresh the catalogue and try again.';
      if (/row-level security|violates row|permission denied|not authorized|unauthorized/i.test(m) || ['42501', '401', '403'].includes(code))
        return 'Supabase blocked this change. Tap LOCK and sign in again. If it keeps happening, re-run the SQL from README step 4.';
      if (/bucket not found/i.test(m)) return `Storage bucket "${CONFIG.storageBucket}" was not found. Re-run the SQL from README step 4.`;
      if (/does not exist|could not find the table|schema cache/i.test(m)) return `The "${CONFIG.supabaseTable}" table was not found. Run the SQL from README step 4.`;
      if (/failed to fetch|networkerror|load failed|timed out/i.test(m)) return 'Could not reach the cloud. Check your internet and try again.';
      return 'Cloud error: ' + (m || 'unknown');
    },

    /* ----- row mapping (JS camelCase ↔ SQL snake_case) ----- */
    toRow(p) {
      return { id: p.id, title: p.title, category: p.category, price: p.price, size: p.size, condition: p.condition, fit: p.fit, images: p.images, is_sold_out: !!p.isSoldOut };
    },
    fromRow(r) {
      return { id: r.id, title: r.title, category: r.category, price: r.price, size: r.size, condition: r.condition, fit: r.fit, images: r.images, isSoldOut: !!r.is_sold_out };
    },

    /* ----- products table ----- */
    fetchAll() {
      return this.call((sb) => sb.from(CONFIG.supabaseTable).select('*').order('created_at', { ascending: false }));
    },
    async insert(product) {
      const g = this.requireOwner(); if (g) return g;
      const r = await this.call((sb) => sb.from(CONFIG.supabaseTable).insert(this.toRow(product)).select('id'));
      return r.ok && !(r.data && r.data.length) ? { ok: false, msg: 'Supabase blocked this change. Tap LOCK and sign in again, or re-run the SQL from README step 4.' } : r;
    },
    /** Bulk insert (seeding). created_at is staggered so the cloud order matches the order of the list. */
    async insertMany(list) {
      const g = this.requireOwner(); if (g) return g;
      const base = Date.now();
      const rows = list.map((p, i) => ({ ...this.toRow(p), created_at: new Date(base - i * 1000).toISOString() }));
      return this.call((sb) => sb.from(CONFIG.supabaseTable).insert(rows).select('id'));
    },
    async update(id, patch) {
      const g = this.requireOwner(); if (g) return g;
      // .select() lets us notice a silent RLS block (0 rows changed, no error)
      const r = await this.call((sb) => sb.from(CONFIG.supabaseTable).update(patch).eq('id', id).select('id'));
      return r.ok && !(r.data && r.data.length) ? { ok: false, msg: 'Nothing was updated. The item may be gone, or your owner session ended (tap LOCK and sign in again).' } : r;
    },
    async remove(product) {
      const g = this.requireOwner(); if (g) return g;
      const r = await this.call((sb) => sb.from(CONFIG.supabaseTable).delete().eq('id', product.id).select('id'));
      if (!r.ok) return r;
      if (!(r.data && r.data.length)) return { ok: false, msg: 'Nothing was deleted. Your owner session may have ended (tap LOCK and sign in again).' };
      this.removeFiles(product.images);                            // best-effort photo clean-up, never blocks
      return r;
    },

    /* ----- photo storage ----- */
    pathFromUrl(url) {
      const marker = `/storage/v1/object/public/${CONFIG.storageBucket}/`;
      const i = String(url).indexOf(marker);
      if (i < 0) return null;                                      // Unsplash / pasted links are not ours to delete
      try { return decodeURIComponent(url.slice(i + marker.length).split('?')[0]); } catch (_) { return null; }
    },
    removeFiles(urls) {
      const paths = (urls || []).map((u) => this.pathFromUrl(u)).filter(Boolean);
      if (!paths.length) return Promise.resolve();
      return this.call((sb) => sb.storage.from(CONFIG.storageBucket).remove(paths)).then(() => {});
    },
    /** Upload one compressed JPEG blob → { ok, url } (permanent public URL). */
    async uploadPhoto(productId, blob, n) {
      const g = this.requireOwner(); if (g) return g;
      const path = `${productId}/${Date.now().toString(36)}-${n + 1}.jpg`;
      const r = await this.call((sb) => sb.storage.from(CONFIG.storageBucket)
        .upload(path, blob, { contentType: 'image/jpeg', cacheControl: '31536000', upsert: false }), 60000);
      if (!r.ok) return r;
      const { data } = this.sb.storage.from(CONFIG.storageBucket).getPublicUrl(path);
      return { ok: true, url: data.publicUrl };
    },

    /** Live updates: when the owner changes something, every open customer page re-syncs (Supabase Realtime, optional). */
    subscribe(onChange) {
      if (!this.sb || this.channel) return;
      try {
        this.channel = this.sb.channel('thriftuncle-products')
          .on('postgres_changes', { event: '*', schema: 'public', table: CONFIG.supabaseTable }, onChange)
          .subscribe();
      } catch (_) { /* realtime is a bonus; the page still re-syncs on load and when the tab regains focus */ }
    },
  };

  /* ==========================================================
     CART  (state + events + WhatsApp message builder)
     - Items are 1-of-1, so each product can only be in the bag once.
     - Every change fires  document → "cart:change" { detail: { items } }
       so the grid buttons, quick-view and bag drawer all stay in sync without coupling.
     - Item ids are remembered in localStorage so a refresh doesn't empty the bag.
     ========================================================== */
  const Cart = {
    items: [],

    has(id) { return this.items.some((p) => p.id === id); },
    add(product) {
      const current = Shop.get(product.id);
      if (!current || current.isSoldOut || this.has(current.id)) return false;
      this.items.push(current);
      this._changed(true);
      return true;
    },
    remove(id) {
      if (!this.has(id)) return;
      this.items = this.items.filter((p) => p.id !== id);
      this._changed(true);
    },
    clear() { this.items = []; this._changed(false); },
    total() { return this.items.reduce((sum, p) => sum + p.price, 0); },

    /** Rebuild from saved ids (called once at boot, after the catalogue is loaded). */
    restored: false,
    restore() {
      this.restored = true;
      const ids = Store.read(CONFIG.keys.cart, []);
      if (!Array.isArray(ids)) return;
      this.items = ids.map((id) => Shop.get(id)).filter((p) => p && !p.isSoldOut);
      this._changed(false);
    },

    /** After the catalogue changes (Admin): drop anything deleted / sold, re-point the rest. Returns how many were dropped. */
    sync() {
      const next = this.items.map((p) => Shop.get(p.id)).filter((p) => p && !p.isSoldOut);
      const dropped = this.items.length - next.length;
      this.items = next;
      this._changed(false);
      return dropped;
    },

    /** Updates the header badge + its accessible label. */
    setCount(n) {
      el.cartCount.textContent = n;
      el.cartBtn.setAttribute('aria-label', `Open cart, ${n} item${n === 1 ? '' : 's'}`);
    },

    _changed(pop) {
      this.setCount(this.items.length);
      Store.write(CONFIG.keys.cart, this.items.map((p) => p.id));
      if (pop && !CONFIG.reducedMotion && el.cartCount.animate) {
        el.cartCount.animate(
          [{ transform: 'scale(1)' }, { transform: 'scale(1.4)' }, { transform: 'scale(1)' }],
          { duration: 360, easing: 'cubic-bezier(.22, 1, .36, 1)' }
        );
      }
      document.dispatchEvent(new CustomEvent('cart:change', { detail: { items: [...this.items] } }));
    },

    /** Clean, itemised receipt (WhatsApp renders *bold*). `c` = { name, city, ig } */
    message(c) {
      const line = '────────────────';
      const out = ['*THRIFT UNCLE — NEW ORDER*', line];
      this.items.forEach((p, i) => {
        out.push(`${i + 1}. *${p.title}*`);
        out.push(`    Size ${p.size} | Cond ${p.condition} | ${U.price(p.price)}`);
        out.push(`    Ref: ${p.id}`);
      });
      out.push(line);
      out.push(`*TOTAL: ${U.price(this.total())}*  (${this.items.length} piece${this.items.length === 1 ? '' : 's'}, all 1 of 1)`);
      const rw = Rewards.active();
      if (rw) out.push(`Reward: ${Rewards.LABEL[rw.prize]} (${rw.code}, to be verified)`, `*PAYABLE: ${U.price(this.total() - rw.amount_off)}*`);
      out.push(line);
      out.push('*CUSTOMER*');
      out.push(`Name: ${c.name}`);
      out.push(`Delivery: ${c.city}`);
      if (c.ig) out.push(`Instagram: @${c.ig}`);
      out.push('', 'Please confirm availability + payment details. Thank you!');
      return out.join('\n');
    },

    whatsappURL(c) {
      const number = String(CONFIG.whatsappNumber).replace(/\D/g, '');
      return `https://wa.me/${number}?text=${encodeURIComponent(this.message(c))}`;
    },
  };

  /* ==========================================================
     SHOP  (catalogue data, product grid, filters, scroll reveal)
     - `products` below is the SEED catalogue that ships with the site.
     - CLOUD MODE (Supabase keys set): the live `products` table is the source of truth. The last good copy is cached
       in localStorage so the grid paints instantly and still works offline. The seed is only used by the
       "SEED STARTER ITEMS TO CLOUD" button.
     - LOCAL PREVIEW MODE (no keys): the Admin's saved catalogue (localStorage) replaces the seed on this browser.
     ========================================================== */
  const Shop = {
    /* ---- Product data ----------------------------------------------------------------------
       category: jackets | tees | hoodies | bottoms        price: plain number (INR)
       images:   2–3 photos per piece (front, back, detail). First = cover. Paths ("images/x.jpg") or URLs.
       fit:      optional fit / measurement note shown in Quick-View
       The photos below are Unsplash PLACEHOLDERS — swap for your own anytime.                    */
    products: [
      { id: 'tu-001', title: 'Vintage Carhartt Work Jacket', category: 'jackets', price: 4299, size: 'L', condition: '9/10', isSoldOut: false,
        fit: 'Boxy workwear cut with a roomy chest. Runs about one size up. Exact measurements on request via WhatsApp.',
        images: [
          'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.6&fp-z=2.2&q=70',
        ] },
      { id: 'tu-002', title: 'Heavyweight Washed Graphic Tee', category: 'tees', price: 1299, size: 'XL', condition: '9.5/10', isSoldOut: false,
        fit: 'Heavy cotton, oversized drop-shoulder fit. Sun-faded wash on the graphic is natural.',
        images: [
          'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=640&q=70',
        ] },
      { id: 'tu-003', title: 'Distressed Y2K Cargo Pants', category: 'bottoms', price: 2499, size: 'M', condition: '8.5/10', isSoldOut: true,
        fit: 'Relaxed baggy leg with deep cargo pockets. Distressing at the hems is original.',
        images: [
          'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1604176354204-9268737828e4?auto=format&fit=crop&w=640&q=70',
        ] },
      { id: 'tu-004', title: 'Oversized Boxy Hoodie', category: 'hoodies', price: 2199, size: 'L', condition: '9.5/10', isSoldOut: false,
        fit: 'Cropped, boxy and wide through the body. Heavy fleece with a double-layer hood.',
        images: [
          'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.35&fp-z=2.2&q=70',
        ] },
      { id: 'tu-005', title: 'Racing Leather Bomber', category: 'jackets', price: 6999, size: 'L', condition: '9/10', isSoldOut: true,
        fit: 'Slim through the body, short bomber length. Real leather with natural creasing.',
        images: [
          'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1591047139829-d91aecb6caea?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1551028719-00167b16eac5?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.55&fp-z=2.2&q=70',
        ] },
      { id: 'tu-006', title: 'Faded Bootleg Tour Tee', category: 'tees', price: 1599, size: 'M', condition: '9/10', isSoldOut: false,
        fit: 'Standard boxy tee fit, a touch cropped. Single-stitch hem, authentic fade.',
        images: [
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1503342217505-b0a15ec3261c?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1521572163474-6864f9cf17ab?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.4&fp-z=2.2&q=70',
        ] },
      { id: 'tu-007', title: 'Heavy Fleece Zip Hoodie', category: 'hoodies', price: 2799, size: 'XL', condition: '9/10', isSoldOut: false,
        fit: 'Thick brushed fleece, full zip, relaxed through the body. Sleeves run long.',
        images: [
          'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1556821840-3a63f95609a7?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1576871337632-b9aef4c17ab9?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.4&fp-z=2.2&q=70',
        ] },
      { id: 'tu-008', title: 'Washed Baggy Carpenter Denim', category: 'bottoms', price: 2899, size: 'XL', condition: '9.5/10', isSoldOut: false,
        fit: 'Wide, baggy carpenter cut with hammer loop. Heavy denim, faded naturally.',
        images: [
          'https://images.unsplash.com/photo-1604176354204-9268737828e4?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1542272604-787c3835535d?auto=format&fit=crop&w=640&q=70',
          'https://images.unsplash.com/photo-1604176354204-9268737828e4?auto=format&fit=crop&w=640&h=800&crop=focalpoint&fp-x=.5&fp-y=.6&fp-z=2.2&q=70',
        ] },
    ],

    CATEGORIES: ['combos', 'jackets', 'tees', 'hoodies', 'sweatshirts', 'sweaters', 'bottoms', 'pants', 'caps', 'shoes'],
    seed: [],
    active: 'all',
    cards: [],
    io: null,
    synced: true,          // false until the first live catalogue answer arrives (cloud mode); DeepLink waits for it
    loading: false,        // cloud mode: waiting for the very first catalogue (nothing cached yet)
    failed: false,         // cloud mode: could not load anything at all
    syncing: null,         // in-flight sync promise (so overlapping refreshes share one request)
    rtTimer: 0,

    EMPTY_MSG: 'Nothing in this section right now.<br>The next drop is coming.',

    init() {
      this.grid = $('#productGrid');
      this.filters = $('#filters');
      this.scroller = this.filters ? this.filters.querySelector('.filters__scroll') : null;
      this.countEl = $('#archiveCount');
      this.emptyEl = $('#gridEmpty');
      if (!this.grid) return;

      this.seed = JSON.parse(JSON.stringify(this.products));   // pristine copy (used for cloud seeding)
      this.synced = !Cloud.enabled;
      this.load();
      U.imageFallback(this.grid);
      this.setupReveal();
      this.bindEvents();
      this.render();
      this.applyFilter('all');

      // Cloud mode: a customer who returns to a long-open tab quietly gets the latest catalogue
      if (Cloud.enabled) {
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible' && (!Cloud.lastSync || Date.now() - Cloud.lastSync > CONFIG.syncStaleMs)) this.syncCloud({ silent: true });
        });
      }
    },

    /* ---------- data layer ---------- */
    /** Coerce any product (old M2 shape with `image`, or hand-edited JSON) into the current shape. */
    normalize(raw) {
      const images = Array.isArray(raw.images) ? raw.images.filter(Boolean).map(String) : (raw.image ? [String(raw.image)] : []);
      return {
        id: String(raw.id),
        title: String(raw.title || 'Untitled piece'),
        category: this.CATEGORIES.includes(raw.category) ? raw.category : 'tees',
        price: Math.max(0, Math.round(Number(raw.price) || 0)),
        size: String(raw.size || '—'),
        condition: String(raw.condition || '—'),
        fit: String(raw.fit || ''),
        isSoldOut: !!raw.isSoldOut,
        images,
      };
    },

    /** Cloud mode → last cached cloud copy (or nothing yet). Local mode → saved Admin catalogue wins over the seed; an empty saved list is respected. */
    load() {
      if (Cloud.enabled) {
        const cached = Store.read(CONFIG.keys.cloudCache, null);
        this.products = Array.isArray(cached) ? cached.map((p) => this.normalize(p)) : [];
        this.loading = !Array.isArray(cached);                   // no cache yet → show "Loading the drop…" until the cloud answers
        return;
      }
      const saved = Store.read(CONFIG.keys.products, null);
      const source = Array.isArray(saved) ? saved : this.seed;
      this.products = source.map((p) => this.normalize(p));
    },
    /** Persist the current list: cloud cache (never fatal if full) or the local catalogue. */
    save() { return Store.write(Cloud.enabled ? CONFIG.keys.cloudCache : CONFIG.keys.products, this.products); },
    /** Re-read the local catalogue (Local Preview Mode "refresh"). */
    reloadLocal() { this.load(); this.refresh(); },

    get(id) { return this.products.find((p) => p.id === id); },
    nextId() {
      const max = Math.max(0, ...this.products.map((p) => parseInt(String(p.id).replace(/\D/g, ''), 10) || 0));
      return 'tu-' + String(max + 1).padStart(3, '0');
    },

    /* ---------- cloud sync ---------- */
    /** Pull the live catalogue. Re-draws only when something actually changed. Resolves { ok } or { ok:false, msg }. */
    syncCloud({ silent = false } = {}) {
      if (!Cloud.enabled) return Promise.resolve({ ok: true });
      if (this.syncing) return this.syncing;
      this.syncing = (async () => {
        const res = await Cloud.fetchAll();
        this.syncing = null;
        const wasLoading = this.loading;
        this.loading = false;

        if (!res.ok) {
          Cloud.status = 'offline';
          this.failed = !this.products.length;
          if (wasLoading) this.applyFilter(this.active);           // swap "Loading…" for the right message
          Admin.onCatalogChange();
          if (!silent) Toast.show(res.msg, 3600);
          this.synced = true;
          DeepLink.tryOpen();
          return { ok: false, msg: res.msg };
        }

        Cloud.status = 'live';
        Cloud.lastSync = new Date();
        this.failed = false;
        const list = res.data.map((r) => this.normalize(Cloud.fromRow(r)));
        const changed = JSON.stringify(list) !== JSON.stringify(this.products);
        if (changed) { this.products = list; this.save(); }
        if (!Cart.restored) Cart.restore();                        // bag waits for the first real catalogue
        if (changed || wasLoading) this.refresh(); else Admin.onCatalogChange();
        this.synced = true;
        DeepLink.tryOpen();                                        // a shared ?piece= link may have been waiting for this
        Cloud.subscribe(() => {                                    // owner changed something → re-sync (debounced)
          clearTimeout(this.rtTimer);
          this.rtTimer = setTimeout(() => this.syncCloud({ silent: true }), 500);
        });
        return { ok: true };
      })();
      return this.syncing;
    },

    /* Mutations used by the Admin panel. Each resolves { ok } or { ok:false, msg }.
       Cloud mode: the cloud is written FIRST, the screen only changes once it succeeded (no phantom items).
       Local mode: written to localStorage, rolled back if the browser storage is full. */
    async add(product) {
      if (Cloud.enabled) {
        const r = await Cloud.insert(product);
        if (!r.ok) return r;
      }
      this.products.unshift(product);
      if (!this.save() && !Cloud.enabled) { this.products.shift(); return { ok: false, msg: this.FULL_MSG }; }
      this.refresh();
      return { ok: true };
    },
    async setSold(id, sold) {
      if (!this.get(id)) return { ok: false, msg: 'Item not found.' };
      if (Cloud.enabled) {
        const r = await Cloud.update(id, { is_sold_out: sold });
        if (!r.ok) return r;
      }
      const p = this.get(id);                                      // re-fetch: a background sync may have replaced the object
      if (!p) return { ok: true };
      const before = p.isSoldOut;
      p.isSoldOut = sold;
      if (!this.save() && !Cloud.enabled) { p.isSoldOut = before; return { ok: false, msg: this.FULL_MSG }; }
      this.refresh();
      return { ok: true };
    },
    async remove(id) {
      const target = this.get(id);
      if (!target) return { ok: false, msg: 'Item not found.' };
      if (Cloud.enabled) {
        const r = await Cloud.remove(target);
        if (!r.ok) return r;
      }
      const i = this.products.findIndex((p) => p.id === id);
      if (i < 0) return { ok: true };
      const [gone] = this.products.splice(i, 1);
      if (!this.save() && !Cloud.enabled) { this.products.splice(i, 0, gone); return { ok: false, msg: this.FULL_MSG }; }
      this.refresh();
      return { ok: true };
    },
    FULL_MSG: 'Browser storage is full. Remove an item or some photos, or paste image paths instead of uploading.',

    /** Re-draw everything that depends on the catalogue. */
    refresh() {
      this.render();
      this.applyFilter(this.active);
      const dropped = Cart.sync();
      QuickView.onCatalogChange();
      Admin.onCatalogChange();
      if (dropped) Toast.show(`${dropped} item${dropped === 1 ? '' : 's'} removed from the bag (no longer available)`);
    },

    /* ---------- render ---------- */
    comboPieces(fit) {
      return String(fit || '').split(/\s*[•+]\s*/).map((part) => {
        const match = part.trim().match(/^(.*?)\s+\((.*?)\)$/);
        return match ? { name: match[1].trim(), size: match[2].trim() } : null;
      }).filter((piece) => piece && piece.name && piece.size);
    },

    cardHTML(p) {
      const sold = p.isSoldOut;
      const n = p.images.length;
      const title = U.esc(p.title);
      const comboPieces = p.category === 'combos' ? this.comboPieces(p.fit) : [];
      const comboPills = comboPieces.length
        ? comboPieces.map((piece) => `<span class="combo-pill"><b>${U.esc(piece.name)}</b><i>•</i>${U.esc(piece.size)}</span>`).join('')
        : '<span class="combo-pill combo-pill--muted">PIECE SIZES ON REQUEST</span>';
      return `
      <article class="card${sold ? ' is-sold' : ''}" data-id="${U.esc(p.id)}" data-cat="${p.category}">
        <button class="card__media" type="button" data-open="${U.esc(p.id)}" aria-label="Quick view: ${title}">
          <span class="card__ph" aria-hidden="true"><img src="logo.png" alt="" draggable="false"><span>${p.category.toUpperCase()}</span></span>
          ${n ? `<img class="card__img" src="${U.esc(p.images[0])}" alt="" width="640" height="800" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}
          <span class="tag tag--status ${sold ? 'tag--sold' : 'tag--one'}">${sold ? 'SOLD OUT' : p.category === 'combos' ? 'FULL FIT • COMBO' : '1 OF 1'}</span>
          ${p.category === 'combos' ? '' : `<span class="tag tag--size">SIZE ${U.esc(p.size)}</span>`}
          ${n > 1 ? `<span class="tag tag--count" aria-label="${n} photos">1/${n}</span>` : ''}
        </button>
        <div class="card__body">
          <h3 class="card__title"><button class="card__titlebtn" type="button" data-open="${U.esc(p.id)}">${title}</button></h3>
          ${p.category === 'combos' ? `<div class="combo-pills" aria-label="Combo pieces">${comboPills}</div>` : ''}
          <div class="card__row">
            <span class="card__price">${U.price(p.price)}</span>
            <span class="card__cond">COND ${U.esc(p.condition)}</span>
          </div>
          <button class="abtn" type="button" data-add="${U.esc(p.id)}"${sold ? ' disabled aria-disabled="true"' : ''}>
            <span class="abtn__label">${sold ? 'CLAIMED' : 'ADD TO BAG +'}</span>
          </button>
        </div>
      </article>`;
    },

    render() {
      if (this.io) this.io.disconnect();                        // stale cards are about to be replaced
      this.grid.innerHTML = this.products.map((p) => this.cardHTML(p)).join('');
      this.cards = [...this.grid.querySelectorAll('.card')];
      this.syncButtons();
      Hero.update();                                            // live "x/y pieces available" badge follows every catalogue change
    },

    /* ---------- scroll reveal: ONE observer, each card revealed once ---------- */
    setupReveal() {
      if (!('IntersectionObserver' in window)) return;
      this.io = new IntersectionObserver((entries) => {
        let i = 0;
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return;
          const card = entry.target;
          card.style.setProperty('--d', `${Math.min(i++, 5) * 0.07}s`);   // gentle stagger within a batch
          card.classList.add('is-visible');
          this.io.unobserve(card);
        });
      }, { rootMargin: '0px 0px -6% 0px', threshold: 0.08 });
    },

    /** Re-arm a card so it fades/slides in again (used when a filter shows it). */
    replay(card) {
      card.classList.remove('is-visible');
      void card.offsetWidth;                       // flush so the transition restarts
      if (this.io) { this.io.unobserve(card); this.io.observe(card); }
      else card.classList.add('is-visible');
    },

    /* ---------- filtering ---------- */
    applyFilter(cat) {
      this.active = cat;
      let shown = 0;
      this.cards.forEach((card) => {
        const match = cat === 'all' || card.dataset.cat === cat;
        card.hidden = !match;
        if (match) { shown++; this.replay(card); }
        else if (this.io) this.io.unobserve(card);
      });
      this.countEl.textContent = U.pad2(shown);
      if (this.emptyEl) {
        this.emptyEl.hidden = shown > 0;
        this.emptyEl.innerHTML = this.loading ? 'Loading the drop…'
          : this.failed ? 'Couldn\u2019t load the drop.<br>Check your connection and refresh.'
          : this.EMPTY_MSG;
      }

      this.filters.querySelectorAll('.pill').forEach((pill) => {
        const on = pill.dataset.filter === cat;
        pill.classList.toggle('is-active', on);
        pill.setAttribute('aria-pressed', on);
        // M3 FIX: centre the pill by scrolling ONLY the pill strip. scrollIntoView() could also nudge the
        // page sideways on mobile, which is one of the causes of the bottom scrollbar.
        if (on && this.scroller) {
          const left = Math.max(0, pill.offsetLeft - (this.scroller.clientWidth - pill.offsetWidth) / 2);
          this.scroller.scrollTo({ left, behavior: U.smooth() });
        }
      });
    },

    /* ---------- cart wiring ---------- */
    syncButtons() {
      this.grid.querySelectorAll('[data-add]:not(:disabled)').forEach((btn) => {
        const inBag = Cart.has(btn.dataset.add);
        btn.classList.toggle('is-added', inBag);
        btn.setAttribute('aria-pressed', inBag);
        btn.title = inBag ? 'Tap to remove from bag' : '';
        btn.querySelector('.abtn__label').textContent = inBag ? 'IN BAG ✓' : 'ADD TO BAG +';
      });
    },

    bindEvents() {
      this.filters.addEventListener('click', (e) => {
        const pill = e.target.closest('.pill');
        if (pill && pill.dataset.filter !== this.active) this.applyFilter(pill.dataset.filter);
      });

      this.grid.addEventListener('click', (e) => {
        // Tap the photo or the title → Quick-View
        const opener = e.target.closest('[data-open]');
        if (opener) { QuickView.open(opener.dataset.open, opener); return; }

        const btn = e.target.closest('[data-add]');
        if (!btn || btn.disabled) return;
        const product = this.get(btn.dataset.add);
        if (!product || product.isSoldOut) return;
        U.tap(btn);
        if (Cart.has(product.id)) Cart.remove(product.id);
        else if (Cart.add(product)) Toast.show('Added to your bag');
      });

      // Single source of truth: any cart change (grid, quick-view, bag drawer) refreshes buttons
      document.addEventListener('cart:change', () => this.syncButtons());
    },
  };

  /* ==========================================================
     HERO  (live drop counter in the hero badge)
     "● DROP #01 LIVE • 6/8 PIECES AVAILABLE" — recomputed from Shop.products on every catalogue change,
     so marking SOLD OUT / adding a piece (here or from another device via realtime) updates it automatically.
     States → CSS:  live (pulsing dot) · low (≤ 2 left, faster pulse) · out (dim dot) · default (no catalogue yet).
     ========================================================== */
  const Hero = {
    DEFAULT_TEXT: '1 OF 1 CURATED ARCHIVE • INDIA',
    last: '',

    update() {
      this.badge = this.badge || $('#dropBadge');
      this.textEl = this.textEl || $('#dropBadgeText');
      if (!this.badge || !this.textEl) return;

      const total = Shop.products.length;
      const avail = Shop.products.filter((p) => !p.isSoldOut).length;
      const n = U.pad2(CONFIG.dropNumber);
      let state = 'default', text = this.DEFAULT_TEXT;
      if (total) {
        state = avail === 0 ? 'out' : avail <= 2 ? 'low' : 'live';
        text = avail === 0 ? `DROP #${n} SOLD OUT • 0/${total} PIECES AVAILABLE` : `DROP #${n} LIVE • ${avail}/${total} PIECES AVAILABLE`;
      }

      this.badge.dataset.state = state;
      if (text === this.last) return;
      const animate = !!this.last && !CONFIG.reducedMotion && this.textEl.animate;
      this.last = text;
      this.textEl.textContent = text;
      if (animate) {                                           // tiny settle-in on change (opacity + transform only)
        this.textEl.animate(
          [{ opacity: 0, transform: 'translateY(5px)' }, { opacity: 1, transform: 'none' }],
          { duration: 420, easing: 'cubic-bezier(.22, 1, .36, 1)' }
        );
      }
    },
  };

  /* ==========================================================
     DEEP LINK  (?piece=tu-001 → opens that piece's Quick-View right after the intro)
     - Waits for BOTH the intro to finish and the catalogue to be known. In cloud mode a brand-new piece may not be
       in a visitor's cached copy yet, so a miss waits for the first live answer before giving up.
     - Only ids made of letters / digits / - / _ are accepted (anything else is ignored).
     ========================================================== */
  const DeepLink = {
    id: null, introDone: false, done: false,

    init() {
      let raw = '';
      try { raw = new URLSearchParams(window.location.search).get('piece') || ''; } catch (_) { raw = ''; }
      this.id = /^[\w-]{1,40}$/.test(raw) ? raw : null;
    },

    /** Public share URL for a piece (works on a domain, on localhost and from a file). */
    url(id) { return window.location.href.split(/[?#]/)[0] + '?piece=' + encodeURIComponent(id); },

    introFinished() { this.introDone = true; this.tryOpen(); },

    tryOpen() {
      if (!this.id || this.done || !this.introDone) return;
      const piece = Shop.get(this.id);
      if (!piece && !Shop.synced) return;                      // might still arrive with the live catalogue
      this.done = true;
      try { window.history.replaceState(null, '', window.location.pathname + window.location.hash); } catch (_) { /* file:// etc. */ }
      if (piece) QuickView.open(piece.id);
      else Toast.show('That piece is no longer in the drop.', 3600);
    },
  };

  /* ==========================================================
     QUICK-VIEW  (multi-photo gallery + details + add to bag)
     Gallery = native scroll-snap (swipe) → one IntersectionObserver reports which slide is showing.
     No touchmove / scroll listeners, nothing runs while the sheet is closed.
     ========================================================== */
  const QuickView = {
    layer: null, product: null, index: 0, io: null,

    init() {
      const rootEl = $('#quickView');
      if (!rootEl) return;
      this.rootEl = rootEl;
      const q = (s) => rootEl.querySelector(s);
      Object.assign(this, {
        track: q('#qvTrack'), thumbs: q('#qvThumbs'), dots: q('#qvDots'), count: q('#qvCount'), status: q('#qvStatus'),
        eyebrow: q('#qvEyebrow'), title: q('#qvTitle'), size: q('#qvSize'), cond: q('#qvCond'), cat: q('#qvCat'),
        fit: q('#qvFit'), price: q('#qvPrice'), addBtn: q('#qvAdd'), bagBtn: q('#qvBag'), prev: q('#qvPrev'), next: q('#qvNext'), shareBtn: q('#qvShare'),
      });

      this.layer = Layers.create(rootEl, { onClose: () => this.teardown() });
      U.imageFallback(this.track);
      U.imageFallback(this.thumbs);

      this.prev.addEventListener('click', () => this.go(this.index - 1));
      this.next.addEventListener('click', () => this.go(this.index + 1));
      this.thumbs.addEventListener('click', (e) => { const t = e.target.closest('[data-i]'); if (t) this.go(+t.dataset.i); });
      rootEl.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); this.go(this.index - 1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); this.go(this.index + 1); }
      });

      this.addBtn.addEventListener('click', () => this.toggleBag());
      this.shareBtn.addEventListener('click', () => this.share());
      this.bagBtn.addEventListener('click', () => { this.layer.close(); Bag.layer.open(el.cartBtn); });
      document.addEventListener('cart:change', () => this.syncCTA());
    },

    open(id, trigger) {
      const p = Shop.get(id);
      if (!p || !this.layer) return;
      this.product = p;
      this.index = 0;

      const imgs = p.images.length ? p.images : [''];            // no photos → branded placeholder slide
      const n = imgs.length;
      const comboPieces = p.category === 'combos' ? Shop.comboPieces(p.fit) : [];
      this.eyebrow.textContent = `${p.category.toUpperCase()} • ARCHIVE PIECE`;
      this.title.textContent = p.title;
      this.size.textContent = p.category === 'combos' ? 'MULTI-PIECE SET' : p.size;
      this.cond.textContent = p.condition;
      this.cat.textContent = p.category.charAt(0).toUpperCase() + p.category.slice(1);
      if (p.category === 'combos') {
        const pills = comboPieces.length
          ? comboPieces.map((piece) => `<span class="combo-pill"><b>${U.esc(piece.name)}</b><i>•</i>${U.esc(piece.size)}</span>`).join('')
          : '<span class="combo-pill combo-pill--muted">PIECE SIZES ON REQUEST</span>';
        this.fit.innerHTML = `<span class="combo-pills combo-pills--qv">${pills}</span>`;
      } else {
        this.fit.textContent = p.fit || 'Exact measurements on request. Message us on WhatsApp.';
      }

      this.track.innerHTML = imgs.map((src, i) => `
        <div class="gallery__slide" data-i="${i}">
          <span class="card__ph" aria-hidden="true"><img src="logo.png" alt="" draggable="false"><span>${p.category.toUpperCase()}</span></span>
          ${src ? `<img class="gallery__img" src="${U.esc(src)}" alt="${U.esc(p.title)} — photo ${i + 1} of ${n}" decoding="async" referrerpolicy="no-referrer" draggable="false"${i ? ' loading="lazy"' : ''}>` : ''}
        </div>`).join('');
      this.thumbs.innerHTML = imgs.map((src, i) => `
        <button class="thumb" type="button" data-i="${i}" aria-label="Show photo ${i + 1}">${src ? `<img src="${U.esc(src)}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}</button>`).join('');
      this.dots.innerHTML = imgs.map(() => '<i></i>').join('');
      this.rootEl.classList.toggle('is-single', n < 2);
      this.track.scrollLeft = 0;

      this.setIndex(0);
      this.syncCTA();
      this.observe();
      this.layer.open(trigger);
    },

    /** Which slide is on screen? (one observer, only alive while the sheet is open) */
    observe() {
      if (this.io) this.io.disconnect();
      if (!('IntersectionObserver' in window)) return;
      this.io = new IntersectionObserver((entries) => {
        entries.forEach((en) => { if (en.isIntersecting) this.setIndex(+en.target.dataset.i); });
      }, { root: this.track, threshold: 0.6 });
      this.track.querySelectorAll('.gallery__slide').forEach((s) => this.io.observe(s));
    },

    teardown() { if (this.io) { this.io.disconnect(); this.io = null; } },

    setIndex(i) {
      this.index = i;
      const n = Math.max(1, this.product.images.length);
      this.count.textContent = `${i + 1}/${n}`;
      [...this.dots.children].forEach((d, k) => d.classList.toggle('is-active', k === i));
      [...this.thumbs.children].forEach((t, k) => {
        t.classList.toggle('is-active', k === i);
        if (k === i) {
          t.setAttribute('aria-current', 'true');
          this.thumbs.scrollTo({ left: Math.max(0, t.offsetLeft - (this.thumbs.clientWidth - t.offsetWidth) / 2), behavior: 'auto' });
        } else t.removeAttribute('aria-current');
      });
    },

    go(i) {
      const n = this.product ? Math.max(1, this.product.images.length) : 1;
      i = Math.max(0, Math.min(n - 1, i));
      this.track.scrollTo({ left: i * this.track.clientWidth, behavior: U.smooth() });
    },

    /** SHARE PIECE ↗ — native share sheet on phones, otherwise copy the direct link. */
    async share() {
      const p = this.product;
      if (!p) return;
      U.tap(this.shareBtn);
      const url = DeepLink.url(p.id);
      const data = { title: `${p.title} — Thrift Uncle`, text: `${p.title} • ${U.price(p.price)} • Size ${p.size}. 1 of 1 at Thrift Uncle.`, url };
      const touch = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
      if (navigator.share && touch) {
        try { await navigator.share(data); return; }
        catch (err) { if (err && err.name === 'AbortError') return; /* cancelled on purpose → stay quiet; other errors fall back to copy */ }
      }
      const ok = await U.copy(url);
      Toast.show(ok ? 'Piece link copied' : `Could not copy. Link: ${url}`, ok ? 2400 : 6000);
    },

    toggleBag() {
      const p = this.product;
      if (!p || p.isSoldOut) return;
      U.tap(this.addBtn);
      if (Cart.has(p.id)) Cart.remove(p.id);
      else if (Cart.add(p)) Toast.show('Added to your bag');
    },

    /** Status tag, price, and the add / in-bag state. */
    syncCTA() {
      const p = this.product;
      if (!p || !this.rootEl) return;
      const sold = p.isSoldOut, inBag = Cart.has(p.id);
      this.status.textContent = sold ? 'SOLD OUT' : p.category === 'combos' ? 'FULL FIT • COMBO' : '1 OF 1';
      this.status.className = 'tag tag--status ' + (sold ? 'tag--sold' : 'tag--one');
      this.price.textContent = U.price(p.price);
      this.price.classList.toggle('is-sold', sold);
      this.addBtn.disabled = sold;
      this.addBtn.classList.toggle('is-added', inBag);
      this.addBtn.querySelector('.abtn__label').textContent = sold ? 'CLAIMED' : inBag ? 'IN BAG ✓' : 'ADD TO BAG +';
      this.bagBtn.hidden = !inBag;
    },

    /** Admin changed something while the sheet was open. */
    onCatalogChange() {
      if (!this.layer || !this.layer.isOpen) return;
      const fresh = Shop.get(this.product.id);
      if (!fresh) { this.layer.close(); return; }
      this.product = fresh;
      this.syncCTA();
    },
  };

  /* ==========================================================
     BAG  (slide-out drawer, live subtotal, WhatsApp checkout)
     ========================================================== */
  const Bag = {
    layer: null,

    init() {
      const rootEl = $('#bag');
      if (!rootEl) return;
      this.rootEl = rootEl;
      this.panel = rootEl.querySelector('.bag');
      this.list = $('#bagList');
      this.countEl = $('#bagCount');
      this.totalEl = $('#bagTotal');
      this.errEl = $('#bagErr');
      this.f = { name: $('#bagName'), city: $('#bagCity'), ig: $('#bagIg') };

      this.layer = Layers.create(rootEl);
      U.imageFallback(this.list);

      el.cartBtn.addEventListener('click', () => this.layer.open(el.cartBtn));

      this.list.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-remove]');
        if (!btn) return;
        const idx = Cart.items.findIndex((p) => p.id === btn.dataset.remove);
        Cart.remove(btn.dataset.remove);                        // fires cart:change → re-render
        const left = this.list.querySelectorAll('[data-remove]');
        const next = left[idx] || left[idx - 1] || rootEl.querySelector('.x');
        if (next) next.focus({ preventScroll: true });
      });

      $('#bagOrder').addEventListener('click', () => this.checkout('whatsapp'));
      $('#bagUpi').addEventListener('click', () => this.checkout('upi'));
      $('#bagCopy').addEventListener('click', () => this.checkout('copy'));
      $('#bagClear').addEventListener('click', () => { Cart.clear(); Toast.show('Bag cleared'); });
      $('#bagForm').addEventListener('submit', (e) => { e.preventDefault(); this.checkout('whatsapp'); });

      // Remember delivery details on this device so repeat buyers don't retype them
      const saved = Store.read(CONFIG.keys.customer, {});
      this.f.name.value = saved.name || '';
      this.f.city.value = saved.city || '';
      this.f.ig.value = saved.ig || '';
      Object.values(this.f).forEach((input) => input.addEventListener('input', () => {
        input.removeAttribute('aria-invalid');
        this.errEl.textContent = '';
        Store.write(CONFIG.keys.customer, { name: this.f.name.value, city: this.f.city.value, ig: this.f.ig.value });
      }));

      document.addEventListener('cart:change', () => this.render());
      this.render();
    },

    render() {
      if (!this.list) return;
      const items = Cart.items;
      this.panel.classList.toggle('is-empty', items.length === 0);
      this.countEl.textContent = items.length;
      const rw = Rewards.active();
      this.totalEl.textContent = U.price(Cart.total() - (rw ? rw.amount_off : 0));
      const note = $('#bagReward');
      note.hidden = !rw;
      note.textContent = rw ? `✓ ${Rewards.LABEL[rw.prize]} applied (${rw.code})` : '';
      this.list.innerHTML = items.map((p) => `
        <li class="bagitem">
          <div class="bagitem__thumb">${p.images[0] ? `<img src="${U.esc(p.images[0])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}</div>
          <div>
            <p class="bagitem__title">${U.esc(p.title)}</p>
            <p class="bagitem__meta">${p.category === 'combos' ? U.esc(p.fit || 'FULL FIT • COMBO') : `SIZE ${U.esc(p.size)} • 1 OF 1`}</p>
            <p class="bagitem__price">${U.price(p.price)}</p>
          </div>
          <button class="bagitem__remove" type="button" data-remove="${U.esc(p.id)}" aria-label="Remove ${U.esc(p.title)} from bag">Remove</button>
        </li>`).join('');
    },

    customer() {
      return {
        name: this.f.name.value.trim().replace(/\s+/g, ' '),
        city: this.f.city.value.trim().replace(/\s+/g, ' '),
        ig: this.f.ig.value.trim().replace(/^@+/, '').replace(/[^\w.]/g, ''),
      };
    },

    validate(c) {
      const bad = [];
      if (c.name.length < 2) bad.push(this.f.name);
      if (c.city.length < 3) bad.push(this.f.city);
      [this.f.name, this.f.city].forEach((input) => {
        if (bad.includes(input)) input.setAttribute('aria-invalid', 'true'); else input.removeAttribute('aria-invalid');
      });
      this.errEl.textContent = bad.length ? 'Add your full name and delivery city / pincode so we can ship your order.' : '';
      if (bad.length) bad[0].focus();
      return bad.length === 0;
    },

    async checkout(mode) {
      if (!Cart.items.length) return;
      const c = this.customer();
      if (!this.validate(c)) return;

      if (mode === 'upi') await Rewards.load();                  // fresh server state before quoting a price
      if (mode === 'copy') {
        const ok = await U.copy(Cart.message(c));
        Toast.show(ok ? 'Order summary copied. Paste it in WhatsApp.' : 'Could not copy. Use the WhatsApp button instead.', 3200);
        return;
      }
      if (mode === 'upi') { UpiPay.start(c, $('#bagUpi')); return; }
      const number = String(CONFIG.whatsappNumber || '').replace(/\D/g, '');
      if (!/^[1-9]\d{7,14}$/.test(number)) {
        this.errEl.textContent = 'WhatsApp checkout is not configured. Please contact the store.';
        return;
      }
      // A real <a target=_blank> click is the most popup-blocker-proof way to open WhatsApp
      const a = document.createElement('a');
      a.href = Cart.whatsappURL(c);
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      document.body.appendChild(a); a.click(); a.remove();
      Toast.show('Opening WhatsApp. Hit send to place your order.', 3600);
    },
  };

  /* ==========================================================
     PHOTO  (client-side compression for Admin uploads)
     Phone photos are 3–10 MB. Each upload is decoded, scaled so the longest edge is CONFIG.photoMaxSide, and
     re-encoded as a JPEG Blob (~60–200 KB) on a throw-away <canvas>.
       · Cloud mode  → the Blob is uploaded straight to Supabase Storage.
       · Local mode  → the Blob is turned into a data URL so it fits in localStorage.
     ========================================================== */
  const Photo = {
    /** File → drawable { source, w, h, done() }. Honours EXIF rotation so phone photos aren't sideways. */
    async decode(file) {
      if (window.createImageBitmap) {
        try {
          const bmp = await createImageBitmap(file, { imageOrientation: 'from-image' });
          return { source: bmp, w: bmp.width, h: bmp.height, done: () => bmp.close && bmp.close() };
        } catch (_) { /* older Safari rejects the options bag → use <img> */ }
      }
      const url = URL.createObjectURL(file);
      try {
        const img = new Image();
        img.decoding = 'async';
        img.src = url;
        await (img.decode ? img.decode() : new Promise((res, rej) => { img.onload = res; img.onerror = rej; }));
        return { source: img, w: img.naturalWidth, h: img.naturalHeight, done: () => URL.revokeObjectURL(url) };
      } catch (err) { URL.revokeObjectURL(url); throw err; }
    },

    /** File → compressed JPEG Blob (max CONFIG.photoMaxSide px). */
    async compress(file) {
      const d = await this.decode(file);
      try {
        if (!d.w || !d.h) throw new Error('empty image');
        const scale = Math.min(1, CONFIG.photoMaxSide / Math.max(d.w, d.h));
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(d.w * scale);
        canvas.height = Math.round(d.h * scale);
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#fff';                                  // PNG transparency → white instead of black JPEG
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(d.source, 0, 0, canvas.width, canvas.height);
        const quality = Cloud.enabled ? CONFIG.photoQualityCloud : CONFIG.photoQuality;
        const blob = await new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('encode failed'))), 'image/jpeg', quality));
        canvas.width = canvas.height = 0;                        // free the bitmap memory right away
        return blob;
      } finally { d.done(); }
    },

    /** Blob → data URL (Local Preview Mode storage). */
    toDataURL(blob) {
      return new Promise((res, rej) => {
        const fr = new FileReader();
        fr.onload = () => res(fr.result);
        fr.onerror = () => rej(fr.error || new Error('read failed'));
        fr.readAsDataURL(blob);
      });
    },
  };

  /* ==========================================================
     ADMIN  (owner-login-gated no-code inventory manager)
     Add items (with photo uploads) · mark AVAILABLE / SOLD OUT · delete · cloud status · backup.
     Cloud mode: every action writes to Supabase first, so changes go live on every customer's phone.
     SECURITY: there is no PIN or secret in this file. The owner signs in with Supabase Auth (email + password); the database
     and photo bucket only accept writes from that signed-in owner (Row Level Security, see README). The login screen is a
     convenience, the real lock lives on the server, so DevTools tricks cannot bypass it.
     Local Preview Mode (no Supabase keys): nothing is shared with anyone, so the panel opens without a login.
     ========================================================== */
  const Admin = {
    layer: null,
    unlocked: false,
    photos: [],            // photos waiting in the add form: { blob (compressed JPEG), url (object URL for the preview) }
    armedId: null,         // inventory row whose Delete button is armed (two-tap delete)
    armTimer: 0,
    working: false,        // an inventory / upload action is in flight (prevents double taps)
    saving: false,
    editingId: null,
    fails: 0, lockUntil: 0,   // client-side cool-down after repeated wrong passwords (Supabase rate-limits server-side too)
    signing: false,

    init() {
      const rootEl = $('#admin');
      if (!rootEl) return;
      this.rootEl = rootEl;
      const q = (s) => rootEl.querySelector(s);
      Object.assign(this, {
        gate: q('#adminGate'), email: q('#adminEmail'), pass: q('#adminPass'), gateBtn: q('#gateSubmit'), gateErr: q('#gateErr'), consoleEl: q('#adminConsole'), lockBtn: q('#adminLock'),
        tabs: [...rootEl.querySelectorAll('.tab')],
        panes: { add: q('#tabAdd'), stock: q('#tabStock'), data: q('#tabData'), orders: q('#tabOrders') },
        form: q('#addForm'), msg: q('#addMsg'), files: q('#afFiles'), busy: q('#afBusy'), prev: q('#afPrev'), submitBtn: q('#afSubmit'), cancelBtn: q('#afCancel'),
        stockList: q('#stockList'), stockSum: q('#stockSum'),
        badge: q('#cloudBadge'), stats: q('#dataStats'), note: q('#dataNote'),
        refreshBtn: q('#refreshLive'), seedBtn: q('#seedCloud'),
      });
      this.f = { title: q('#afTitle'), cat: q('#afCat'), price: q('#afPrice'), size: q('#afSize'), cond: q('#afCond'), fit: q('#afFit'), urls: q('#afUrls') };
      this.comboRows = q('#comboPieces');
      this.comboBuilder = q('#comboBuilder');
      this.comboAdd = q('#comboAddPiece');

      this.layer = Layers.create(rootEl, {
        onOpen: () => this.sync(),
        onClose: () => { if (this.editingId) this.cancelEdit(); },
      });
      U.imageFallback(this.stockList);

      // Triggers: footer credit + Ctrl/Cmd-free shortcut Ctrl + Shift + A
      $('#adminTrigger').addEventListener('click', (e) => this.toggle(e.currentTarget));
      document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.code === 'KeyA') {
          e.preventDefault();
          if (!root.classList.contains('is-loading')) this.toggle();
        }
      });

      this.gate.addEventListener('submit', (e) => { e.preventDefault(); this.tryLogin(); });
      this.lockBtn.addEventListener('click', () => this.lock());
      this.tabs.forEach((t) => t.addEventListener('click', () => this.showTab(t.dataset.tab)));
      this.cancelBtn.addEventListener('click', () => this.cancelEdit());

      this.files.addEventListener('change', () => this.addFiles(this.files.files));
      this.f.cat.addEventListener('change', () => this.syncCategoryFields());
      this.comboAdd.addEventListener('click', () => this.addComboPiece());
      this.form.addEventListener('reset', () => setTimeout(() => { this.resetComboPieces(); this.syncCategoryFields(); }, 0));
      this.prev.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-rm]'), mk = e.target.closest('[data-first]');
        if (rm) URL.revokeObjectURL(this.photos.splice(+rm.dataset.rm, 1)[0].url);
        else if (mk) this.photos.unshift(this.photos.splice(+mk.dataset.first, 1)[0]);
        else return;
        this.renderPhotos();
      });
      this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submitItem(); });

      this.stockList.addEventListener('click', (e) => this.onStockClick(e));

      $('#dlJson').addEventListener('click', () => this.exportJson());
      this.refreshBtn.addEventListener('click', () => this.refreshLive());
      this.seedBtn.addEventListener('click', () => this.seedCloud());
      this.syncCategoryFields();
    },

    syncCategoryFields() {
      const isCombo = this.f.cat.value === 'combos';
      $('#afSizeRow').classList.toggle('is-combo', isCombo);
      $('#afSizeField').hidden = isCombo;
      this.comboBuilder.hidden = !isCombo;
      $('#afFitField').hidden = isCombo;
    },

    comboPieceRows() { return [...this.comboRows.querySelectorAll('.combo-piece')]; },

    addComboPiece(piece) {
      const count = this.comboPieceRows().length;
      if (count >= 5) return;
      const row = document.createElement('div');
      row.className = 'combo-piece';
      const nameLabel = document.createElement('label');
      nameLabel.className = 'field';
      const nameSr = document.createElement('span');
      nameSr.className = 'sr-only';
      nameSr.textContent = `Piece name ${count + 1}`;
      const nameInput = document.createElement('input');
      nameInput.className = 'input';
      nameInput.type = 'text';
      nameInput.maxLength = 36;
      nameInput.placeholder = 'Piece name (e.g. Hoodie)';
      nameInput.dataset.pieceName = '';
      nameInput.value = piece ? piece.name : '';
      nameLabel.append(nameSr, nameInput);
      const sizeLabel = document.createElement('label');
      sizeLabel.className = 'field';
      const sizeSr = document.createElement('span');
      sizeSr.className = 'sr-only';
      sizeSr.textContent = `Piece size ${count + 1}`;
      const sizeInput = document.createElement('input');
      sizeInput.className = 'input';
      sizeInput.type = 'text';
      sizeInput.maxLength = 16;
      sizeInput.placeholder = 'Size (e.g. L)';
      sizeInput.dataset.pieceSize = '';
      sizeInput.value = piece ? piece.size : '';
      sizeLabel.append(sizeSr, sizeInput);
      row.append(nameLabel, sizeLabel);
      this.comboRows.appendChild(row);
      this.syncComboAdd();
    },

    syncComboAdd() { this.comboAdd.disabled = this.comboPieceRows().length >= 5; },

    resetComboPieces() {
      this.comboRows.innerHTML = '';
      for (let i = 0; i < 3; i++) this.addComboPiece();
      this.syncComboAdd();
    },

    setComboPieces(pieces) {
      this.comboRows.innerHTML = '';
      const initial = pieces.slice(0, 5);
      while (initial.length < 3) initial.push({ name: '', size: '' });
      initial.forEach((piece) => this.addComboPiece(piece));
      this.syncComboAdd();
    },

    /* ---------- open / sign in / lock ---------- */
    toggle(trigger) { if (this.layer.isOpen) this.layer.close(); else this.layer.open(trigger); },

    /** Cloud mode → only a signed-in owner. Local Preview Mode → open (nothing here can affect other people). */
    isOwner() { return !Cloud.enabled || !!Cloud.session; },

    sync() {
      const ok = this.isOwner();
      if (!ok) this.cancelEdit();
      this.unlocked = ok;
      this.gate.hidden = ok;
      this.consoleEl.hidden = !ok;
      this.lockBtn.hidden = !ok || !Cloud.enabled;       // nothing to sign out of in Local Preview Mode
      this.pass.value = ''; this.gateErr.textContent = '';
      if (ok) this.showTab(this.activeTab || 'add');
    },

    /** Supabase told us the session changed (restored on load, signed out, expired). Only react when lock state flips. */
    onAuthChange() {
      if (!this.layer) return;
      const ok = this.isOwner();
      if (ok === this.unlocked) return;
      if (!ok) Orders.stop();
      if (this.layer.isOpen) {
        this.sync();
        if (!ok) this.email.focus({ preventScroll: true });
      } else this.unlocked = ok;
    },

    async tryLogin() {
      if (this.signing) return;
      const now = Date.now();
      if (now < this.lockUntil) { this.gateErr.textContent = `Too many tries. Wait ${Math.ceil((this.lockUntil - now) / 1000)}s.`; return; }
      const email = this.email.value.trim();
      const password = this.pass.value;
      if (!email || !password) { this.gateErr.textContent = 'Enter your email and password.'; (email ? this.pass : this.email).focus(); return; }

      this.signing = true;
      this.gateBtn.disabled = true;
      const label = this.gateBtn.querySelector('.btn__label');
      label.textContent = 'SIGNING IN…';
      this.gateErr.textContent = '';
      const res = await Cloud.signIn(email, password);
      this.signing = false;
      this.gateBtn.disabled = false;
      label.textContent = 'SIGN IN';

      if (res.ok) {
        this.fails = 0;
        this.sync();
        const first = this.tabs[0];
        if (first) first.focus({ preventScroll: true });
        Toast.show('Signed in');
        return;
      }
      this.pass.value = '';
      if (++this.fails >= 5) { this.fails = 0; this.lockUntil = Date.now() + 30000; this.gateErr.textContent = 'Too many tries. Locked for 30 seconds.'; }
      else this.gateErr.textContent = res.msg;
      if (!CONFIG.reducedMotion && this.gate.animate) {
        this.gate.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' });
      }
      this.pass.focus();
    },

    /** LOCK = real Supabase sign-out (the saved session is removed from this device). */
    lock() {
      Cloud.signOut();                                   // clears Cloud.session immediately, finishes the request in the background
      Orders.stop();
      this.cancelEdit();
      this.sync();
      this.email.focus({ preventScroll: true });
    },

    showTab(name) {
      if (this.editingId && name !== 'add') this.cancelEdit();
      this.activeTab = name;
      this.tabs.forEach((t) => {
        const on = t.dataset.tab === name;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      Object.entries(this.panes).forEach(([k, pane]) => { pane.hidden = k !== name; });
      if (name === 'stock') this.renderStock();
      if (name === 'data') { this.renderData(); Drop.fill(); }
      if (name === 'orders') Orders.open();
      const body = this.rootEl.querySelector('.console__body');
      if (body) body.scrollTop = 0;
    },

    /** Called by Shop.refresh(): keep the open tab accurate. */
    onCatalogChange() {
      if (!this.layer || !this.layer.isOpen || !this.unlocked) return;
      if (this.activeTab === 'stock') this.renderStock();
      if (this.activeTab === 'data') this.renderData();
    },

    /* ---------- ADD ITEM ---------- */
    async addFiles(fileList) {
      const incoming = [...fileList].filter((f) => f.type.startsWith('image/') || /\.(jpe?g|png|webp|gif|avif|heic)$/i.test(f.name));
      this.files.value = '';
      if (!incoming.length) { this.say('Pick image files (JPG / PNG / WebP).'); return; }
      const room = CONFIG.maxPhotos - this.photos.length;
      if (room <= 0) { this.say(`Max ${CONFIG.maxPhotos} photos per item.`); return; }
      const batch = incoming.slice(0, room);
      let failed = 0;

      this.busy.textContent = `Compressing ${batch.length} photo${batch.length === 1 ? '' : 's'}…`;
      for (const file of batch) {                                // one at a time = low memory on phones
        try {
          const blob = await Photo.compress(file);
          this.photos.push({ blob, url: URL.createObjectURL(blob) });
        } catch (_) { failed++; }
        this.renderPhotos();
      }
      this.busy.textContent = '';
      const notes = [];
      if (incoming.length > batch.length) notes.push(`Only ${CONFIG.maxPhotos} photos allowed, extras skipped.`);
      if (failed) notes.push(`${failed} photo${failed === 1 ? '' : 's'} could not be read. Try JPG or PNG.`);
      this.say(notes.join(' '));
    },

    renderPhotos() {
      this.prev.innerHTML = this.photos.map((ph, i) => `
        <li class="pphoto">
          <img src="${ph.url}" alt="Upload ${i + 1}">
          ${i === 0 ? '<span class="pphoto__cover">COVER</span>' : `<button class="pphoto__mk" type="button" data-first="${i}">SET COVER</button>`}
          <button class="pphoto__rm" type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">×</button>
        </li>`).join('');
    },

    /** Drop every pending photo and free its preview memory. */
    clearPhotos() {
      this.photos.forEach((ph) => URL.revokeObjectURL(ph.url));
      this.photos = [];
      this.renderPhotos();
    },

    say(text, ok = false) { this.msg.textContent = text; this.msg.classList.toggle('is-ok', ok); },

    /** Pasted URLs / paths → clean list. Only http(s) and relative image paths are accepted (data: URLs only in Local Preview Mode). */
    parseUrls(raw) {
      return raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        .filter((s) => /^(https?:\/\/\S+|data:image\/\S+|(?!\w+:)[\w\-./%()@+ ]+\.(jpe?g|png|webp|avif|gif)(\?\S*)?)$/i.test(s))
        .filter((s) => !(Cloud.enabled && s.startsWith('data:')));
    },

    /** Busy state for the big ADD button while photos upload. */
    setSaving(on, text) {
      this.saving = on;
      this.submitBtn.disabled = on;
      this.submitBtn.querySelector('.btn__label').textContent = on ? (text || 'SAVING…') : this.editingId ? 'SAVE CHANGES ✓' : 'ADD TO THE DROP +';
    },

    async submitItem() {
      if (this.saving) return;
      const f = this.f;
      const editingId = this.editingId;
      const title = f.title.value.trim();
      const price = Math.round(Number(f.price.value));
      const isCombo = f.cat.value === 'combos';
      const size = isCombo ? 'COMBO' : f.size.value.trim();
      const condition = f.cond.value.trim();
      const pieces = isCombo ? this.comboPieceRows().map((row) => ({
        name: row.querySelector('[data-piece-name]').value.trim(),
        size: row.querySelector('[data-piece-size]').value.trim(),
      })) : [];
      const partialPiece = pieces.some((piece) => !!piece.name !== !!piece.size);
      const comboFit = pieces.filter((piece) => piece.name && piece.size)
        .map((piece) => `${piece.name} (${piece.size})`).join(' • ');
      const photos = this.photos.slice(0, CONFIG.maxPhotos);
      const urls = this.parseUrls(f.urls.value).slice(0, CONFIG.maxPhotos - photos.length);

      if (title.length < 3) return this.say('Add a title.'), f.title.focus();
      if (!(price > 0)) return this.say('Add a price in ₹.'), f.price.focus();
      if (!isCombo && !size) return this.say('Add a size.'), f.size.focus();
      if (isCombo && partialPiece) return this.say('Complete both the piece name and size for each filled row.');
      if (isCombo && !comboFit) return this.say('Add at least one combo piece and size.');
      if (isCombo && comboFit.length > 220) return this.say('Combo pieces exceed the 220-character fit limit. Shorten a piece name or size.');
      if (!condition) return this.say('Add a condition, e.g. 9/10.'), f.cond.focus();
      if (!photos.length && !urls.length) return this.say('Add at least one photo (upload or paste a URL / path).');

      this.say('');
      this.setSaving(true, photos.length ? 'UPLOADING…' : 'SAVING…');
      const id = editingId || Shop.nextId();
      const hosted = [];
      try {
        for (let i = 0; i < photos.length; i++) {                // one by one: gentle on phone memory + mobile data
          if (Cloud.enabled) {
            this.busy.textContent = `Uploading photo ${i + 1} of ${photos.length}…`;
            const up = await Cloud.uploadPhoto(id, photos[i].blob, i);
            if (!up.ok) throw new Error(up.msg);
            hosted.push(up.url);
          } else {
            hosted.push(await Photo.toDataURL(photos[i].blob));
          }
        }
        this.busy.textContent = '';

        const existing = editingId ? Shop.get(editingId) : null;
        if (editingId && !existing) throw new Error('Item not found. Refresh the inventory and try again.');
        const product = Shop.normalize({
          id, title, category: f.cat.value, price, size, condition, fit: isCombo ? comboFit : f.fit.value.trim(),
          isSoldOut: existing ? existing.isSoldOut : false, images: [...hosted, ...urls],
        });
        if (editingId) {
          const patch = { title, category: f.cat.value, price, size, condition, fit: isCombo ? comboFit : f.fit.value.trim(), images: product.images };
          if (Cloud.enabled) {
            const res = await Cloud.update(editingId, patch);
            if (!res.ok) throw new Error(res.msg);
          }
          const index = Shop.products.findIndex((p) => p.id === editingId);
          if (index < 0) throw new Error('Item not found. Refresh the inventory and try again.');
          const before = Shop.products[index];
          Shop.products[index] = product;
          if (!Shop.save() && !Cloud.enabled) {
            Shop.products[index] = before;
            throw new Error(Shop.FULL_MSG);
          }
          Shop.refresh();
          this.form.reset();
          this.clearPhotos();
          this.editingId = null;
          this.cancelBtn.hidden = true;
          this.setSaving(false);
          this.say('', true);
          Toast.show('Piece updated');
        } else {
          const res = await Shop.add(product);
          if (!res.ok) throw new Error(res.msg);

          this.form.reset();
          this.clearPhotos();
          this.say(Cloud.enabled ? `Added “${product.title}”. It's live for every customer now.` : `Added “${product.title}” to the drop. It's live on this device.`, true);
          Toast.show('New piece added to the drop');
        }
      } catch (err) {
        if (Cloud.enabled && hosted.length) Cloud.removeFiles(hosted);   // don't leave orphan photos behind
        this.say(String((err && err.message) || 'Could not add the item. Try again.'));
      } finally {
        this.busy.textContent = '';
        this.setSaving(false);
      }
    },

    beginEdit(id) {
      const p = Shop.get(id);
      if (!p) { Toast.show('Item not found. Refresh the inventory and try again.', 4200); return; }
      this.cancelEdit();
      this.editingId = p.id;
      this.f.title.value = p.title;
      this.f.cat.value = p.category;
      this.syncCategoryFields();
      this.f.price.value = p.price;
      this.f.size.value = p.category === 'combos' ? '' : p.size;
      this.f.cond.value = p.condition;
      this.f.fit.value = p.category === 'combos' ? '' : p.fit;
      if (p.category === 'combos') this.setComboPieces(Shop.comboPieces(p.fit));
      this.f.urls.value = p.images.join('\n');
      this.cancelBtn.hidden = false;
      this.setSaving(false);
      this.say('');
      this.showTab('add');
    },

    cancelEdit() {
      if (!this.form) return;
      this.editingId = null;
      this.form.reset();
      this.resetComboPieces();
      this.files.value = '';
      this.busy.textContent = '';
      this.clearPhotos();
      this.cancelBtn.hidden = true;
      this.say('');
      this.setSaving(false);
    },

    /* ---------- MANAGE ITEMS ---------- */
    renderStock() {
      const list = Shop.products;
      const live = list.filter((p) => !p.isSoldOut).length;
      this.stockSum.textContent = list.length ? `${list.length} PIECES • ${live} AVAILABLE • ${list.length - live} SOLD OUT` : '';
      if (!list.length) { this.stockList.innerHTML = '<li class="stock__empty">No items yet. Add your first piece.</li>'; return; }
      this.stockList.innerHTML = list.map((p) => `
        <li class="stock__item" data-id="${U.esc(p.id)}">
          <div class="stock__thumb">${p.images[0] ? `<img src="${U.esc(p.images[0])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}</div>
          <div>
            <p class="stock__title">${U.esc(p.title)}</p>
            <p class="stock__meta">${U.price(p.price)} • SIZE ${U.esc(p.size)} • ${p.category.toUpperCase()} • ${p.images.length} PHOTO${p.images.length === 1 ? '' : 'S'}</p>
          </div>
          <div class="stock__acts">
            <div class="seg" role="group" aria-label="Status for ${U.esc(p.title)}">
              <button type="button" data-set="live" aria-pressed="${!p.isSoldOut}"><span>AVAILABLE (1 OF 1)</span></button>
              <button type="button" data-set="sold" aria-pressed="${p.isSoldOut}"><span>SOLD OUT</span></button>
            </div>
            <button class="stock__edit" type="button" data-edit>EDIT</button>
            <button class="stock__del${this.armedId === p.id ? ' is-armed' : ''}" type="button" data-del>${this.armedId === p.id ? 'CONFIRM?' : 'DELETE'}</button>
          </div>
        </li>`).join('');
    },

    async onStockClick(e) {
      const row = e.target.closest('.stock__item');
      if (!row || this.working) return;
      const id = row.dataset.id;
      const set = e.target.closest('[data-set]');

      if (e.target.closest('[data-edit]')) {
        this.armedId = null;
        clearTimeout(this.armTimer);
        this.beginEdit(id);
        return;
      }

      if (set) {
        const sold = set.dataset.set === 'sold';
        const p = Shop.get(id);
        if (!p || p.isSoldOut === sold) return;
        const res = await this.guard(() => Shop.setSold(id, sold));
        Toast.show(res.ok ? (sold ? 'Marked SOLD OUT' : 'Back to AVAILABLE (1 of 1)') : res.msg, res.ok ? 2400 : 4200);
        return;
      }
      if (e.target.closest('[data-del]')) {
        clearTimeout(this.armTimer);
        if (this.armedId === id) {                                // second tap → really delete
          this.armedId = null;
          const res = await this.guard(() => Shop.remove(id));
          if (!res.ok) { this.renderStock(); Toast.show(res.msg, 4200); } else Toast.show('Item deleted');
          return;
        }
        this.armedId = id;                                        // first tap → arm for 3 s
        this.renderStock();
        this.armTimer = setTimeout(() => { this.armedId = null; this.renderStock(); }, 3000);
      }
    },

    /** Run an inventory action with a "busy" look + double-tap protection (cloud calls take a moment). */
    async guard(task) {
      this.working = true;
      this.stockList.classList.add('is-busy');
      try { return await task(); }
      finally { this.working = false; this.stockList.classList.remove('is-busy'); }
    },

    /* ---------- CLOUD & STORE STATUS ("DATA" tab) ---------- */
    renderData() {
      const list = Shop.products;
      const live = list.filter((p) => !p.isSoldOut).length;
      this.stats.innerHTML = `<div><b>${list.length}</b><span>PIECES</span></div><div><b>${live}</b><span>AVAILABLE</span></div><div><b>${list.length - live}</b><span>SOLD OUT</span></div>`;

      const st = Cloud.status;
      const badge = {
        live: ['is-live', 'CLOUD SYNC LIVE (SUPABASE)'],
        offline: ['is-offline', 'CLOUD OFFLINE — SHOWING SAVED COPY'],
        local: ['is-local', 'LOCAL PREVIEW MODE'],
      }[st];
      this.badge.className = 'cloudbadge ' + badge[0];
      this.badge.innerHTML = `<span class="cloudbadge__dot" aria-hidden="true">●</span><span>${badge[1]}</span>`;

      const empty = Cloud.enabled && st === 'live' && !list.length;
      const when = Cloud.lastSync ? Cloud.lastSync.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' }) : '';
      this.note.textContent =
        empty ? 'The cloud catalogue is empty. Tap “Seed starter items” to add the starter pieces, or use Add Item.'
        : st === 'live' ? `Signed in as ${Cloud.session && Cloud.session.user ? Cloud.session.user.email : 'owner'}. Every change you make goes live on customers’ phones instantly. Last synced ${when}.`
        : st === 'offline' ? 'Can’t reach the cloud right now. Customers on this device see the last saved copy. Tap Refresh to try again.'
        : 'Changes are saved on this device only. Add your Supabase keys in script.js to go live for everyone.';
      this.seedBtn.hidden = !empty;
    },

    async refreshLive() {
      const btn = this.refreshBtn, label = btn.querySelector('.abtn__label');
      if (btn.disabled) return;
      btn.disabled = true; label.textContent = 'REFRESHING…';
      try {
        if (Cloud.enabled) {
          const r = await Shop.syncCloud({ silent: true });
          Toast.show(r.ok ? 'Live catalogue refreshed' : r.msg, r.ok ? 2400 : 4200);
        } else {
          Shop.reloadLocal();
          Toast.show('Preview catalogue reloaded');
        }
      } finally { btn.disabled = false; label.textContent = 'REFRESH LIVE CATALOGUE'; }
    },

    /** One-click: push the starter catalogue from script.js into the (empty) cloud table. */
    async seedCloud() {
      const btn = this.seedBtn, label = btn.querySelector('.abtn__label');
      if (btn.disabled || !Cloud.enabled) return;
      btn.disabled = true; label.textContent = 'SEEDING…';
      try {
        const list = Shop.seed.map((p) => Shop.normalize(p));
        const r = await Cloud.insertMany(list);
        if (!r.ok) { Toast.show(r.msg, 4200); return; }
        await Shop.syncCloud({ silent: true });
        Toast.show(`${list.length} starter items are now live`);
      } finally { btn.disabled = false; label.textContent = 'SEED STARTER ITEMS TO CLOUD'; }
    },

    exportJson() {
      const day = new Date().toISOString().slice(0, 10);
      U.download(`thriftuncle-backup-${day}.json`, JSON.stringify(Shop.products, null, 2), 'application/json');
      Toast.show('Backup downloaded');
    },
  };

  /* ==========================================================
     UPI PAY  (unique-paise QR → UTR → server-side verification)
     Customers cannot read the orders table. They learn the status of THEIR order only,
     through a random UUID: Realtime broadcast + a polling backup.
     ========================================================== */
  const money = (n) => '₹' + Number(n).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const uuid = () => (crypto.randomUUID ? crypto.randomUUID()
    : '10000000-1000-4000-8000-100000000000'.replace(/[018]/g, (c) => (c ^ (crypto.getRandomValues(new Uint8Array(1))[0] & (15 >> (c / 4)))).toString(16)));
  const rand = (n) => crypto.getRandomValues(new Uint32Array(1))[0] % n;

  const UpiPay = {
    KEY: 'thriftuncle.upi.v1',   // survives the reload some phones do after switching to a UPI app
    TTL: 30 * 60 * 1000,
    s: null, channel: null, timer: 0, busy: false,

    init() {
      this.layer = Layers.create($('#pay'), { onOpen: () => this.watch(), onClose: () => this.unwatch() });
      $('#payCopy').addEventListener('click', async () => Toast.show(await U.copy(CONFIG.upiId) ? 'UPI ID copied' : 'UPI ID: ' + CONFIG.upiId, 3600));
      $('#paySubmit').addEventListener('click', () => this.submit());
      $('#payUtr').addEventListener('input', (e) => { e.target.value = e.target.value.replace(/\D/g, '').slice(0, 12); e.target.removeAttribute('aria-invalid'); $('#payErr').textContent = ''; });
    },

    start(customer, trigger) {
      const fail = (m) => { Bag.errEl.textContent = m; };
      if (!Cloud.enabled || !Cloud.sb) return fail('UPI checkout needs the live store. Please order on WhatsApp.');
      if (!CONFIG.upiId || CONFIG.upiId === 'merchant@upi') return fail('UPI payment is not set up yet. Please order on WhatsApp.');
      const rw = Rewards.active();
      const bagKey = Cart.items.map((p) => p.id).sort().join() + (rw ? rw.code : '');
      const saved = Store.read(this.KEY, null);
      // Reuse the same code + amount so a customer who already paid can still submit
      if (saved && saved.bagKey === bagKey && Date.now() - saved.at < this.TTL && saved.status !== 'cancelled') {
        this.s = saved;
        if (!saved.submitted) this.s.customer = customer;
      } else {
        const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
        const base = Cart.total() - (rw ? rw.amount_off : 0);
        this.s = {
          id: uuid(), at: Date.now(), reward: rw ? rw.code : null, perk: rw ? Rewards.LABEL[rw.prize] : '', bagKey, customer, base,
          code: 'TU-' + Array.from({ length: 4 }, () => chars[rand(36)]).join(''),
          exact: ((Math.round(base * 100) + 1 + rand(99)) / 100).toFixed(2),
          items: Cart.items.map((p) => ({ id: p.id, title: p.title, size: p.size, price: p.price })),
          utr: '', submitted: false, status: 'pending',
        };
        $('#payUtr').value = '';
      }
      this.save();
      this.render();
      this.layer.open(trigger);
    },

    save() { Store.write(this.KEY, this.s); },

    uri() {
      return `upi://pay?pa=${CONFIG.upiId}&pn=${encodeURIComponent(CONFIG.upiName)}&am=${this.s.exact}&cu=INR&tn=${encodeURIComponent(this.s.code)}`;
    },

    drawQR(text) {
      const box = $('#payQr');
      box.textContent = '';
      const opts = { width: 220, height: 220 };
      const backup = () => {
        const canvas = document.createElement('canvas');
        new window.QRious({ element: canvas, value: text, size: 220, level: 'M' });
        box.appendChild(canvas);
      };
      const none = () => { box.textContent = 'QR could not load. Use the Open UPI App button or copy the UPI ID.'; };
      try {
        if (window.QRCode) { new window.QRCode(box, { text, ...opts, correctLevel: window.QRCode.CorrectLevel.M }); return; }
        if (window.QRious) { backup(); return; }
      } catch (_) { box.textContent = ''; }
      const script = document.createElement('script');
      script.src = 'https://cdnjs.cloudflare.com/ajax/libs/qrious/4.0.2/qrious.min.js';
      script.onload = () => { box.textContent = ''; backup(); };
      script.onerror = none;
      document.head.appendChild(script);
    },

    render() {
      const s = this.s, paid = s.status === 'paid', dead = s.status === 'cancelled';
      $('#payCode').textContent = s.code;
      $('#payAmount').textContent = money(s.exact);
      $('#payForm').hidden = s.submitted;
      $('#payDone').hidden = !s.submitted;
      $('#payErr').textContent = '';
      if (!s.submitted) { this.drawQR(this.uri()); $('#payApp').href = this.uri(); $('#payReceipt').hidden = true; return; }
      $('#payStatus').textContent = paid ? 'PAYMENT VERIFIED — PIECE LOCKED!' : dead ? 'ORDER NOT APPROVED' : 'VERIFYING YOUR PAYMENT…';
      $('#payStatus').classList.toggle('is-paid', paid);
      $('#payInfo').textContent = paid ? 'Your piece is yours. Send the receipt so we can arrange shipping.'
        : dead ? 'If money left your account, send the receipt on WhatsApp so we can check or refund it.'
        : 'Order received. You can send the receipt now; verification can take a few minutes.';
      this.receipt();
    },

    receipt() {
      const s = this.s, c = s.customer;
      const text = ['*THRIFT UNCLE — UPI RECEIPT*', `Order: ${s.code}`, ...(s.reward ? [`Reward: ${s.perk} (${s.reward})`] : []),
        ...s.items.map((p, i) => `${i + 1}. ${p.title} (Size ${p.size}, Ref ${p.id})`),
        `*Amount paid: ${money(s.exact)}*`, `UTR: ${s.utr}`,
        `Status: ${s.status === 'paid' ? 'Verified' : 'Awaiting verification'}`,
        `Name: ${c.name}`, `Delivery: ${c.city}`, ...(c.ig ? [`Instagram: @${c.ig}`] : [])].join('\n');
      const a = $('#payReceipt');
      a.href = `https://wa.me/${String(CONFIG.whatsappNumber).replace(/\D/g, '')}?text=${encodeURIComponent(text)}`;
      a.hidden = false;
    },

    async submit() {
      if (this.busy) return;
      const input = $('#payUtr'), utr = input.value.trim();
      if (!/^\d{12}$/.test(utr)) { input.setAttribute('aria-invalid', 'true'); $('#payErr').textContent = 'Enter the 12-digit UTR from your UPI app.'; input.focus(); return; }
      this.busy = true;
      $('#paySubmit').disabled = true;
      const s = this.s, c = s.customer;
      s.utr = utr;
      // No .select() here: the public may insert but never read
      const res = await Cloud.call((sb) => (s.reward ? Rewards.sb : sb).from(CONFIG.ordersTable).insert({
        reward_code: s.reward || null,
        id: s.id, order_code: s.code, status: 'pending', customer_name: c.name, customer_city: c.city,
        customer_ig: c.ig || null, items: s.items, base_amount: s.base, exact_amount: s.exact, utr,
      }));
      // A timed-out first attempt may have succeeded, so check before reporting failure
      const exists = res.ok || !!(await this.check());
      this.busy = false;
      $('#paySubmit').disabled = false;
      if (!exists) {
        this.save(); this.receipt();
        $('#payErr').textContent = 'We could not record your order. Do not pay again. Retry, or send the receipt on WhatsApp.';
        return;
      }
      s.submitted = true;
      this.save(); this.render(); this.watch(); Rewards.load();
    },

    async check() {
      const res = await Cloud.call((sb) => sb.rpc('order_status', { p_id: this.s.id }));
      if (res.ok && res.data) this.apply(res.data);
      return res.ok && res.data;
    },

    apply(status) {
      const s = this.s;
      if (!s || s.status === status) return;
      s.status = status;
      if (status === 'pending') return;
      s.submitted = true;
      this.save(); this.render(); this.unwatch();
      if (status === 'paid') {
        s.items.forEach((p) => Cart.remove(p.id));
        Store.drop(this.KEY);
        Shop.syncCloud({ silent: true });
      }
    },

    watch() {
      this.unwatch();
      if (!this.s || !this.s.submitted || this.s.status !== 'pending') return;
      try {
        this.channel = Cloud.sb.channel('order:' + this.s.id)
          .on('broadcast', { event: 'status' }, () => this.check())   // re-check the server; never trust the message itself
          .subscribe();
      } catch (_) { /* polling below still works */ }
      this.timer = setInterval(() => this.check(), 5000);
      this.check();
    },

    unwatch() {
      clearInterval(this.timer);
      if (this.channel) { Cloud.sb.removeChannel(this.channel); this.channel = null; }
    },
  };

  /* ==========================================================
     ORDERS  (owner tab: live list, mark paid, reject)
     ========================================================== */
  const Orders = {
    rows: [], channel: null, armed: null, busy: false,

    init() {
      this.list = $('#ordersList');
      this.sum = $('#ordersSum');
      this.list.addEventListener('click', (e) => this.onClick(e));
    },

    open() {
      if (!Cloud.enabled || !Cloud.session) { this.sum.textContent = 'Orders need cloud mode and an owner sign-in.'; return; }
      if (!this.channel) {
        this.channel = Cloud.sb.channel('thriftuncle-orders')
          .on('postgres_changes', { event: '*', schema: 'public', table: CONFIG.ordersTable }, () => this.load())
          .subscribe();
      }
      this.load();
    },

    stop() {
      if (this.channel) { Cloud.sb.removeChannel(this.channel); this.channel = null; }
      this.rows = [];
      if (this.list) { this.list.textContent = ''; this.sum.textContent = ''; }
    },

    async load() {
      const res = await Cloud.call((sb) => sb.from(CONFIG.ordersTable).select('*').order('created_at', { ascending: false }).limit(50));
      if (!Cloud.session) return;
      if (!res.ok) { this.sum.textContent = res.msg.includes('table') ? 'Orders table not found. Run supabase/orders.sql.' : res.msg; return; }
      this.rows = res.data;
      this.render();
    },

    render() {
      const pending = this.rows.filter((o) => o.status === 'pending').length;
      this.sum.textContent = this.rows.length ? `${pending} pending of ${this.rows.length} recent orders` : 'No orders yet. New UPI orders appear here live.';
      this.list.innerHTML = this.rows.map((o) => `
        <li class="order">
          <div class="order__top"><b>${U.esc(o.order_code)}</b><span class="order__badge is-${U.esc(o.status)}">${U.esc(o.status.toUpperCase())}</span></div>
          <p class="order__amt">${money(o.exact_amount)}</p>
          ${o.perk ? `<p><b>REWARD: ${U.esc(o.perk)}</b> (${U.esc(o.reward_code)})</p>` : ''}
          <p>${U.esc(o.customer_name)}, ${U.esc(o.customer_city)}${o.customer_ig ? ' (@' + U.esc(o.customer_ig) + ')' : ''}</p>
          <p class="order__dim">${(o.items || []).map((p) => `${U.esc(p.title)} (${U.esc(p.size)})`).join('<br>')}</p>
          <p class="order__dim">UTR ${U.esc(o.utr)} · ${new Date(o.created_at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          ${o.status === 'pending' ? `<div class="order__btns">
            <button class="abtn abtn--solid" type="button" data-paid="${U.esc(o.id)}"><span class="abtn__label">MARK PAID &amp; LOCK ITEMS</span></button>
            <button class="abtn abtn--danger${this.armed === o.id ? ' is-armed' : ''}" type="button" data-reject="${U.esc(o.id)}"><span class="abtn__label">${this.armed === o.id ? 'TAP AGAIN' : 'REJECT / CANCEL'}</span></button>
          </div>` : ''}
        </li>`).join('');
    },

    async onClick(e) {
      const btn = e.target.closest('[data-paid],[data-reject]');
      if (!btn || this.busy) return;
      const { paid, reject } = btn.dataset;
      if (reject && this.armed !== reject) {
        this.armed = reject; this.render();
        setTimeout(() => { if (this.armed === reject) { this.armed = null; this.render(); } }, 3000);
        return;
      }
      this.busy = true; btn.disabled = true; this.armed = null;
      const res = paid
        ? await Cloud.call((sb) => sb.rpc('admin_mark_paid', { p_id: paid }))
        : await Cloud.call((sb) => sb.from(CONFIG.ordersTable).update({ status: 'cancelled' }).eq('id', reject).eq('status', 'pending').select('id'));
      this.busy = false;
      const done = res.ok && (paid ? res.data === true : res.data.length > 0);
      Toast.show(done ? (paid ? 'Marked paid. Items locked.' : 'Order cancelled')
        : res.msg || (paid ? 'Not marked: an item is already sold or the order changed.' : 'Order was already updated.'), 4200);
      await this.load();
      if (done && paid) Shop.syncCloud({ silent: true });
    },
  };

  window.ThriftUncle = { CONFIG, Cloud, Cart, Shop, Hero, DeepLink, QuickView, Bag, Admin };   // handy for the console / future milestones

  /* ==========================================================
     DROP COUNTDOWN  (store_settings row, CONFIG fallback)
     ========================================================== */
  const Drop = {
    KEY: 'thriftuncle.drop.v1', iso: '', label: '', timer: 0,
    async init() {
      this.box = $('#dropTimer');
      $('#dcSave').addEventListener('click', () => this.save($('#dcWhen').value));
      $('#dcClear').addEventListener('click', () => this.save(''));
      $('#dcClaim').addEventListener('click', async () => {
        const res = await Cloud.call((sb) => sb.rpc('claim_reward', { p_code: $('#dcCode').value.trim().toUpperCase() }));
        Toast.show(res.ok ? res.data : res.msg, 6000);
      });
      this.apply(Store.read(this.KEY, null));
      if (!Cloud.enabled || !Cloud.sb) return;
      const res = await Cloud.call((sb) => sb.from('store_settings').select('*').eq('id', 1).maybeSingle());
      if (res.ok && res.data) { this.apply(res.data); Store.write(this.KEY, res.data); }
    },
    apply(row) {
      this.iso = row ? row.next_drop || '' : CONFIG.nextDropISO;
      this.label = (row && row.drop_label) || CONFIG.nextDropLabel;
      if (row && row.drop_no) { CONFIG.dropNumber = row.drop_no; Hero.update(); }
      clearInterval(this.timer);
      this.timer = setInterval(() => this.tick(), 1000);
      this.tick();
    },
    tick() {
      const left = Math.floor((Date.parse(this.iso) - Date.now()) / 1000);
      this.box.hidden = !(left > 0);
      if (this.box.hidden) return;
      $('#dropLabel').textContent = this.label;
      const v = [left / 86400, (left / 3600) % 24, (left / 60) % 60, left % 60];
      this.box.querySelectorAll('b').forEach((b, i) => { b.textContent = U.pad2(Math.floor(v[i])); });
    },
    fill() {
      const d = new Date(this.iso);
      $('#dcWhen').value = isNaN(d) ? '' : new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
      $('#dcLabel').value = this.label;
      $('#dcNo').value = CONFIG.dropNumber;
    },
    async save(when) {
      const row = { id: 1, next_drop: when ? new Date(when).toISOString() : null, drop_label: $('#dcLabel').value.trim(), drop_no: Math.max(1, parseInt($('#dcNo').value, 10) || 1) };
      if (Cloud.enabled) {
        const res = await Cloud.call((sb) => sb.from('store_settings').upsert(row));
        if (!res.ok) return Toast.show(res.msg, 4200);
      }
      Store.write(this.KEY, row); this.apply(row); this.fill();
      Toast.show(when ? 'Countdown saved' : 'Countdown cleared');
    },
  };

  /* ==========================================================
     REWARDS  (separate customer session; the server picks every prize)
     ========================================================== */
  const Rewards = {
    ORDER: ['off150', 'off300', 'ship', 'gift', 'none'],
    LABEL: { off150: '₹150 OFF', off300: '₹300 OFF', ship: 'FREE SHIPPING', gift: 'FREE MYSTERY TEE / CAP', none: 'BETTER LUCK NEXT DROP' },
    SHORT: ['₹150 OFF', '₹300 OFF', 'FREE SHIP', 'FREE TEE/CAP', 'NEXT DROP'],
    sb: null, user: null, reward: null, turns: 0, busy: false, authMode: 'signin',

    init() {
      this.layer = Layers.create($('#rewards'), { onOpen: () => this.load() });
      $('#rwBtn').addEventListener('click', () => this.layer.open($('#rwBtn')));
      $('#wheel').innerHTML = this.wheelSVG();
      $('#rwGoogle').hidden = !CONFIG.googleLogin;
      $('#rwAuth').addEventListener('submit', (e) => { e.preventDefault(); this.auth(this.authMode === 'signup' ? 'signup' : 'password'); });
      $('#rewards').addEventListener('click', (e) => {
        const mode = e.target.closest('[data-auth-mode]');
        if (mode) { this.setAuthMode(mode.dataset.authMode); return; }
        const b = e.target.closest('[data-rw]');
        if (b) this.auth(b.dataset.rw);
      });
      $('#rwSpin').addEventListener('click', () => this.spin());
      $('#rwCopy').addEventListener('click', async () => {
        const code = $('#rwCode').textContent;
        const copied = await U.copy(code);
        this.say(copied ? 'Reward code copied.' : 'Could not copy the code. Select and copy it manually.');
      });
      document.addEventListener('cart:change', () => this.render());
      if (!Cloud.enabled || !Cloud.sb) return this.say('Rewards open when the live store is connected.');
      this.sb = window.supabase.createClient(CONFIG.supabaseUrl.trim().replace(/\/+$/, ''), CONFIG.supabaseAnonKey.trim(), {
        auth: { storageKey: 'thriftuncle.member.v1', persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
      });
      this.sb.auth.onAuthStateChange((_e, session) => { this.user = session ? session.user : null; setTimeout(() => this.load(), 0); });
    },
    wheelSVG() {
      const point = (angle, radius) => {
        const radians = angle * Math.PI / 180;
        return `${(100 + Math.sin(radians) * radius).toFixed(2)} ${(100 - Math.cos(radians) * radius).toFixed(2)}`;
      };
      const slices = this.SHORT.map((label, i) => {
        const start = point(i * 72, 91), end = point((i + 1) * 72, 91);
        const center = 36 + i * 72;
        return `<path d="M 100 100 L ${start} A 91 91 0 0 1 ${end} Z" fill="${i % 2 ? '#1c1c22' : '#0d0d11'}" stroke="rgba(226,226,232,.22)" stroke-width="1"/>` +
          `<g transform="rotate(${center} 100 100)"><text class="wheel__slice-label"${center > 90 && center < 270 ? ' transform="rotate(180 100 42)"' : ''} x="100" y="42">${U.esc(label)}</text></g>`;
      }).join('');
      const studs = Array.from({ length: 40 }, (_, i) => {
        const angle = i * 9 * Math.PI / 180;
        const x = (100 + Math.sin(angle) * 96).toFixed(2);
        const y = (100 - Math.cos(angle) * 96).toFixed(2);
        return `<circle cx="${x}" cy="${y}" r="${i % 4 === 0 ? 1.15 : .55}" class="wheel__stud"/>`;
      }).join('');
      return `<svg viewBox="0 0 200 200" aria-hidden="true" focusable="false"><defs><linearGradient id="wheelChrome" x1="0" y1="0" x2="1" y2="1"><stop stop-color="#f8f8fb"/><stop offset=".32" stop-color="#777783"/><stop offset=".58" stop-color="#e4e4ea"/><stop offset="1" stop-color="#5a5a64"/></linearGradient></defs>${slices}<circle class="wheel__rim" cx="100" cy="100" r="92"/><g>${studs}</g><circle class="wheel__hub" cx="100" cy="100" r="19"/><text class="wheel__hub-label" x="100" y="104">TU</text></svg>`;
    },
    setAuthMode(mode) {
      this.authMode = mode === 'signup' ? 'signup' : 'signin';
      const signup = this.authMode === 'signup';
      $('#rwSignInTab').classList.toggle('is-active', !signup);
      $('#rwCreateTab').classList.toggle('is-active', signup);
      $('#rwSignInTab').setAttribute('aria-selected', String(!signup));
      $('#rwCreateTab').setAttribute('aria-selected', String(signup));
      $('#rwAuthSubmit').textContent = signup ? 'CREATE ACCOUNT' : 'SIGN IN';
      $('#rwPass').autocomplete = signup ? 'new-password' : 'current-password';
    },
    say(t) { $('#rwMsg').textContent = t; },
    async auth(mode) {
      if (!this.sb) return;
      const a = this.sb.auth, back = location.origin + location.pathname;
      const email = $('#rwEmail').value.trim(), password = $('#rwPass').value;
      if (mode === 'out') { await a.signOut({ scope: 'local' }); return this.say('Signed out.'); }
      if (mode === 'google') return a.signInWithOAuth({ provider: 'google', options: { redirectTo: back } });
      if (!email || (mode !== 'link' && password.length < 6)) return this.say(mode === 'link' ? 'Enter your email.' : 'Enter your email and a password of 6+ characters.');
      this.say('Working…');
      const { data, error } = mode === 'link' ? await a.signInWithOtp({ email, options: { emailRedirectTo: back } })
        : mode === 'signup' ? await a.signUp({ email, password, options: { emailRedirectTo: back } })
        : await a.signInWithPassword({ email, password });
      this.say(error ? error.message : data.session ? '' : 'Check your inbox and tap the link.');
    },
    async load() {
      if (!this.sb) return;
      if (!this.user) this.reward = null;
      else {
        const { data, error } = await this.sb.rpc('my_reward');
        if (!error) this.reward = data;
      }
      this.render(); Bag.render();
    },
    render() {
      if (!this.sb) return;
      $('#rwAuth').hidden = !!this.user;
      $('#rwPlay').hidden = !this.user;
      const r = this.reward;
      $('#rwSpin').disabled = !!r || this.busy;
      const voucher = !!(r && r.prize !== 'none');
      $('#rwVoucher').hidden = !voucher;
      if (voucher) {
        $('#rwPrize').textContent = this.LABEL[r.prize] || 'YOUR REWARD';
        $('#rwMinOrder').textContent = U.price(r.min_order);
        $('#rwCode').textContent = r.code || '';
        $('#rwCopy').disabled = !r.code;
      }
      if (!this.user || this.busy) return;
      this.say(!r ? 'You have 1 spin for this drop.'
        : r.prize === 'none' ? 'Better luck next drop.'
        : r.used ? `${this.LABEL[r.prize]} has been used.`
        : `${this.LABEL[r.prize]} • orders of ${U.price(r.min_order)}+ • ${r.code}`);
    },
    async spin() {
      if (this.busy || !this.user) return;
      this.busy = true; $('#rwSpin').disabled = true; this.say('Spinning…');
      const { data, error } = await this.sb.rpc('spin_wheel');
      if (error) { this.busy = false; $('#rwSpin').disabled = false; return this.say(error.message); }
      this.turns += 5;
      const prizeIndex = data ? this.ORDER.indexOf(data.prize) : -1;
      if (prizeIndex < 0) {
        this.busy = false;
        $('#rwSpin').disabled = false;
        return this.say('The server returned an unknown reward. Please refresh and try again.');
      }
      $('#wheel').style.transform = `rotate(${this.turns * 360 + 324 - prizeIndex * 72}deg)`;
      setTimeout(() => { this.busy = false; this.load(); }, CONFIG.reducedMotion ? 0 : 4300);
    },
    /** The reward that applies to the current bag, if any. check_order() re-validates it. */
    active() {
      const r = this.reward;
      return r && !r.used && r.prize !== 'none' && Cart.total() >= r.min_order ? r : null;
    },
  };

  /* ==========================================================
     BOOT
     ========================================================== */
  function boot() {
    Cart.setCount(0);
    Layers.init();
    DeepLink.init();                   // read ?piece=… (opens after the intro)
    Cloud.init();                      // decides Cloud vs Local Preview mode from CONFIG
    Shop.init();                       // grid renders even if GSAP fails to load (cloud mode: from the cached copy)
    if (!Cloud.enabled || Shop.products.length) Cart.restore();   // bag survives a refresh (cloud + nothing cached: restored after first sync)
    QuickView.init();
    Bag.init();
    Admin.init();
    UpiPay.init();
    Orders.init();
    Drop.init();
    Rewards.init();
    Shop.syncCloud();                  // cloud mode: fetch the live catalogue while the intro plays (no-op in local mode)

    if (!window.gsap) { Intro.skip(); return; }

    Intro.bindTilt();
    el.replay.addEventListener('click', () => Intro.play());

    // Reduced-motion users skip the auto intro on first load (Replay still works)
    if (CONFIG.reducedMotion) Intro.skip(); else Intro.play();
  }

  // Wait for fonts + logo so the first frame of the flip is never blank
  const ready = Promise.all([
    document.fonts ? document.fonts.ready : Promise.resolve(),
    el.brandLogo.decode ? el.brandLogo.decode().catch(() => {}) : Promise.resolve(),
  ]);
  const safety = new Promise((r) => setTimeout(r, 1500));   // never block longer than 1.5s
  Promise.race([ready, safety]).then(boot);
})();
