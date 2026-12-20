/* ==========================================================
   THRIFT UNCLE — script.js  (Milestone 1 + 2 + 3)
   Modules:  CONFIG · DOM · Intro (preloader) · Util/Store/Toast/Layers (shared) · Cart · Shop (catalogue + grid)
             · QuickView (photo gallery) · Bag (drawer + WhatsApp checkout) · Photo (canvas compressor)
             · Admin (PIN-gated inventory manager) · Boot
   Everything animated is transform/opacity only → GPU friendly.
   ========================================================== */

(() => {
  'use strict';

  /* ---------- CONFIG ---------- */
  const CONFIG = {
    // ▼▼▼ EDIT THESE ▼▼▼ ------------------------------------------------------
    whatsappNumber: '919999999999',   // country code + number, digits only (91 = India). Swap in your friend's number here.
    adminPin: '1234',                 // PIN for the hidden Admin panel. Change it! (see note in the reply: this is a soft lock)
    // ▲▲▲ EDIT THESE ▲▲▲ ------------------------------------------------------

    loadDuration: 3.4,          // seconds for the 0 → 100% counter
    reducedMotion: window.matchMedia('(prefers-reduced-motion: reduce)').matches,

    // Admin photo uploads are shrunk on a <canvas> so localStorage (≈5 MB) isn't bloated
    maxPhotos: 6,               // per item
    photoMaxSide: 900,          // px, longest edge
    photoQuality: 0.7,          // JPEG quality 0–1

    // localStorage keys (bump the suffix if the product shape ever changes)
    keys: {
      products: 'thriftuncle.products.v1',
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
    },

    /** Fallback: no GSAP (offline / CDN blocked) → show the page immediately. */
    skip() {
      root.classList.remove('is-loading');
      root.classList.add('is-docked');
      el.loader.hidden = true;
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
      if (this.has(product.id)) return false;
      this.items.push(product);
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
    restore() {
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
     - If the owner has used the Admin panel, their saved catalogue (localStorage) replaces it on this browser.
     - Admin → Data → "Copy JS snippet" generates a replacement for this whole `products: [...]` block.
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

    CATEGORIES: ['jackets', 'tees', 'hoodies', 'bottoms'],
    seed: [],
    active: 'all',
    cards: [],
    io: null,

    init() {
      this.grid = $('#productGrid');
      this.filters = $('#filters');
      this.scroller = this.filters ? this.filters.querySelector('.filters__scroll') : null;
      this.countEl = $('#archiveCount');
      this.emptyEl = $('#gridEmpty');
      if (!this.grid) return;

      this.seed = JSON.parse(JSON.stringify(this.products));   // keep a pristine copy for "Reset"
      this.load();
      U.imageFallback(this.grid);
      this.setupReveal();
      this.bindEvents();
      this.render();
      this.applyFilter('all');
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

    /** Saved catalogue (Admin) wins over the seed; an empty saved list is respected (owner deleted everything). */
    load() {
      const saved = Store.read(CONFIG.keys.products, null);
      const source = Array.isArray(saved) ? saved : this.seed;
      this.products = source.map((p) => this.normalize(p));
    },
    save() { return Store.write(CONFIG.keys.products, this.products); },

    get(id) { return this.products.find((p) => p.id === id); },
    nextId() {
      const max = Math.max(0, ...this.products.map((p) => parseInt(String(p.id).replace(/\D/g, ''), 10) || 0));
      return 'tu-' + String(max + 1).padStart(3, '0');
    },

    /* Mutations used by the Admin panel. Each one persists, then refreshes the live grid + bag. Returns false if storage is full. */
    add(product) {
      this.products.unshift(product);
      if (!this.save()) { this.products.shift(); return false; }
      this.refresh();
      return true;
    },
    setSold(id, sold) {
      const p = this.get(id);
      if (!p) return false;
      const before = p.isSoldOut;
      p.isSoldOut = sold;
      if (!this.save()) { p.isSoldOut = before; return false; }
      this.refresh();
      return true;
    },
    remove(id) {
      const i = this.products.findIndex((p) => p.id === id);
      if (i < 0) return false;
      const [gone] = this.products.splice(i, 1);
      if (!this.save()) { this.products.splice(i, 0, gone); return false; }
      this.refresh();
      return true;
    },
    reset() {
      Store.drop(CONFIG.keys.products);
      this.products = this.seed.map((p) => this.normalize(p));
      this.refresh();
    },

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
    cardHTML(p) {
      const sold = p.isSoldOut;
      const n = p.images.length;
      const title = U.esc(p.title);
      return `
      <article class="card${sold ? ' is-sold' : ''}" data-id="${U.esc(p.id)}" data-cat="${p.category}">
        <button class="card__media" type="button" data-open="${U.esc(p.id)}" aria-label="Quick view: ${title}">
          <span class="card__ph" aria-hidden="true"><img src="logo.png" alt="" draggable="false"><span>${p.category.toUpperCase()}</span></span>
          ${n ? `<img class="card__img" src="${U.esc(p.images[0])}" alt="" width="640" height="800" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}
          <span class="tag tag--status ${sold ? 'tag--sold' : 'tag--one'}">${sold ? 'SOLD OUT' : '1 OF 1'}</span>
          <span class="tag tag--size">SIZE ${U.esc(p.size)}</span>
          ${n > 1 ? `<span class="tag tag--count" aria-label="${n} photos">1/${n}</span>` : ''}
        </button>
        <div class="card__body">
          <h3 class="card__title"><button class="card__titlebtn" type="button" data-open="${U.esc(p.id)}">${title}</button></h3>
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
      if (this.emptyEl) this.emptyEl.hidden = shown > 0;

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
        else { Cart.add(product); Toast.show('Added to your bag'); }
      });

      // Single source of truth: any cart change (grid, quick-view, bag drawer) refreshes buttons
      document.addEventListener('cart:change', () => this.syncButtons());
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
        fit: q('#qvFit'), price: q('#qvPrice'), addBtn: q('#qvAdd'), bagBtn: q('#qvBag'), prev: q('#qvPrev'), next: q('#qvNext'),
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
      this.eyebrow.textContent = `${p.category.toUpperCase()} • ARCHIVE PIECE`;
      this.title.textContent = p.title;
      this.size.textContent = p.size;
      this.cond.textContent = p.condition;
      this.cat.textContent = p.category.charAt(0).toUpperCase() + p.category.slice(1);
      this.fit.textContent = p.fit || 'Exact measurements on request. Message us on WhatsApp.';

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

    toggleBag() {
      const p = this.product;
      if (!p || p.isSoldOut) return;
      U.tap(this.addBtn);
      if (Cart.has(p.id)) Cart.remove(p.id);
      else { Cart.add(p); Toast.show('Added to your bag'); }
    },

    /** Status tag, price, and the add / in-bag state. */
    syncCTA() {
      const p = this.product;
      if (!p || !this.rootEl) return;
      const sold = p.isSoldOut, inBag = Cart.has(p.id);
      this.status.textContent = sold ? 'SOLD OUT' : '1 OF 1';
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
      this.totalEl.textContent = U.price(Cart.total());
      this.list.innerHTML = items.map((p) => `
        <li class="bagitem">
          <div class="bagitem__thumb">${p.images[0] ? `<img src="${U.esc(p.images[0])}" alt="" loading="lazy" decoding="async" referrerpolicy="no-referrer" draggable="false">` : ''}</div>
          <div>
            <p class="bagitem__title">${U.esc(p.title)}</p>
            <p class="bagitem__meta">SIZE ${U.esc(p.size)} • 1 OF 1</p>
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

      if (mode === 'copy') {
        const ok = await U.copy(Cart.message(c));
        Toast.show(ok ? 'Order summary copied. Paste it in WhatsApp.' : 'Could not copy. Use the WhatsApp button instead.', 3200);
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
     Phone photos are 3–10 MB; localStorage holds ~5 MB. So each upload is decoded, scaled so the longest
     edge is CONFIG.photoMaxSide, and re-encoded as a JPEG data URL (~60–150 KB) on a throw-away <canvas>.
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
        const url = canvas.toDataURL('image/jpeg', CONFIG.photoQuality);
        canvas.width = canvas.height = 0;                        // free the bitmap memory right away
        return url;
      } finally { d.done(); }
    },
  };

  /* ==========================================================
     ADMIN  (PIN-gated no-code inventory manager)
     Add items (with photo uploads) · mark AVAILABLE / SOLD OUT · delete · export · reset.
     NOTE: the PIN is a soft lock (it lives in this file). It keeps casual visitors out, nothing more.
     NOTE: saved data lives in THIS browser's localStorage. Use Data → "Copy JS snippet" to publish for everyone.
     ========================================================== */
  const Admin = {
    layer: null,
    unlocked: false,
    photos: [],            // uploaded photos waiting in the add form (compressed data URLs)
    armedId: null,         // inventory row whose Delete button is armed (two-tap delete)
    armTimer: 0,
    fails: 0, lockUntil: 0,

    init() {
      const rootEl = $('#admin');
      if (!rootEl) return;
      this.rootEl = rootEl;
      const q = (s) => rootEl.querySelector(s);
      Object.assign(this, {
        gate: q('#adminGate'), pin: q('#adminPin'), gateErr: q('#gateErr'), consoleEl: q('#adminConsole'), lockBtn: q('#adminLock'),
        tabs: [...rootEl.querySelectorAll('.tab')],
        panes: { add: q('#tabAdd'), stock: q('#tabStock'), data: q('#tabData') },
        form: q('#addForm'), msg: q('#addMsg'), files: q('#afFiles'), busy: q('#afBusy'), prev: q('#afPrev'),
        stockList: q('#stockList'), stockSum: q('#stockSum'),
        stats: q('#dataStats'), meter: q('#dataMeter'), meterNote: q('#dataMeterNote'), snippetBox: q('#snippetBox'),
      });
      this.f = { title: q('#afTitle'), cat: q('#afCat'), price: q('#afPrice'), size: q('#afSize'), cond: q('#afCond'), fit: q('#afFit'), urls: q('#afUrls') };

      this.layer = Layers.create(rootEl, { onOpen: () => this.sync() });
      U.imageFallback(this.stockList);

      // Triggers: footer credit + Ctrl/Cmd-free shortcut Ctrl + Shift + A
      $('#adminTrigger').addEventListener('click', (e) => this.toggle(e.currentTarget));
      document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.code === 'KeyA') {
          e.preventDefault();
          if (!root.classList.contains('is-loading')) this.toggle();
        }
      });

      this.gate.addEventListener('submit', (e) => { e.preventDefault(); this.tryPin(); });
      this.lockBtn.addEventListener('click', () => this.lock());
      this.tabs.forEach((t) => t.addEventListener('click', () => this.showTab(t.dataset.tab)));

      this.files.addEventListener('change', () => this.addFiles(this.files.files));
      this.prev.addEventListener('click', (e) => {
        const rm = e.target.closest('[data-rm]'), mk = e.target.closest('[data-first]');
        if (rm) this.photos.splice(+rm.dataset.rm, 1);
        else if (mk) this.photos.unshift(this.photos.splice(+mk.dataset.first, 1)[0]);
        else return;
        this.renderPhotos();
      });
      this.form.addEventListener('submit', (e) => { e.preventDefault(); this.submitItem(); });

      this.stockList.addEventListener('click', (e) => this.onStockClick(e));

      $('#dlJson').addEventListener('click', () => this.exportJson());
      $('#copyJs').addEventListener('click', () => this.copySnippet());
      $('#dlPhotos').addEventListener('click', () => this.downloadPhotos());
      this.armButton($('#resetData'), 'TAP AGAIN TO RESET', () => { Shop.reset(); Toast.show('Catalogue reset to the defaults in script.js'); });
    },

    /* ---------- open / lock ---------- */
    toggle(trigger) { if (this.layer.isOpen) this.layer.close(); else this.layer.open(trigger); },

    sync() {
      let ok = false;
      try { ok = sessionStorage.getItem('thriftuncle.admin') === '1'; } catch (_) { ok = false; }
      this.unlocked = ok;
      this.gate.hidden = ok;
      this.consoleEl.hidden = !ok;
      this.lockBtn.hidden = !ok;
      this.pin.value = ''; this.gateErr.textContent = '';
      if (ok) this.showTab(this.activeTab || 'add');
    },

    tryPin() {
      const now = Date.now();
      if (now < this.lockUntil) { this.gateErr.textContent = `Too many tries. Wait ${Math.ceil((this.lockUntil - now) / 1000)}s.`; return; }
      if (this.pin.value.trim() === String(CONFIG.adminPin)) {
        this.fails = 0;
        try { sessionStorage.setItem('thriftuncle.admin', '1'); } catch (_) { /* session-only unlock is optional */ }
        this.sync();
        const first = this.tabs[0];
        if (first) first.focus({ preventScroll: true });
        return;
      }
      this.pin.value = '';
      if (++this.fails >= 5) { this.fails = 0; this.lockUntil = now + 30000; this.gateErr.textContent = 'Too many tries. Locked for 30 seconds.'; }
      else this.gateErr.textContent = 'Wrong PIN.';
      if (!CONFIG.reducedMotion && this.gate.animate) {
        this.gate.animate([{ transform: 'translateX(0)' }, { transform: 'translateX(-8px)' }, { transform: 'translateX(8px)' }, { transform: 'translateX(0)' }], { duration: 260, easing: 'ease-out' });
      }
      this.pin.focus();
    },

    lock() {
      try { sessionStorage.removeItem('thriftuncle.admin'); } catch (_) { /* ignore */ }
      this.sync();
      this.pin.focus({ preventScroll: true });
    },

    showTab(name) {
      this.activeTab = name;
      this.tabs.forEach((t) => {
        const on = t.dataset.tab === name;
        t.classList.toggle('is-active', on);
        t.setAttribute('aria-selected', on);
        t.tabIndex = on ? 0 : -1;
      });
      Object.entries(this.panes).forEach(([k, pane]) => { pane.hidden = k !== name; });
      if (name === 'stock') this.renderStock();
      if (name === 'data') this.renderData();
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
        try { this.photos.push(await Photo.compress(file)); } catch (_) { failed++; }
        this.renderPhotos();
      }
      this.busy.textContent = '';
      const notes = [];
      if (incoming.length > batch.length) notes.push(`Only ${CONFIG.maxPhotos} photos allowed, extras skipped.`);
      if (failed) notes.push(`${failed} photo${failed === 1 ? '' : 's'} could not be read. Try JPG or PNG.`);
      this.say(notes.join(' '));
    },

    renderPhotos() {
      this.prev.innerHTML = this.photos.map((src, i) => `
        <li class="pphoto">
          <img src="${U.esc(src)}" alt="Upload ${i + 1}">
          ${i === 0 ? '<span class="pphoto__cover">COVER</span>' : `<button class="pphoto__mk" type="button" data-first="${i}">SET COVER</button>`}
          <button class="pphoto__rm" type="button" data-rm="${i}" aria-label="Remove photo ${i + 1}">×</button>
        </li>`).join('');
    },

    say(text, ok = false) { this.msg.textContent = text; this.msg.classList.toggle('is-ok', ok); },

    /** Pasted URLs / paths → clean list. Only http(s), data:image and relative image paths are accepted. */
    parseUrls(raw) {
      return raw.split(/\r?\n/).map((s) => s.trim()).filter(Boolean)
        .filter((s) => /^(https?:\/\/\S+|data:image\/\S+|(?!\w+:)[\w\-./%()@+ ]+\.(jpe?g|png|webp|avif|gif)(\?\S*)?)$/i.test(s));
    },

    submitItem() {
      const f = this.f;
      const title = f.title.value.trim();
      const price = Math.round(Number(f.price.value));
      const size = f.size.value.trim();
      const condition = f.cond.value.trim();
      const urls = this.parseUrls(f.urls.value);
      const images = [...this.photos, ...urls].slice(0, CONFIG.maxPhotos);

      if (title.length < 3) return this.say('Add a title.'), f.title.focus();
      if (!(price > 0)) return this.say('Add a price in ₹.'), f.price.focus();
      if (!size) return this.say('Add a size.'), f.size.focus();
      if (!condition) return this.say('Add a condition, e.g. 9/10.'), f.cond.focus();
      if (!images.length) return this.say('Add at least one photo (upload or paste a URL / path).');

      const product = Shop.normalize({ id: Shop.nextId(), title, category: f.cat.value, price, size, condition, fit: f.fit.value.trim(), isSoldOut: false, images });
      if (!Shop.add(product)) return this.say('Browser storage is full. Remove an item or some photos, or paste image paths instead of uploading.');

      this.form.reset();
      this.photos = [];
      this.renderPhotos();
      this.say(`Added “${product.title}” to the drop. It's live on this device.`, true);
      Toast.show('New piece added to the drop');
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
            <button class="stock__del${this.armedId === p.id ? ' is-armed' : ''}" type="button" data-del>${this.armedId === p.id ? 'CONFIRM?' : 'DELETE'}</button>
          </div>
        </li>`).join('');
    },

    onStockClick(e) {
      const row = e.target.closest('.stock__item');
      if (!row) return;
      const id = row.dataset.id;
      const set = e.target.closest('[data-set]');
      if (set) {
        const sold = set.dataset.set === 'sold';
        const p = Shop.get(id);
        if (!p || p.isSoldOut === sold) return;
        if (!Shop.setSold(id, sold)) Toast.show('Could not save. Browser storage is full.');
        else Toast.show(sold ? 'Marked SOLD OUT' : 'Back to AVAILABLE (1 of 1)');
        return;
      }
      if (e.target.closest('[data-del]')) {
        clearTimeout(this.armTimer);
        if (this.armedId === id) {                                // second tap → really delete
          this.armedId = null;
          if (Shop.remove(id)) Toast.show('Item deleted'); else Toast.show('Could not save. Browser storage is full.');
          return;
        }
        this.armedId = id;                                        // first tap → arm for 3 s
        this.renderStock();
        this.armTimer = setTimeout(() => { this.armedId = null; this.renderStock(); }, 3000);
      }
    },

    /* ---------- DATA / EXPORT ---------- */
    renderData() {
      const list = Shop.products;
      const live = list.filter((p) => !p.isSoldOut).length;
      this.stats.innerHTML = `<div><b>${list.length}</b><span>PIECES</span></div><div><b>${live}</b><span>AVAILABLE</span></div><div><b>${list.length - live}</b><span>SOLD OUT</span></div>`;

      const used = Store.size(CONFIG.keys.products);
      const pct = Math.min(1, used / 4800000);                    // ≈ 5M characters is the common localStorage ceiling
      this.meter.style.transform = `scale3d(${pct}, 1, 1)`;
      const embedded = this.portable().files.length;
      const hasSaved = Store.read(CONFIG.keys.products, null) !== null;
      this.meterNote.textContent = `${hasSaved ? `Browser storage: ~${Math.round(used / 1024)} KB used (${Math.round(pct * 100)}% of the limit).` : 'Showing the default catalogue from script.js (nothing saved yet).'} ${embedded} uploaded photo${embedded === 1 ? '' : 's'}.`;
      $('#dlPhotos').disabled = embedded === 0;
      this.snippetBox.value = this.snippet();
    },

    /** Export-ready list: uploaded (data URL) photos are swapped for `images/<id>-<n>.jpg` paths + returned as files to save. */
    portable() {
      const files = [];
      const list = Shop.products.map((p) => ({
        ...p,
        images: p.images.map((src, i) => {
          if (!src.startsWith('data:')) return src;
          const name = `${p.id}-${i + 1}.jpg`;
          files.push({ name, dataUrl: src });
          return `images/${name}`;
        }),
      }));
      return { list, files };
    },

    snippet() {
      const { list } = this.portable();
      const j = (v) => JSON.stringify(v);
      const body = list.map((p) =>
`      { id: ${j(p.id)}, title: ${j(p.title)}, category: ${j(p.category)}, price: ${p.price}, size: ${j(p.size)}, condition: ${j(p.condition)}, isSoldOut: ${p.isSoldOut},
        fit: ${j(p.fit)},
        images: [
${p.images.map((s) => `          ${j(s)},`).join('\n')}
        ] },`).join('\n');
      return `    products: [\n${body}\n    ],`;
    },

    exportJson() {
      U.download('products.json', JSON.stringify(Shop.products, null, 2), 'application/json');
      Toast.show('products.json downloaded (full backup incl. uploaded photos)');
    },

    async copySnippet() {
      const ok = await U.copy(this.snippet());
      if (!ok) { this.snippetBox.focus(); this.snippetBox.select(); }
      Toast.show(ok ? 'JS snippet copied. Paste it over products: [ … ], in script.js' : 'Copy blocked. The snippet is selected, copy it manually.', 3600);
    },

    async downloadPhotos() {
      const { files } = this.portable();
      if (!files.length) return;
      Toast.show(`Downloading ${files.length} photo${files.length === 1 ? '' : 's'}. Put them in an images/ folder.`, 4200);
      for (const f of files) {
        const blob = await (await fetch(f.dataUrl)).blob();
        U.download(f.name, blob);
        await new Promise((r) => setTimeout(r, 350));            // spaced out so browsers allow multiple downloads
      }
    },

    /** Two-tap confirm for destructive buttons. */
    armButton(btn, armedText, action) {
      const label = btn.querySelector('.abtn__label');
      const original = label.textContent;
      let timer = 0;
      const disarm = () => { btn.classList.remove('is-armed'); label.textContent = original; btn.dataset.armed = ''; };
      btn.addEventListener('click', () => {
        if (btn.dataset.armed) { clearTimeout(timer); disarm(); action(); return; }
        btn.dataset.armed = '1';
        btn.classList.add('is-armed');
        label.textContent = armedText;
        timer = setTimeout(disarm, 3000);
      });
    },
  };

  window.ThriftUncle = { CONFIG, Cart, Shop, QuickView, Bag, Admin };   // handy for the console / future milestones

  /* ==========================================================
     BOOT
     ========================================================== */
  function boot() {
    Cart.setCount(0);
    Layers.init();
    Shop.init();                       // grid renders even if GSAP fails to load
    Cart.restore();                    // bag survives a page refresh
    QuickView.init();
    Bag.init();
    Admin.init();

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
