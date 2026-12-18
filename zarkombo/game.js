/* ZARKOMBO — arayüz, Canvas çizimi, animasyon ve girdi */
(function () {
  'use strict';
  var E = window.ZKEngine, I = window.ZKI18n, A = window.ZKAudio;
  var $ = function (id) { return document.getElementById(id); };
  var T = function (k, v) { return I.t(k, v); };

  // ---------- Görsel sabitler ----------
  var COLORS = {
    1: ['#5ee7ff', '#0a8fb3'], 2: ['#6dffa5', '#13a35a'], 3: ['#ffe066', '#c98b00'],
    4: ['#ffa25c', '#d4520c'], 5: ['#ff7ad0', '#c4207f'], 6: ['#b69bff', '#6a3cf0']
  };
  var GLOW = { 1: '#22d3ee', 2: '#4ade80', 3: '#facc15', 4: '#fb923c', 5: '#f472b6', 6: '#a78bfa', 7: '#ffffff' };
  var PIPS = {
    1: [[.5, .5]], 2: [[.28, .28], [.72, .72]], 3: [[.27, .27], [.5, .5], [.73, .73]],
    4: [[.28, .28], [.72, .28], [.28, .72], [.72, .72]],
    5: [[.27, .27], [.73, .27], [.5, .5], [.27, .73], [.73, .73]],
    6: [[.28, .24], [.72, .24], [.28, .5], [.72, .5], [.28, .76], [.72, .76]]
  };
  var STEP_MS = 180;
  var reduceMotion = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---------- Durum ----------
  var state = null, display = new Array(25).fill(0), sel = 0, hover = -1, preview = null;
  var busy = false, kbCursor = -1, pointerDown = false, lastHoverSound = -1;
  var shown = { score: 0, moves: 0, totalBase: 0, roundBase: 0 };
  var tileFx = {}, ghosts = [], parts = [], floats = [], flashes = [];
  var shake = { amp: 0, t0: 0, dur: 1 }, freezeUntil = 0, lastNow = 0;
  var pendingReplaceOffer = -1;

  var canvas = $('board'), ctx = canvas.getContext('2d');
  var geo = { size: 300, pad: 10, cell: 56, dpr: 1 };

  // ---------- Kalıcı kayıt ----------
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : v; } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* yok say */ } }
  function bestAll() { return +lsGet('zk.best', 0) || 0; }
  function bestDaily(key) { return +lsGet('zk.daily.' + key, 0) || 0; }

  // ---------- Zar çizimi ----------
  function rr(c, x, y, w, h, r) {
    c.beginPath();
    c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath();
  }
  function drawDie(c, cx, cy, s, tile, o) {
    o = o || {};
    if (!tile) return;
    var v = tile & 7, gold = (tile & 8) !== 0;
    var x = cx - s / 2, y = cy - s / 2, r = s * 0.2;
    c.save();
    c.globalAlpha = o.alpha == null ? 1 : o.alpha;
    if (o.glow) { c.shadowColor = GLOW[v]; c.shadowBlur = s * 0.35; }
    // gölge
    if (!o.flat) { c.fillStyle = 'rgba(0,0,0,.35)'; rr(c, x, y + s * 0.06, s, s, r); c.fill(); }
    var g;
    if (v === 7) {
      g = c.createLinearGradient(x, y, x + s, y + s);
      g.addColorStop(0, '#ff5fd2'); g.addColorStop(.35, '#ffd257'); g.addColorStop(.65, '#5cffa1'); g.addColorStop(1, '#5ee7ff');
    } else {
      g = c.createLinearGradient(x, y, x, y + s);
      g.addColorStop(0, COLORS[v][0]); g.addColorStop(1, COLORS[v][1]);
    }
    c.fillStyle = g; rr(c, x, y, s, s, r); c.fill();
    c.shadowBlur = 0;
    // parlama
    var hl = c.createLinearGradient(x, y, x, y + s * 0.55);
    hl.addColorStop(0, 'rgba(255,255,255,.45)'); hl.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = hl; rr(c, x + s * 0.06, y + s * 0.05, s * 0.88, s * 0.45, r * 0.8); c.fill();
    if (v === 7) {
      c.fillStyle = '#1a1030';
      c.font = '900 ' + Math.round(s * 0.55) + 'px system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      c.fillText('★', cx, cy + s * 0.03);
    } else {
      c.fillStyle = 'rgba(12,14,30,.88)';
      var pr = s * 0.085, pts = PIPS[v];
      for (var i = 0; i < pts.length; i++) {
        c.beginPath(); c.arc(x + pts[i][0] * s, y + pts[i][1] * s, pr, 0, Math.PI * 2); c.fill();
      }
    }
    if (gold) {
      c.lineWidth = Math.max(2, s * 0.07);
      var gg = c.createLinearGradient(x, y, x + s, y + s);
      gg.addColorStop(0, '#fff3b0'); gg.addColorStop(.5, '#ffc93c'); gg.addColorStop(1, '#b8860b');
      c.strokeStyle = gg; rr(c, x + c.lineWidth / 2, y + c.lineWidth / 2, s - c.lineWidth, s - c.lineWidth, r * 0.9); c.stroke();
      var t = (performance.now() / 1400) % 1;
      c.save(); rr(c, x, y, s, s, r); c.clip();
      var sx = x - s + t * s * 3;
      var sh = c.createLinearGradient(sx, y, sx + s * 0.5, y + s);
      sh.addColorStop(0, 'rgba(255,255,255,0)'); sh.addColorStop(.5, 'rgba(255,255,255,.45)'); sh.addColorStop(1, 'rgba(255,255,255,0)');
      c.fillStyle = sh; c.fillRect(x, y, s, s); c.restore();
      c.fillStyle = '#ffd257'; c.strokeStyle = '#1a1030'; c.lineWidth = Math.max(1, s * 0.03);
      var bw = s * 0.42, bh = s * 0.24, bx = x + s - bw * 0.8, by = y - bh * 0.35;
      rr(c, bx, by, bw, bh, bh / 2); c.fill(); c.stroke();
      c.fillStyle = '#1a1030'; c.font = '900 ' + Math.round(bh * 0.72) + 'px system-ui, sans-serif';
      c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('2×', bx + bw / 2, by + bh / 2 + 1);
    }
    c.restore();
  }

  // ---------- Geometri ----------
  function resize() {
    var wrap = $('boardWrap');
    var w = wrap.clientWidth, h = wrap.clientHeight;
    var size = Math.max(200, Math.floor(Math.min(w, h)));
    var dpr = Math.min(3, window.devicePixelRatio || 1);
    geo.size = size; geo.dpr = dpr; geo.pad = Math.round(size * 0.035);
    geo.cell = (size - geo.pad * 2) / 5;
    canvas.style.width = size + 'px'; canvas.style.height = size + 'px';
    canvas.width = Math.round(size * dpr); canvas.height = Math.round(size * dpr);
    drawSlots();
  }
  function cellCenter(i) {
    var r = Math.floor(i / 5), c = i % 5;
    return [geo.pad + (c + 0.5) * geo.cell, geo.pad + (r + 0.5) * geo.cell];
  }
  function cellAt(clientX, clientY) {
    var b = canvas.getBoundingClientRect();
    var x = clientX - b.left - geo.pad, y = clientY - b.top - geo.pad;
    if (x < 0 || y < 0) return -1;
    var c = Math.floor(x / geo.cell), r = Math.floor(y / geo.cell);
    if (c < 0 || c > 4 || r < 0 || r > 4) return -1;
    return r * 5 + c;
  }

  // ---------- Efektler ----------
  function addParts(x, y, color, n, speed, life) {
    if (reduceMotion) n = Math.ceil(n / 3);
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, sp = (0.3 + Math.random()) * speed;
      parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp - speed * 0.3, life: life * (0.6 + Math.random() * 0.6), t: 0, color: color, r: 1.5 + Math.random() * 3 });
    }
  }
  function addFloat(x, y, text, color, big) {
    floats.push({ x: x, y: y, text: text, color: color, t: 0, life: 1100, big: !!big });
  }
  function doShake(amp, dur) {
    if (reduceMotion) amp *= 0.3;
    if (amp > shake.amp * (1 - (performance.now() - shake.t0) / shake.dur)) { shake.amp = amp; shake.t0 = performance.now(); shake.dur = dur; }
  }
  function pop(i, kind, amount) { tileFx[i] = { t0: performance.now(), kind: kind || 'pop', amt: amount || 0.28, dur: 260 }; }
  function banner(text, color) {
    var b = $('banner');
    b.textContent = text; b.style.color = color || '#7cf7ff';
    b.classList.remove('show'); void b.offsetWidth; b.classList.add('show');
  }
  var toastTimer = 0;
  function toast(text, ms) {
    var t = $('toast'); t.textContent = text; t.classList.add('show');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { t.classList.remove('show'); }, ms || 1800);
  }
  function fmtMult(m) { return (Math.round(m * 100) / 100).toString(); }

  // ---------- Çizim döngüsü ----------
  function frame(now) {
    var dt = Math.min(50, now - (lastNow || now)); lastNow = now;
    var frozen = now < freezeUntil;
    if (frozen) dt = 0;
    var c = ctx, S = geo.size, dpr = geo.dpr;
    c.setTransform(dpr, 0, 0, dpr, 0, 0);
    c.clearRect(0, 0, S, S);
    // sarsıntı
    var sp = (now - shake.t0) / shake.dur, ox = 0, oy = 0;
    if (sp < 1 && shake.amp > 0) {
      var a = shake.amp * (1 - sp) * (1 - sp);
      ox = (Math.random() * 2 - 1) * a; oy = (Math.random() * 2 - 1) * a;
    }
    c.save(); c.translate(ox, oy);
    // panel
    var pg = c.createLinearGradient(0, 0, 0, S);
    pg.addColorStop(0, '#151a33'); pg.addColorStop(1, '#0e1226');
    c.fillStyle = pg; rr(c, 1, 1, S - 2, S - 2, 18); c.fill();
    c.strokeStyle = 'rgba(124,247,255,.18)'; c.lineWidth = 1.5; c.stroke();

    var cell = geo.cell, ts = cell * 0.84, groupSet = {};
    if (preview && preview.valid) preview.group.forEach(function (g) { groupSet[g] = true; });
    var pulse = 0.5 + 0.5 * Math.sin(now / 140);

    for (var i = 0; i < 25; i++) {
      var cc = cellCenter(i), x = cc[0] - ts / 2, y = cc[1] - ts / 2;
      if (state && state.locked[i]) {
        c.fillStyle = '#0a0c18'; rr(c, x, y, ts, ts, ts * 0.2); c.fill();
        c.save(); rr(c, x, y, ts, ts, ts * 0.2); c.clip();
        c.strokeStyle = 'rgba(255,91,110,.35)'; c.lineWidth = 3;
        for (var k = -ts; k < ts * 2; k += 10) { c.beginPath(); c.moveTo(x + k, y); c.lineTo(x + k - ts, y + ts); c.stroke(); }
        c.restore();
        c.font = Math.round(ts * 0.38) + 'px system-ui, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
        c.fillText('🔒', cc[0], cc[1]);
        continue;
      }
      c.fillStyle = (i + Math.floor(i / 5)) % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.055)';
      rr(c, x, y, ts, ts, ts * 0.2); c.fill();
      c.strokeStyle = 'rgba(255,255,255,.05)'; c.lineWidth = 1; c.stroke();
    }
    // önizleme vurguları
    if (preview && preview.valid && !busy) {
      var hv = preview.group.length ? GLOW[(state.hand[sel] & 7)] || '#7cf7ff' : 'rgba(255,255,255,.35)';
      Object.keys(groupSet).forEach(function (g) {
        var cc2 = cellCenter(+g);
        c.save(); c.shadowColor = preview.explode ? '#ff5b6e' : hv; c.shadowBlur = 18 + pulse * 14;
        c.strokeStyle = preview.explode ? '#ff8a96' : hv; c.lineWidth = 3 + pulse * 1.5;
        rr(c, cc2[0] - ts / 2 - 3, cc2[1] - ts / 2 - 3, ts + 6, ts + 6, ts * 0.24); c.stroke(); c.restore();
      });
    }
    // taşlar
    for (i = 0; i < 25; i++) {
      var t = display[i]; if (!t) continue;
      var p = cellCenter(i), sc = 1, dy = 0, fx = tileFx[i];
      if (fx) {
        var q = (now - fx.t0) / fx.dur;
        if (q >= 1) delete tileFx[i];
        else if (fx.kind === 'pop') sc = 1 + Math.sin(q * Math.PI) * fx.amt;
        else if (fx.kind === 'drop') { dy = -fx.amt * (1 - q) * (1 - q); sc = 1 + 0.08 * Math.sin(q * Math.PI); }
        else if (fx.kind === 'in') sc = q < 1 ? 0.4 + 0.6 * easeOutBack(q) : 1;
      }
      drawDie(c, p[0], p[1] + dy, ts * sc, t, { glow: groupSet[i] && !busy });
    }
    // hayalet (yerleştirme önizlemesi)
    if (preview && preview.valid && !busy && state.hand[sel]) {
      var lc = cellCenter(preview.landing);
      drawDie(c, lc[0], lc[1], ts * (0.92 + pulse * 0.05), state.hand[sel], { alpha: 0.6, flat: true, glow: preview.group.length > 0 });
      if (preview.mirror >= 0) { var mc = cellCenter(preview.mirror); drawDie(c, mc[0], mc[1], ts * 0.9, state.hand[sel], { alpha: 0.3, flat: true }); }
      if (preview.points > 0) {
        var label = '+' + preview.points + (preview.chain > 1 ? '  ×' + preview.chain : '');
        c.font = '900 ' + Math.round(cell * 0.26) + 'px ui-monospace, Consolas, monospace';
        c.textAlign = 'center'; c.textBaseline = 'middle';
        var ly = lc[1] - ts * 0.72; if (ly < 12) ly = lc[1] + ts * 0.72;
        c.lineWidth = 4; c.strokeStyle = 'rgba(5,6,14,.9)'; c.strokeText(label, lc[0], ly);
        c.fillStyle = preview.explode ? '#ff8a96' : '#7cf7ff'; c.fillText(label, lc[0], ly);
      }
    }
    // uçan taşlar
    for (i = ghosts.length - 1; i >= 0; i--) {
      var gh = ghosts[i]; gh.t += dt;
      var gq = Math.min(1, gh.t / gh.dur), e = easeInCubic(gq);
      var gx = gh.x0 + (gh.x1 - gh.x0) * e, gy = gh.y0 + (gh.y1 - gh.y0) * e;
      drawDie(c, gx, gy, ts * (1 - 0.55 * e), gh.tile, { alpha: 1 - gq * 0.7, flat: true });
      if (gq >= 1) ghosts.splice(i, 1);
    }
    // parlamalar
    for (i = flashes.length - 1; i >= 0; i--) {
      var fl = flashes[i]; fl.t += dt;
      var fq = fl.t / fl.life;
      if (fq >= 1) { flashes.splice(i, 1); continue; }
      c.save(); c.globalAlpha = (1 - fq) * fl.a; c.strokeStyle = fl.color; c.lineWidth = 6 * (1 - fq) + 1;
      c.beginPath(); c.arc(fl.x, fl.y, fl.r0 + (fl.r1 - fl.r0) * easeOutCubic(fq), 0, Math.PI * 2); c.stroke(); c.restore();
    }
    // parçacıklar
    for (i = parts.length - 1; i >= 0; i--) {
      var pa = parts[i]; pa.t += dt;
      if (pa.t >= pa.life) { parts.splice(i, 1); continue; }
      pa.x += pa.vx * dt / 16; pa.y += pa.vy * dt / 16; pa.vy += 0.12 * dt / 16; pa.vx *= 0.985;
      c.globalAlpha = 1 - pa.t / pa.life; c.fillStyle = pa.color;
      c.beginPath(); c.arc(pa.x, pa.y, pa.r, 0, Math.PI * 2); c.fill();
    }
    c.globalAlpha = 1;
    // klavye imleci
    if (kbCursor >= 0 && !busy) {
      var kc = cellCenter(kbCursor);
      c.setLineDash([6, 5]); c.strokeStyle = '#ffffff'; c.lineWidth = 2;
      rr(c, kc[0] - ts / 2 - 5, kc[1] - ts / 2 - 5, ts + 10, ts + 10, ts * 0.26); c.stroke(); c.setLineDash([]);
    }
    c.restore();
    // uçan yazılar (sarsıntıdan bağımsız)
    for (i = floats.length - 1; i >= 0; i--) {
      var f = floats[i]; f.t += dt;
      var tq = f.t / f.life;
      if (tq >= 1) { floats.splice(i, 1); continue; }
      var s0 = f.big ? 0.36 : 0.27, bump = tq < 0.15 ? 1 + (0.15 - tq) * 3 : 1;
      c.save();
      c.globalAlpha = tq > 0.7 ? (1 - tq) / 0.3 : 1;
      c.font = '900 ' + Math.round(cell * s0 * bump) + 'px ui-monospace, Consolas, monospace';
      c.textAlign = 'center'; c.textBaseline = 'middle';
      var fy = f.y - easeOutCubic(tq) * cell * 0.9, fxp = Math.max(cell, Math.min(S - cell, f.x));
      c.lineWidth = 5; c.strokeStyle = 'rgba(5,6,14,.9)'; c.strokeText(f.text, fxp, fy);
      c.fillStyle = f.color; c.shadowColor = f.color; c.shadowBlur = 12; c.fillText(f.text, fxp, fy);
      c.restore();
    }
    requestAnimationFrame(frame);
  }
  function easeOutCubic(t) { return 1 - Math.pow(1 - t, 3); }
  function easeInCubic(t) { return t * t * t; }
  function easeOutBack(t) { var c1 = 1.7, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); }

  // ---------- El / Sakla yuvaları ----------
  function drawSlotCanvas(cv, tile, dim) {
    var dpr = Math.min(3, window.devicePixelRatio || 1), w = cv.clientWidth || 50;
    cv.width = Math.round(w * dpr); cv.height = Math.round(w * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, w, w);
    if (tile) drawDie(c, w / 2, w / 2 - 1, w * 0.84, tile, { alpha: dim ? 0.4 : 1 });
  }
  function drawSlots() {
    if (!state) return;
    var slots = document.querySelectorAll('#handSlots .slot');
    for (var i = 0; i < 3; i++) {
      slots[i].classList.toggle('sel', i === sel);
      drawSlotCanvas(slots[i].querySelector('canvas'), state.hand[i]);
      slots[i].setAttribute('aria-label', T('hand') + ' ' + (i + 1) + ': ' + tileName(state.hand[i]));
    }
    var hs = $('holdSlot'), dis = E.holdDisabled(state);
    hs.classList.toggle('disabled', dis);
    hs.classList.toggle('used', state.holdUsed);
    drawSlotCanvas(hs.querySelector('canvas'), state.hold, dis);
    hs.setAttribute('aria-label', T('hold') + ': ' + tileName(state.hold));
  }
  function tileName(t) {
    if (!t) return '—';
    var v = t & 7;
    return (v === 7 ? 'Joker' : String(v)) + ((t & 8) ? ' (2×)' : '');
  }

  // ---------- HUD ----------
  function renderHUD() {
    if (!state) return;
    $('hudRound').textContent = state.round + (state.endless ? '∞' : '');
    $('hudScore').textContent = Math.round(shown.score);
    $('hudTarget').textContent = state.target;
    var m = $('hudMoves'); m.textContent = shown.moves;
    m.classList.toggle('low', shown.moves <= 3 && state.phase === 'play');
    var pct = Math.min(100, shown.score / state.target * 100);
    $('hudBar').style.width = pct + '%';
    $('hudBar').parentNode.classList.toggle('full', pct >= 100);
    var boss = state.boss === 'kilit' ? T('bossKilit') : state.boss === 'kisit' ? T('bossKisit') : (E.bossFor(state.round + 1) ? T('bossNext') : '');
    $('bossTag').textContent = boss;
    $('totalTag').textContent = T('total') + ' ' + (busy ? Math.max(0, Math.round(shown.totalBase + shown.score - shown.roundBase)) : state.totalScore);
    var mt = $('modeTag');
    mt.textContent = state.mode === 'daily' ? T('dailyMode') + ' ' + state.dateKey.slice(5) : T('normalMode');
    mt.classList.toggle('daily', state.mode === 'daily');
    renderRelicBar();
  }
  function renderRelicBar() {
    var bar = $('relicBar'); bar.innerHTML = '';
    for (var i = 0; i < E.MAX_RELICS; i++) {
      var id = state.relics[i], b = document.createElement('button');
      b.type = 'button'; b.className = 'relic';
      if (id) {
        var R = E.RELIC_MAP[id];
        b.classList.add('r-' + R.rarity); b.textContent = R.icon;
        b.title = I.relicName(id) + ' — ' + I.relicDesc(id);
        b.setAttribute('aria-label', b.title);
        b.dataset.id = id;
        b.addEventListener('click', function (ev) {
          var rid = ev.currentTarget.dataset.id;
          toast(E.RELIC_MAP[rid].icon + ' ' + I.relicName(rid) + ': ' + I.relicDesc(rid), 3200);
        });
      } else {
        b.classList.add('empty'); b.textContent = '+';
        b.setAttribute('aria-label', T('noRelics'));
        b.addEventListener('click', function () { toast(T('noRelics')); });
      }
      bar.appendChild(b);
    }
  }
  function syncShown() { shown.score = state.roundScore; shown.moves = state.movesLeft; }

  // ---------- Oyun akışı ----------
  function newGame(mode) {
    var opts = mode === 'daily' ? { mode: 'daily', dateKey: E.dateKey() } : { mode: 'normal', seed: (Date.now() ^ (Math.random() * 1e9)) >>> 0 };
    state = E.createGame(opts);
    window.__zk = state; // canlı test/hata ayıklama için
    sel = 0; hover = -1; preview = null; busy = false; kbCursor = -1;
    display = state.board.slice(); tileFx = {}; ghosts = []; parts = []; floats = []; flashes = [];
    syncShown(); renderHUD(); drawSlots();
    hideAll();
    banner(T('round') + ' 1', '#7cf7ff');
  }
  function startRoundUI() {
    display = state.board.slice(); tileFx = {}; ghosts = []; parts = []; floats = []; flashes = [];
    for (var i = 0; i < 25; i++) if (state.locked[i]) tileFx[i] = { t0: performance.now(), kind: 'in', dur: 300 };
    syncShown(); renderHUD(); drawSlots();
    var txt = T('round') + ' ' + state.round;
    if (state.boss) { banner('BOSS!', '#ff5b6e'); toast(state.boss === 'kilit' ? T('bossKilit') : T('bossKisit'), 2600); }
    else banner(txt, state.endless ? '#ffd257' : '#7cf7ff');
  }

  function selectSlot(i) {
    if (!state || i < 0 || i > 2) return;
    sel = i; A.select(); drawSlots(); refreshPreview();
  }
  function doHold() {
    if (!state || busy || state.phase !== 'play') return;
    if (E.holdDisabled(state)) { A.error(); toast(T('holdLocked')); return; }
    if (state.holdUsed) { A.error(); toast(T('holdUsed')); return; }
    if (E.holdSwap(state, sel)) { A.select(); drawSlots(); refreshPreview(); }
  }
  function refreshPreview() {
    var cell = kbCursor >= 0 ? kbCursor : hover;
    preview = (state && cell >= 0 && !busy) ? E.previewPlacement(state, sel, cell) : null;
  }
  function setHover(cell) {
    if (cell === hover) return;
    hover = cell; refreshPreview();
    if (preview && preview.valid && preview.group.length && cell !== lastHoverSound) A.hover();
    lastHoverSound = cell;
  }

  function sleep(ms) {
    return new Promise(function (res) { setTimeout(res, reduceMotion ? ms * 0.6 : ms); });
  }

  function tryPlace(cell) {
    if (!state || busy || state.phase !== 'play') return;
    if (!E.canPlaceAt(state, cell)) { A.error(); toast(T('cantPlace'), 900); return; }
    shown.totalBase = state.totalScore; shown.roundBase = state.roundScore;
    var res = E.place(state, sel, cell);
    if (!res.ok) { A.error(); return; }
    busy = true; preview = null;
    shown.moves = state.movesLeft;
    drawSlots(); renderHUD();
    playEvents(res.events).then(afterMove);
  }

  async function playEvents(events) {
    for (var n = 0; n < events.length; n++) {
      var ev = events[n];
      switch (ev.type) {
        case 'place':
        case 'mirror': {
          display = ev.board.slice(); pop(ev.cell, 'pop', 0.22); A.place();
          var pc = cellCenter(ev.cell); addParts(pc[0], pc[1], GLOW[ev.tile & 7], 6, 2.2, 380);
          await sleep(ev.type === 'place' ? 90 : 120);
          break;
        }
        case 'gravity': {
          display = ev.board.slice();
          ev.moves.forEach(function (m) { tileFx[m[1]] = { t0: performance.now(), kind: 'drop', amt: (Math.floor(m[1] / 5) - Math.floor(m[0] / 5)) * geo.cell, dur: 220 }; });
          A.gravity(); await sleep(200);
          break;
        }
        case 'merge': {
          var o = cellCenter(ev.origin);
          ev.cells.forEach(function (ci, idx) {
            if (ci === ev.origin) return;
            var p = cellCenter(ci);
            ghosts.push({ x0: p[0], y0: p[1], x1: o[0], y1: o[1], t: 0, dur: 150, tile: ev.tiles[idx] });
          });
          (ev.eaten || []).forEach(function (ci) {
            var p = cellCenter(ci);
            ghosts.push({ x0: p[0], y0: p[1], x1: o[0], y1: o[1], t: 0, dur: 170, tile: display[ci] });
          });
          display = ev.board.slice();
          display[ev.origin] = ev.tiles[ev.cells.indexOf(ev.origin)] || display[ev.origin];
          await sleep(120);
          display = ev.board.slice();
          pop(ev.origin, 'pop', 0.3 + Math.min(0.3, ev.chain * 0.05));
          addParts(o[0], o[1], GLOW[ev.to] || '#fff', 14 + ev.chain * 6, 2.5 + ev.chain * 0.6, 600);
          flashes.push({ x: o[0], y: o[1], r0: geo.cell * 0.3, r1: geo.cell * (0.9 + ev.chain * 0.15), t: 0, life: 380, color: GLOW[ev.to] || '#fff', a: 0.9 });
          addFloat(o[0], o[1] - geo.cell * (0.2 + 0.42 * Math.min(4, ev.chain - 1)), '+' + ev.points + ' ×' + fmtMult(ev.mult) + (ev.chain >= 2 ? '!' : ''), ev.chain >= 3 ? '#ffd257' : '#7cf7ff', ev.chain >= 3);
          shown.score += ev.points; renderHUD();
          A.chain(ev.chain);
          doShake(Math.min(14, 1.5 + ev.chain * 2.2), 220 + ev.chain * 40);
          if (ev.chain >= 2) banner(T('chain') + ' ×' + ev.chain, ev.chain >= 4 ? '#ffd257' : ev.chain >= 3 ? '#ff5fd2' : '#7cf7ff');
          if (ev.chain >= 3) freezeUntil = performance.now() + 70;
          await sleep(STEP_MS + (ev.chain >= 3 ? 70 : 0));
          break;
        }
        case 'explode': {
          var eo = cellCenter(ev.origin);
          ev.cells.forEach(function (ci, idx) {
            var p = cellCenter(ci), dx = p[0] - eo[0], dy = p[1] - eo[1];
            ghosts.push({ x0: p[0], y0: p[1], x1: p[0] + dx * 1.6 + (Math.random() - .5) * 40, y1: p[1] + dy * 1.6 - 30, t: 0, dur: 380, tile: ev.tiles[idx] });
          });
          display = ev.board.slice();
          freezeUntil = performance.now() + 110;
          A.boom();
          doShake(22, 650);
          addParts(eo[0], eo[1], '#ff5fd2', 40, 6, 900); addParts(eo[0], eo[1], '#ffd257', 30, 4.5, 900); addParts(eo[0], eo[1], '#ffffff', 20, 7, 600);
          flashes.push({ x: eo[0], y: eo[1], r0: 10, r1: geo.cell * 3.2, t: 0, life: 600, color: '#ff5fd2', a: 1 });
          flashes.push({ x: eo[0], y: eo[1], r0: 4, r1: geo.cell * 2, t: 0, life: 420, color: '#ffffff', a: 1 });
          addFloat(eo[0], eo[1], '+' + ev.points + ' ×' + fmtMult(ev.mult) + '!', '#ff8ad8', true);
          banner(T('superBlast'), '#ff5fd2');
          shown.score += ev.points; renderHUD();
          await sleep(380);
          break;
        }
        case 'spread': {
          display = ev.board.slice();
          ev.cells.forEach(function (ci) { pop(ci, 'pop', 0.2); var p = cellCenter(ci); addParts(p[0], p[1], '#ffd257', 5, 2, 300); });
          if (ev.points) { shown.score += ev.points; renderHUD(); var so = cellCenter(ev.origin); addFloat(so[0], so[1] + geo.cell * 0.4, '+' + ev.points + ' ⚡', '#ffd257'); }
          A.spread(); await sleep(130);
          break;
        }
        case 'cap': toast(T('capHit')); await sleep(200); break;
        case 'refund': toast('⏳ ' + T('refund'), 1200); break;
        case 'clone': toast('🧬 ' + T('cloned'), 1200); break;
        case 'roundClear': {
          display = state.board.slice(); // efektler bittiğinde son durum
          shown.score = state.roundScore; renderHUD();
          await sleep(160);
          A.win(); banner(T('roundClear'), '#5cffa1');
          if (ev.bonus) toast(T('bonus') + ': +' + ev.bonus, 1800);
          await sleep(900);
          break;
        }
        case 'victory': banner(T('victory'), '#ffd257'); await sleep(1200); break;
        case 'gameOver': A.lose(); await sleep(500); break;
      }
    }
  }

  function afterMove() {
    display = state.board.slice();
    busy = false;
    syncShown(); renderHUD(); drawSlots(); refreshPreview();
    if (state.phase === 'relic') openRelicModal();
    else if (state.phase === 'over') openOverModal();
  }

  // ---------- Modallar ----------
  function hideAll() { ['mStart', 'mHelp', 'mRelic', 'mOver'].forEach(function (id) { $(id).hidden = true; }); }
  function anyModal() { return ['mStart', 'mHelp', 'mRelic', 'mOver'].some(function (id) { return !$(id).hidden; }); }

  function openStart() {
    hideAll();
    $('dailyDate').textContent = E.dateKey();
    $('bestAll').textContent = bestAll();
    $('bestDaily').textContent = bestDaily(E.dateKey());
    $('mStart').hidden = false;
    drawLogoDice();
  }
  function drawLogoDice() {
    var cv = $('logoDice'), w = cv.clientWidth || 300, h = cv.clientHeight || 72, dpr = Math.min(3, window.devicePixelRatio || 1);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    var c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0);
    var s = Math.min(48, w / 8.5), gap = s * 0.25, total = 6 * s + 5 * gap, x0 = (w - total) / 2 + s / 2;
    for (var i = 0; i < 6; i++) drawDie(c, x0 + i * (s + gap), h / 2 + (i % 2 ? 5 : -5), s, (i + 1) | (i === 5 ? 8 : 0));
  }
  var helpReturn = null;
  function openHelp(ret) {
    helpReturn = ret || null;
    var ul = $('helpList'); ul.innerHTML = '';
    T('helpBody').forEach(function (row) {
      var li = document.createElement('li');
      var a = document.createElement('span'); a.textContent = row[0];
      var b = document.createElement('span'); b.textContent = row[1];
      li.appendChild(a); li.appendChild(b); ul.appendChild(li);
    });
    var coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    $('helpKeys').textContent = coarse ? T('touchHint') : T('keys') + ' · ' + T('touchHint');
    hideAll(); $('mHelp').hidden = false;
  }
  function closeHelp() {
    $('mHelp').hidden = true; lsSet('zk.seenHelp', '1');
    if (helpReturn) helpReturn(); else if (!state) openStart();
  }

  function openRelicModal() {
    hideAll();
    pendingReplaceOffer = -1;
    $('replaceBox').hidden = true;
    $('relicTitle').textContent = state.won && state.round === E.ROUND_COUNT ? T('victory') + ' · ' + T('endless') : T('relicTitle');
    $('relicSub').textContent = T('relicSub', { r: state.round });
    var box = $('offers'); box.innerHTML = '';
    state.offers.forEach(function (id, idx) {
      var R = E.RELIC_MAP[id], b = document.createElement('button');
      b.type = 'button'; b.className = 'offer r-' + R.rarity;
      b.innerHTML = '<div class="ico"></div><div><div><span class="nm"></span><span class="rar"></span></div><div class="ds"></div></div>';
      b.querySelector('.ico').textContent = R.icon;
      b.querySelector('.nm').textContent = I.relicName(id);
      b.querySelector('.rar').textContent = T('rarity' + R.rarity);
      b.querySelector('.ds').textContent = I.relicDesc(id);
      b.addEventListener('click', function () { pickRelic(idx); });
      box.appendChild(b);
    });
    var cost = E.rerollCost(state), rb = $('btnReroll');
    rb.textContent = cost === 0 ? T('rerollFree') : T('rerollCost', { c: cost });
    rb.disabled = cost > state.totalScore;
    $('mRelic').hidden = false;
  }
  function pickRelic(idx) {
    if (state.relics.length >= E.MAX_RELICS) {
      pendingReplaceOffer = idx;
      var list = $('replaceList'); list.innerHTML = '';
      state.relics.forEach(function (id, ri) {
        var R = E.RELIC_MAP[id], b = document.createElement('button');
        b.type = 'button'; b.className = 'offer r-' + R.rarity;
        b.innerHTML = '<div class="ico"></div><div><div><span class="nm"></span></div><div class="ds"></div></div>';
        b.querySelector('.ico').textContent = R.icon;
        b.querySelector('.nm').textContent = I.relicName(id);
        b.querySelector('.ds').textContent = I.relicDesc(id);
        b.addEventListener('click', function () { finishPick(pendingReplaceOffer, ri); });
        list.appendChild(b);
      });
      $('replaceBox').hidden = false;
      $('offers').hidden = true;
      return;
    }
    finishPick(idx);
  }
  function finishPick(idx, replaceIdx) {
    var id = state.offers[idx];
    if (!E.chooseRelic(state, idx, replaceIdx)) { A.error(); return; }
    A.relic();
    $('offers').hidden = false;
    hideAll();
    startRoundUI();
    var pos = state.relics.indexOf(id), el = $('relicBar').children[pos];
    if (el) { el.classList.add('flash'); }
  }

  function openOverModal() {
    hideAll();
    var total = state.totalScore, prevBest = bestAll(), isNew = total > prevBest;
    if (isNew) lsSet('zk.best', total);
    var dk = state.dateKey, dailyNew = false;
    if (state.mode === 'daily' && total > bestDaily(dk)) { lsSet('zk.daily.' + dk, total); dailyNew = true; }
    $('overTitle').textContent = state.won ? T('victory') + ' · ' + T('endless') : T('gameOver');
    $('overSub').textContent = state.overReason === 'full' ? T('overFull') : T('overMoves');
    var rows = [
      [T('reachedRound'), state.round + (state.endless ? ' ∞' : '') + ' / ' + E.ROUND_COUNT],
      [T('score'), total],
      [T('best'), Math.max(prevBest, total)],
      [T('maxChain'), '×' + state.stats.maxChain],
      [T('explosions'), state.stats.explosions]
    ];
    if (state.mode === 'daily') rows.push([T('dailyBest') + ' (' + dk + ')', bestDaily(dk)]);
    var box = $('overStats'); box.innerHTML = '';
    if (isNew || dailyNew) { var nb = document.createElement('div'); nb.className = 'nb'; nb.textContent = '🏆 ' + T('newBest'); box.appendChild(nb); }
    rows.forEach(function (r) {
      var a = document.createElement('span'); a.textContent = r[0];
      var b = document.createElement('b'); b.textContent = r[1];
      box.appendChild(a); box.appendChild(b);
    });
    $('mOver').hidden = false;
  }

  // ---------- Dil & metin ----------
  function applyI18n() {
    document.querySelectorAll('[data-i18n]').forEach(function (el) { el.textContent = T(el.dataset.i18n); });
    $('btnLang').textContent = I.lang === 'tr' ? 'EN' : 'TR';
    $('btnMute').textContent = A.isMuted() ? '🔇' : '🔊';
    $('btnMute').setAttribute('aria-label', T('sound'));
    $('btnHelp').setAttribute('aria-label', T('help'));
    $('btnMenu').setAttribute('aria-label', T('menu'));
    document.documentElement.lang = I.lang;
    if (state) { renderHUD(); drawSlots(); }
    if (!$('mRelic').hidden) openRelicModal();
    if (!$('mHelp').hidden) openHelp(helpReturn);
    if (!$('mOver').hidden) openOverModalRefresh();
  }
  function openOverModalRefresh() {
    // dil değişince başlıkları yenile (rekor kaydı tekrar yazılmaz)
    $('overTitle').textContent = state.won ? T('victory') + ' · ' + T('endless') : T('gameOver');
    $('overSub').textContent = state.overReason === 'full' ? T('overFull') : T('overMoves');
  }

  // ---------- Girdi ----------
  canvas.addEventListener('pointerdown', function (e) {
    A.unlock();
    if (busy || anyModal()) return;
    pointerDown = true; kbCursor = -1;
    try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* yok say */ }
    setHover(cellAt(e.clientX, e.clientY));
    e.preventDefault();
  });
  canvas.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse' && !pointerDown) return;
    if (e.pointerType === 'mouse') kbCursor = -1;
    setHover(cellAt(e.clientX, e.clientY));
  });
  canvas.addEventListener('pointerup', function (e) {
    if (!pointerDown) return;
    pointerDown = false;
    var cell = cellAt(e.clientX, e.clientY);
    if (cell >= 0) tryPlace(cell);
    if (e.pointerType !== 'mouse') { hover = -1; preview = null; } else refreshPreview();
  });
  canvas.addEventListener('pointercancel', function () { pointerDown = false; hover = -1; preview = null; });
  canvas.addEventListener('pointerleave', function (e) { if (e.pointerType === 'mouse' && !pointerDown) { hover = -1; refreshPreview(); } });
  canvas.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  document.querySelectorAll('#handSlots .slot').forEach(function (b) {
    b.addEventListener('click', function () { A.unlock(); selectSlot(+b.dataset.slot); });
  });
  $('holdSlot').addEventListener('click', function () { A.unlock(); doHold(); });

  $('btnLang').addEventListener('click', function () { I.setLang(I.lang === 'tr' ? 'en' : 'tr'); applyI18n(); });
  $('btnMute').addEventListener('click', function () { A.setMuted(!A.isMuted()); A.unlock(); A.select(); applyI18n(); });
  $('btnHelp').addEventListener('click', function () {
    if (!$('mRelic').hidden) { openHelp(openRelicModal); return; }
    if (!$('mOver').hidden) { openHelp(openOverModal); return; }
    if (!$('mStart').hidden) { openHelp(openStart); return; }
    openHelp(function () { /* oyuna dön */ });
  });
  $('btnMenu').addEventListener('click', function () { if (!busy) openStart(); });
  $('btnNormal').addEventListener('click', function () { A.unlock(); A.relic(); newGame('normal'); });
  $('btnDaily').addEventListener('click', function () { A.unlock(); A.relic(); newGame('daily'); });
  $('btnHowto').addEventListener('click', function () { openHelp(openStart); });
  $('btnHelpClose').addEventListener('click', function () { A.unlock(); closeHelp(); });
  $('btnReroll').addEventListener('click', function () {
    if (E.rerollOffers(state)) { A.select(); renderHUD(); openRelicModal(); } else A.error();
  });
  $('btnSkip').addEventListener('click', function () { E.skipRelic(state); hideAll(); startRoundUI(); });
  $('btnReplaceCancel').addEventListener('click', function () { $('replaceBox').hidden = true; $('offers').hidden = false; });
  $('btnAgain').addEventListener('click', function () { A.unlock(); newGame(state ? state.mode : 'normal'); });
  $('btnOverMenu').addEventListener('click', openStart);

  document.addEventListener('keydown', function (e) {
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    var k = e.key;
    if (k === 'Escape') {
      if (!$('mHelp').hidden) { closeHelp(); return; }
      if (!$('mRelic').hidden && !$('replaceBox').hidden) { $('replaceBox').hidden = true; $('offers').hidden = false; return; }
      kbCursor = -1; refreshPreview(); return;
    }
    if (k === 'm' || k === 'M') { $('btnMute').click(); return; }
    if (k === '?') { $('btnHelp').click(); return; }
    if (!$('mRelic').hidden && /^[1-3]$/.test(k)) {
      var btn = $('offers').children[+k - 1]; if (btn && $('replaceBox').hidden) btn.click(); return;
    }
    if (anyModal() || !state) return;
    if (k === '1' || k === '2' || k === '3') { selectSlot(+k - 1); return; }
    if (k === 'h' || k === 'H') { doHold(); return; }
    if (k === 'r' || k === 'R') { if (!busy) newGame(state.mode); return; }
    var arrows = { ArrowUp: -5, ArrowDown: 5, ArrowLeft: -1, ArrowRight: 1 };
    if (arrows[k] != null) {
      e.preventDefault();
      if (kbCursor < 0) kbCursor = hover >= 0 ? hover : 12;
      else {
        var r = Math.floor(kbCursor / 5), c = kbCursor % 5;
        if (k === 'ArrowUp' && r > 0) kbCursor -= 5;
        if (k === 'ArrowDown' && r < 4) kbCursor += 5;
        if (k === 'ArrowLeft' && c > 0) kbCursor -= 1;
        if (k === 'ArrowRight' && c < 4) kbCursor += 1;
      }
      refreshPreview(); return;
    }
    if ((k === 'Enter' || k === ' ') && kbCursor >= 0) { e.preventDefault(); A.unlock(); tryPlace(kbCursor); }
  });

  // ---------- Başlat ----------
  if (window.ResizeObserver) new ResizeObserver(resize).observe($('boardWrap'));
  window.addEventListener('resize', resize);
  I.setLang(I.lang);
  applyI18n();
  resize();
  requestAnimationFrame(frame);
  if (lsGet('zk.seenHelp', '0') === '1') openStart(); else openHelp(openStart);

  // PWA: yalnızca http(s) üzerinde manifest + service worker (file:// ile sessizce atla)
  if (/^https?:$/.test(location.protocol)) {
    var lm = document.createElement('link'); lm.rel = 'manifest'; lm.href = 'manifest.json'; document.head.appendChild(lm);
    if ('serviceWorker' in navigator) {
      window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* sessiz */ }); });
    }
  }
})();
