(function () {
  'use strict';

  /* ================= 工具 ================= */
  const $ = (s, r) => (r || document).querySelector(s);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hash = n => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); };
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const RM = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const NS = 'http://www.w3.org/2000/svg';

  const PALETTES = {
    ruby:    { c1: '#ff9aa4', c2: '#c8324a', c3: '#7a1024', glow: 'rgba(255,90,110,.55)' },
    gold:    { c1: '#ffe9b0', c2: '#e2b25c', c3: '#8a5f1e', glow: 'rgba(255,200,110,.5)' },
    emerald: { c1: '#a8f0cf', c2: '#2f9c74', c3: '#0c4a37', glow: 'rgba(80,220,160,.45)' },
    ivory:   { c1: '#ffffff', c2: '#e8dcc8', c3: '#9c8b70', glow: 'rgba(255,245,220,.55)' },
    cobalt:  { c1: '#a9c7ff', c2: '#3f6fd0', c3: '#16306e', glow: 'rgba(90,140,255,.5)' }
  };

  /* ================= 树的几何 ================= */
  const CX = 500;
  const TIERS = [
    { apex: 95,  bottom: 320,  hw: 118, scallops: 5 },
    { apex: 180, bottom: 470,  hw: 180, scallops: 6 },
    { apex: 300, bottom: 620,  hw: 242, scallops: 7 },
    { apex: 430, bottom: 770,  hw: 305, scallops: 8 },
    { apex: 560, bottom: 915,  hw: 368, scallops: 9 },
    { apex: 690, bottom: 1045, hw: 430, scallops: 11 }
  ];

  function tierPath(t) {
    const span = t.bottom - t.apex;
    const left = CX - t.hw, right = CX + t.hw;
    let d = 'M ' + CX + ' ' + t.apex + ' ';
    d += 'C ' + (CX - t.hw * 0.42) + ' ' + (t.apex + span * 0.5) + ' ' +
         (left + t.hw * 0.1) + ' ' + (t.bottom - span * 0.3) + ' ' + left + ' ' + t.bottom + ' ';
    const step = (right - left) / t.scallops;
    const dip = Math.min(step * 0.34, 26);
    for (let i = 0; i < t.scallops; i++) {
      const x0 = left + step * i;
      const x1 = x0 + step;
      d += 'Q ' + ((x0 + x1) / 2) + ' ' + (t.bottom + dip) + ' ' + x1 + ' ' + t.bottom + ' ';
    }
    d += 'C ' + (right - t.hw * 0.1) + ' ' + (t.bottom - span * 0.3) + ' ' +
         (CX + t.hw * 0.42) + ' ' + (t.apex + span * 0.5) + ' ' + CX + ' ' + t.apex + ' Z';
    return d;
  }

  function hwAt(y) {
    let w = 0;
    for (let i = 0; i < TIERS.length; i++) {
      const t = TIERS[i];
      if (y >= t.apex && y <= t.bottom) {
        w = Math.max(w, t.hw * (y - t.apex) / (t.bottom - t.apex));
      }
    }
    return w;
  }

  (function buildTree() {
    const g = $('#tiers');
    if (!g) return;
    for (let i = 0; i < TIERS.length; i++) {
      const p = document.createElementNS(NS, 'path');
      p.setAttribute('d', tierPath(TIERS[i]));
      p.setAttribute('fill', 'url(#leafGrad)');
      p.setAttribute('stroke', 'rgba(232,196,128,0.09)');
      p.setAttribute('stroke-width', '1.4');
      p.setAttribute('stroke-linejoin', 'round');
      g.appendChild(p);
    }
  })();

  (function buildLights() {
    const box = $('#lights');
    if (!box) return;
    const TOTAL = 108;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < TOTAL; i++) {
      if (hash(i * 4.13) < 0.07) continue;
      const t = i / (TOTAL - 1);
      const y = 148 + t * 872;
      const w = hwAt(y) * 0.9;
      if (w < 4) continue;
      const a = t * Math.PI * 2 * 7.4 + 0.9;
      const x = CX + Math.cos(a) * w;
      const far = Math.sin(a) > 0;

      const s = document.createElement('span');
      s.className = 'light';
      s.style.left = (x / 10) + '%';
      s.style.top = (y / 12) + '%';
      s.style.setProperty('--s', 'calc(var(--u) * ' + (6.2 + hash(i * 3.31) * 3.4).toFixed(2) + ')');
      s.style.setProperty('--lc', hash(i * 9.7) > 0.78 ? '#bfe0ff' : (hash(i * 5.5) > 0.5 ? '#ffe9b8' : '#ffcf87'));
      s.style.setProperty('--o', ((far ? 0.3 : 0.82) * (0.62 + hash(i * 7.7) * 0.38)).toFixed(2));
      s.style.setProperty('--d', (2.6 + hash(i * 2.9) * 3.2).toFixed(2) + 's');
      s.style.setProperty('--dl', (-hash(i * 8.3) * 6).toFixed(2) + 's');
      frag.appendChild(s);
    }
    box.appendChild(frag);
  })();

  (function buildStars() {
    const box = $('#stars');
    if (!box) return;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 74; i++) {
      const s = document.createElement('span');
      s.className = 'star';
      s.style.left = (hash(i * 1.7) * 100).toFixed(2) + '%';
      s.style.top = (hash(i * 4.9) * 58).toFixed(2) + '%';
      s.style.setProperty('--sz', (0.7 + hash(i * 2.3) * 1.6).toFixed(2) + 'px');
      s.style.setProperty('--dur', (3.4 + hash(i * 6.1) * 6).toFixed(2) + 's');
      s.style.setProperty('--del', (-hash(i * 8.7) * 9).toFixed(2) + 's');
      s.style.setProperty('--op', (0.22 + hash(i * 3.9) * 0.6).toFixed(2));
      frag.appendChild(s);
    }
    box.appendChild(frag);
  })();

  const ROWS = [
    { y: 330, n: 2 }, { y: 396, n: 3 }, { y: 462, n: 3 }, { y: 530, n: 4 },
    { y: 600, n: 4 }, { y: 670, n: 5 }, { y: 740, n: 5 }, { y: 810, n: 6 },
    { y: 878, n: 6 }, { y: 940, n: 7 }
  ];

  const SLOTS = [];
  (function buildSlots() {
    let k = 0;
    for (const row of ROWS) {
      const hw = hwAt(row.y) * 0.78;
      for (let i = 0; i < row.n; i++) {
        const t = row.n === 1 ? 0 : (i / (row.n - 1)) * 2 - 1;
        SLOTS.push({
          x: CX + t * hw + (hash(k * 3.7) - 0.5) * 18,
          y: row.y + (hash(k * 9.1) - 0.5) * 12,
          size: 54 + (row.y - 330) / 610 * 26
        });
        k++;
      }
    }
  })();

  function slotFor(i) {
    if (i < SLOTS.length) return SLOTS[(i * 28) % SLOTS.length];
    const b = SLOTS[i % SLOTS.length];
    const ring = Math.floor(i / SLOTS.length);
    return {
      x: clamp(b.x + (hash(i * 2.3) - 0.5) * 46 + ring * 10, 90, 910),
      y: clamp(b.y + (hash(i * 5.1) - 0.5) * 34, 300, 1000),
      size: b.size * 0.88
    };
  }

  /* ================= 状态 ================= */
  const state = {
    me: null,
    tree: null,
    messages: [],
    slug: null,
    newId: null,
    pendingSlug: null,
    pickedColor: 'gold',
    soundOn: true
  };

  const els = {
    boot: $('#bootView'),
    welcome: $('#welcomeView'),
    tree: $('#treeView'),
    error: $('#errorView'),
    welcomeActions: $('#welcomeActions'),
    welcomeNote: $('#welcomeNote'),
    accountChip: $('#accountChip'),
    accountAvatar: $('#accountAvatar'),
    accountName: $('#accountName'),
    loginChip: $('#loginChip'),
    treeTitle: $('#treeTitle'),
    treeLede: $('#treeLede'),
    tally: $('#tallyText'),
    privacy: $('#privacyNote'),
    share: $('#shareBtn'),
    stage: $('#stage'),
    ornBox: $('#ornaments'),
    dockHint: $('#dockHint'),
    wishCount: null,
    errorTitle: $('#errorTitle'),
    errorText: $('#errorText'),
    toast: $('#toast')
  };

  /* ================= API ================= */
  async function api(path, opts) {
    const res = await fetch(path, Object.assign({
      credentials: 'same-origin',
      headers: { 'Accept': 'application/json' }
    }, opts || {}));
    let data;
    try { data = await res.json(); } catch (e) { data = { ok: false, error: 'bad_response' }; }
    if (!data || typeof data !== 'object') data = { ok: false, error: 'bad_response' };
    return data;
  }

  function postJSON(path, body) {
    return api(path, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify(body || {})
    });
  }

  const ERROR_TEXT = {
    empty_text: '先写一句祝福吧。',
    rate_limit: '慢一点，先喝口热可可再写。',
    tree_not_found: '这棵树不见了。',
    bad_request: '刚才的内容没传好，再试一次。',
    bad_origin: '来源校验没通过，刷新后再试。',
    server_error: '服务器走神了，稍后再试。',
    bad_response: '网络好像不太稳，稍后再试。',
    anon_disabled: '暂时不能领取新的树，稍后再试。'
  };

  /* ================= 视图 ================= */
  function showView(name) {
    els.boot.hidden = name !== 'boot';
    els.welcome.hidden = name !== 'welcome';
    els.tree.hidden = name !== 'tree';
    els.error.hidden = name !== 'error';
  }

  function showError(title, text) {
    els.errorTitle.textContent = title;
    els.errorText.textContent = text;
    showView('error');
  }

  /* ================= 顶栏账号 ================= */
  function setAccount(me) {
    if (!me) return;
    if (me.loggedIn) {
      els.accountChip.hidden = false;
      els.accountName.textContent = me.name || '树主';
      els.accountAvatar.innerHTML = '';
      if (me.avatar) {
        const img = document.createElement('img');
        img.src = me.avatar;
        img.alt = '';
        img.referrerPolicy = 'no-referrer';
        img.addEventListener('error', function () {
          els.accountAvatar.textContent = (me.name || '?').slice(0, 1);
        });
        els.accountAvatar.appendChild(img);
      } else {
        els.accountAvatar.textContent = (me.name || '?').slice(0, 1);
      }
    } else {
      els.accountChip.hidden = true;
    }

    const canWechat = me.wechatConfigured && me.inWechat;
    const canAnon = me.anonLogin && !me.loggedIn;
    els.loginChip.hidden = me.loggedIn || !(canWechat || canAnon);
    els.loginChip.textContent = canWechat ? '微信登录' : '领取一棵树';
  }

  /* ================= 路由 ================= */
  async function boot() {
    bindUI();
    initSnow();

    try {
      const me = await api('/api/me');
      state.me = me;
      setAccount(me);
      handleAuthQuery();
      const scanCode = recoverCodeFromHash();
      if (scanCode && await recoverFromHash(scanCode)) return;
      await route();
    } catch (e) {
      showError('连不上服务器', '请确认已运行 python server.py，然后刷新页面。');
    }
  }

  async function route() {
    const match = /^\/t\/([a-z0-9]{4,32})\/?$/i.exec(location.pathname);
    if (match) {
      await loadTree(match[1].toLowerCase(), false);
      return;
    }
    if (state.me && state.me.loggedIn) {
      history.replaceState({}, '', '/t/' + state.me.slug);
      await loadTree(state.me.slug, false);
      return;
    }
    renderWelcome();
    showView('welcome');
  }

  async function loadTree(slug, silent) {
    if (!silent) showView('boot');
    let data;
    try {
      data = await api('/api/tree/' + encodeURIComponent(slug));
    } catch (e) {
      showError('加载失败', '网络好像不太稳，稍后再试。');
      return;
    }
    if (!data.ok) {
      if (data.error === 'tree_not_found') {
        showError('这棵树不见了', '链接可能已经失效，或者树号写错了。');
      } else {
        showError('加载失败', ERROR_TEXT[data.error] || '稍后再试一次。');
      }
      return;
    }

    state.tree = data.tree;
    state.messages = data.messages || [];
    state.me = data.session;
    state.slug = data.tree.slug;

    setAccount(data.session);
    renderTree();
    showView('tree');
    requestAnimationFrame(setUnit);
    window.scrollTo(0, 0);
  }

  /* ================= 欢迎页 ================= */
  function renderWelcome() {
    const me = state.me || {};
    const box = els.welcomeActions;
    box.innerHTML = '';
    els.welcomeNote.textContent = '';

    const canWechat = me.wechatConfigured && me.inWechat;

    if (canWechat) {
      const a = document.createElement('a');
      a.className = 'btn-primary';
      a.href = '/auth/wechat';
      a.textContent = '微信登录，领取我的树';
      box.appendChild(a);
      els.welcomeNote.textContent = '登录后会得到一棵属于你的圣诞树。';
      return;
    }

    if (me.anonLogin) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn-primary';
      b.textContent = '领取我的圣诞树';
      b.addEventListener('click', openSignup);
      box.appendChild(b);
      els.welcomeNote.textContent = '不用注册。身份保存在这台浏览器里，换设备时重新领取一棵。';
      return;
    }

    const p = document.createElement('p');
    p.className = 'btn-ghost';
    p.style.cursor = 'default';
    p.textContent = me.wechatConfigured ? '请在微信中打开本页登录' : '暂时不能领取新的树';
    box.appendChild(p);
    els.welcomeNote.textContent = '普通浏览器不能登录，但依然可以为朋友的圣诞树留言。';
  }

  /* ================= 树的页面 ================= */
  function renderTree() {
    const t = state.tree;
    if (!t) return;

    if (t.isOwner) {
      els.treeTitle.textContent = '把心愿挂上树梢';
      els.treeLede.textContent = '这是你的圣诞树。朋友写下的祝福，会挂在这里。';
      els.privacy.innerHTML = LOCK_SVG + '树上的每一份祝福，只有你能全部看见';
    } else {
      els.treeTitle.textContent = t.ownerName + ' 的圣诞树';
      els.treeLede.textContent = '写一份祝福挂上去，只有你和树主能看见。';
      els.privacy.innerHTML = LOCK_SVG + '你只能看见自己写下的祝福';
    }

    const mineCount = state.messages.length;
    els.tally.innerHTML = '已收到 <b>' + t.total + '</b> 份祝福' +
      (!t.isOwner && mineCount ? ' · 你写了 ' + mineCount + ' 份' : '');

    els.share.hidden = !t.isOwner;

    if (t.isOwner) {
      els.dockHint.textContent = t.total === 0
        ? '把邀请链接发给朋友，等第一份祝福挂上来'
        : '点击挂饰，读一读朋友写给你的话';
    } else {
      els.dockHint.textContent = mineCount === 0
        ? '你会是第一个在这里留下祝福的人'
        : '点击挂饰，回看你写下的祝福';
    }

    renderOrnaments();
  }

  function renderOrnaments() {
    els.ornBox.innerHTML = '';
    const frag = document.createDocumentFragment();

    state.messages.forEach(function (m, i) {
      const slot = slotFor(i);
      const pal = PALETTES[m.color] || PALETTES.gold;
      const lockedLook = m.sealed && !m.unlocked;

      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'orn' + (lockedLook ? ' orn--sealed' : '') + (m.id === state.newId ? ' is-new' : '');
      b.style.left = (slot.x / 10).toFixed(3) + '%';
      b.style.top = (slot.y / 12).toFixed(3) + '%';
      b.style.setProperty('--size', 'calc(var(--u) * ' + slot.size.toFixed(1) + ')');
      b.style.setProperty('--hang', 'calc(var(--u) * ' + (24 + hash(i * 6.1) * 22).toFixed(1) + ')');
      b.style.setProperty('--sway', (4.2 + hash(i * 7.3) * 3.4).toFixed(2) + 's');
      b.style.setProperty('--delay', (-hash(i * 11.9) * 4).toFixed(2) + 's');
      b.style.setProperty('--c1', pal.c1);
      b.style.setProperty('--c2', pal.c2);
      b.style.setProperty('--c3', pal.c3);
      b.style.setProperty('--glow', pal.glow);
      b.setAttribute('aria-label', m.name + '的祝福' + (lockedLook ? '，封存中' : '，点击阅读'));

      b.innerHTML =
        '<span class="orn-swing">' +
          '<span class="orn-string"></span>' +
          '<span class="orn-ball">' +
            '<i class="orn-cap"></i>' +
            '<i class="orn-shine"></i>' +
            (lockedLook ? '<span class="orn-lock">' + LOCK_SVG_SMALL + '</span>' : '') +
          '</span>' +
          '<span class="orn-label">' + esc(m.name) + '</span>' +
        '</span>';

      b.addEventListener('click', function () { openWish(m); });
      frag.appendChild(b);
    });

    els.ornBox.appendChild(frag);

    if (state.newId) {
      setTimeout(function () {
        const node = els.ornBox.querySelector('.is-new');
        if (node) node.classList.remove('is-new');
      }, 3200);
    }
  }

  const LOCK_SVG = '<svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8.5 11V8a3.5 3.5 0 0 1 7 0v3"/></svg>';
  const LOCK_SVG_SMALL = '<svg viewBox="0 0 24 24" width="11" height="11" fill="none" stroke="rgba(255,255,255,.92)" stroke-width="2.4" stroke-linecap="round"><rect x="5" y="11.2" width="14" height="8.8" rx="2" fill="rgba(255,255,255,.88)" stroke="none"/><path d="M8.2 11.2V8.1a3.8 3.8 0 0 1 7.6 0v3.1"/></svg>';

  /* ================= 舞台缩放 ================= */
  function setUnit() {
    const w = els.stage.getBoundingClientRect().width;
    if (w > 0) els.stage.style.setProperty('--u', (w / 1000).toFixed(4) + 'px');
  }
  if (window.ResizeObserver) new ResizeObserver(setUnit).observe(els.stage);
  window.addEventListener('resize', setUnit);

  /* ================= 弹层 ================= */
  const readOverlay = $('#readOverlay');
  const formOverlay = $('#formOverlay');
  const devOverlay = $('#devOverlay');
  const shareOverlay = $('#shareOverlay');
  const codeOverlay = $('#codeOverlay');
  const recoverOverlay = $('#recoverOverlay');
  const scanOverlay = $('#scanOverlay');
  const tagCard = $('#tagCard');
  const tagText = $('#tagText');
  const tagQuote = $('.tag-quote', tagCard);
  const tagSealed = $('#tagSealed');
  const sealedTitle = $('#sealedTitle');
  const sealedCount = $('#sealedCount');
  const tagBadges = $('#tagBadges');
  const tagName = $('#tagName');
  const tagDate = $('#tagDate');

  let lastFocus = null;
  let openMsg = null;

  function topOverlay() {
    const list = [devOverlay, recoverOverlay, scanOverlay, codeOverlay, shareOverlay, formOverlay, readOverlay];
    for (let i = 0; i < list.length; i++) if (!list[i].hidden) return list[i];
    return null;
  }

  function overlaysOpen() {
    return !!(topOverlay());
  }

  function showOverlay(ov, focusEl) {
    ov.hidden = false;
    document.body.classList.add('is-locked');
    lastFocus = document.activeElement;
    setTimeout(function () {
      const el = focusEl || ov.querySelector('button, input, textarea');
      if (el && el.focus) el.focus({ preventScroll: true });
    }, 70);
  }

  function hideOverlay(ov) {
    ov.hidden = true;
    if (ov === scanOverlay) stopScan();
    if (!overlaysOpen()) {
      document.body.classList.remove('is-locked');
      if (lastFocus && lastFocus.focus) lastFocus.focus({ preventScroll: true });
      lastFocus = null;
    }
    if (ov === readOverlay) openMsg = null;
    if (ov === codeOverlay && state.pendingSlug) {
      const slug = state.pendingSlug;
      state.pendingSlug = null;
      location.href = '/t/' + slug;
    }
  }

  document.addEventListener('click', function (e) {
    const t = e.target.closest('[data-close]');
    if (!t) return;
    const ov = t.closest('.overlay');
    if (ov) hideOverlay(ov);
  });

  document.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      const ov = topOverlay();
      if (ov) { hideOverlay(ov); return; }
    }
    if (e.key === 'Tab') {
      const ov = topOverlay();
      if (!ov) return;
      const items = Array.prototype.filter.call(
        ov.querySelectorAll('button, input, textarea, a[href], select'),
        function (el) { return !el.disabled && el.offsetParent !== null; }
      );
      if (!items.length) return;
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    }
  });

  /* ================= 读祝福 ================= */
  const fmtDate = new Intl.DateTimeFormat('zh-CN', { month: 'long', day: 'numeric' });

  function fmtLeft(ms) {
    if (ms <= 0) return '就快开启了';
    const d = Math.floor(ms / 86400000);
    const h = Math.floor((ms % 86400000) / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    if (d > 0) return '还有 ' + d + ' 天 ' + h + ' 小时';
    if (h > 0) return '还有 ' + h + ' 小时 ' + m + ' 分';
    return '还有 ' + m + ' 分钟';
  }

  function addBadge(text, cls) {
    const span = document.createElement('span');
    span.className = 'badge' + (cls ? ' ' + cls : '');
    span.textContent = text;
    tagBadges.appendChild(span);
  }

  function openWish(msg) {
    const hidden = msg.text === null;

    tagCard.className = 'tag' + (hidden ? ' tag--sealed' : '');
    tagQuote.style.display = hidden ? 'none' : '';
    tagText.hidden = hidden;
    tagText.textContent = hidden ? '' : msg.text;
    tagSealed.hidden = !hidden;

    if (hidden) {
      sealedTitle.textContent = '这份祝福被雪封住了';
      sealedCount.textContent = fmtLeft((msg.unlockAt || 0) - Date.now());
    }

    tagBadges.innerHTML = '';
    if (msg.mine) addBadge('你写的');
    if (msg.sealed && !msg.unlocked) addBadge('封存至 12 月 25 日', 'badge--sealed');

    tagName.textContent = msg.name;
    tagDate.textContent = fmtDate.format(new Date(msg.createdAt));

    openMsg = msg;
    showOverlay(readOverlay, tagCard.querySelector('.card-close'));
    playChime(hidden ? [523.25, 783.99] : [659.25, 987.77], 0.7);
  }

  /* ================= 写祝福 ================= */
  const formName = $('#wishName');
  const formText = $('#wishText');
  const formSeal = $('#wishSeal');
  const counter = $('#counter');
  const formError = $('#formError');
  const formSub = $('#formSub');

  function pickedSwatch(color) {
    state.pickedColor = color;
    Array.prototype.forEach.call(document.querySelectorAll('#swatches .swatch'), function (s) {
      s.setAttribute('aria-pressed', s.getAttribute('data-color') === color ? 'true' : 'false');
    });
  }

  function openForm() {
    formError.hidden = true;
    if (state.me && state.me.loggedIn && !formName.value) {
      formName.value = state.me.name || '';
    }
    formSub.textContent = state.tree && state.tree.isOwner
      ? '它会挂在你的树上，等朋友来读'
      : '它会挂在 ' + (state.tree ? state.tree.ownerName : 'TA') + ' 的树上，只有你俩能看见';
    showOverlay(formOverlay, formText);
  }

  function submitWish() {
    const text = formText.value.trim();
    formError.hidden = true;

    if (!text) {
      formText.classList.add('shake');
      setTimeout(function () { formText.classList.remove('shake'); }, 460);
      formText.focus();
      return;
    }

    const btn = $('#submitWish');
    btn.disabled = true;
    btn.textContent = '正在挂上去…';

    postJSON('/api/tree/' + encodeURIComponent(state.slug) + '/wish', {
      name: formName.value.trim(),
      text: text,
      color: state.pickedColor,
      sealed: formSeal.checked
    }).then(function (res) {
      btn.disabled = false;
      btn.textContent = '挂上圣诞树';

      if (!res.ok) {
        formError.textContent = ERROR_TEXT[res.error] || '没挂上去，再试一次。';
        formError.hidden = false;
        return;
      }

      state.newId = res.id;
      formText.value = '';
      formSeal.checked = true;
      counter.textContent = '0 / 80';

      hideOverlay(formOverlay);
      showToast('祝福已挂上树梢 ✨');
      playChime([783.99, 1174.66], 1);
      loadTree(state.slug, true);
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '挂上圣诞树';
      formError.textContent = '网络好像不太稳，再试一次。';
      formError.hidden = false;
    });
  }

  /* ================= 领取树（匿名身份） ================= */
  function openSignup() {
    $('#devError').hidden = true;
    const input = $('#devName');
    if (!input.value) input.placeholder = '比如：小鹿';
    showOverlay(devOverlay, input);
  }

  function signup() {
    const name = $('#devName').value.trim() || '圣诞树友';
    const err = $('#devError');
    const btn = $('#devSubmit');
    err.hidden = true;
    btn.disabled = true;
    btn.textContent = '正在种树…';

    postJSON('/api/anon/login', { name: name }).then(function (res) {
      btn.disabled = false;
      btn.textContent = '领取我的树';
      if (!res.ok) {
        err.textContent = res.message || ERROR_TEXT[res.error] || '没领到，再试一次。';
        err.hidden = false;
        return;
      }

      hideOverlay(devOverlay);
      if (res.recover) {
        state.pendingSlug = res.slug;
        openCode(res.recover, true);
      } else {
        location.href = '/t/' + res.slug;
      }
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '领取我的树';
      err.textContent = '网络好像不太稳，再试一次。';
      err.hidden = false;
    });
  }

  function logout() {
    postJSON('/api/logout', {}).finally(function () {
      location.href = '/';
    });
  }

  /* ================= 二维码 ================= */
  function paintQR(box, text) {
    if (!box) return false;
    box.innerHTML = '';
    if (!window.qrcode) return false;
    try {
      const qr = window.qrcode(0, 'M');
      qr.addData(text);
      qr.make();
      box.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 4, scalable: true });
    } catch (e) {
      box.innerHTML = '';
    }
    return !!box.firstChild;
  }

  function isLocalHost() {
    return /^(localhost|127\.0\.0\.1|\[::1\])$/i.test(location.hostname);
  }

  /* ================= 找回码 ================= */
  function renderQR(code) {
    const box = $('#qrBox');
    const hint = $('#qrHint');
    const local = isLocalHost();
    const ok = paintQR(box, location.origin + '/#recover=' + encodeURIComponent(code));

    if (!ok) {
      hint.textContent = '二维码没能生成，复制上面的找回码一样可以找回';
      hint.classList.add('is-warn');
      return;
    }
    hint.textContent = local
      ? '当前是本机地址，手机扫码访问不到；换成公网域名后二维码才有效'
      : '用手机相机扫一扫，直接进入我的圣诞树';
    hint.classList.toggle('is-warn', local);
  }

  function openCode(code, isNew) {
    $('#codeTitle').textContent = isNew ? '保存你的找回码' : '你的找回码';
    $('#codeSub').textContent = isNew
      ? '换设备或清除浏览器数据后，用它找回这棵树'
      : '换设备时，在首页点「用找回码找回我的树」输入它';
    $('#codeInput').value = code;
    $('#codeDone').textContent = isNew ? '进入我的圣诞树' : '关闭';
    renderQR(code);
    showOverlay(codeOverlay, $('#codeCopy'));
  }

  function copyCode() {
    const input = $('#codeInput');
    input.focus();
    input.select();
    copyText(input.value).then(function (ok) {
      showToast(ok ? '找回码已复制，存到安全的地方' : '长按上面的找回码手动复制');
    });
  }

  function openMyCode() {
    api('/api/anon/code').then(function (res) {
      if (res.ok && res.code) openCode(res.code, false);
      else showToast('暂时拿不到找回码，刷新后再试');
    }).catch(function () {
      showToast('网络好像不太稳，稍后再试');
    });
  }

  function openRecover() {
    $('#recoverError').hidden = true;
    $('#recoverInput').value = '';
    showOverlay(recoverOverlay, $('#recoverInput'));
  }

  function submitRecover() {
    const input = $('#recoverInput');
    const err = $('#recoverError');
    const btn = $('#recoverSubmit');
    const code = input.value.trim();
    err.hidden = true;

    if (code.replace(/[^a-z0-9]/gi, '').length < 16) {
      err.textContent = '找回码看起来不完整，再检查一下。';
      err.hidden = false;
      input.focus();
      return;
    }

    btn.disabled = true;
    btn.textContent = '正在找…';
    postJSON('/api/anon/recover', { code: code }).then(function (res) {
      btn.disabled = false;
      btn.textContent = '找回我的树';
      if (!res.ok) {
        err.textContent = res.message || '没有找到这棵树，再核对一下找回码。';
        err.hidden = false;
        return;
      }
      location.href = '/t/' + res.slug;
    }).catch(function () {
      btn.disabled = false;
      btn.textContent = '找回我的树';
      err.textContent = '网络好像不太稳，再试一次。';
      err.hidden = false;
    });
  }

  /* ================= 相机扫码 ================= */
  let scanStream = null;
  let scanRaf = 0;
  let scanLast = 0;
  let scanBusy = false;
  let scanCanvas = null;
  let scanCtx = null;
  let scanMissAt = 0;

  function scanSupported() {
    return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) &&
      window.isSecureContext !== false;
  }

  function scanHint(msg, warn) {
    const el = $('#scanHint');
    if (!el) return;
    el.textContent = msg;
    el.classList.toggle('is-warn', !!warn);
  }

  function loadJsQR() {
    if (window.jsQR) return Promise.resolve(window.jsQR);
    return new Promise(function (resolve, reject) {
      const s = document.createElement('script');
      s.src = '/jsqr.js';
      s.onload = function () {
        if (window.jsQR) resolve(window.jsQR);
        else reject(new Error('jsQR missing'));
      };
      s.onerror = function () { reject(new Error('jsQR load failed')); };
      document.head.appendChild(s);
    });
  }

  function stopScan() {
    if (scanRaf) { cancelAnimationFrame(scanRaf); scanRaf = 0; }
    if (scanStream) {
      scanStream.getTracks().forEach(function (t) { t.stop(); });
      scanStream = null;
    }
    const v = $('#scanVideo');
    if (v) {
      v.pause();
      v.srcObject = null;
    }
    scanBusy = false;
  }

  function parseScanned(text) {
    const raw = (text || '').trim();
    if (!raw) return null;

    const mark = raw.indexOf('#recover=');
    if (mark >= 0) {
      let code = raw.slice(mark + '#recover='.length);
      try { code = decodeURIComponent(code); } catch (e) {}
      code = code.trim();
      if (/^[A-Za-z0-9-]{16,}$/.test(code)) return { kind: 'code', code: code };
      return null;
    }

    if (/^https?:\/\//i.test(raw)) {
      let url = null;
      try { url = new URL(raw); } catch (e) { return null; }
      const m = /^\/t\/([a-z0-9]{4,32})\/?$/.exec(url.pathname);
      if (m && url.origin === location.origin) return { kind: 'tree', slug: m[1] };
      return null;
    }

    if (/^[A-Za-z0-9-]{16,}$/.test(raw)) return { kind: 'code', code: raw };
    return null;
  }

  function handleScanHit(hit) {
    stopScan();
    if (hit.kind === 'tree') {
      hideOverlay(scanOverlay);
      location.href = '/t/' + hit.slug;
      return;
    }
    hideOverlay(scanOverlay);
    const input = $('#recoverInput');
    input.value = hit.code;
    if (recoverOverlay.hidden) openRecover();
    submitRecover();
  }

  function scanTick(ts) {
    scanRaf = requestAnimationFrame(scanTick);
    const v = $('#scanVideo');
    if (!v || !v.videoWidth) return;
    if (ts - scanLast < 120) return;  // 约 8 帧/秒，省电也够用
    scanLast = ts;
    if (scanBusy || !window.jsQR) return;
    scanBusy = true;
    try {
      const w = Math.min(480, v.videoWidth);
      const h = Math.max(1, Math.round(v.videoHeight * (w / v.videoWidth)));
      if (!scanCanvas) {
        scanCanvas = document.createElement('canvas');
        scanCtx = scanCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (scanCanvas.width !== w || scanCanvas.height !== h) {
        scanCanvas.width = w;
        scanCanvas.height = h;
      }
      scanCtx.drawImage(v, 0, 0, w, h);
      const img = scanCtx.getImageData(0, 0, w, h);
      const found = window.jsQR(img.data, w, h, { inversionAttempts: 'dontInvert' });
      if (found && found.data) {
        const parsed = parseScanned(found.data);
        if (parsed) { scanBusy = false; handleScanHit(parsed); return; }
        if (ts - scanMissAt > 2500) {
          scanMissAt = ts;
          scanHint('这个二维码不是找回码，再对准一点', true);
        }
      } else if (ts - scanMissAt > 2500) {
        scanMissAt = ts;
        scanHint('把二维码放进框里，对准就好', false);
      }
    } catch (e) {
      scanHint('识别出错了，换一下角度再试', true);
    } finally {
      scanBusy = false;
    }
  }

  function openScan() {
    if (!scanSupported()) {
      showToast('这台设备的浏览器不支持调用相机，手动输入找回码吧');
      return;
    }
    showOverlay(scanOverlay, null);
    scanHint('正在打开相机…');
    scanMissAt = performance.now();

    loadJsQR().catch(function () {
      scanHint('扫码组件没加载出来，手动输入找回码吧', true);
    });

    const constraints = {
      audio: false,
      video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
    };
    navigator.mediaDevices.getUserMedia(constraints).then(function (stream) {
      if (scanOverlay.hidden) { stream.getTracks().forEach(function (t) { t.stop(); }); return; }
      scanStream = stream;
      const v = $('#scanVideo');
      v.srcObject = stream;
      const played = v.play();
      if (played && played.catch) played.catch(function () {});
      scanLast = 0;
      scanHint('把二维码放进框里，对准就好');
      scanRaf = requestAnimationFrame(scanTick);
    }).catch(function (err) {
      const name = (err && err.name) || '';
      if (name === 'NotAllowedError' || name === 'SecurityError') {
        scanHint('相机权限被拒绝了，可以在浏览器设置里打开，或手动输入找回码', true);
      } else if (name === 'NotFoundError' || name === 'OverconstrainedError') {
        scanHint('没找到可用的摄像头，手动输入找回码吧', true);
      } else {
        scanHint('打不开相机，手动输入找回码吧', true);
      }
    });
  }

  function loginHref() {    const next = location.pathname.startsWith('/t/') ? location.pathname : '';
    return '/auth/wechat' + (next ? '?next=' + encodeURIComponent(next) : '');
  }

  function handleAuthQuery() {
    const q = new URLSearchParams(location.search);
    const auth = q.get('auth');
    if (!auth) return;
    const messages = {
      not_configured: '还没有配置微信登录。',
      state: '登录校验过期了，请再试一次。',
      denied: '你取消了微信授权。',
      network: '连接微信失败，稍后再试。',
      token: '微信没有返回有效的登录信息。'
    };
    showToast(messages[auth] || '登录没有完成。');
    history.replaceState({}, '', location.pathname);
  }

  /* ================= 扫码找回 ================= */
  function recoverCodeFromHash() {
    const m = /^#recover=(.+)$/.exec(location.hash || '');
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }

  async function recoverFromHash(code) {
    // 先清掉地址栏里的找回码，避免刷新或截图时再次出现在历史记录里
    history.replaceState(null, '', location.pathname + location.search);
    try {
      const res = await postJSON('/api/anon/recover', { code: code });
      if (res.ok) {
        location.replace('/t/' + res.slug);
        return true;
      }
      showToast(res.message || '这个找回码没有对上，再检查一下');
    } catch (e) {
      showToast('网络好像不太稳，稍后再试');
    }
    return false;
  }

  /* ================= 分享 ================= */
  async function copyText(text) {
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
        return true;
      }
    } catch (e) {}
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.setAttribute('readonly', '');
    ta.style.position = 'fixed';
    ta.style.top = '-1000px';
    document.body.appendChild(ta);
    ta.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch (e) {}
    ta.remove();
    return ok;
  }

  function treeUrl() {
    return state.slug ? location.origin + '/t/' + state.slug : '';
  }

  /* ================= 分享海报 ================= */
  const POSTER_W = 1080;
  const POSTER_H = 1440;
  const FONT_SERIF = '"Songti SC","STSong","Noto Serif SC","Source Han Serif SC","SimSun",Georgia,serif';
  const FONT_SANS = '"PingFang SC","Microsoft YaHei","Hiragino Sans GB",system-ui,sans-serif';
  const TREE_SCALE = 0.72;
  const TREE_TOP = 258;      // 树坐标 y=20 在海报上的位置
  const SEAL_X = 540;
  const SEAL_Y = 1200;
  const SEAL_R = 118;

  let posterData = '';
  let posterSlug = '';
  let posterBusy = false;

  function posterRoundRect(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  // Canvas 的 letter-spacing 在旧内核里没有，手动逐字排
  function posterSpaced(ctx, text, cx, y, spacing) {
    const chars = String(text).split('');
    let width = 0;
    for (let i = 0; i < chars.length; i++) {
      width += ctx.measureText(chars[i]).width + (i ? spacing : 0);
    }
    const align = ctx.textAlign;
    ctx.textAlign = 'left';
    let x = cx - width / 2;
    for (let i = 0; i < chars.length; i++) {
      ctx.fillText(chars[i], x, y);
      x += ctx.measureText(chars[i]).width + spacing;
    }
    ctx.textAlign = align;
  }

  function posterStar(ctx, x, y, outer, inner, points) {
    ctx.beginPath();
    for (let i = 0; i < points * 2; i++) {
      const r = i % 2 ? inner : outer;
      const a = (Math.PI / points) * i - Math.PI / 2;
      const px = x + Math.cos(a) * r;
      const py = y + Math.sin(a) * r;
      if (i) ctx.lineTo(px, py); else ctx.moveTo(px, py);
    }
    ctx.closePath();
  }

  function posterTierPath(ctx, t) {
    const span = t.bottom - t.apex;
    const left = CX - t.hw;
    const right = CX + t.hw;
    ctx.moveTo(CX, t.apex);
    ctx.bezierCurveTo(
      CX - t.hw * 0.42, t.apex + span * 0.5,
      left + t.hw * 0.1, t.bottom - span * 0.3,
      left, t.bottom
    );
    const step = (right - left) / t.scallops;
    const dip = Math.min(step * 0.34, 26);
    for (let i = 0; i < t.scallops; i++) {
      const x0 = left + step * i;
      const x1 = x0 + step;
      ctx.quadraticCurveTo((x0 + x1) / 2, t.bottom + dip, x1, t.bottom);
    }
    ctx.bezierCurveTo(
      right - t.hw * 0.1, t.bottom - span * 0.3,
      CX + t.hw * 0.42, t.apex + span * 0.5,
      CX, t.apex
    );
    ctx.closePath();
  }

  function posterBackground(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, POSTER_H);
    sky.addColorStop(0, '#050a16');
    sky.addColorStop(0.42, '#0b1830');
    sky.addColorStop(0.72, '#0a1526');
    sky.addColorStop(1, '#050b14');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    const warm = ctx.createRadialGradient(540, 720, 60, 540, 720, 660);
    warm.addColorStop(0, 'rgba(255,158,74,.20)');
    warm.addColorStop(0.55, 'rgba(255,140,60,.07)');
    warm.addColorStop(1, 'rgba(255,140,60,0)');
    ctx.fillStyle = warm;
    ctx.fillRect(0, 0, POSTER_W, POSTER_H);

    const cool = ctx.createRadialGradient(150, 170, 20, 150, 170, 420);
    cool.addColorStop(0, 'rgba(92,140,255,.16)');
    cool.addColorStop(1, 'rgba(92,140,255,0)');
    ctx.fillStyle = cool;
    ctx.fillRect(0, 0, POSTER_W, 620);

    for (let i = 0; i < 140; i++) {
      const x = hash(i * 1.37 + 2.1) * POSTER_W;
      const y = hash(i * 3.11 + 0.7) * POSTER_H * 0.94;
      const r = 0.6 + hash(i * 5.23) * 1.5;
      const a = 0.14 + hash(i * 7.79) * 0.55;
      ctx.fillStyle = 'rgba(228,238,255,' + a.toFixed(3) + ')';
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
    }

    for (let i = 0; i < 10; i++) {
      const x = 70 + hash(i * 4.7 + 5) * (POSTER_W - 140);
      const y = 80 + hash(i * 8.3 + 1) * 760;
      const s = 3 + hash(i * 2.9) * 6;
      const a = 0.25 + hash(i * 6.1) * 0.35;
      ctx.strokeStyle = 'rgba(255,236,196,' + a.toFixed(2) + ')';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(x - s, y);
      ctx.lineTo(x + s, y);
      ctx.moveTo(x, y - s);
      ctx.lineTo(x, y + s);
      ctx.stroke();
    }
  }

  function posterFrame(ctx) {
    const m = 30;
    ctx.strokeStyle = 'rgba(232,196,128,.22)';
    ctx.lineWidth = 1.2;
    ctx.strokeRect(m, m, POSTER_W - m * 2, POSTER_H - m * 2);

    const len = 30;
    const off = 12;
    const corners = [
      [m + off, m + off, 1, 1],
      [POSTER_W - m - off, m + off, -1, 1],
      [m + off, POSTER_H - m - off, 1, -1],
      [POSTER_W - m - off, POSTER_H - m - off, -1, -1]
    ];
    ctx.strokeStyle = 'rgba(232,196,128,.5)';
    ctx.lineWidth = 2;
    corners.forEach(function (c) {
      ctx.beginPath();
      ctx.moveTo(c[0], c[1] + c[3] * len);
      ctx.lineTo(c[0], c[1]);
      ctx.lineTo(c[0] + c[2] * len, c[1]);
      ctx.stroke();
    });

    ctx.fillStyle = '#e8c480';
    ctx.beginPath();
    ctx.moveTo(540, m - 6);
    ctx.lineTo(546, m);
    ctx.lineTo(540, m + 6);
    ctx.lineTo(534, m);
    ctx.fill();
  }

  function posterHeader(ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.font = '500 20px ' + FONT_SANS;
    ctx.fillStyle = 'rgba(232,196,128,.9)';
    posterSpaced(ctx, 'MERRY CHRISTMAS ' + new Date().getFullYear(), 540, 101, 6);

    const name = (state.tree && state.tree.ownerName) || '圣诞';
    const title = name + ' 的圣诞树';
    let size = 58;
    ctx.font = '600 ' + size + 'px ' + FONT_SERIF;
    while (ctx.measureText(title).width > 860 && size > 34) {
      size -= 2;
      ctx.font = '600 ' + size + 'px ' + FONT_SERIF;
    }
    const ink = ctx.createLinearGradient(0, 140, 0, 205);
    ink.addColorStop(0, '#fdf5e3');
    ink.addColorStop(0.55, '#f2dfb4');
    ink.addColorStop(1, '#dcb573');
    ctx.fillStyle = ink;
    ctx.fillText(title, 540, 171);

    const total = state.tree ? state.tree.total : 0;
    ctx.font = '19px ' + FONT_SANS;
    ctx.fillStyle = 'rgba(244,234,216,.66)';
    posterSpaced(ctx, total > 0 ? '已有 ' + total + ' 份祝福挂在树上' : '等你来挂上第一份祝福',
      540, 226, 3);
  }

  function posterOrnament(ctx, x, y, r, pal, frosted) {
    ctx.save();
    ctx.strokeStyle = 'rgba(214,226,235,.38)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(x, y - r - 34);
    ctx.lineTo(x, y - r - 2);
    ctx.stroke();

    ctx.fillStyle = '#c9a45a';
    ctx.fillRect(x - 4, y - r - 8, 8, 9);

    const g = ctx.createRadialGradient(x - r * 0.38, y - r * 0.42, r * 0.12, x, y, r * 1.15);
    if (frosted) {
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.45, '#cfe0ea');
      g.addColorStop(1, '#7f9aac');
    } else {
      g.addColorStop(0, pal.c1);
      g.addColorStop(0.48, pal.c2);
      g.addColorStop(1, pal.c3);
    }
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fillStyle = g;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.16)';
    ctx.lineWidth = 1;
    ctx.stroke();

    ctx.fillStyle = 'rgba(255,255,255,.5)';
    ctx.beginPath();
    ctx.ellipse(x - r * 0.34, y - r * 0.42, r * 0.2, r * 0.13, -0.6, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  function posterTree(ctx) {
    const s = TREE_SCALE;
    ctx.save();
    ctx.translate(540 - 500 * s, TREE_TOP - 20 * s);
    ctx.scale(s, s);

    const aura = ctx.createRadialGradient(500, 660, 40, 500, 660, 640);
    aura.addColorStop(0, 'rgba(255,150,70,.24)');
    aura.addColorStop(0.5, 'rgba(255,120,50,.08)');
    aura.addColorStop(1, 'rgba(255,120,50,0)');
    ctx.fillStyle = aura;
    ctx.fillRect(-700, -500, 2400, 2300);

    const trunk = ctx.createLinearGradient(466, 0, 534, 0);
    trunk.addColorStop(0, '#241610');
    trunk.addColorStop(0.45, '#4a2f1e');
    trunk.addColorStop(1, '#160d08');
    ctx.fillStyle = trunk;
    posterRoundRect(ctx, 466, 1016, 68, 122, 9);
    ctx.fill();

    ctx.save();
    ctx.translate(500, 1088);
    ctx.scale(1, 0.12);
    const ground = ctx.createRadialGradient(0, 0, 20, 0, 0, 470);
    ground.addColorStop(0, 'rgba(226,238,247,.5)');
    ground.addColorStop(0.5, 'rgba(167,188,207,.18)');
    ground.addColorStop(1, 'rgba(167,188,207,0)');
    ctx.fillStyle = ground;
    ctx.beginPath();
    ctx.arc(0, 0, 470, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    const leaf = ctx.createLinearGradient(0, 60, 260, 1080);
    leaf.addColorStop(0, '#2f7156');
    leaf.addColorStop(0.42, '#17442f');
    leaf.addColorStop(1, '#06160f');
    for (let i = 0; i < TIERS.length; i++) {
      ctx.beginPath();
      posterTierPath(ctx, TIERS[i]);
      ctx.fillStyle = leaf;
      ctx.fill();
      ctx.strokeStyle = 'rgba(232,196,128,.08)';
      ctx.lineWidth = 1.4;
      ctx.stroke();
    }

    for (let i = 0; i < 120; i++) {
      if (hash(i * 4.13) < 0.07) continue;
      const t = i / 119;
      const y = 148 + t * 872;
      const w = hwAt(y) * 0.9;
      if (w < 4) continue;
      const a = t * Math.PI * 2 * 7.4 + 0.9;
      const x = 500 + Math.cos(a) * w;
      const far = Math.sin(a) > 0;
      const col = hash(i * 9.7) > 0.78 ? '191,224,255'
        : (hash(i * 5.5) > 0.5 ? '255,233,184' : '255,207,135');
      const alpha = (far ? 0.3 : 0.82) * (0.62 + hash(i * 7.7) * 0.38);
      const r = 2.2 + hash(i * 3.31) * 2.2;
      const halo = ctx.createRadialGradient(x, y, 0, x, y, r * 4.2);
      halo.addColorStop(0, 'rgba(' + col + ',' + (alpha * 0.55).toFixed(2) + ')');
      halo.addColorStop(1, 'rgba(' + col + ',0)');
      ctx.fillStyle = halo;
      ctx.beginPath();
      ctx.arc(x, y, r * 4.2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(' + col + ',' + Math.min(1, alpha + 0.15).toFixed(2) + ')';
      ctx.beginPath();
      ctx.arc(x, y, r * 0.62, 0, Math.PI * 2);
      ctx.fill();
    }

    const count = Math.min(10, state.messages.length || 7);
    for (let i = 0; i < count; i++) {
      const slot = slotFor(state.messages.length ? i : i + 3);
      const msg = state.messages[i];
      const pal = PALETTES[(msg && msg.color) || 'gold'] || PALETTES.gold;
      posterOrnament(ctx, slot.x, slot.y, slot.size * 0.52, pal,
        !!(msg && msg.sealed && !msg.unlocked));
    }

    ctx.save();
    ctx.translate(500, 84);
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 140);
    glow.addColorStop(0, 'rgba(255,240,196,.9)');
    glow.addColorStop(0.35, 'rgba(255,200,110,.42)');
    glow.addColorStop(1, 'rgba(255,180,90,0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 140, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(255,220,160,.55)';
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(0, -52); ctx.lineTo(0, -86);
    ctx.moveTo(-52, 0); ctx.lineTo(-86, 0);
    ctx.moveTo(52, 0); ctx.lineTo(86, 0);
    ctx.moveTo(0, 52); ctx.lineTo(0, 86);
    ctx.stroke();

    const starg = ctx.createRadialGradient(-8, -14, 4, 0, 0, 60);
    starg.addColorStop(0, '#fffdf4');
    starg.addColorStop(0.45, '#ffe9b4');
    starg.addColorStop(1, '#e8b45c');
    posterStar(ctx, 0, 0, 52, 21, 5);
    ctx.fillStyle = starg;
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,226,168,.85)';
    ctx.lineWidth = 1.2;
    ctx.stroke();
    ctx.restore();

    ctx.restore();
  }

  function posterSeal(ctx, url) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,.5)';
    ctx.shadowBlur = 36;
    ctx.shadowOffsetY = 14;
    ctx.fillStyle = '#fbf6e8';
    ctx.beginPath();
    ctx.arc(SEAL_X, SEAL_Y, SEAL_R, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.strokeStyle = 'rgba(176,132,52,.62)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(SEAL_X, SEAL_Y, SEAL_R - 6, 0, Math.PI * 2);
    ctx.stroke();

    let ok = false;
    if (window.qrcode) {
      try {
        const qr = window.qrcode(0, 'M');
        qr.addData(url);
        qr.make();
        const n = qr.getModuleCount();
        const cell = Math.floor(148 / n);
        const span = cell * n;
        const x0 = SEAL_X - span / 2;
        const y0 = SEAL_Y - span / 2;
        ctx.fillStyle = '#0d1c2a';
        for (let r = 0; r < n; r++) {
          for (let c = 0; c < n; c++) {
            if (qr.isDark(r, c)) ctx.fillRect(x0 + c * cell, y0 + r * cell, cell, cell);
          }
        }
        ok = true;
      } catch (e) {}
    }
    if (!ok) {
      ctx.fillStyle = '#8a7a5a';
      ctx.font = '17px ' + FONT_SANS;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText('二维码生成失败', SEAL_X, SEAL_Y);
    }
  }

  function posterFooter(ctx) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    ctx.fillStyle = 'rgba(244,234,216,.7)';
    ctx.font = '19px ' + FONT_SANS;
    posterSpaced(ctx, (state.me && state.me.inWechat)
      ? '长按图片保存 · 微信扫一扫打开这棵树'
      : '微信扫一扫 · 在这棵树上留一句话', 540, 1352, 2.5);

    ctx.fillStyle = 'rgba(232,196,128,.45)';
    ctx.font = '13px ' + FONT_SERIF;
    posterSpaced(ctx, '✦  MERRY CHRISTMAS  ✦', 540, 1398, 5);
  }

  function buildPoster() {
    const canvas = document.createElement('canvas');
    canvas.width = POSTER_W;
    canvas.height = POSTER_H;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    posterBackground(ctx);
    posterFrame(ctx);
    posterHeader(ctx);
    posterTree(ctx);
    posterSeal(ctx, treeUrl());
    posterFooter(ctx);
    try {
      return canvas.toDataURL('image/png');
    } catch (e) {
      return '';
    }
  }

  function renderPoster(force) {
    const img = $('#posterImg');
    const loading = $('#posterLoading');
    if (!img || posterBusy) return;

    if (!force && posterData && posterSlug === state.slug) {
      img.src = posterData;
      img.hidden = false;
      if (loading) loading.hidden = true;
      return;
    }

    posterBusy = true;
    posterData = '';
    posterSlug = state.slug;
    img.hidden = true;
    if (loading) {
      loading.hidden = false;
      loading.classList.remove('is-fail');
      loading.innerHTML = '<span class="poster-spark">✦</span><span>正在铺开信纸…</span>';
    }

    // 让 loading 先绘制出来，再做同步的 Canvas 绘制
    setTimeout(function () {
      const data = buildPoster();
      posterBusy = false;
      if (!data) {
        if (loading) {
          loading.classList.add('is-fail');
          loading.innerHTML = '<span>海报没能生成，复制链接发给朋友也一样</span>';
        }
        return;
      }
      posterData = data;
      img.onload = function () {
        img.hidden = false;
        if (loading) loading.hidden = true;
      };
      img.src = data;
    }, 40);
  }

  function shareTree() {
    if (!state.slug) return;
    const url = treeUrl();
    const input = $('#shareInput');
    if (input) input.value = url;

    const foot = $('#shareFoot');
    if (foot) {
      foot.textContent = (state.me && state.me.inWechat)
        ? '在微信里长按图片，就能保存到相册'
        : '图片会保存到你的下载文件夹 · 也可以复制链接';
    }

    showOverlay(shareOverlay, $('#savePoster'));
    renderPoster(false);
  }

  function savePoster() {
    if (!posterData) {
      renderPoster(true);
      showToast('海报马上就好，稍等一下再点');
      return;
    }
    if (state.me && state.me.inWechat) {
      showToast('长按上面的图片，选择「保存图片」');
      return;
    }
    try {
      const a = document.createElement('a');
      a.href = posterData;
      a.download = '圣诞树-' + (state.slug || 'wish') + '.png';
      document.body.appendChild(a);
      a.click();
      a.remove();
      showToast('海报已保存，去发给朋友吧');
    } catch (e) {
      showToast('保存失败，长按图片试试');
    }
  }

  function copyShare() {
    const input = $('#shareInput');
    input.focus();
    input.select();
    copyText(input.value).then(function (ok) {
      showToast(ok ? '链接已复制，去微信发给朋友吧' : '长按上面的链接，手动复制吧');
    });
  }

  /* ================= 提示 ================= */
  const toast = $('#toast');
  let toastTimer = null;
  function showToast(msg) {
    toast.textContent = msg;
    toast.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { toast.classList.remove('is-on'); }, 3000);
  }

  /* ================= 音效 ================= */
  let actx = null;

  function ensureCtx() {
    if (!state.soundOn || RM) return null;
    if (!actx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { actx = new AC(); } catch (e) { return null; }
    }
    if (actx.state === 'suspended') actx.resume();
    return actx;
  }

  function playChime(freqs, vol) {
    const ctx = ensureCtx();
    if (!ctx) return;
    const now = ctx.currentTime;
    const v = 0.14 * (vol == null ? 1 : vol);
    const master = ctx.createGain();
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(v, now + 0.02);
    master.gain.exponentialRampToValueAtTime(0.0001, now + 1.9);
    master.connect(ctx.destination);

    freqs.forEach(function (f, i) {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.55 / (i + 1), now + 0.012);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 1.55 + i * 0.25);
      o.connect(g);
      g.connect(master);
      o.start(now);
      o.stop(now + 2.2);
    });
  }

  /* ================= 事件绑定 ================= */
  function bindUI() {
    $('#openForm').addEventListener('click', openForm);
    $('#submitWish').addEventListener('click', submitWish);
    $('#shareBtn').addEventListener('click', shareTree);
    $('#savePoster').addEventListener('click', savePoster);
    $('#shareCopy').addEventListener('click', copyShare);
    $('#logoutBtn').addEventListener('click', logout);
    $('#devSubmit').addEventListener('click', signup);
    $('#codeBtn').addEventListener('click', openMyCode);
    $('#codeCopy').addEventListener('click', copyCode);
    $('#codeDone').addEventListener('click', function () { hideOverlay(codeOverlay); });
    $('#recoverOpen').addEventListener('click', openRecover);
    $('#recoverSubmit').addEventListener('click', submitRecover);
    $('#scanBtn').addEventListener('click', openScan);
    $('#recoverInput').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); submitRecover(); }
    });

    els.loginChip.addEventListener('click', function () {
      const me = state.me || {};
      if (me.wechatConfigured && me.inWechat) {
        location.href = loginHref();
      } else if (me.anonLogin) {
        openSignup();
      }
    });

    $('#swatches').addEventListener('click', function (e) {
      const b = e.target.closest('.swatch');
      if (b) pickedSwatch(b.getAttribute('data-color'));
    });

    formText.addEventListener('input', function () {
      counter.textContent = formText.value.length + ' / 80';
    });

    formName.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); formText.focus(); }
    });

    formText.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
        e.preventDefault();
        submitWish();
      }
    });

    $('#devName').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); signup(); }
    });

    const joinInput = $('#joinInput');
    const joinGo = function () {
      const raw = joinInput.value.trim();
      if (!raw) { joinInput.focus(); return; }
      let slug = null;
      try {
        if (/^https?:\/\//i.test(raw)) {
          const m = /\/t\/([a-z0-9]+)/i.exec(new URL(raw).pathname);
          slug = m ? m[1] : null;
        }
      } catch (e) {}
      if (!slug) {
        const m = /t\/([a-z0-9]{4,32})/i.exec(raw) || /^([a-z0-9]{4,32})$/i.exec(raw);
        slug = m ? m[1] : null;
      }
      if (!slug) { showToast('没有认出来，贴完整链接或 8 位树号试试'); return; }
      location.href = '/t/' + slug.toLowerCase();
    };
    $('#joinBtn').addEventListener('click', joinGo);
    joinInput.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); joinGo(); }
    });

    const soundBtn = $('#soundBtn');
    soundBtn.addEventListener('click', function () {
      state.soundOn = !state.soundOn;
      soundBtn.classList.toggle('is-off', !state.soundOn);
      soundBtn.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
      soundBtn.setAttribute('aria-label', state.soundOn ? '关闭音效' : '开启音效');
      if (state.soundOn) playChime([783.99, 1174.66], 0.6);
    });

    setInterval(function () {
      if (openMsg && overlayOpenRead() && openMsg.text === null) {
        sealedCount.textContent = fmtLeft((openMsg.unlockAt || 0) - Date.now());
      }
    }, 30000);

    window.addEventListener('hashchange', function () {
      const code = recoverCodeFromHash();
      if (code) recoverFromHash(code);
    });
  }

  function overlayOpenRead() { return !readOverlay.hidden; }

  /* ================= 雪花 ================= */
  function initSnow() {
    const cvs = $('#snow');
    if (!cvs) return;
    const ctx = cvs.getContext('2d');
    if (!ctx) return;

    let W = 0, H = 0, dpr = 1, flakes = [], raf = 0;

    function sizeCanvas() {
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      W = window.innerWidth;
      H = window.innerHeight;
      cvs.width = Math.max(1, Math.floor(W * dpr));
      cvs.height = Math.max(1, Math.floor(H * dpr));
      cvs.style.width = W + 'px';
      cvs.style.height = H + 'px';
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    }

    function makeFlakes() {
      const n = Math.round(clamp(W * H / 9000, 40, 170));
      flakes = [];
      for (let i = 0; i < n; i++) {
        flakes.push({
          x: Math.random() * W,
          y: Math.random() * H,
          r: 0.6 + Math.random() * 2.0,
          vy: 12 + Math.random() * 30,
          sway: 0.35 + Math.random() * 0.9,
          phase: Math.random() * Math.PI * 2,
          a: 0.25 + Math.random() * 0.55
        });
      }
    }

    function paint(t) {
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = '#eaf3ff';
      for (let i = 0; i < flakes.length; i++) {
        const f = flakes[i];
        f.y += f.vy / 60;
        f.x += Math.sin(t * f.sway + f.phase) * 0.14;
        if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
        if (f.x < -12) f.x = W + 12;
        else if (f.x > W + 12) f.x = -12;
        ctx.globalAlpha = f.a;
        ctx.beginPath();
        ctx.arc(f.x, f.y, f.r, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
    }

    function loop(now) {
      paint(now / 1000);
      raf = requestAnimationFrame(loop);
    }

    function start() {
      cancelAnimationFrame(raf);
      if (RM) { paint(0); return; }
      raf = requestAnimationFrame(loop);
    }

    sizeCanvas();
    makeFlakes();

    let rt = null;
    window.addEventListener('resize', function () {
      clearTimeout(rt);
      rt = setTimeout(function () {
        sizeCanvas();
        makeFlakes();
        if (RM) paint(0);
      }, 180);
    });

    document.addEventListener('visibilitychange', function () {
      if (document.hidden) cancelAnimationFrame(raf);
      else start();
    });

    start();
  }

  let started = false;
  function start() {
    if (started) return;
    started = true;
    boot();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
