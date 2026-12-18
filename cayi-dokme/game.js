/* ÇAYI DÖKME! — Oyun döngüsü, Canvas çizimi, giriş ve arayüz */
(function () {
  'use strict';
  var DS = window.DS, I18 = window.DSI18N, AU = window.DSAudio;
  var C = DS.C;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');
  var W = 0, H = 0, DPR = 1, ppm = 60, groundY = 0, playerSX = 0;
  var TS = 3; // tepsi ve yüklerin çizim büyütme oranı (karikatür ölçek)
  var TRAY_PIVOT = { x: 0.14, y: -2.02 };

  // ---------------- Kalıcı ayarlar ----------------
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* özel mod */ } }
  var lang = lsGet('cayi.lang', 'tr');
  var muted = lsGet('cayi.mute', false);
  var useGyro = false;
  var T = function (k) { return I18.t(lang, k); };

  // ---------------- Durum ----------------
  var mode = 'menu'; // menu | play | over
  var game = null, demo = null;
  var acc = 0, lastT = 0, realT = 0;
  var deathAt = 0, overShown = false, shake = 0, flash = 0;
  var particles = [], floaters = [], debris = [];
  var windWarn = { t: -9, dir: 1 };
  var shareText = '';
  var isTouch = ('ontouchstart' in window) || (navigator.maxTouchPoints > 0 && matchMedia('(pointer: coarse)').matches);
  if (isTouch) document.body.classList.add('touch');

  var input = { mouseTilt: 0, mouseActive: false, keyL: false, keyR: false, keyTilt: 0, touchTilt: 0, touchActive: false, touchId: null, touchX0: 0, gyroTilt: 0, jumpQ: false };

  // ---------------- Yardımcılar ----------------
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function hash(i) { var x = Math.sin(i * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); }
  function hex(h) { return [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)]; }
  function mix(a, b, t) { var A = hex(a), B = hex(b); return 'rgb(' + Math.round(lerp(A[0], B[0], t)) + ',' + Math.round(lerp(A[1], B[1], t)) + ',' + Math.round(lerp(A[2], B[2], t)) + ')'; }

  // Gün saati paletleri: Sabah → İkindi → Akşam → Gece
  var PAL = [
    { d: 0,   top: '#78c3ef', bot: '#fff0cf', sun: '#fff6b8', far: '#a9bfd2', haze: '#ffe9c8', dusk: 0 },
    { d: 160, top: '#4d9bd6', bot: '#ffcf87', sun: '#ffe08a', far: '#93a5b8', haze: '#ffd59a', dusk: 0.05 },
    { d: 320, top: '#33366e', bot: '#ff8f4f', sun: '#ff7a3a', far: '#5a5680', haze: '#ff9a62', dusk: 0.32 },
    { d: 480, top: '#141a3e', bot: '#6e3d63', sun: '#f2f0d8', far: '#2f3054', haze: '#5b3a5c', dusk: 0.55 }
  ];
  function palette(dist) {
    var i = 0;
    while (i < PAL.length - 2 && dist > PAL[i + 1].d) i++;
    var a = PAL[i], b = PAL[i + 1];
    var t = clamp((dist - a.d) / (b.d - a.d), 0, 1);
    return { top: mix(a.top, b.top, t), bot: mix(a.bot, b.bot, t), sun: mix(a.sun, b.sun, t), far: mix(a.far, b.far, t), haze: mix(a.haze, b.haze, t), dusk: lerp(a.dusk, b.dusk, t), light: clamp((dist - 260) / 120, 0, 1), sunT: clamp(dist / 480, 0, 1) };
  }

  // ---------------- Boyutlandırma ----------------
  function resize() {
    W = window.innerWidth; H = window.innerHeight;
    DPR = Math.min(window.devicePixelRatio || 1, 2.5);
    cv.width = Math.round(W * DPR); cv.height = Math.round(H * DPR);
    var portrait = H > W * 1.1;
    ppm = clamp(Math.min(W / (portrait ? 5.8 : 8.6), H / 5.9), 34, 150);
    groundY = portrait ? H * 0.62 : H * 0.83;
    playerSX = W * (portrait ? 0.25 : 0.26);
    TS = portrait ? 3.6 : 3.2;
  }
  window.addEventListener('resize', resize);
  window.addEventListener('orientationchange', function () { setTimeout(resize, 120); });
  resize();

  // ---------------- Dünya ↔ Ekran ----------------
  function SX(x, g) { return playerSX + (x - g.dist) * ppm; }
  function trayPivotScreen(g) {
    var bob = g.grounded ? Math.abs(Math.sin(g.stepPhase * Math.PI)) * 0.05 : 0;
    return { x: playerSX + TRAY_PIVOT.x * ppm, y: groundY - g.y * ppm + (TRAY_PIVOT.y - bob) * ppm };
  }
  function itemScreen(g, it, up) {
    var p = trayPivotScreen(g), th = DS.trayAngle(g);
    var lx = it.u * TS, ly = -(0.03 + (up ? it.h * TS : it.h * TS * 0.5));
    var c = Math.cos(th), s = Math.sin(th);
    return { x: p.x + (lx * c - ly * s) * ppm, y: p.y + (lx * s + ly * c) * ppm };
  }

  // ---------------- Arayüz ----------------
  function applyLang() {
    document.documentElement.lang = lang;
    document.title = T('title');
    var els = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < els.length; i++) els[i].textContent = T(els[i].getAttribute('data-i18n'));
    var sp = $('btnLang').querySelectorAll('span');
    sp[0].className = lang === 'tr' ? 'on' : ''; sp[1].className = lang === 'en' ? 'on' : '';
    $('dailyDate').textContent = DS.todayStr();
    $('btnJump').setAttribute('aria-label', T('jump'));
    refreshBests();
    if (mode === 'over' && game) fillOver();
    updateHudMode();
  }
  function bestKey(m) { return m === 'daily' ? 'cayi.best.daily.' + DS.todayStr() : 'cayi.best.normal'; }
  function refreshBests() {
    var bn = lsGet(bestKey('normal'), null), bd = lsGet(bestKey('daily'), null);
    $('bestNormal').textContent = bn ? bn.dist + ' m · ' + bn.score + ' ' + T('score').toLowerCase() : '—';
    $('bestDaily').textContent = bd ? bd.dist + ' m · ' + bd.score + ' ' + T('score').toLowerCase() : '—';
  }
  function updateHudMode() {
    if (!game) return;
    $('hudMode').textContent = game.mode === 'daily' ? '📅 ' + T('dailyOf') + ' ' + game.date : '☕ ' + T('freeMode');
  }
  function setMute(m) {
    muted = m; lsSet('cayi.mute', m); AU.setMuted(m);
    $('btnMute').textContent = m ? '🔇' : '🔊';
  }

  var hudCache = {};
  function setText(id, v) { if (hudCache[id] !== v) { hudCache[id] = v; $(id).textContent = v; } }
  function updateHud() {
    if (!game) return;
    setText('hudDist', Math.floor(game.dist) + ' m');
    setText('hudScore', String(DS.score(game)));
    setText('hudMilim', String(game.milim));
  }

  function show(id, on) { $(id).classList.toggle('hidden', !on); }

  function startGame(m) {
    AU.init();
    var date = DS.todayStr();
    var seed = m === 'daily' ? DS.dailySeed(date) : (Math.floor(Math.random() * 4294967295) >>> 0);
    game = DS.createGame({ seed: seed, mode: m, date: m === 'daily' ? date : null });
    mode = 'play'; acc = 0; overShown = false; deathAt = 0; shake = 0; flash = 0;
    particles.length = 0; floaters.length = 0; debris.length = 0;
    input.jumpQ = false; hudCache = {};
    show('menu', false); show('over', false); show('hud', true); show('touch', isTouch);
    updateHudMode(); updateHud();
    AU.play('click');
  }
  function toMenu() {
    mode = 'menu'; game = null;
    show('over', false); show('hud', false); show('touch', false); show('menu', true);
    refreshBests();
    AU.play('wind', 0);
  }

  function onDeath() {
    deathAt = realT; shake = 0.5; flash = 1;
    var g = game, it = g.items[g.death.idx];
    var p = itemScreen(g, it, false);
    var dir = it.fallDir || (Math.random() < 0.5 ? -1 : 1);
    debris.push({ kind: it.kind, fill: Math.max(it.fill, 0.15), x: p.x, y: p.y, vx: dir * (1.8 + Math.random()) * ppm, vy: -4.5 * ppm, rot: DS.trayAngle(g), vr: dir * 9, broke: false, it: it });
    for (var i = 0; i < 26; i++) spawnDrop(p.x, p.y, dir * (0.5 + Math.random() * 3) * ppm, (-2 - Math.random() * 4) * ppm, it.kind === 'coffee' ? '#3b1d0e' : '#c0451a');
    AU.play('hit');
    // Rekor & paylaşım
    var key = bestKey(g.mode), b = lsGet(key, null), sc = DS.score(g), d = Math.floor(g.dist);
    g._newBest = !b || sc > b.score;
    if (g._newBest) lsSet(key, { dist: d, score: sc, milim: g.milim });
  }
  function fillOver() {
    var g = game;
    $('reason').textContent = I18.deathText(lang, g.death);
    $('oDist').textContent = Math.floor(g.dist);
    $('oScore').textContent = DS.score(g);
    $('oMilim').textContent = g.milim;
    show('newBest', !!g._newBest);
    shareText = DS.shareText(g, lang, I18);
    $('shareTxt').textContent = shareText;
    $('btnCopy').textContent = T('copy');
  }
  function showOver() {
    overShown = true; mode = 'over';
    fillOver();
    show('over', true); show('touch', false);
    if (game._newBest && game.dist > 15) AU.play('newBest');
  }
  function retry() { if (game) startGame(game.mode); else startGame('normal'); }

  function copyScore() {
    var btn = $('btnCopy');
    var done = function (okk) { btn.textContent = okk ? T('copied') : T('copyFail'); setTimeout(function () { btn.textContent = T('copy'); }, 1600); };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = shareText; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, 99999);
        var r = document.execCommand('copy'); document.body.removeChild(ta); done(r);
      } catch (e) { done(false); }
    };
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(shareText).then(function () { done(true); }, fallback);
    else fallback();
    window.__lastCopied = shareText;
  }

  // ---------------- Giriş ----------------
  function canRestart() { return game && game.dead && realT - deathAt > 0.22; }
  window.addEventListener('keydown', function (e) {
    var k = e.key;
    if (k === ' ' || k === 'ArrowUp' || k === 'ArrowDown' || k === 'ArrowLeft' || k === 'ArrowRight') e.preventDefault();
    if (e.repeat) return;
    AU.init();
    if (mode === 'menu') { if (k === ' ' || k === 'Enter') startGame('normal'); return; }
    if (k === 'r' || k === 'R') { if (!game || game.dead) { if (!game || canRestart()) retry(); } else retry(); return; }
    if (k === 'Escape') { toMenu(); return; }
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') { input.keyL = true; input.mouseActive = false; }
    if (k === 'd' || k === 'D' || k === 'ArrowRight') { input.keyR = true; input.mouseActive = false; }
    if (k === ' ' || k === 'w' || k === 'W' || k === 'ArrowUp') {
      if (game && game.dead) { if (canRestart()) retry(); }
      else input.jumpQ = true;
    }
  });
  window.addEventListener('keyup', function (e) {
    var k = e.key;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') input.keyL = false;
    if (k === 'd' || k === 'D' || k === 'ArrowRight') input.keyR = false;
  });
  window.addEventListener('blur', function () { input.keyL = input.keyR = false; });

  cv.addEventListener('pointermove', function (e) {
    if (e.pointerType !== 'mouse') return;
    input.mouseTilt = clamp((e.clientX - W / 2) / (W * 0.3), -1, 1);
    input.mouseActive = true;
  });
  cv.addEventListener('pointerdown', function (e) {
    AU.init();
    if (mode !== 'play') return;
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (game.dead) { if (canRestart()) retry(); return; }
    input.jumpQ = true;
  });
  cv.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  // Mobil: sol bölgede sürükle → eğim
  var tz = $('tiltZone'), knob = $('tiltKnob');
  function knobUpdate() { knob.style.transform = 'translateX(' + (input.touchTilt * Math.min(W * 0.22, 130)) + 'px)'; }
  tz.addEventListener('pointerdown', function (e) {
    e.preventDefault(); AU.init();
    if (game && game.dead) { if (canRestart()) retry(); return; }
    input.touchActive = true; input.touchId = e.pointerId; input.touchX0 = e.clientX; input.touchTilt = 0;
    try { tz.setPointerCapture(e.pointerId); } catch (er) { /* yok */ }
    knobUpdate();
  });
  tz.addEventListener('pointermove', function (e) {
    if (!input.touchActive || e.pointerId !== input.touchId) return;
    input.touchTilt = clamp((e.clientX - input.touchX0) / (Math.min(W, H) * 0.2), -1, 1);
    knobUpdate();
  });
  function tzEnd(e) { if (e.pointerId !== input.touchId) return; input.touchActive = false; input.touchTilt = 0; knobUpdate(); }
  tz.addEventListener('pointerup', tzEnd); tz.addEventListener('pointercancel', tzEnd);
  var bj = $('btnJump');
  bj.addEventListener('pointerdown', function (e) {
    e.preventDefault(); AU.init(); bj.classList.add('down');
    if (game && game.dead) { if (canRestart()) retry(); return; }
    input.jumpQ = true;
  });
  bj.addEventListener('pointerup', function () { bj.classList.remove('down'); });
  bj.addEventListener('pointercancel', function () { bj.classList.remove('down'); });

  // Jiroskop (opsiyonel)
  function onOrient(e) {
    var ang = (screen.orientation && screen.orientation.angle) || window.orientation || 0;
    var v = (ang === 90) ? e.beta : (ang === -90 || ang === 270) ? -e.beta : e.gamma;
    if (v == null) return;
    input.gyroTilt = clamp(v / 24, -1, 1);
  }
  $('chkGyro').addEventListener('change', function (e) {
    var on = e.target.checked;
    var enable = function () { useGyro = true; window.addEventListener('deviceorientation', onOrient); };
    if (!on) { useGyro = false; window.removeEventListener('deviceorientation', onOrient); return; }
    if (window.DeviceOrientationEvent && typeof DeviceOrientationEvent.requestPermission === 'function') {
      DeviceOrientationEvent.requestPermission().then(function (r) { if (r === 'granted') enable(); else e.target.checked = false; }, function () { e.target.checked = false; });
    } else enable();
  });

  $('btnPlay').addEventListener('click', function () { startGame('normal'); });
  $('btnDaily').addEventListener('click', function () { startGame('daily'); });
  $('btnRetry').addEventListener('click', retry);
  $('btnMenu').addEventListener('click', toMenu);
  $('btnCopy').addEventListener('click', copyScore);
  $('btnLang').addEventListener('click', function () { lang = lang === 'tr' ? 'en' : 'tr'; lsSet('cayi.lang', lang); applyLang(); AU.init(); AU.play('click'); });
  $('btnMute').addEventListener('click', function () { AU.init(); setMute(!muted); AU.play('click'); });

  function currentTilt(dt) {
    var tgt = input.keyL && !input.keyR ? -1 : input.keyR && !input.keyL ? 1 : 0;
    var rate = tgt === 0 ? 5 : 3.2;
    if (input.keyTilt < tgt) input.keyTilt = Math.min(tgt, input.keyTilt + rate * dt);
    else if (input.keyTilt > tgt) input.keyTilt = Math.max(tgt, input.keyTilt - rate * dt);
    if (input.touchActive) return input.touchTilt;
    if (useGyro) return input.gyroTilt;
    if (input.keyL || input.keyR || !input.mouseActive) return input.keyTilt;
    return input.mouseTilt;
  }

  // Menü arkası demo koşucu (otomatik pilot)
  function botInput(g) {
    var jump = false, list = g.course.list;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (!o.jump || o.cleared || o.hit || o.x + o.w < g.dist - C.PLAYER_HW) continue;
      if (g.grounded) {
        if (o.type === 'puddle') jump = o.x - (g.dist + C.PLAYER_HW) <= 0.12;
        else {
          var a = C.JUMP_G / 2, b = -C.JUMP_V, c = o.h + 0.05, d = Math.sqrt(Math.max(0, b * b - 4 * a * c));
          var tc = ((-b - d) + (-b + d)) / (4 * a);
          jump = o.x + o.w / 2 + (o.type === 'cat' ? DS.catOffset(o, g.t) : 0) - g.dist <= g.v * tc;
        }
      }
      break;
    }
    var mu = 0, m = 0, md = 0;
    for (var j = 0; j < g.items.length; j++) { var it = g.items[j]; if (it.state === 'ok') { mu += it.m * it.u; md += it.m * it.du; m += it.m; } }
    var th = -(2.2 * mu / m + 0.9 * md / m) - g.sag;
    if (g.wind) th -= Math.asin(Math.min(0.9, g.wind * g.windDir * 0.85 / C.G));
    return { tilt: th / C.TILT_MAX, jump: jump };
  }

  // ---------------- Olaylar → ses + efekt ----------------
  function handleEvents(g, quiet) {
    var ev = g.events;
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.type === 'spill') {
        var it = g.items[e.idx];
        if (it) {
          var p = itemScreen(g, it, true), n = Math.min(4, 1 + Math.floor(e.amt * 400));
          for (var k = 0; k < n; k++) spawnDrop(p.x + e.dir * 4, p.y, (e.dir * (0.6 + Math.random() * 1.6)) * ppm, (-1 - Math.random() * 2.2) * ppm, it.kind === 'coffee' ? '#4a2612' : '#c8501d');
          if (!quiet) AU.play('slosh', e.amt);
        }
      }
      if (quiet) { if (e.type === 'death') { /* demo */ } continue; }
      switch (e.type) {
        case 'step': AU.play('step', e.slip); if (Math.random() < 0.3) dust(playerSX, groundY, 2); break;
        case 'jump': AU.play('jump'); dust(playerSX, groundY, 5); break;
        case 'land': AU.play('land', e.v); dust(playerSX, groundY, 8); break;
        case 'clink': AU.play('clink', e.v); break;
        case 'hit': AU.play('hit'); shake = Math.max(shake, 0.3); if (e.what === 'cat') { AU.play('meow'); floater('!!', playerSX + ppm * 0.6, groundY - ppm * 1.2, '#fff', 30); } break;
        case 'meow': AU.play('meow'); break;
        case 'door': AU.play('door'); break;
        case 'splash': AU.play('splash'); for (var s = 0; s < 10; s++) particles.push({ t: 'water', x: playerSX + (Math.random() - 0.5) * 20, y: groundY, vx: (Math.random() - 0.3) * 3 * ppm, vy: -(1 + Math.random() * 2.5) * ppm, life: 0.6, max: 0.6, r: 2 + Math.random() * 2 }); break;
        case 'windWarn': windWarn.t = realT; windWarn.dir = e.dir; AU.play('windWarn'); break;
        case 'milim': {
          var it2 = g.items[e.idx]; var q = it2 ? itemScreen(g, it2, true) : { x: playerSX, y: groundY - 2 * ppm };
          floater(T('milimPop'), q.x, q.y - 16, '#ffe14a', 24);
          for (var m = 0; m < 14; m++) particles.push({ t: 'spark', x: q.x, y: q.y, vx: (Math.random() - 0.5) * 5 * ppm, vy: (Math.random() - 0.8) * 4 * ppm, life: 0.6, max: 0.6, r: 2 + Math.random() * 2 });
          AU.play('milim'); break;
        }
        case 'addItem': {
          var txt = e.kind === 'sugar' ? T('newSugar') : e.kind === 'coffee' ? T('newCoffee') : T('newItem');
          var it3 = g.items[e.idx]; var q2 = it3 ? itemScreen(g, it3, true) : { x: playerSX, y: groundY - 2.5 * ppm };
          floater(txt, W / 2, Math.max(70, q2.y - 50), '#fff', 34);
          for (var a2 = 0; a2 < 18; a2++) particles.push({ t: 'spark', x: q2.x, y: q2.y, vx: (Math.random() - 0.5) * 4 * ppm, vy: (Math.random() - 1) * 3 * ppm, life: 0.7, max: 0.7, r: 2.5 });
          AU.play('addItem'); break;
        }
        case 'death': onDeath(); break;
      }
    }
    ev.length = 0;
  }
  function spawnDrop(x, y, vx, vy, col) { particles.push({ t: 'drop', x: x, y: y, vx: vx, vy: vy, life: 1.6, max: 1.6, r: 1.6 + Math.random() * 2.2, c: col }); }
  function dust(x, y, n) { for (var i = 0; i < n; i++) particles.push({ t: 'dust', x: x + (Math.random() - 0.5) * 16, y: y - 2, vx: -(0.5 + Math.random()) * ppm, vy: -Math.random() * 0.8 * ppm, life: 0.45, max: 0.45, r: 3 + Math.random() * 4 }); }
  function floater(text, x, y, col, size) { floaters.push({ text: text, x: x, y: y, c: col, s: size, life: 1.2, max: 1.2 }); }

  function updateFx(dt, worldV) {
    var gpx = 9.81 * ppm;
    for (var i = particles.length - 1; i >= 0; i--) {
      var p = particles[i];
      p.life -= dt;
      if (p.life <= 0) { particles.splice(i, 1); continue; }
      if (p.t === 'drop' || p.t === 'water' || p.t === 'shard') {
        if (!p.ground) {
          p.vy += gpx * dt; p.x += p.vx * dt; p.y += p.vy * dt;
          if (p.rot != null) p.rot += p.vr * dt;
          if (p.y >= groundY) { p.y = groundY; p.ground = true; p.vx = 0; if (p.t === 'drop') { p.r *= 1.6; p.life = Math.min(p.life, 0.7); } }
        } else p.x -= worldV * ppm * dt;
      } else if (p.t === 'spark') { p.vy += gpx * 0.3 * dt; p.x += p.vx * dt; p.y += p.vy * dt; }
      else if (p.t === 'dust') { p.x += p.vx * dt; p.y += p.vy * dt; p.r += 12 * dt; }
    }
    for (var j = floaters.length - 1; j >= 0; j--) { var f = floaters[j]; f.life -= dt; f.y -= 40 * dt; if (f.life <= 0) floaters.splice(j, 1); }
    for (var k = debris.length - 1; k >= 0; k--) {
      var d = debris[k];
      d.vy += gpx * dt; d.x += d.vx * dt; d.y += d.vy * dt; d.rot += d.vr * dt;
      if (d.y >= groundY - 4) {
        debris.splice(k, 1);
        AU.play('breakGlass');
        shake = Math.max(shake, 0.35);
        var col = d.kind === 'coffee' ? '#3b1d0e' : d.kind === 'sugar' ? '#ffffff' : '#c8501d';
        for (var s = 0; s < 18; s++) particles.push({ t: 'shard', x: d.x, y: groundY - 3, vx: (Math.random() - 0.5) * 6 * ppm, vy: -(1 + Math.random() * 4) * ppm, life: 1.4, max: 1.4, r: 2 + Math.random() * 4, rot: Math.random() * 6, vr: (Math.random() - 0.5) * 20 });
        for (var w = 0; w < 30; w++) spawnDrop(d.x, groundY - 4, (Math.random() - 0.5) * 7 * ppm, -(1 + Math.random() * 4) * ppm, col);
      }
    }
  }

  // =====================================================================
  //                              ÇİZİM
  // =====================================================================
  var FACADES = ['#e9b47c', '#d9876a', '#f2d49b', '#cdb8a2', '#ebc6b2', '#b9c9a6', '#f3b9a0', '#d6c38a'];

  function drawSky(pal, g) {
    var gr = ctx.createLinearGradient(0, 0, 0, groundY);
    gr.addColorStop(0, pal.top); gr.addColorStop(1, pal.bot);
    ctx.fillStyle = gr; ctx.fillRect(0, 0, W, H);
    // güneş / ay
    var sx = W * (0.8 - pal.sunT * 0.55), sy = groundY * (0.18 + Math.sin(pal.sunT * Math.PI * 0.9) * -0.05 + pal.sunT * 0.42);
    var rad = Math.max(22, ppm * 0.55);
    var halo = ctx.createRadialGradient(sx, sy, rad * 0.4, sx, sy, rad * 3);
    halo.addColorStop(0, pal.sun); halo.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.globalAlpha = 0.5; ctx.fillStyle = halo; ctx.beginPath(); ctx.arc(sx, sy, rad * 3, 0, 7); ctx.fill();
    ctx.globalAlpha = 1; ctx.fillStyle = pal.sun; ctx.beginPath(); ctx.arc(sx, sy, rad, 0, 7); ctx.fill();
    if (pal.light > 0.5) { // hilal
      ctx.fillStyle = pal.top; ctx.globalAlpha = (pal.light - 0.5) * 2; ctx.beginPath(); ctx.arc(sx + rad * 0.45, sy - rad * 0.2, rad * 0.9, 0, 7); ctx.fill(); ctx.globalAlpha = 1;
      for (var i = 0; i < 30; i++) { ctx.fillStyle = 'rgba(255,255,230,' + (0.3 + 0.5 * hash(i)) * pal.light + ')'; ctx.fillRect(hash(i * 3.1) * W, hash(i * 7.7) * groundY * 0.5, 2, 2); }
    }
  }

  function drawFar(pal, g) {
    var off = (g ? g.dist : realT * 3) * ppm * 0.12, segW = 900, base = groundY - ppm * 0.8;
    ctx.fillStyle = pal.far;
    var s = ppm / 60;
    for (var k = Math.floor(off / segW) - 1; k <= Math.floor((off + W) / segW) + 1; k++) {
      var x0 = k * segW - off;
      ctx.beginPath(); ctx.moveTo(x0, base);
      ctx.quadraticCurveTo(x0 + 150, base - 70 * s, x0 + 320, base - 30 * s);
      ctx.quadraticCurveTo(x0 + 520, base - 90 * s, x0 + 700, base - 35 * s);
      ctx.quadraticCurveTo(x0 + 820, base - 60 * s, x0 + 900, base);
      ctx.lineTo(x0 + 900, base + 10); ctx.lineTo(x0, base + 10); ctx.fill();
      // kubbe + minare siluetleri
      var dx = x0 + 380 + hash(k) * 200, dy = base - 40 * s;
      ctx.beginPath(); ctx.arc(dx, dy, 40 * s, Math.PI, 0); ctx.fill();
      ctx.fillRect(dx - 48 * s, dy, 96 * s, 40 * s);
      ctx.beginPath(); ctx.arc(dx - 46 * s, dy + 4 * s, 18 * s, Math.PI, 0); ctx.arc(dx + 46 * s, dy + 4 * s, 18 * s, Math.PI, 0); ctx.fill();
      [-80, 80].forEach(function (mo) {
        var mx = dx + mo * s;
        ctx.fillRect(mx - 4 * s, dy - 90 * s, 8 * s, 130 * s);
        ctx.beginPath(); ctx.moveTo(mx - 5 * s, dy - 90 * s); ctx.lineTo(mx, dy - 118 * s); ctx.lineTo(mx + 5 * s, dy - 90 * s); ctx.fill();
        ctx.fillRect(mx - 7 * s, dy - 60 * s, 14 * s, 4 * s);
      });
    }
    // pus
    var hz = ctx.createLinearGradient(0, base - 120 * s, 0, base + 10);
    hz.addColorStop(0, 'rgba(0,0,0,0)'); hz.addColorStop(1, pal.haze);
    ctx.globalAlpha = 0.45; ctx.fillStyle = hz; ctx.fillRect(0, base - 120 * s, W, 130 * s); ctx.globalAlpha = 1;
  }

  function drawGulls(g, pal) {
    ctx.strokeStyle = pal.light > 0.6 ? 'rgba(230,230,255,0.6)' : '#4a4a55'; ctx.lineWidth = Math.max(1.5, ppm * 0.03); ctx.lineCap = 'round';
    var d = g ? g.dist : realT * 3;
    for (var i = 0; i < 5; i++) {
      var span = W + 240;
      var x = ((hash(i) * span - realT * (25 + i * 9) - d * ppm * 0.18) % span + span) % span - 120;
      var y = groundY * (0.12 + hash(i + 9) * 0.3) + Math.sin(realT * 1.3 + i) * 8;
      var f = Math.sin(realT * 9 + i * 2) * 0.5, sz = ppm * (0.18 + hash(i + 3) * 0.1);
      ctx.beginPath(); ctx.moveTo(x - sz, y - sz * (0.3 + f)); ctx.quadraticCurveTo(x - sz * 0.5, y - sz * 0.5, x, y);
      ctx.quadraticCurveTo(x + sz * 0.5, y - sz * 0.5, x + sz, y - sz * (0.3 + f)); ctx.stroke();
    }
  }

  function drawBuildings(pal, g) {
    var par = 0.45, s = Math.min(ppm * 0.62, groundY / 25); // katman ölçeği (px/m)
    var off = (g ? g.dist : realT * 3) * ppm * par;
    var slot = 7.5 * s, base = groundY - ppm * 0.42;
    var i0 = Math.floor(off / slot) - 1, i1 = Math.floor((off + W) / slot) + 1;
    for (var i = i0; i <= i1; i++) {
      var h1 = hash(i), h2 = hash(i + 101), h3 = hash(i + 202);
      var bw = slot * (0.86 + h2 * 0.14), x = i * slot - off;
      var floors = 3 + Math.floor(h1 * 4), fh = 3.1 * s, bh = floors * fh + 1.2 * s;
      ctx.fillStyle = FACADES[Math.floor(h3 * FACADES.length)];
      ctx.fillRect(x, base - bh, bw, bh);
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x, base - bh, bw, 0.5 * s); ctx.fillRect(x + bw - 0.35 * s, base - bh, 0.35 * s, bh);
      // çatı
      ctx.fillStyle = '#9b4b33';
      ctx.beginPath(); ctx.moveTo(x - 0.3 * s, base - bh); ctx.lineTo(x + bw * 0.5, base - bh - 1.3 * s); ctx.lineTo(x + bw + 0.3 * s, base - bh); ctx.fill();
      if (h2 > 0.5) { ctx.fillStyle = '#6d3a2a'; ctx.fillRect(x + bw * 0.7, base - bh - 1.9 * s, 0.5 * s, 1.2 * s); }
      // pencereler
      var cols = Math.max(2, Math.floor(bw / (2.1 * s)));
      var gap = bw / cols;
      for (var f = 0; f < floors; f++) {
        var fy = base - bh + 1.2 * s + f * fh;
        for (var c = 0; c < cols; c++) {
          var wx = x + c * gap + gap * 0.28, ww = gap * 0.44, wh = fh * 0.55;
          var lit = pal.light > 0.15 && hash(i * 31 + f * 7 + c) < 0.55 * pal.light + 0.1;
          ctx.fillStyle = lit ? '#ffd77a' : '#3c4c6e';
          ctx.fillRect(wx, fy + fh * 0.15, ww, wh);
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(wx, fy + fh * 0.15, ww * 0.3, wh);
          ctx.fillStyle = '#7a4a32'; ctx.fillRect(wx - 0.15 * s, fy + fh * 0.15 + wh, ww + 0.3 * s, 0.25 * s);
          // balkon
          if (f > 0 && hash(i * 13 + f) > 0.55 && c === 0) {
            var by = fy + fh * 0.15 + wh;
            ctx.strokeStyle = '#3b2a22'; ctx.lineWidth = Math.max(1, 0.12 * s);
            ctx.strokeRect(x + 0.3 * s, by - 0.9 * s, bw * 0.55, 0.9 * s);
            for (var r = 1; r < 6; r++) { ctx.beginPath(); ctx.moveTo(x + 0.3 * s + r * bw * 0.55 / 6, by - 0.9 * s); ctx.lineTo(x + 0.3 * s + r * bw * 0.55 / 6, by); ctx.stroke(); }
            ctx.fillStyle = '#d4372a'; ctx.beginPath(); ctx.arc(x + 0.8 * s, by - 1.1 * s, 0.3 * s, 0, 7); ctx.arc(x + 1.5 * s, by - 1.05 * s, 0.25 * s, 0, 7); ctx.fill();
          }
        }
        // çamaşır ipi
        if (f === 1 && h1 > 0.6) {
          var ly = fy + fh * 0.05;
          ctx.strokeStyle = 'rgba(40,30,30,0.6)'; ctx.lineWidth = 1;
          ctx.beginPath(); ctx.moveTo(x + bw, ly); ctx.quadraticCurveTo(x + bw + slot * 0.07, ly + 0.6 * s, x + slot, ly); ctx.stroke();
          var clr = ['#e94b3c', '#3c8de9', '#f5d142', '#ffffff'];
          for (var q = 0; q < 3; q++) { ctx.fillStyle = clr[(i + q) % 4]; ctx.fillRect(x + bw + q * 0.35 * s + 0.1 * s, ly + 0.15 * s, 0.28 * s, 0.6 * s); }
        }
      }
      // zemin kat dükkan
      var sy = base - 1.2 * s;
      if (h3 > 0.42) {
        var stripes = 8; for (var k = 0; k < stripes; k++) { ctx.fillStyle = k % 2 ? '#fff' : (h1 > 0.5 ? '#d23a2a' : '#2f7d4a'); ctx.fillRect(x + k * bw / stripes, sy - 0.9 * s, bw / stripes, 0.6 * s); }
      }
      if (Math.floor(h1 * 100) % 4 === 0) { // ÇAY OCAĞI tabelası
        ctx.fillStyle = '#7a1f12'; ctx.fillRect(x + bw * 0.12, sy - 2.3 * s, bw * 0.76, 1.1 * s);
        ctx.fillStyle = '#ffd56b'; ctx.font = '900 ' + Math.max(8, 0.72 * s) + 'px Trebuchet MS, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        ctx.fillText(lang === 'tr' ? '☕ ÇAY OCAĞI' : '☕ TEA HOUSE', x + bw * 0.5, sy - 1.75 * s);
      }
    }
    if (pal.dusk > 0) { ctx.fillStyle = 'rgba(25,15,60,' + pal.dusk + ')'; ctx.fillRect(0, 0, W, base + 1); }
  }

  function drawGround(pal, g) {
    var d = g ? g.dist : realT * 3;
    // kaldırım
    ctx.fillStyle = mix('#d8c2a0', '#5d5266', pal.dusk * 1.4);
    ctx.fillRect(0, groundY - ppm * 0.42, W, ppm * 0.42);
    ctx.strokeStyle = 'rgba(80,50,30,0.25)'; ctx.lineWidth = 1;
    var tile = 0.8 * ppm, ox = -((d * ppm) % tile);
    for (var x = ox; x < W + tile; x += tile) { ctx.beginPath(); ctx.moveTo(x, groundY - ppm * 0.42); ctx.lineTo(x - ppm * 0.25, groundY); ctx.stroke(); }
    ctx.beginPath(); ctx.moveTo(0, groundY - ppm * 0.21); ctx.lineTo(W, groundY - ppm * 0.21); ctx.stroke();
    // bordür
    ctx.fillStyle = mix('#b9a589', '#463e50', pal.dusk * 1.4); ctx.fillRect(0, groundY, W, ppm * 0.14);
    ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(0, groundY, W, 2);
    // yol
    ctx.fillStyle = mix('#5b5552', '#2a2733', pal.dusk * 1.4); ctx.fillRect(0, groundY + ppm * 0.14, W, H);
    ctx.fillStyle = mix('#efe4c8', '#8c8578', pal.dusk); var dash = 3 * ppm, ox2 = -((d * ppm) % dash);
    var ly = Math.min(H - 12, groundY + ppm * 0.14 + Math.min(ppm * 1.2, (H - groundY) * 0.45));
    for (var x2 = ox2; x2 < W + dash; x2 += dash) ctx.fillRect(x2, ly, dash * 0.5, Math.max(3, ppm * 0.07));
    // sokak lambaları
    var step = 14, first = Math.floor((d - playerSX / ppm) / step) - 1;
    for (var k = first; k < first + Math.ceil(W / ppm / step) + 3; k++) {
      var lx = SXd(k * step + 5, d);
      if (lx < -60 || lx > W + 60) continue;
      var top = groundY - ppm * 3.4;
      ctx.fillStyle = '#2c2a30'; ctx.fillRect(lx - ppm * 0.05, top, ppm * 0.1, ppm * 3.4 - ppm * 0.42);
      ctx.beginPath(); ctx.moveTo(lx, top); ctx.quadraticCurveTo(lx, top - ppm * 0.3, lx + ppm * 0.4, top - ppm * 0.25); ctx.lineWidth = ppm * 0.07; ctx.strokeStyle = '#2c2a30'; ctx.stroke();
      ctx.fillStyle = pal.light > 0.2 ? '#ffe59a' : '#d8d2bf'; ctx.beginPath(); ctx.arc(lx + ppm * 0.42, top - ppm * 0.18, ppm * 0.12, 0, 7); ctx.fill();
      if (pal.light > 0.2) {
        var gl = ctx.createRadialGradient(lx + ppm * 0.42, top - ppm * 0.18, 2, lx + ppm * 0.42, top - ppm * 0.18, ppm * 1.6);
        gl.addColorStop(0, 'rgba(255,220,130,' + 0.55 * pal.light + ')'); gl.addColorStop(1, 'rgba(255,220,130,0)');
        ctx.fillStyle = gl; ctx.beginPath(); ctx.arc(lx + ppm * 0.42, top - ppm * 0.18, ppm * 1.6, 0, 7); ctx.fill();
      }
    }
  }
  function SXd(x, d) { return playerSX + (x - d) * ppm; }

  // ---------- Engeller ----------
  function drawObstacles(g) {
    var list = g.course.list;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.type === 'wind') continue;
      var x0 = SX(o.x, g), x1 = SX(o.x + o.w, g);
      if (x1 < -80 || x0 > W + 80) continue;
      ctx.save();
      if (o.type === 'curb') drawCurb(o, x0, x1);
      else if (o.type === 'puddle') drawPuddle(o, x0, x1);
      else if (o.type === 'cat') drawCat(o, g);
      else if (o.type === 'door') drawGate(o, g, x0, x1);
      ctx.restore();
    }
  }
  function drawCurb(o, x0, x1) {
    var h = o.h * ppm, y = groundY;
    ctx.beginPath(); ctx.moveTo(x0 - 4, y); ctx.bezierCurveTo(x0, y - h * 1.2, x1, y - h * 1.2, x1 + 4, y); ctx.closePath();
    ctx.fillStyle = '#f2c230'; ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#1f1d1d';
    var sw = Math.max(5, ppm * 0.12);
    for (var x = x0 - h; x < x1 + h; x += sw * 2) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + sw, y); ctx.lineTo(x + sw + h, y - h); ctx.lineTo(x + h, y - h); ctx.fill(); }
    ctx.restore();
    ctx.strokeStyle = '#4a3a10'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(x0 - 4, y); ctx.bezierCurveTo(x0, y - h * 1.2, x1, y - h * 1.2, x1 + 4, y); ctx.stroke();
  }
  function drawPuddle(o, x0, x1) {
    var cx = (x0 + x1) / 2, rx = (x1 - x0) / 2 + 6, ry = Math.max(5, ppm * 0.09);
    var gr = ctx.createLinearGradient(0, groundY - ry, 0, groundY + ry);
    gr.addColorStop(0, '#9fd7f5'); gr.addColorStop(1, '#3b86c2');
    ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(cx, groundY, rx, ry, 0, 0, 7); ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.7)'; ctx.lineWidth = 2;
    for (var k = 0; k < 3; k++) {
      var ph = (realT * 0.8 + k / 3) % 1;
      ctx.globalAlpha = 1 - ph;
      ctx.beginPath(); ctx.ellipse(cx + (k - 1) * rx * 0.4, groundY, rx * 0.25 * (0.3 + ph), ry * 0.5 * (0.3 + ph), 0, 0, 7); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fillRect(cx - rx * 0.5, groundY - ry * 0.35, rx * 0.35, 2);
  }
  function drawCat(o, g) {
    var off = DS.catOffset(o, g.t), cx = SX(o.x + o.w / 2 + off, g), y = groundY;
    var s = ppm;
    var fly = 0, fx = 0;
    if (o.flee) { var tt = g.t - o.fleeT; fly = Math.max(0, 4 * tt - 9 * tt * tt) * s * 0.9 + 0; fx = tt * 3 * s; if (tt > 1.5) return; }
    ctx.translate(cx + fx, y - fly);
    var walk = !o.sleep && !o.flee;
    var ph = g.t * 8 + o.phase, dir = walk ? (Math.cos(o.phase + g.t * 1.6) > 0 ? 1 : -1) : -1;
    ctx.scale(dir, 1);
    ctx.fillStyle = '#f0952e'; ctx.strokeStyle = '#7a3c0e'; ctx.lineWidth = Math.max(1.5, s * 0.025);
    if (o.sleep && !o.flee) {
      ctx.beginPath(); ctx.ellipse(0, -s * 0.17, s * 0.36, s * 0.17, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-s * 0.26, -s * 0.2, s * 0.13, 0, 7); ctx.fill(); ctx.stroke();
      ear(-s * 0.34, -s * 0.3, s); ear(-s * 0.2, -s * 0.32, s);
      ctx.beginPath(); ctx.moveTo(s * 0.3, -s * 0.1); ctx.quadraticCurveTo(s * 0.45, -s * 0.02, s * 0.1, -s * 0.02); ctx.lineWidth = s * 0.07; ctx.stroke();
      ctx.strokeStyle = '#3a1d08'; ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.moveTo(-s * 0.32, -s * 0.21); ctx.lineTo(-s * 0.27, -s * 0.2); ctx.stroke();
      ctx.scale(dir, 1);
      ctx.fillStyle = '#ffffff'; ctx.font = '900 ' + Math.round(s * 0.22) + 'px Trebuchet MS'; ctx.textAlign = 'left';
      ctx.globalAlpha = 0.5 + 0.5 * Math.sin(realT * 3); ctx.fillText('z', s * 0.1, -s * 0.48 - (realT % 1) * 8); ctx.globalAlpha = 1;
    } else {
      // bacaklar
      ctx.lineWidth = s * 0.06; ctx.lineCap = 'round';
      for (var l = 0; l < 4; l++) {
        var lx = (l < 2 ? -0.2 : 0.18) * s + (l % 2) * 0.05 * s, sw = walk ? Math.sin(ph + l * 1.6) * 0.08 * s : 0;
        ctx.beginPath(); ctx.moveTo(lx, -s * 0.2); ctx.lineTo(lx + sw, -s * 0.01); ctx.stroke();
      }
      ctx.lineWidth = Math.max(1.5, s * 0.025);
      ctx.beginPath(); ctx.ellipse(0, -s * 0.27, s * 0.3, s * 0.13, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.strokeStyle = '#b8601a'; ctx.lineWidth = s * 0.03;
      for (var st = -1; st <= 1; st++) { ctx.beginPath(); ctx.moveTo(st * 0.1 * s, -s * 0.39); ctx.lineTo(st * 0.1 * s + 0.03 * s, -s * 0.18); ctx.stroke(); }
      ctx.strokeStyle = '#7a3c0e'; ctx.lineWidth = s * 0.06;
      ctx.beginPath(); ctx.moveTo(s * 0.28, -s * 0.3); ctx.quadraticCurveTo(s * 0.48, -s * (0.45 + 0.1 * Math.sin(ph * 0.5)), s * 0.42, -s * 0.62); ctx.stroke();
      ctx.lineWidth = Math.max(1.5, s * 0.025); ctx.fillStyle = '#f0952e';
      ctx.beginPath(); ctx.arc(-s * 0.32, -s * 0.38, s * 0.14, 0, 7); ctx.fill(); ctx.stroke();
      ear(-s * 0.4, -s * 0.48, s); ear(-s * 0.25, -s * 0.5, s);
      ctx.fillStyle = o.flee ? '#fff' : '#2b2b2b';
      ctx.beginPath(); ctx.arc(-s * 0.38, -s * 0.4, s * (o.flee ? 0.04 : 0.022), 0, 7); ctx.fill();
      if (o.flee) { ctx.fillStyle = '#000'; ctx.beginPath(); ctx.arc(-s * 0.39, -s * 0.4, s * 0.015, 0, 7); ctx.fill(); }
      ctx.fillStyle = '#ff8fa0'; ctx.beginPath(); ctx.arc(-s * 0.45, -s * 0.36, s * 0.018, 0, 7); ctx.fill();
      ctx.strokeStyle = 'rgba(60,30,10,0.7)'; ctx.lineWidth = 1;
      for (var wv = -1; wv <= 1; wv++) { ctx.beginPath(); ctx.moveTo(-s * 0.44, -s * 0.35); ctx.lineTo(-s * 0.58, -s * 0.35 + wv * s * 0.04); ctx.stroke(); }
    }
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    applyShake();
    // Miyav balonu
    if (o.meowed && !o.flee && g.t < (o.meowT || (o.meowT = g.t)) + 1.3) bubble(T('meow'), cx - s * 0.2, y - s * 0.95);
    if (o.flee && g.t - o.fleeT < 1) bubble('MİYAAV!', cx + fx, y - fly - s * 0.95);
  }
  function ear(x, y, s) { ctx.beginPath(); ctx.moveTo(x - s * 0.06, y + s * 0.05); ctx.lineTo(x, y - s * 0.07); ctx.lineTo(x + s * 0.06, y + s * 0.05); ctx.closePath(); ctx.fill(); ctx.stroke(); }
  function bubble(text, x, y) {
    ctx.font = '900 ' + Math.max(13, Math.round(ppm * 0.26)) + 'px Trebuchet MS, sans-serif';
    var w = ctx.measureText(text).width + 14, h = Math.max(22, ppm * 0.38);
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#3a1d08'; ctx.lineWidth = 2;
    roundRect(x - w / 2, y - h, w, h, 8); ctx.fill(); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(x - 4, y - 1); ctx.lineTo(x + 2, y + 8); ctx.lineTo(x + 6, y - 1); ctx.fill();
    ctx.fillStyle = '#3a1d08'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y - h / 2);
  }
  function roundRect(x, y, w, h, r) { ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function drawGate(o, g, x0, x1) {
    var s = ppm, p = o.opened ? clamp((g.t - o.openT) / 0.45, 0, 1) : 0;
    // arka plandaki kapı kasası
    var fx = x1 + s * 0.05;
    ctx.fillStyle = '#5b3420'; ctx.fillRect(fx - s * 0.1, groundY - s * 2.1, s * 0.95, s * 2.1 - s * 0.42 + 2);
    ctx.fillStyle = '#26160e'; ctx.fillRect(fx - s * 0.02, groundY - s * 2.0, s * 0.8, s * 1.6);
    // açılan kanat (perspektif)
    var hingeX = x1, wide = (x1 - x0) * (0.15 + 0.85 * p) + s * 0.6 * (1 - p) * 0;
    var topY = groundY - o.h * s - s * 0.05, skew = s * 0.18 * p;
    ctx.fillStyle = '#2f6fb0'; ctx.strokeStyle = '#163a5e'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(hingeX, groundY); ctx.lineTo(hingeX - wide, groundY + skew * 0.3); ctx.lineTo(hingeX - wide, topY - skew); ctx.lineTo(hingeX, topY); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    for (var k = 1; k < 4; k++) { var yy = topY + (groundY - topY) * k / 4; ctx.beginPath(); ctx.moveTo(hingeX, yy); ctx.lineTo(hingeX - wide, yy + (k / 4 - 0.5) * skew); ctx.stroke(); }
    ctx.fillStyle = '#ffd34d'; ctx.beginPath(); ctx.arc(hingeX - wide * 0.8, (topY + groundY) / 2, Math.max(2, s * 0.04), 0, 7); ctx.fill();
    ctx.fillStyle = '#3a2a1a'; ctx.fillRect(hingeX - 2, topY - 4, 5, groundY - topY + 4);
  }

  // ---------- Yükler ----------
  function teaPath(h, wTop) {
    var r = wTop / 2;
    ctx.beginPath();
    ctx.moveTo(-r, -h);
    ctx.bezierCurveTo(-r * 0.95, -h * 0.75, -r * 0.5, -h * 0.62, -r * 0.55, -h * 0.5);
    ctx.bezierCurveTo(-r * 0.6, -h * 0.35, -r * 0.95, -h * 0.25, -r * 0.8, -h * 0.04);
    ctx.lineTo(-r * 0.72, 0); ctx.lineTo(r * 0.72, 0); ctx.lineTo(r * 0.8, -h * 0.04);
    ctx.bezierCurveTo(r * 0.95, -h * 0.25, r * 0.6, -h * 0.35, r * 0.55, -h * 0.5);
    ctx.bezierCurveTo(r * 0.5, -h * 0.62, r * 0.95, -h * 0.75, r, -h);
    ctx.closePath();
  }
  function liquidPoly(h, wTop, level, phi, wave, t) {
    var r = wTop / 2 + 0.02, tn = Math.tan(clamp(phi, -1.2, 1.2));
    ctx.beginPath(); ctx.moveTo(-r, 0.01);
    for (var i = 0; i <= 10; i++) {
      var x = -r + 2 * r * i / 10;
      ctx.lineTo(x, -level - tn * x - Math.sin(t * 9 + x * 60) * wave);
    }
    ctx.lineTo(r, 0.01); ctx.closePath();
  }
  // Ölçek: 1 birim = 1 m (çizim büyütmesi TS uygulanmış)
  function drawItem(it, t, steam) {
    var h = it.h * TS, lw = 0.012;
    if (it.kind === 'tea') {
      var wTop = it.r * 2 * TS * 0.95;
      // tabak
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#c0392b'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(0, 0, wTop * 0.85, 0.022, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.save(); ctx.translate(0, -0.015);
      teaPath(h, wTop); ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fill();
      ctx.save(); teaPath(h, wTop); ctx.clip();
      var level = h * (0.1 + 0.76 * it.fill);
      liquidPoly(h, wTop, level, it.phi, 0.004 + Math.min(0.012, Math.abs(it.dphi) * 0.003), t);
      var gr = ctx.createLinearGradient(0, -h, 0, 0); gr.addColorStop(0, '#f08a2a'); gr.addColorStop(0.5, '#c8451a'); gr.addColorStop(1, '#7d1f0a');
      ctx.fillStyle = gr; ctx.fill();
      ctx.strokeStyle = 'rgba(255,210,140,0.9)'; ctx.lineWidth = 0.01;
      var tn = Math.tan(clamp(it.phi, -1.2, 1.2)); ctx.beginPath(); ctx.moveTo(-wTop / 2, -level + tn * wTop / 2); ctx.lineTo(wTop / 2, -level - tn * wTop / 2); ctx.stroke();
      ctx.restore();
      teaPath(h, wTop); ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = lw; ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.55)'; ctx.fillRect(-wTop * 0.32, -h * 0.92, 0.012, h * 0.3); ctx.fillRect(-wTop * 0.3, -h * 0.4, 0.01, h * 0.25);
      ctx.restore();
      if (steam && it.fill > 0.3) drawSteam(h + 0.03, t, it.ord);
    } else if (it.kind === 'coffee') {
      var cw = it.r * 2 * TS;
      ctx.fillStyle = '#fff'; ctx.strokeStyle = '#2a5ea8'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.ellipse(0, 0, cw * 0.8, 0.022, 0, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(-cw * 0.55, -h * 0.55, h * 0.2, 0, 7); ctx.lineWidth = 0.025; ctx.strokeStyle = '#f4f4f4'; ctx.stroke();
      ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-cw / 2, -h); ctx.lineTo(cw / 2, -h); ctx.lineTo(cw * 0.36, -0.015); ctx.lineTo(-cw * 0.36, -0.015); ctx.closePath();
      ctx.fillStyle = '#fbfbfb'; ctx.fill(); ctx.strokeStyle = '#9aa7b8'; ctx.stroke();
      ctx.fillStyle = '#2a5ea8'; ctx.fillRect(-cw * 0.45, -h * 0.75, cw * 0.9, h * 0.12);
      ctx.fillStyle = '#e1a73a'; ctx.fillRect(-cw * 0.42, -h * 0.6, cw * 0.84, h * 0.04);
      // köpük taşması
      var crit = it.crit0 + C.CRIT_K * (1 - it.fill), bulge = clamp(Math.abs(it.phi) / crit - 0.5, 0, 1) * 0.07 * Math.sign(it.phi);
      var lev = -h + (1 - it.fill) * h * 0.6;
      ctx.fillStyle = '#3b1d0e'; ctx.beginPath(); ctx.ellipse(0, -h, cw / 2 - 0.006, 0.02, 0, 0, 7); ctx.fill();
      ctx.fillStyle = '#c99862';
      ctx.beginPath(); ctx.moveTo(-cw / 2 + 0.01, Math.min(-h, lev));
      ctx.quadraticCurveTo(bulge * 3, Math.min(-h, lev) - Math.abs(bulge) * 0.9 - 0.012, cw / 2 - 0.01, Math.min(-h, lev)); ctx.closePath(); ctx.fill();
      if (steam && it.fill > 0.3) drawSteam(h + 0.04, t, it.ord + 5);
    } else {
      var sw = it.r * 2 * TS;
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2a5ea8'; ctx.lineWidth = lw;
      ctx.beginPath(); ctx.moveTo(-sw / 2, -h * 0.75); ctx.quadraticCurveTo(-sw / 2, 0, -sw * 0.25, 0); ctx.lineTo(sw * 0.25, 0); ctx.quadraticCurveTo(sw / 2, 0, sw / 2, -h * 0.75); ctx.closePath(); ctx.fill(); ctx.stroke();
      ctx.fillStyle = '#2a5ea8';
      for (var k = -1; k <= 1; k++) { ctx.beginPath(); ctx.arc(k * sw * 0.25, -h * 0.4, 0.018, 0, 7); ctx.fill(); }
      var jig = Math.sin(t * 30) * clamp(Math.abs(it.du) * 0.05, 0, 0.02);
      ctx.fillStyle = '#fdfdfd'; ctx.strokeStyle = '#8b98aa';
      ctx.fillRect(-sw * 0.3, -h * 0.95 + jig, 0.05, 0.05); ctx.strokeRect(-sw * 0.3, -h * 0.95 + jig, 0.05, 0.05);
      ctx.fillRect(-sw * 0.05, -h * 0.98 - jig, 0.05, 0.05); ctx.strokeRect(-sw * 0.05, -h * 0.98 - jig, 0.05, 0.05);
      ctx.fillStyle = '#ffffff'; ctx.strokeStyle = '#2a5ea8';
      ctx.beginPath(); ctx.ellipse(sw * 0.12, -h * 0.78 + jig, sw * 0.32, 0.03, 0.25, 0, 7); ctx.fill(); ctx.stroke();
      ctx.beginPath(); ctx.arc(sw * 0.12, -h * 0.84 + jig, 0.018, 0, 7); ctx.fill(); ctx.stroke();
    }
  }
  function drawSteam(y0, t, seed) {
    ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 0.014; ctx.lineCap = 'round';
    for (var k = 0; k < 2; k++) {
      var ph = (t * 0.7 + k * 0.5 + seed * 0.37) % 1;
      ctx.globalAlpha = 0.6 * Math.sin(ph * Math.PI);
      ctx.beginPath();
      for (var i = 0; i <= 8; i++) {
        var yy = -y0 - ph * 0.12 - i * 0.022, xx = (k - 0.5) * 0.05 + Math.sin(i * 0.9 + t * 4 + seed) * 0.015;
        if (i === 0) ctx.moveTo(xx, yy); else ctx.lineTo(xx, yy);
      }
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  }

  // ---------- Karakter ----------
  function panicLevel(g) {
    var p = 0;
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.state !== 'ok') { p = 1; continue; }
      if (it.liquid) p = Math.max(p, Math.abs(it.phi) / (it.crit0 + C.CRIT_K * (1 - it.fill)), (1 - it.fill) * 1.6);
      p = Math.max(p, 1 - (C.TRAY_L - Math.abs(it.u) - it.r) / (C.TRAY_L * 0.45), Math.abs(it.lean));
    }
    return clamp((p - 0.5) / 0.4, 0, 1);
  }
  function limb(x1, y1, x2, y2, x3, y3, w, col) {
    ctx.strokeStyle = col; ctx.lineWidth = w; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.lineTo(x3, y3); ctx.stroke();
  }
  function drawRunner(g, t) {
    var air = !g.grounded, ph = g.stepPhase * Math.PI;
    var bob = air ? 0 : Math.abs(Math.sin(ph)) * 0.05;
    var panic = g.dead ? 1 : panicLevel(g);
    ctx.save();
    ctx.translate(playerSX, groundY - g.y * ppm);
    ctx.scale(ppm, ppm);
    // gölge
    ctx.fillStyle = 'rgba(0,0,0,0.22)'; ctx.beginPath(); ctx.ellipse(0, g.y + 0.01, 0.35 / (1 + g.y), 0.05, 0, 0, 7); ctx.fill();
    var hipY = -0.88 - bob;
    // bacaklar
    for (var l = 0; l < 2; l++) {
      var a = air ? (l ? 0.5 : -0.3) : Math.sin(ph * 2 + l * Math.PI) * 0.75;
      var kx = Math.sin(a) * 0.45, ky = hipY + Math.cos(a) * 0.45;
      var knee = air ? 0.9 : Math.max(0, -Math.sin(ph * 2 + l * Math.PI + 0.9)) * 1.2 + 0.15;
      var fx = kx + Math.sin(a - knee) * 0.44, fy = ky + Math.cos(a - knee) * 0.44;
      limb(0, hipY, kx, ky, fx, fy, 0.13, l ? '#2b2b3a' : '#353548');
      ctx.fillStyle = '#141414'; ctx.beginPath(); ctx.ellipse(fx + 0.06, fy, 0.11, 0.05, 0, 0, 7); ctx.fill();
    }
    // arka kol
    var sw = air ? -0.9 : Math.sin(ph * 2) * 0.8;
    limb(-0.02, -1.38 - bob, -0.02 + Math.sin(sw) * 0.3, -1.38 - bob + Math.cos(sw) * 0.3, -0.02 + Math.sin(sw + 0.6) * 0.55, -1.38 - bob + Math.cos(sw + 0.6) * 0.52, 0.1, '#f3efe6');
    // gövde
    ctx.save(); ctx.translate(0, hipY); ctx.rotate(0.12);
    ctx.fillStyle = '#f7f4ec'; roundRectM(-0.17, -0.58, 0.34, 0.62, 0.09); ctx.fill();
    ctx.fillStyle = '#1e1e24'; roundRectM(-0.17, -0.52, 0.2, 0.56, 0.07); ctx.fill();
    ctx.fillStyle = '#b2271d'; ctx.beginPath(); ctx.moveTo(0.1, -0.56); ctx.lineTo(0.16, -0.5); ctx.lineTo(0.1, -0.46); ctx.lineTo(0.04, -0.5); ctx.fill();
    ctx.fillStyle = '#e6dcc9'; roundRectM(-0.05, -0.12, 0.25, 0.2, 0.04); ctx.fill(); // önlük
    ctx.restore();
    // kafa
    var hx = 0.08, hy = -1.6 - bob;
    ctx.fillStyle = '#f0bd8a'; ctx.beginPath(); ctx.arc(hx, hy, 0.17, 0, 7); ctx.fill();
    ctx.fillStyle = '#2a1a12'; ctx.beginPath(); ctx.arc(hx - 0.02, hy - 0.05, 0.17, Math.PI * 1.05, Math.PI * 1.95); ctx.fill();
    ctx.fillStyle = '#e8a87a'; ctx.beginPath(); ctx.arc(hx + 0.17, hy + 0.01, 0.045, 0, 7); ctx.fill(); // burun
    // göz
    var er = 0.03 + 0.035 * panic;
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(hx + 0.09, hy - 0.04, er, 0, 7); ctx.fill();
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 0.012; ctx.stroke();
    var look = panic > 0.3 ? Math.sin(t * 25) * 0.008 : 0;
    ctx.fillStyle = '#1a1a1a'; ctx.beginPath(); ctx.arc(hx + 0.1 + look, hy - 0.04, er * 0.45, 0, 7); ctx.fill();
    // kaş
    ctx.strokeStyle = '#2a1a12'; ctx.lineWidth = 0.025;
    ctx.beginPath(); ctx.moveTo(hx + 0.05, hy - 0.1 - panic * 0.05); ctx.lineTo(hx + 0.14, hy - 0.11 - panic * 0.03 + (1 - panic) * 0.01); ctx.stroke();
    // bıyık
    ctx.fillStyle = '#2a1a12'; ctx.beginPath(); ctx.ellipse(hx + 0.13, hy + 0.06, 0.08, 0.03, -0.15, 0, 7); ctx.fill();
    // ağız
    if (panic > 0.45) { ctx.fillStyle = '#5a1410'; ctx.beginPath(); ctx.ellipse(hx + 0.11, hy + 0.12, 0.035, 0.03 + panic * 0.02, 0, 0, 7); ctx.fill(); }
    else { ctx.strokeStyle = '#5a1410'; ctx.lineWidth = 0.015; ctx.beginPath(); ctx.arc(hx + 0.1, hy + 0.08, 0.04, 0.3, 1.5); ctx.stroke(); }
    ctx.fillStyle = 'rgba(230,90,80,0.35)'; ctx.beginPath(); ctx.arc(hx + 0.02, hy + 0.04, 0.04, 0, 7); ctx.fill();
    // ter damlası
    if (panic > 0.5) {
      var dy = ((t * 1.6) % 1) * 0.12;
      ctx.fillStyle = '#8fd3ff'; ctx.strokeStyle = '#2b7fc0'; ctx.lineWidth = 0.01;
      ctx.beginPath(); ctx.moveTo(hx - 0.13, hy - 0.16 + dy); ctx.quadraticCurveTo(hx - 0.19, hy - 0.06 + dy, hx - 0.13, hy - 0.05 + dy); ctx.quadraticCurveTo(hx - 0.07, hy - 0.06 + dy, hx - 0.13, hy - 0.16 + dy); ctx.fill(); ctx.stroke();
      if (panic > 0.8) { ctx.beginPath(); ctx.arc(hx + 0.2, hy - 0.2 + dy * 0.7, 0.025, 0, 7); ctx.fill(); }
    }
    // ön kol → tepsi
    var piv = { x: TRAY_PIVOT.x, y: TRAY_PIVOT.y - bob };
    limb(0.04, -1.38 - bob, 0.26, -1.62 - bob, piv.x, piv.y + 0.03, 0.1, '#f3efe6');
    ctx.fillStyle = '#f0bd8a'; ctx.beginPath(); ctx.arc(piv.x, piv.y + 0.03, 0.055, 0, 7); ctx.fill();
    // tepsi + yükler
    ctx.translate(piv.x, piv.y);
    ctx.rotate(DS.trayAngle(g));
    var L = C.TRAY_L * TS;
    var tg = ctx.createLinearGradient(0, -0.04, 0, 0.03);
    tg.addColorStop(0, '#f6d27a'); tg.addColorStop(1, '#a66d1d');
    ctx.fillStyle = tg; ctx.strokeStyle = '#6e4510'; ctx.lineWidth = 0.012;
    ctx.beginPath(); ctx.moveTo(-L - 0.04, -0.07); ctx.lineTo(-L, 0.02); ctx.lineTo(L, 0.02); ctx.lineTo(L + 0.04, -0.07); ctx.lineTo(L + 0.015, -0.07); ctx.lineTo(L - 0.02, -0.01); ctx.lineTo(-L + 0.02, -0.01); ctx.lineTo(-L - 0.015, -0.07); ctx.closePath(); ctx.fill(); ctx.stroke();
    ctx.fillStyle = 'rgba(255,255,255,0.45)'; ctx.fillRect(-L * 0.7, -0.005, L * 0.6, 0.008);
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.state !== 'ok' && g.dead && i === g.death.idx) continue;
      ctx.save();
      ctx.translate(it.u * TS, -0.012);
      var lean = clamp(it.lean, -1.2, 1.2), rot = Math.abs(lean) > 0.6 ? (Math.abs(lean) - 0.6) * 0.35 * Math.sign(lean) : 0;
      if (rot) { ctx.translate(Math.sign(rot) * it.r * TS, 0); ctx.rotate(rot); ctx.translate(-Math.sign(rot) * it.r * TS, 0); }
      drawItem(it, t, true);
      ctx.restore();
    }
    ctx.restore();
  }
  function roundRectM(x, y, w, h, r) { roundRect(x, y, w, h, r); }

  function drawDebris() {
    for (var i = 0; i < debris.length; i++) {
      var d = debris[i];
      ctx.save(); ctx.translate(d.x, d.y); ctx.scale(ppm, ppm); ctx.rotate(d.rot);
      ctx.translate(0, d.it.h * TS * 0.5);
      drawItem({ kind: d.kind, fill: d.fill * 0.6, phi: 0.6, dphi: 3, h: d.it.h, r: d.it.r, crit0: d.it.crit0, du: 0, ord: 0 }, realT, false);
      ctx.restore();
    }
  }

  function drawParticles() {
    for (var i = 0; i < particles.length; i++) {
      var p = particles[i], a = clamp(p.life / p.max, 0, 1);
      if (p.t === 'drop') { ctx.fillStyle = p.c; ctx.globalAlpha = Math.min(1, a * 2); ctx.beginPath(); if (p.ground) ctx.ellipse(p.x, p.y, p.r * 1.5, p.r * 0.45, 0, 0, 7); else ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      else if (p.t === 'water') { ctx.fillStyle = '#9fd7f5'; ctx.globalAlpha = a; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      else if (p.t === 'spark') { ctx.fillStyle = '#fff3a0'; ctx.globalAlpha = a; star(p.x, p.y, p.r * 2 * (0.5 + a)); }
      else if (p.t === 'dust') { ctx.fillStyle = 'rgba(200,180,150,1)'; ctx.globalAlpha = a * 0.5; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 7); ctx.fill(); }
      else if (p.t === 'shard') { ctx.save(); ctx.globalAlpha = Math.min(1, a * 2); ctx.translate(p.x, p.y); ctx.rotate(p.rot); ctx.fillStyle = 'rgba(220,245,255,0.9)'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(-p.r, 0); ctx.lineTo(0, -p.r * 0.6); ctx.lineTo(p.r * 0.8, p.r * 0.3); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore(); }
    }
    ctx.globalAlpha = 1;
  }
  function star(x, y, r) { ctx.beginPath(); for (var i = 0; i < 8; i++) { var rr = i % 2 ? r * 0.35 : r, a = i * Math.PI / 4; ctx.lineTo(x + Math.cos(a) * rr, y + Math.sin(a) * rr); } ctx.closePath(); ctx.fill(); }

  function drawWind(g) {
    var active = g.wind > 0.05, warnAge = realT - windWarn.t;
    var dir = active ? g.windDir : windWarn.dir;
    if (active) {
      ctx.strokeStyle = 'rgba(255,255,255,0.55)'; ctx.lineWidth = 2; ctx.lineCap = 'round';
      var n = Math.floor(8 + g.wind * 3);
      for (var i = 0; i < n; i++) {
        var span = W + 300, sp = 500 + hash(i) * 400;
        var x = dir > 0 ? ((hash(i) * span + realT * sp) % span) - 150 : span - ((hash(i) * span + realT * sp) % span) - 150;
        var y = groundY * (0.15 + hash(i + 5) * 0.8), len = 40 + hash(i + 7) * 70;
        ctx.globalAlpha = 0.3 + 0.4 * hash(i + 2);
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + dir * len * 0.5, y - 6 * Math.sin(realT * 5 + i), x + dir * len, y); ctx.stroke();
        if (i % 4 === 0) { ctx.fillStyle = '#7bb04a'; ctx.beginPath(); ctx.ellipse(x + dir * len, y, 5, 2.5, realT * 6 + i, 0, 7); ctx.fill(); }
      }
      ctx.globalAlpha = 1;
    }
    if (active || warnAge < 1.4) {
      var pulse = 0.6 + 0.4 * Math.sin(realT * 14);
      var cx = W / 2, cy = Math.max(86, H * 0.16);
      ctx.save(); ctx.translate(cx, cy);
      ctx.globalAlpha = active ? 0.85 : pulse;
      ctx.fillStyle = 'rgba(30,60,100,0.75)'; roundRect(-92, -24, 184, 48, 24); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.font = '900 20px Trebuchet MS, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText((dir < 0 ? '⟵ ' : '') + '💨 ' + T('wind') + (dir > 0 ? ' ⟶' : ''), 0, 1);
      ctx.restore(); ctx.globalAlpha = 1;
    }
  }

  var ICON = { curb: '🚧', cat: '🐈', puddle: '💧', door: '🚪', wind: '💨' };
  function drawWarnings(g) {
    var list = g.course.list, slot = 0;
    for (var i = 0; i < list.length && slot < 3; i++) {
      var o = list[i];
      var sx = SX(o.x, g);
      if (sx < W - 10) continue;
      var tt = (o.x - g.dist) / Math.max(1, g.v);
      if (tt > 1.7) break;
      var a = clamp((1.7 - tt) / 0.5, 0, 1), pulse = 1 + 0.12 * Math.sin(realT * 16);
      var x = W - 34 - slot * 56, y = groundY - ppm * (o.type === 'wind' ? 2.4 : 0.9);
      ctx.globalAlpha = a;
      ctx.fillStyle = o.type === 'wind' ? 'rgba(40,90,150,0.85)' : 'rgba(200,50,20,0.88)';
      ctx.beginPath(); ctx.arc(x, y, 22 * pulse, 0, 7); ctx.fill();
      ctx.strokeStyle = '#fff'; ctx.lineWidth = 3; ctx.stroke();
      ctx.font = '22px "Segoe UI Emoji", "Apple Color Emoji", sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff'; ctx.fillText(ICON[o.type], x, y + 1);
      ctx.beginPath(); ctx.moveTo(x + 26, y - 8); ctx.lineTo(x + 34, y); ctx.lineTo(x + 26, y + 8); ctx.fillStyle = '#fff'; ctx.fill();
      if (o.type === 'door') { ctx.font = '900 13px Trebuchet MS'; ctx.fillText(T('door'), x, y - 34); }
      ctx.globalAlpha = 1; slot++;
    }
  }

  function drawFloaters() {
    for (var i = 0; i < floaters.length; i++) {
      var f = floaters[i], a = clamp(f.life / f.max * 2, 0, 1), sc = 1 + 0.25 * Math.max(0, (f.life - f.max + 0.2) / 0.2);
      ctx.globalAlpha = a;
      ctx.font = '900 ' + Math.round(f.s * sc * Math.min(1, W / 420 + 0.2)) + 'px Trebuchet MS, sans-serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      var hw = ctx.measureText(f.text).width / 2 + 10, fx = clamp(f.x, hw, Math.max(hw, W - hw));
      ctx.lineWidth = 6; ctx.strokeStyle = '#4a200b'; ctx.strokeText(f.text, fx, f.y);
      ctx.fillStyle = f.c; ctx.fillText(f.text, fx, f.y);
    }
    ctx.globalAlpha = 1;
  }

  var shakeX = 0, shakeY = 0;
  function applyShake() { ctx.setTransform(DPR, 0, 0, DPR, DPR * shakeX, DPR * shakeY); }

  function render(g, dt) {
    var pal = palette(g ? g.dist : 0);
    shakeX = shake > 0 ? (Math.random() - 0.5) * shake * 22 : 0; shakeY = shake > 0 ? (Math.random() - 0.5) * shake * 22 : 0;
    applyShake();
    drawSky(pal, g);
    drawFar(pal, g);
    drawGulls(g, pal);
    drawBuildings(pal, g);
    drawGround(pal, g);
    if (g) {
      drawObstacles(g);
      drawRunner(g, realT);
      drawDebris();
    }
    drawParticles();
    if (g) { drawWind(g); if (mode === 'play') drawWarnings(g); }
    drawFloaters();
    // akşam vinyeti
    if (pal.dusk > 0.1) { var vg = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,5,30,' + pal.dusk * 0.6 + ')'); ctx.fillStyle = vg; ctx.fillRect(-20, -20, W + 40, H + 40); }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,90,40,' + flash * 0.35 + ')'; ctx.fillRect(-20, -20, W + 40, H + 40); }
    // tepsi eğim göstergesi (masaüstü: fare/klavye)
    if (g && mode === 'play' && !g.dead) {
      var th = DS.trayAngle(g), gx = W / 2, gy = H - Math.max(26, (H - groundY) * 0.25) - 8;
      if (isTouch) gy = Math.min(gy, groundY + ppm * 0.6);
      ctx.globalAlpha = 0.85;
      ctx.strokeStyle = 'rgba(255,240,210,0.7)'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(gx, gy + 40, 46, -Math.PI / 2 - C.TILT_MAX * 1.3, -Math.PI / 2 + C.TILT_MAX * 1.3); ctx.stroke();
      ctx.strokeStyle = '#ffcf6b'; ctx.lineWidth = 5; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(gx, gy + 40); ctx.lineTo(gx + Math.sin(th * 1.3) * 46, gy + 40 - Math.cos(th * 1.3) * 46); ctx.stroke();
      ctx.globalAlpha = 1;
    }
  }

  // ---------------- Ana döngü ----------------
  function frame(ts) {
    var now = ts / 1000;
    var dt = lastT ? Math.min(0.1, now - lastT) : 1 / 60;
    lastT = now; realT += dt;
    var tilt = currentTilt(dt);
    var fxDt = dt;

    if (mode === 'menu') {
      if (!demo || demo.dead && demo.deadT > 1.2) demo = DS.createGame({ seed: Math.floor(Math.random() * 1e9) });
      acc += dt; var n = 0;
      while (acc >= C.DT && n < 30) { DS.step(demo, botInput(demo)); acc -= C.DT; n++; }
      handleEvents(demo, true);
      updateFx(fxDt, demo.dead ? 0 : demo.v);
      render(demo, dt);
    } else if (game) {
      if (!game.dead) {
        acc += dt; var steps = 0;
        while (acc >= C.DT && steps < 30) {
          DS.step(game, { tilt: tilt, jump: input.jumpQ });
          input.jumpQ = false; acc -= C.DT; steps++;
          if (game.dead) break;
        }
        handleEvents(game, false);
        AU.play('wind', game.wind);
        updateHud();
      } else {
        var since = realT - deathAt;
        if (since < 0.35) fxDt = dt * 0.3; // slow-mo cam kırılması
        if (!overShown && since > 0.5) showOver();
        AU.play('wind', 0);
      }
      updateFx(fxDt, game.dead ? 0 : game.v);
      render(game, dt);
    }
    shake = Math.max(0, shake - dt * 1.4);
    flash = Math.max(0, flash - dt * 2.5);
    requestAnimationFrame(frame);
  }

  // ---------------- Başlat ----------------
  setMute(muted);
  applyLang();
  requestAnimationFrame(frame);

  // PWA: manifest + SW yalnızca http(s)'te (file:// ile açılırsa sessizce atlanır)
  if (/^https?:$/.test(location.protocol)) {
    var ml = document.createElement('link'); ml.rel = 'manifest'; ml.href = 'manifest.json'; document.head.appendChild(ml);
  }
  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* sessizce atla */ }); });
  }

  // Test/hata ayıklama kancası
  window.__cayi = {
    get mode() { return mode; }, get game() { return game; }, get share() { return shareText; },
    start: startGame, retry: retry, menu: toMenu
  };
})();
