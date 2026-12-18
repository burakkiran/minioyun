/* DURURSAN ERİRSİN! — tarayıcı katmanı: Canvas render, girdi, WebAudio, arayüz */
(function () {
  'use strict';
  var E = window.Erirsin, C = E.C;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');

  // ---------- Depolama ----------
  function load(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function save(k, v) { try { localStorage.setItem(k, v); } catch (e) { /* gizli mod */ } }

  // ---------- Dil ----------
  var I18N = {
    tr: {
      title: 'DURURSAN ERİRSİN!', tag: 'Hareket et → zaman akar. Dur → eri.',
      rules: ['🔥 Dünya yalnızca SEN hareket edince akar', '❄️ Durursan her şey donar… ama sen erirsin', '🔸 Küçülerek dar geçitlerden süzül · ✦ Altın çekirdek büyütür'],
      daily: '📅 Günlük Parkur', free: '♾️ Serbest', best: 'En iyi', none: 'henüz yok',
      ctl: 'Fare: gezdir · Klavye: WASD / Oklar · Mobil: tek parmakla sürükle',
      melted: 'ERİDİN!', crushed: 'PARÇALANDIN!', record: '★ YENİ REKOR ★',
      copy: '📋 Skoru Kopyala', copied: 'Kopyalandı! Paylaş 🔥', copyFail: 'Kopyalanamadı — kartı seçip kopyala',
      retry: '↻ Tekrar', menu: '← Menü', hint: 'R · Space · Tıkla/Dokun = anında tekrar',
      graze: 'TEĞET!', grazes: 'Teğet', phases: ['ISINMA', 'RİTİM', 'STRES', 'CEHENNEM'], melt: 'ERİYORSUN!'
    },
    en: {
      title: 'MOVE OR MELT!', tag: 'Move → time flows. Stop → melt.',
      rules: ['🔥 The world only moves when YOU move', '❄️ Stop and everything freezes… but you melt', '🔸 Shrink to slip through tight gaps · ✦ Gold cores regrow you'],
      daily: '📅 Daily Run', free: '♾️ Free Play', best: 'Best', none: 'none yet',
      ctl: 'Mouse: hover · Keys: WASD / Arrows · Mobile: drag one finger',
      melted: 'MELTED!', crushed: 'SHATTERED!', record: '★ NEW RECORD ★',
      copy: '📋 Copy Score', copied: 'Copied! Go share 🔥', copyFail: "Couldn't copy — select the card",
      retry: '↻ Retry', menu: '← Menu', hint: 'R · Space · Click/Tap = instant retry',
      graze: 'GRAZE!', grazes: 'Grazes', phases: ['WARM-UP', 'RHYTHM', 'STRESS', 'INFERNO'], melt: 'MELTING!'
    }
  };
  var lang = load('erirsin-lang') === 'en' ? 'en' : 'tr';
  function L() { return I18N[lang]; }

  // ---------- Durum ----------
  var state = 'menu', mode = 'daily', today = E.todayStr();
  var g = null, deadAt = 0, lastResult = null, lastRecord = false;
  var dpr = 1, vw = 0, vh = 0, scale = 1, ox = 0, oy = 0;
  var ptr = null, touching = false, keys = {};
  var parts = [], floats = [], trail = [];
  var heat = 0, shake = 0, flash = 0, pulseT = 0, lastPhase = -1, menuT = 0;

  // ---------- Ses (procedural WebAudio) ----------
  var A = {
    ctx: null, muted: load('erirsin-mute') === '1', clock: 0, stepI: 0, hbT: 0,
    unlock: function () {
      if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      var c = this.ctx = new AC();
      this.master = c.createGain(); this.master.gain.value = this.muted ? 0 : 0.6; this.master.connect(c.destination);
      this.lp = c.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.frequency.value = 400; this.lp.Q.value = 0.9;
      this.lp.connect(this.master);
      this.music = c.createGain(); this.music.gain.value = 0.55; this.music.connect(this.lp);
      var len = c.sampleRate, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      this.noise = buf;
      // erime cızırtısı
      var src = c.createBufferSource(); src.buffer = buf; src.loop = true;
      var bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 3200; bp.Q.value = 0.8;
      this.sizzle = c.createGain(); this.sizzle.gain.value = 0;
      src.connect(bp); bp.connect(this.sizzle); this.sizzle.connect(this.master); src.start();
      // alt drone
      this.drone = c.createGain(); this.drone.gain.value = 0.05; this.drone.connect(this.lp);
      [55, 55.6, 82.4].forEach(function (f, j) {
        var o = c.createOscillator(); o.type = j === 2 ? 'triangle' : 'sawtooth'; o.frequency.value = f;
        o.connect(A.drone); o.start();
      });
      if (c.state === 'suspended') c.resume();
    },
    setMuted: function (m) {
      this.muted = m; save('erirsin-mute', m ? '1' : '0');
      if (this.master) this.master.gain.setTargetAtTime(m ? 0 : 0.6, this.ctx.currentTime, 0.02);
    },
    tone: function (type, f0, f1, dur, vol, dest, delay) {
      if (!this.ctx) return;
      var c = this.ctx, t = c.currentTime + (delay || 0);
      var o = c.createOscillator(), gn = c.createGain();
      o.type = type; o.frequency.setValueAtTime(f0, t);
      if (f1 !== f0) o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
      gn.gain.setValueAtTime(0.0001, t); gn.gain.exponentialRampToValueAtTime(vol, t + 0.008);
      gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(gn); gn.connect(dest || this.master); o.start(t); o.stop(t + dur + 0.02);
    },
    noiseHit: function (dur, vol, freq, delay) {
      if (!this.ctx) return;
      var c = this.ctx, t = c.currentTime + (delay || 0);
      var s = c.createBufferSource(); s.buffer = this.noise;
      var f = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.setValueAtTime(freq, t);
      f.frequency.exponentialRampToValueAtTime(80, t + dur);
      var gn = c.createGain(); gn.gain.setValueAtTime(vol, t); gn.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      s.connect(f); f.connect(gn); gn.connect(this.master); s.start(t); s.stop(t + dur + 0.02);
    },
    sfx: function (n) {
      if (!this.ctx) return;
      switch (n) {
        case 'graze': this.tone('square', 900, 1900, 0.09, 0.07); break;
        case 'core': [523, 659, 784, 1047].forEach(function (f, i) { A.tone('triangle', f, f, 0.16, 0.12, null, i * 0.05); }); break;
        case 'death': this.noiseHit(0.7, 0.5, 4000); this.tone('sawtooth', 220, 35, 0.8, 0.25); break;
        case 'laserWarn': this.tone('sine', 1400, 1400, 0.06, 0.05); this.tone('sine', 1400, 1400, 0.06, 0.05, null, 0.1); break;
        case 'laserFire': this.tone('sawtooth', 95, 60, 0.35, 0.16); this.noiseHit(0.2, 0.12, 6000); break;
        case 'sniperFire': this.tone('square', 2400, 300, 0.12, 0.08); break;
        case 'fan': this.noiseHit(0.08, 0.1, 2500); break;
        case 'start': this.tone('triangle', 330, 660, 0.18, 0.12); break;
        case 'phase': this.tone('sawtooth', 220, 440, 0.4, 0.08); this.tone('sawtooth', 330, 660, 0.4, 0.06); break;
      }
    },
    update: function (dt) {
      if (!this.ctx || this.muted) return;
      var t = this.ctx.currentTime, playing = state === 'play' && g;
      var ts = playing ? g.ts : 0.1;
      var cutoff = 260 + 7400 * heat * heat;
      this.lp.frequency.setTargetAtTime(cutoff, t, 0.05);
      this.sizzle.gain.setTargetAtTime(playing && g.melting ? 0.07 : 0, t, 0.03);
      this.drone.gain.setTargetAtTime(playing ? 0.035 + 0.03 * heat : 0.02, t, 0.2);
      if (!playing) return;
      // tempolu synth nabzı: müzik saati de zamanla akar
      this.clock += dt * (0.4 + ts * 3.6);
      var NOTES = [220, 261.6, 293.7, 329.6, 392, 440, 523.3, 587.3];
      var PAT = [0, 4, 2, 5, 0, 6, 3, 7, 0, 4, 2, 5, 1, 6, 4, 7];
      while (this.clock >= 1) {
        this.clock -= 1; var i = this.stepI++ % 16;
        var f = NOTES[PAT[i]] * (E.phaseOf(g.distance) >= 2 && i % 8 > 5 ? 2 : 1);
        this.tone(i % 2 ? 'square' : 'sawtooth', f, f * 0.99, 0.13, 0.05, this.music);
        if (i % 4 === 0) this.tone('sine', 140, 42, 0.18, 0.28, this.music);
        if (i % 8 === 4) this.noiseHit(0.06, 0.05, 7000);
      }
      // kalp atışı: donunca ya da küçükken; küçüldükçe hızlanır
      var danger = g.size < 0.35;
      if (g.ts < C.MELT_TS || danger) {
        this.hbT -= dt;
        if (this.hbT <= 0) {
          this.tone('sine', 62, 40, 0.14, danger ? 0.5 : 0.32);
          this.tone('sine', 58, 38, 0.12, danger ? 0.38 : 0.22, null, 0.17);
          this.hbT = danger ? 0.28 + g.size * 0.9 : 0.85;
          pulseT = 1;
        }
      } else this.hbT = Math.min(this.hbT, 0.15);
    }
  };

  // ---------- Yerleşim ----------
  function resize() {
    dpr = Math.min(window.devicePixelRatio || 1, 3);
    vw = window.innerWidth; vh = window.innerHeight;
    cv.width = Math.round(vw * dpr); cv.height = Math.round(vh * dpr);
    scale = Math.min(vw / C.W, vh / C.H);
    ox = (vw - C.W * scale) / 2; oy = (vh - C.H * scale) / 2;
  }
  window.addEventListener('resize', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);

  // ---------- Girdi ----------
  var TOUCH_OFFSET = 42; // parmağın 42 px yukarısı → başparmak çekirdeği kapatmaz
  function setPtr(e) {
    var off = (e.pointerType === 'touch' || e.pointerType === 'pen') ? TOUCH_OFFSET : 0;
    ptr = { x: (e.clientX - ox) / scale, y: (e.clientY - off - oy) / scale };
  }
  cv.addEventListener('pointerdown', function (e) {
    A.unlock();
    if (state === 'dead') { tryRestart(); return; }
    if (state !== 'play') return;
    touching = true; setPtr(e);
    try { cv.setPointerCapture(e.pointerId); } catch (err) { /* yok */ }
  });
  window.addEventListener('pointermove', function (e) {
    if (state !== 'play') return;
    if (e.pointerType === 'mouse' || touching) setPtr(e);
  }, { passive: true });
  function endTouch(e) {
    touching = false;
    if (e.pointerType !== 'mouse') ptr = null; // parmak kalkınca dur → eri
  }
  window.addEventListener('pointerup', endTouch);
  window.addEventListener('pointercancel', endTouch);
  window.addEventListener('contextmenu', function (e) { e.preventDefault(); });

  var KEYMAP = { ArrowLeft: 'l', KeyA: 'l', ArrowRight: 'r', KeyD: 'r', ArrowUp: 'u', KeyW: 'u', ArrowDown: 'd', KeyS: 'd' };
  window.addEventListener('keydown', function (e) {
    A.unlock();
    var k = KEYMAP[e.code];
    if (k) { keys[k] = true; ptr = null; e.preventDefault(); }
    if (e.code === 'KeyR' || e.code === 'Space' || e.code === 'Enter') {
      e.preventDefault();
      if (state === 'dead') tryRestart();
      else if (state === 'menu') start(mode);
    }
    if (e.code === 'Escape' && state !== 'menu') showMenu();
  });
  window.addEventListener('keyup', function (e) { var k = KEYMAP[e.code]; if (k) keys[k] = false; });
  window.addEventListener('blur', function () { keys = {}; touching = false; });

  function currentInput() {
    var dx = (keys.r ? 1 : 0) - (keys.l ? 1 : 0), dy = (keys.d ? 1 : 0) - (keys.u ? 1 : 0);
    if (dx || dy) return { dx: dx, dy: dy };
    if (ptr) return { tx: ptr.x, ty: ptr.y };
    return null;
  }

  // ---------- Oyun akışı ----------
  function start(m) {
    mode = m || mode;
    today = E.todayStr();
    var seed = mode === 'daily' ? E.dailySeed(today) : (Math.random() * 4294967296) >>> 0;
    g = E.createGame({ seed: seed, mode: mode, date: today });
    ptr = null; keys = {}; touching = false;
    parts = []; floats = []; trail = []; acc = 0; shake = 0; flash = 0; lastPhase = 0;
    state = 'play';
    $('menu').classList.add('hidden'); $('over').classList.add('hidden'); $('hud').classList.remove('hidden');
    A.unlock(); A.sfx('start');
  }
  function tryRestart() {
    if (performance.now() - deadAt < 120) return; // ölüm anındaki parmağı yut
    start(mode);
  }
  function bestKey() { return mode === 'daily' ? 'erirsin-best-daily-' + today : 'erirsin-best-normal'; }
  function readBest(k) { try { return JSON.parse(load(k) || 'null'); } catch (e) { return null; } }

  function onDeath() {
    state = 'dead'; deadAt = performance.now();
    lastResult = E.result(g);
    var b = readBest(bestKey());
    lastRecord = !b || lastResult.distance > b.m;
    if (lastRecord) save(bestKey(), JSON.stringify({ m: lastResult.distance, s: lastResult.score }));
    shake = 14; flash = 1;
    for (var i = 0; i < 46; i++) spark(g.x, g.y, g.cause === 'melt' ? '#9fe8ff' : '#ff6a4a', 60 + Math.random() * 260, 0.5 + Math.random() * 0.8);
    A.sfx('death');
    setTimeout(function () { if (state === 'dead') { renderOver(); $('over').classList.remove('hidden'); } }, 380);
  }
  function showMenu() {
    state = 'menu';
    $('over').classList.add('hidden'); $('hud').classList.add('hidden'); $('menu').classList.remove('hidden');
    renderMenu();
  }

  // ---------- Arayüz metinleri ----------
  function renderMenu() {
    var T = L();
    $('mTitle').textContent = T.title; $('mTag').textContent = T.tag;
    $('mRules').innerHTML = T.rules.map(function (r) { return '<li>' + r + '</li>'; }).join('');
    $('bDaily').innerHTML = T.daily + '<small>#' + today + '</small>';
    $('bFree').innerHTML = T.free + '<small>∞ seed</small>';
    var bd = readBest('erirsin-best-daily-' + today), bn = readBest('erirsin-best-normal');
    $('mBest').textContent = T.best + ': 📅 ' + (bd ? bd.m + ' m' : T.none) + ' · ♾️ ' + (bn ? bn.m + ' m' : T.none);
    $('mCtl').textContent = T.ctl;
  }
  function renderOver() {
    if (!lastResult) return;
    var T = L();
    $('oTitle').textContent = lastResult.cause === 'melt' ? T.melted : T.crushed;
    $('oRecord').textContent = T.record; $('oRecord').classList.toggle('hidden', !lastRecord);
    $('oDist').textContent = E.fmtNum(lastResult.distance, lang);
    $('oScore').textContent = E.fmtNum(lastResult.score, lang);
    $('oGraze').textContent = lastResult.grazes; $('oGrazeL').textContent = '❄️ ' + T.grazes;
    $('oCard').textContent = E.shareCard(lastResult, lang);
    $('bCopy').textContent = T.copy; $('bRetry').textContent = T.retry; $('bMenu').textContent = T.menu;
    $('oHint').textContent = T.hint;
  }
  function applyLang() {
    document.documentElement.lang = lang;
    document.title = lang === 'tr' ? 'DURURSAN ERİRSİN! · MOVE OR MELT!' : 'MOVE OR MELT! · DURURSAN ERİRSİN!';
    var bs = $('bLang').querySelectorAll('b');
    for (var i = 0; i < bs.length; i++) bs[i].classList.toggle('on', bs[i].getAttribute('data-l') === lang);
    renderMenu(); renderOver();
    lastHud = {};
  }
  $('bLang').addEventListener('click', function (e) {
    e.stopPropagation(); lang = lang === 'tr' ? 'en' : 'tr'; save('erirsin-lang', lang); applyLang();
  });
  $('bSound').addEventListener('click', function (e) {
    e.stopPropagation(); A.unlock(); A.setMuted(!A.muted); $('bSound').textContent = A.muted ? '🔇' : '🔊';
  });
  $('bDaily').addEventListener('click', function () { start('daily'); });
  $('bFree').addEventListener('click', function () { start('normal'); });
  $('bRetry').addEventListener('click', function (e) { e.stopPropagation(); tryRestart(); });
  $('bMenu').addEventListener('click', function (e) { e.stopPropagation(); showMenu(); });
  $('bCopy').addEventListener('click', function (e) {
    e.stopPropagation();
    copyText($('oCard').textContent).then(function (ok) { toast(ok ? L().copied : L().copyFail); });
  });
  $('over').addEventListener('pointerdown', function (e) {
    if (e.target.closest('button') || e.target.closest('.card')) return;
    A.unlock(); tryRestart();
  });

  function copyText(t) {
    var fallback = function () {
      var ta = document.createElement('textarea'); ta.value = t; ta.setAttribute('readonly', '');
      ta.style.position = 'fixed'; ta.style.opacity = '0'; document.body.appendChild(ta); ta.select();
      var ok = false; try { ok = document.execCommand('copy'); } catch (e) { ok = false; }
      ta.remove(); return ok;
    };
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }
  var toastTimer = 0;
  function toast(msg) {
    var el = $('toast'); el.textContent = msg; el.classList.remove('hidden');
    clearTimeout(toastTimer); toastTimer = setTimeout(function () { el.classList.add('hidden'); }, 1600);
  }

  // ---------- HUD ----------
  var lastHud = {};
  function setText(id, v) { if (lastHud[id] !== v) { lastHud[id] = v; $(id).textContent = v; } }
  function hud() {
    if (!g) return;
    setText('hDist', E.fmtNum(g.distance, lang) + ' m');
    setText('hScore', '⭐ ' + E.fmtNum(g.score, lang) + (g.mult > 1 ? '  ×' + g.mult.toFixed(2).replace(/0$/, '') : ''));
    setText('hPhase', g.melting ? L().melt : L().phases[E.phaseOf(g.distance)] + ' · ×' + g.ts.toFixed(2));
    var w = Math.round(g.size * 100) + '%';
    if (lastHud.w !== w) { lastHud.w = w; $('hSize').style.width = w; }
    var cls = 'sizefill' + (g.size < 0.35 ? ' danger' : heat < 0.3 ? ' cold' : '');
    if (lastHud.cls !== cls) { lastHud.cls = cls; $('hSize').className = cls; }
  }

  // ---------- Efektler ----------
  function spark(x, y, col, sp, life, grav) {
    var a = Math.random() * Math.PI * 2;
    parts.push({ x: x, y: y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: life, max: life, col: col, g: grav || 0, s: 1 + Math.random() * 2 });
  }
  function floatText(x, y, txt, col, big) { floats.push({ x: x, y: y, t: txt, col: col, life: 1, big: !!big }); }
  function handleEvents(ev) {
    for (var i = 0; i < ev.length; i++) {
      var e = ev[i];
      if (e.t === 'graze') {
        for (var j = 0; j < 10; j++) spark(e.x, e.y, '#ffd28a', 120 + Math.random() * 160, 0.35);
        floatText(e.x, e.y - 24, '+25 ' + L().graze, '#9fe8ff'); A.sfx('graze');
      } else if (e.t === 'core') {
        for (var k = 0; k < 18; k++) spark(e.x, e.y, '#ffd75e', 90 + Math.random() * 150, 0.5);
        floatText(e.x, e.y - 20, '+28%  ×' + g.mult.toFixed(2).replace(/0$/, ''), '#ffd75e'); A.sfx('core'); flash = Math.max(flash, 0.25);
      } else if (e.t === 'laserWarn' || e.t === 'laserFire' || e.t === 'sniperFire' || e.t === 'fan') {
        A.sfx(e.t); if (e.t === 'laserFire') shake = Math.max(shake, 4);
      }
    }
  }
  function updateFx(dt) {
    for (var i = parts.length - 1; i >= 0; i--) {
      var p = parts[i];
      p.life -= dt; if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.vx *= 1 - 2 * dt; p.vy = p.vy * (1 - 2 * dt) + p.g * dt;
      p.x += p.vx * dt; p.y += p.vy * dt;
    }
    for (i = floats.length - 1; i >= 0; i--) {
      var f = floats[i]; f.life -= dt * (f.big ? 0.6 : 1.1); f.y -= dt * 30;
      if (f.life <= 0) floats.splice(i, 1);
    }
    if (state === 'play' && g) {
      var hr = E.hitRadius(g.size);
      if (g.melting && Math.random() < 0.7) {
        parts.push({ x: g.x + (Math.random() - 0.5) * hr * 1.6, y: g.y + hr * 0.6, vx: (Math.random() - 0.5) * 40,
          vy: 20 + Math.random() * 40, life: 0.6, max: 0.6, col: Math.random() < 0.5 ? '#bff3ff' : '#ffb04a', g: 260, s: 1 + Math.random() * 1.6 });
      }
      trail.push([g.x, g.y]); if (trail.length > 22) trail.shift();
      var ph = E.phaseOf(g.distance);
      if (ph !== lastPhase) { lastPhase = ph; floatText(C.W / 2, C.H * 0.42, L().phases[ph], '#ffffff', true); A.sfx('phase'); }
    }
    var target = state === 'play' && g ? Math.min(1, Math.max(0, (g.ts - C.TS_MIN) / (1.0 - C.TS_MIN))) : 0.25 + 0.15 * Math.sin(menuT);
    heat += (target - heat) * Math.min(1, dt * 8);
    shake = Math.max(0, shake - dt * 40); flash = Math.max(0, flash - dt * 2.5); pulseT = Math.max(0, pulseT - dt * 3);
  }

  // ---------- Render ----------
  function mix(a, b, t) { return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; }
  function rgba(c, a) { return 'rgba(' + (c[0] | 0) + ',' + (c[1] | 0) + ',' + (c[2] | 0) + ',' + a + ')'; }
  var ICE = [143, 233, 255], ICE2 = [70, 140, 255], EMB = [255, 176, 74], COR = [255, 94, 108];
  var BG_COLD = [5, 16, 30], BG_HOT = [24, 8, 14];

  function render(now) {
    var t = now / 1000;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    var bg = mix(BG_COLD, BG_HOT, heat);
    ctx.fillStyle = rgba(mix(bg, [0, 0, 0], 0.45), 1); ctx.fillRect(0, 0, vw, vh);

    var sx = shake ? (Math.random() - 0.5) * shake : 0, sy = shake ? (Math.random() - 0.5) * shake : 0;
    ctx.setTransform(dpr * scale, 0, 0, dpr * scale, dpr * (ox + sx), dpr * (oy + sy));
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, C.W, C.H); ctx.clip();

    // koridor zemini
    var acc1 = mix(ICE, EMB, heat), acc2 = mix(ICE2, COR, heat);
    var gr = ctx.createLinearGradient(0, 0, 0, C.H);
    gr.addColorStop(0, rgba(mix(bg, acc2, 0.12), 1)); gr.addColorStop(1, rgba(bg, 1));
    ctx.fillStyle = gr; ctx.fillRect(0, 0, C.W, C.H);
    var sc = g ? g.scroll : menuT * 40;
    ctx.lineWidth = 1;
    ctx.strokeStyle = rgba(acc1, 0.07);
    ctx.beginPath();
    for (var y = (sc % 40) - 40; y < C.H; y += 40) { ctx.moveTo(0, y); ctx.lineTo(C.W, y); }
    for (var x = 0; x <= C.W; x += 45) { ctx.moveTo(x, 0); ctx.lineTo(x, C.H); }
    ctx.stroke();
    // kenar neonları
    ctx.fillStyle = rgba(acc1, 0.5); ctx.fillRect(0, 0, 2, C.H); ctx.fillRect(C.W - 2, 0, 2, C.H);

    if (g) {
      drawPicks(t);
      for (var i = 0; i < g.haz.length; i++) drawHaz(g.haz[i], t, acc1);
      drawPlayer(t, acc1, acc2);
    }
    // parçacıklar
    ctx.globalCompositeOperation = 'lighter';
    for (i = 0; i < parts.length; i++) {
      var p = parts[i]; ctx.globalAlpha = Math.max(0, p.life / p.max);
      ctx.fillStyle = p.col; ctx.fillRect(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // yüzen yazılar
    ctx.textAlign = 'center';
    for (i = 0; i < floats.length; i++) {
      var f = floats[i]; ctx.globalAlpha = Math.min(1, f.life * 1.5);
      ctx.font = (f.big ? '900 34px ' : '800 13px ') + 'system-ui, sans-serif';
      ctx.fillStyle = f.col; ctx.fillText(f.t, f.x, f.y);
    }
    ctx.globalAlpha = 1;

    // donma kırağısı / tehlike nabzı
    var frost = 1 - heat;
    if (frost > 0.05) {
      var vg = ctx.createRadialGradient(C.W / 2, C.H / 2, C.H * 0.25, C.W / 2, C.H / 2, C.H * 0.75);
      vg.addColorStop(0, 'rgba(150,220,255,0)'); vg.addColorStop(1, 'rgba(150,220,255,' + (0.28 * frost) + ')');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, C.W, C.H);
    }
    if (g && state === 'play' && g.size < 0.35) {
      var dv = ctx.createRadialGradient(C.W / 2, C.H / 2, C.H * 0.2, C.W / 2, C.H / 2, C.H * 0.72);
      dv.addColorStop(0, 'rgba(255,30,60,0)'); dv.addColorStop(1, 'rgba(255,30,60,' + (0.18 + 0.35 * pulseT) + ')');
      ctx.fillStyle = dv; ctx.fillRect(0, 0, C.W, C.H);
    }
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + flash * 0.35 + ')'; ctx.fillRect(0, 0, C.W, C.H); }
    // zaman ölçeri (sol kenar)
    if (g) {
      var k = (g.ts - C.TS_MIN) / (C.TS_MAX - C.TS_MIN);
      ctx.fillStyle = 'rgba(255,255,255,.08)'; ctx.fillRect(4, C.H * 0.3, 4, C.H * 0.4);
      ctx.fillStyle = g.ts < C.MELT_TS ? '#8fe9ff' : rgba(acc1, 0.95);
      ctx.fillRect(4, C.H * 0.7 - C.H * 0.4 * k, 4, C.H * 0.4 * k);
      ctx.fillStyle = 'rgba(255,255,255,.5)';
      var my = C.H * 0.7 - C.H * 0.4 * ((C.MELT_TS - C.TS_MIN) / (C.TS_MAX - C.TS_MIN));
      ctx.fillRect(2, my, 8, 1);
    }
    ctx.restore();
  }

  function drawPicks(t) {
    for (var i = 0; i < g.pick.length; i++) {
      var p = g.pick[i], r = C.CORE_R * (1 + 0.12 * Math.sin(t * 6 + i));
      var gg = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, r * 2.6);
      gg.addColorStop(0, 'rgba(255,230,120,.75)'); gg.addColorStop(1, 'rgba(255,200,60,0)');
      ctx.fillStyle = gg; ctx.fillRect(p.x - r * 3, p.y - r * 3, r * 6, r * 6);
      ctx.beginPath();
      for (var k = 0; k < 6; k++) {
        var a = t * 1.5 + k * Math.PI / 3;
        ctx[k ? 'lineTo' : 'moveTo'](p.x + Math.cos(a) * r, p.y + Math.sin(a) * r);
      }
      ctx.closePath(); ctx.fillStyle = '#ffd75e'; ctx.fill();
      ctx.lineWidth = 1.5; ctx.strokeStyle = '#fff6c8'; ctx.stroke();
    }
  }

  function drawHaz(h, t, acc) {
    var frozen = heat < 0.35;
    switch (h.k) {
      case 'bullet': {
        if (frozen) { // havada asılı kristal
          ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(Math.PI / 4 + h.x * 0.01);
          ctx.fillStyle = 'rgba(160,230,255,.35)'; ctx.fillRect(-h.r * 1.5, -h.r * 1.5, h.r * 3, h.r * 3);
          ctx.fillStyle = '#e8fbff'; ctx.fillRect(-h.r * 0.8, -h.r * 0.8, h.r * 1.6, h.r * 1.6);
          ctx.strokeStyle = '#8fe9ff'; ctx.lineWidth = 1; ctx.strokeRect(-h.r * 1.5, -h.r * 1.5, h.r * 3, h.r * 3);
          ctx.restore();
        } else {
          var sp = Math.hypot(h.vx, h.vy + C.SCROLL) || 1, L2 = 10 * heat;
          ctx.strokeStyle = 'rgba(255,120,80,.45)'; ctx.lineWidth = h.r * 1.4; ctx.lineCap = 'round';
          ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x - h.vx / sp * L2, h.y - (h.vy + C.SCROLL) / sp * L2); ctx.stroke();
          ctx.fillStyle = '#ff6a4a'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r + 1.5, 0, 6.283); ctx.fill();
          ctx.fillStyle = '#fff1d6'; ctx.beginPath(); ctx.arc(h.x, h.y, h.r * 0.55, 0, 6.283); ctx.fill();
        }
        break;
      }
      case 'needle': {
        var s2 = Math.hypot(h.vx, h.vy) || 1;
        ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 3; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x - h.vx / s2 * h.len, h.y - h.vy / s2 * h.len); ctx.stroke();
        ctx.strokeStyle = 'rgba(255,60,90,.6)'; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x - h.vx / s2 * h.len * 2, h.y - h.vy / s2 * h.len * 2); ctx.stroke();
        break;
      }
      case 'saw': {
        ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.ang);
        var teeth = 12;
        ctx.beginPath();
        for (var i = 0; i < teeth * 2; i++) {
          var a = i / (teeth * 2) * Math.PI * 2, r = i % 2 ? h.r * 0.74 : h.r;
          ctx[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r, Math.sin(a) * r);
        }
        ctx.closePath();
        ctx.fillStyle = frozen ? '#9fdcff' : '#ff8a4a'; ctx.fill();
        ctx.lineWidth = 1.5; ctx.strokeStyle = frozen ? '#ffffff' : '#ffe0b0'; ctx.stroke();
        ctx.fillStyle = frozen ? '#163a5a' : '#3a0c10';
        ctx.beginPath(); ctx.arc(0, 0, h.r * 0.42, 0, 6.283); ctx.fill();
        ctx.fillStyle = frozen ? '#8fe9ff' : '#ffb04a'; ctx.fillRect(-2, -h.r * 0.42, 4, h.r * 0.84);
        ctx.restore();
        if (h.sweep) { ctx.strokeStyle = rgba(acc, 0.12); ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(h.cx - h.amp, h.y); ctx.lineTo(h.cx + h.amp, h.y); ctx.stroke(); }
        break;
      }
      case 'emitter': {
        ctx.fillStyle = '#ff5e6c'; ctx.beginPath(); ctx.arc(h.x, h.y, 8 + 2 * Math.sin(t * 10), 0, 6.283); ctx.fill();
        ctx.strokeStyle = '#ffd0d0'; ctx.lineWidth = 1.5; ctx.stroke();
        break;
      }
      case 'gate': {
        var l = h.x - h.gw / 2, rr = h.x + h.gw / 2, y0 = h.y - h.th / 2;
        ctx.fillStyle = frozen ? 'rgba(120,200,255,.85)' : 'rgba(255,110,90,.9)';
        ctx.fillRect(0, y0, l, h.th); ctx.fillRect(rr, y0, C.W - rr, h.th);
        ctx.fillStyle = '#ffffff'; ctx.fillRect(l - 3, y0 - 2, 3, h.th + 4); ctx.fillRect(rr, y0 - 2, 3, h.th + 4);
        // sığma göstergesi: bu boydan küçük olmalısın
        ctx.setLineDash([3, 3]); ctx.strokeStyle = 'rgba(255,255,255,.75)'; ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(h.x, h.y, C.BASE_R * h.fit, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
        ctx.font = '800 10px system-ui, sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#ffffff';
        ctx.fillText('<' + Math.round(h.fit * 100) + '%', h.x, y0 - 6);
        break;
      }
      case 'laser': {
        var lx = h.x - h.gw / 2, rx = h.x + h.gw / 2;
        ctx.fillStyle = '#ff3d6e'; ctx.fillRect(0, h.y - 5, 5, 10); ctx.fillRect(C.W - 5, h.y - 5, 5, 10);
        if (h.st === 'warn') {
          var bl = 0.35 + 0.5 * (Math.sin(h.t * 30) * 0.5 + 0.5) * (h.t / C.LASER_WARN);
          ctx.strokeStyle = 'rgba(255,61,110,' + bl + ')'; ctx.lineWidth = 1; ctx.setLineDash([6, 4]);
          ctx.beginPath(); ctx.moveTo(0, h.y); ctx.lineTo(lx, h.y); ctx.moveTo(rx, h.y); ctx.lineTo(C.W, h.y); ctx.stroke(); ctx.setLineDash([]);
        } else if (h.st === 'fire') {
          ctx.fillStyle = 'rgba(255,61,110,.35)'; ctx.fillRect(0, h.y - h.th, lx, h.th * 2); ctx.fillRect(rx, h.y - h.th, C.W - rx, h.th * 2);
          ctx.fillStyle = '#fff0f4'; ctx.fillRect(0, h.y - h.th / 4, lx, h.th / 2); ctx.fillRect(rx, h.y - h.th / 4, C.W - rx, h.th / 2);
        }
        ctx.fillStyle = 'rgba(255,255,255,.6)'; ctx.fillRect(lx - 1, h.y - 6, 2, 12); ctx.fillRect(rx - 1, h.y - 6, 2, 12);
        break;
      }
      case 'sniper': {
        var locked = h.t >= C.SNIPER_WARN;
        var al = Math.min(1, Math.max(0, h.t) / C.SNIPER_WARN);
        ctx.strokeStyle = locked ? 'rgba(255,40,80,.95)' : 'rgba(255,60,90,' + (0.15 + 0.5 * al) + ')';
        ctx.lineWidth = locked ? 2 : 1; if (!locked) ctx.setLineDash([4, 5]);
        ctx.beginPath(); ctx.moveTo(h.x, h.y); ctx.lineTo(h.x + Math.cos(h.aim) * 800, h.y + Math.sin(h.aim) * 800); ctx.stroke(); ctx.setLineDash([]);
        ctx.save(); ctx.translate(h.x, h.y); ctx.rotate(h.aim);
        ctx.fillStyle = '#ff3d6e'; ctx.beginPath(); ctx.moveTo(12, 0); ctx.lineTo(-7, -7); ctx.lineTo(-7, 7); ctx.closePath(); ctx.fill();
        ctx.restore();
        break;
      }
    }
  }

  function drawPlayer(t, acc1, acc2) {
    var hr = E.hitRadius(g.size), x = g.x, y = g.y;
    // neon iz
    if (trail.length > 1 && heat > 0.15) {
      ctx.lineCap = 'round'; ctx.lineJoin = 'round';
      for (var i = 1; i < trail.length; i++) {
        var a = i / trail.length;
        ctx.strokeStyle = rgba(acc1, a * 0.55 * heat); ctx.lineWidth = hr * 1.5 * a;
        ctx.beginPath(); ctx.moveTo(trail[i - 1][0], trail[i - 1][1]); ctx.lineTo(trail[i][0], trail[i][1]); ctx.stroke();
      }
    }
    // tam boy hayaleti
    if (g.size < 0.98) {
      ctx.setLineDash([2, 4]); ctx.strokeStyle = 'rgba(255,255,255,.22)'; ctx.lineWidth = 1;
      ctx.beginPath(); ctx.arc(x, y, C.BASE_R, 0, 6.283); ctx.stroke(); ctx.setLineDash([]);
    }
    if (state !== 'play') return;
    var glowR = hr * (2.8 + 0.4 * Math.sin(t * 8));
    var gg = ctx.createRadialGradient(x, y, 0, x, y, glowR);
    gg.addColorStop(0, rgba(acc1, 0.65)); gg.addColorStop(0.4, rgba(acc2, 0.25)); gg.addColorStop(1, rgba(acc2, 0));
    ctx.fillStyle = gg; ctx.fillRect(x - glowR, y - glowR, glowR * 2, glowR * 2);
    var cg = ctx.createRadialGradient(x - hr * 0.3, y - hr * 0.3, 0, x, y, hr);
    cg.addColorStop(0, '#ffffff'); cg.addColorStop(0.45, rgba(acc1, 1)); cg.addColorStop(1, rgba(acc2, 1));
    ctx.fillStyle = cg; ctx.beginPath();
    if (g.melting) { // eriyen damla şekli
      ctx.moveTo(x - hr, y);
      ctx.arc(x, y, hr, Math.PI, 0);
      ctx.quadraticCurveTo(x + hr, y + hr * 1.25, x, y + hr * 1.35);
      ctx.quadraticCurveTo(x - hr, y + hr * 1.25, x - hr, y);
    } else ctx.arc(x, y, hr, 0, 6.283);
    ctx.fill();
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.stroke();
  }

  // ---------- Döngü ----------
  var last = performance.now(), acc = 0;
  function frame(now) {
    var dt = Math.min(0.1, Math.max(0, (now - last) / 1000)); last = now;
    menuT += dt;
    if (state === 'play' && g) {
      acc += dt;
      var n = 0;
      while (acc >= C.DT && n++ < 8) {
        E.step(g, currentInput(), C.DT);
        handleEvents(g.events);
        acc -= C.DT;
        if (g.dead) { onDeath(); break; }
      }
    }
    updateFx(dt);
    render(now);
    A.update(dt);
    if (state === 'play') hud();
    requestAnimationFrame(frame);
  }

  // ---------- Başlat ----------
  resize();
  $('bSound').textContent = A.muted ? '🔇' : '🔊';
  applyLang();
  requestAnimationFrame(frame);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () { /* çevrimdışı yok */ }); });
  }
  // test kancası (yalnız inceleme için)
  window.__erirsin = { get g() { return g; }, get state() { return state; }, start: start };
})();
