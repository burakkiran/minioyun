/* YARIL! / SPLIT CORE! — tarayıcı katmanı: Canvas (DPR), girdi, HUD, WebAudio, TR/EN, localStorage, SW. */
(function () {
  'use strict';
  var E = window.YarilEngine, C = E.C, DT = E.DT, R = C.R, CX = C.CX, W = C.W;

  /* ---------------- i18n ---------------- */
  var T = {
    tr: {
      title: 'YARIL!', score: 'Skor', best: 'En iyi',
      tagline: 'Basılı tut → <b>İKİYE AYRIL</b><br>Bırak → <b>ORTADA ÇARPIŞ &amp; EZ!</b>',
      lgCrystal: 'Kristal: ortada ez → kombo', lgGold: 'Altın: geniş açılıp ez → ×3', lgRed: 'Kırmızı: asla değme!',
      modeDaily: 'Günlük #{d}', modeNormal: 'Normal', ctaStart: 'Başlamak için BASILI TUT',
      keys: 'Space · Tık · W/↑ · Dokun', overTitle: 'PARÇALANDIN!',
      stDist: 'Mesafe', stCrush: 'Ezme', stCombo: 'Maks Kombo', stScore: 'Skor', newBest: 'YENİ REKOR!',
      again: '↻ Tekrar (R)', copy: '📋 Skoru Kopyala', copied: '✓ Kopyalandı',
      restartHint: 'Space / R / dokun → anında tekrar',
      tCopied: 'Skor kartı panoya kopyalandı!', tCopyFail: 'Kopyalanamadı — metni elle seç',
      tMuteOn: 'Ses kapalı', tMuteOff: 'Ses açık', tLang: 'Dil: Türkçe',
      tModeDaily: 'Günlük Parkur seçildi', tModeNormal: 'Normal Mod seçildi',
      crush: 'EZME!', gold: 'SÜPER EZME!', milim: '+25 MİLİM!', escape: 'KAÇTI!', hudDaily: 'Günlük', hudNormal: 'Normal',
      docTitle: 'YARIL! — Tek Dokunuş'
    },
    en: {
      title: 'SPLIT CORE!', score: 'Score', best: 'Best',
      tagline: 'Hold → <b>SPLIT IN TWO</b><br>Release → <b>SLAM &amp; CRUSH!</b>',
      lgCrystal: 'Crystal: crush it in the middle → combo', lgGold: 'Gold: open wide, then crush → ×3', lgRed: 'Red: never touch!',
      modeDaily: 'Daily #{d}', modeNormal: 'Endless', ctaStart: 'HOLD to start',
      keys: 'Space · Click · W/↑ · Tap', overTitle: 'SHATTERED!',
      stDist: 'Distance', stCrush: 'Crushes', stCombo: 'Max Combo', stScore: 'Score', newBest: 'NEW BEST!',
      again: '↻ Again (R)', copy: '📋 Copy Score', copied: '✓ Copied',
      restartHint: 'Space / R / tap → instant retry',
      tCopied: 'Score card copied to clipboard!', tCopyFail: 'Copy failed — select the text manually',
      tMuteOn: 'Sound off', tMuteOff: 'Sound on', tLang: 'Language: English',
      tModeDaily: 'Daily Run selected', tModeNormal: 'Endless Mode selected',
      crush: 'CRUSH!', gold: 'SUPER CRUSH!', milim: '+25 CLOSE CALL!', escape: 'ESCAPED!', hudDaily: 'Daily', hudNormal: 'Endless',
      docTitle: 'SPLIT CORE! — One Touch'
    }
  };
  var store = {
    get: function (k, d) { try { var v = localStorage.getItem(k); return v === null ? d : v; } catch (e) { return d; } },
    set: function (k, v) { try { localStorage.setItem(k, String(v)); } catch (e) { /* gizli mod */ } }
  };
  var lang = store.get('yaril-lang', 'tr') === 'en' ? 'en' : 'tr';
  var mode = store.get('yaril-mode', 'daily') === 'normal' ? 'normal' : 'daily';
  var muted = store.get('yaril-mute', '0') === '1';
  var today = E.todayStr();
  function t(k) { return (T[lang][k] !== undefined ? T[lang][k] : T.tr[k]) || k; }

  /* ---------------- DOM ---------------- */
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), ctx = cv.getContext('2d');
  var app = $('app'), frame = $('frame');
  var hDist = $('hDist'), hScore = $('hScore'), hMult = $('hMult'), hMode = $('hMode');
  var ovStart = $('ovStart'), ovOver = $('ovOver'), toastEl = $('toast');
  var bLang = $('bLang'), bMute = $('bMute'), bAgain = $('bAgain'), bCopy = $('bCopy');

  /* ---------------- Durum ---------------- */
  var st = null, phase = 'menu', held = false, deathAt = 0, copied = false, lastShare = '', newBest = false;
  var paused = false, acc = 0, lastT = 0, time = 0;
  var parts = [], rings = [], floats = [], shake = 0, flash = 0, deathShards = null;
  var view = { cssW: 360, cssH: 640, dpr: 1, s: 1, ox: 0, vh: 640, py: 500 };

  function bestKey() { return mode === 'daily' ? 'yaril-daily-' + today : 'yaril-best'; }
  function getBest() { return parseInt(store.get(bestKey(), '0'), 10) || 0; }

  /* ---------------- Ses (procedural WebAudio) ---------------- */
  var A = { ctx: null, master: null, ten: null, tenG: null, tenF: null, noise: null };
  function audioInit() {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try {
      var c = new AC();
      A.ctx = c;
      A.master = c.createGain(); A.master.gain.value = muted ? 0 : 0.7; A.master.connect(c.destination);
      // gerilim tınısı: iki dedeli testere → alçak geçiren
      A.tenG = c.createGain(); A.tenG.gain.value = 0;
      A.tenF = c.createBiquadFilter(); A.tenF.type = 'lowpass'; A.tenF.frequency.value = 600; A.tenF.Q.value = 6;
      A.ten = [c.createOscillator(), c.createOscillator()];
      A.ten[0].type = 'sawtooth'; A.ten[1].type = 'square';
      A.ten.forEach(function (o, i) { o.frequency.value = 90 + i * 1.5; o.connect(A.tenF); o.start(); });
      A.tenF.connect(A.tenG); A.tenG.connect(A.master);
      var len = c.sampleRate * 0.6, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
      for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
      A.noise = buf;
    } catch (e) { A.ctx = null; }
  }
  function setMute(m) {
    muted = m; store.set('yaril-mute', m ? '1' : '0');
    bMute.textContent = m ? '🔇' : '🔊';
    if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.7, A.ctx.currentTime, 0.02);
  }
  function env(g, t0, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(peak, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + a + dec);
  }
  function tone(type, f0, f1, dur, peak, delay) {
    if (!A.ctx) return;
    var c = A.ctx, t0 = c.currentTime + (delay || 0), o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t0);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(g, t0, 0.005, peak, dur);
    o.connect(g); g.connect(A.master); o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(dur, peak, ftype, f0, f1, q) {
    if (!A.ctx || !A.noise) return;
    var c = A.ctx, t0 = c.currentTime, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A.noise; f.type = ftype; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t0);
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t0 + dur);
    env(g, t0, 0.003, peak, dur);
    s.connect(f); f.connect(g); g.connect(A.master); s.start(t0); s.stop(t0 + dur + 0.05);
  }
  var PENTA = [0, 2, 4, 7, 9];
  function pent(i) { return 523.25 * Math.pow(2, (PENTA[i % 5] + 12 * Math.floor(i / 5)) / 12); }
  var sfx = {
    tension: function (sep, on) {
      if (!A.ctx) return;
      var now = A.ctx.currentTime, k = sep / C.SEP_MAX;
      A.tenG.gain.setTargetAtTime(on && sep > 1 ? 0.025 + 0.05 * k : 0, now, on ? 0.03 : 0.015);
      A.ten[0].frequency.setTargetAtTime(80 + k * 220, now, 0.03);
      A.ten[1].frequency.setTargetAtTime(81.5 + k * 222, now, 0.03);
      A.tenF.frequency.setTargetAtTime(300 + k * 1800, now, 0.03);
    },
    clap: function (str, crush) {
      var s = Math.max(0.25, str);
      noise(0.07 + 0.05 * s, 0.35 * s, 'bandpass', 2200, 900, 0.8);
      tone('sine', 170, 45, 0.16, 0.6 * s);
      if (crush) tone('triangle', 90, 40, 0.22, 0.4);
    },
    crush: function (combo, gold) {
      var i0 = Math.min(combo - 1, 9) * 2;
      [0, 2, 4].forEach(function (d, j) { tone('triangle', pent(i0 + d), 0, 0.5, 0.16, j * 0.025); tone('sine', pent(i0 + d) * 2, 0, 0.35, 0.05, j * 0.025); });
      if (gold) { tone('sine', pent(i0 + 7), 0, 0.7, 0.12, 0.08); tone('triangle', pent(i0 + 9), 0, 0.7, 0.08, 0.12); }
      noise(0.18, 0.16, 'highpass', 5000, 9000, 0.7);
    },
    milim: function () { tone('sine', 1800, 2600, 0.09, 0.14); tone('sine', 2600, 3400, 0.07, 0.08, 0.06); },
    escape: function () { tone('triangle', 520, 260, 0.18, 0.08); },
    death: function () {
      noise(0.7, 0.55, 'lowpass', 2400, 120, 0.9);
      tone('sine', 120, 28, 0.9, 0.7);
      tone('sawtooth', 220, 40, 0.45, 0.12);
    },
    ui: function () { tone('sine', 880, 1320, 0.05, 0.08); }
  };

  /* ---------------- Metinler ---------------- */
  function renderTexts() {
    document.documentElement.lang = lang;
    document.title = t('docTitle');
    var nodes = document.querySelectorAll('[data-i18n]');
    for (var i = 0; i < nodes.length; i++) nodes[i].textContent = t(nodes[i].getAttribute('data-i18n'));
    var html = document.querySelectorAll('[data-i18n-html]');
    for (i = 0; i < html.length; i++) html[i].innerHTML = t(html[i].getAttribute('data-i18n-html'));
    var ls = bLang.querySelectorAll('[data-l]');
    for (i = 0; i < ls.length; i++) ls[i].classList.toggle('on', ls[i].getAttribute('data-l') === lang);
    var md = document.querySelectorAll('.mode');
    for (i = 0; i < md.length; i++) {
      var m = md[i].getAttribute('data-mode');
      if (m === 'daily') md[i].textContent = t('modeDaily').replace('{d}', today);
      md[i].classList.toggle('on', m === mode);
    }
    var bv = document.querySelectorAll('.bestVal');
    for (i = 0; i < bv.length; i++) bv[i].textContent = getBest();
    hMode.textContent = (st ? st.mode : mode) === 'daily' ? t('hudDaily') + ' ' + today.slice(5) : t('hudNormal');
    if (st && st.dead) $('oCause').textContent = E.causeText(st.cause, Math.floor(st.dist), lang);
    bCopy.textContent = copied ? t('copied') : t('copy');
    bCopy.classList.toggle('done', copied);
    if (toastState.key && toastEl.classList.contains('show')) toastEl.textContent = t(toastState.key);
  }
  var toastState = { key: null, timer: 0 };
  function toast(key) {
    toastState.key = key; toastEl.textContent = t(key); toastEl.classList.add('show');
    clearTimeout(toastState.timer);
    toastState.timer = setTimeout(function () { toastEl.classList.remove('show'); toastState.key = null; }, 1800);
  }

  /* ---------------- Boyutlandırma (DPR keskinliği) ---------------- */
  function resize() {
    var w = app.clientWidth || window.innerWidth, h = app.clientHeight || window.innerHeight;
    var dpr = Math.min(window.devicePixelRatio || 1, 3);
    view.cssW = w; view.cssH = h; view.dpr = dpr;
    view.s = Math.min(w / W, h / 600);
    view.ox = (w - W * view.s) / 2;
    view.vh = h / view.s;
    view.py = view.vh - Math.max(120, view.vh * 0.2);
    cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    frame.style.setProperty('--cw', (W * view.s) + 'px');
    document.documentElement.style.setProperty('--u', view.s + 'px');
  }

  /* ---------------- Oyun akışı ---------------- */
  function newRun() {
    var seed = mode === 'daily' ? E.dailySeed(today) : (Math.random() * 4294967296) >>> 0;
    st = E.createGame({ seed: seed, mode: mode, date: mode === 'daily' ? today : null });
    phase = 'play'; acc = 0; copied = false; newBest = false;
    parts.length = 0; rings.length = 0; floats.length = 0; deathShards = null; shake = 0; flash = 0;
    ovStart.classList.add('hidden'); ovOver.classList.add('hidden');
    renderTexts(); updateHud(true);
  }
  function onDeath() {
    phase = 'dead'; deathAt = performance.now();
    var b = getBest();
    if (st.score > b) { store.set(bestKey(), st.score); newBest = true; }
    lastShare = E.shareCard({ dist: st.dist, crushes: st.crushes, maxMult: st.maxMult, cause: st.cause, date: st.date }, lang);
    $('oDist').textContent = Math.floor(st.dist) + 'm';
    $('oCrush').textContent = st.crushes;
    $('oCombo').textContent = '×' + st.maxMult;
    $('oScore').textContent = st.score;
    $('oNew').classList.toggle('hidden', !newBest);
    ovOver.classList.remove('hidden');
    renderTexts();
    sfx.tension(0, false);
  }
  function press() {
    audioInit();
    if (phase === 'menu') { newRun(); held = true; return; }
    if (phase === 'dead') { if (performance.now() - deathAt >= 180) { newRun(); held = true; } return; }
    held = true;
  }
  function release() { held = false; }
  function restartKey() { if (phase === 'dead' && performance.now() - deathAt >= 180) { audioInit(); newRun(); } else if (phase === 'menu') { audioInit(); newRun(); } }

  /* ---------------- Girdi ---------------- */
  var HOLD_KEYS = { Space: 1, ArrowUp: 1, KeyW: 1 };
  window.addEventListener('keydown', function (e) {
    if (HOLD_KEYS[e.code]) {
      e.preventDefault();
      if (e.repeat) return;
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') document.activeElement.blur();
      press();
    } else if (e.code === 'KeyR' && !e.repeat) { restartKey(); }
  });
  window.addEventListener('keyup', function (e) { if (HOLD_KEYS[e.code]) { e.preventDefault(); release(); } });
  app.addEventListener('pointerdown', function (e) {
    if (e.target.closest && e.target.closest('button')) return;
    if (e.button !== undefined && e.button > 0) return;
    e.preventDefault();
    try { app.setPointerCapture(e.pointerId); } catch (er) { /* yok */ }
    press();
  });
  function up() { release(); }
  app.addEventListener('pointerup', up);
  app.addEventListener('pointercancel', up);
  app.addEventListener('lostpointercapture', up);
  app.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  window.addEventListener('blur', up);
  document.addEventListener('visibilitychange', function () { if (document.hidden) up(); });

  bLang.addEventListener('click', function () {
    lang = lang === 'tr' ? 'en' : 'tr'; store.set('yaril-lang', lang);
    if (st && st.dead) lastShare = E.shareCard({ dist: st.dist, crushes: st.crushes, maxMult: st.maxMult, cause: st.cause, date: st.date }, lang);
    renderTexts(); toast('tLang'); audioInit(); sfx.ui();
  });
  bMute.addEventListener('click', function () { audioInit(); setMute(!muted); toast(muted ? 'tMuteOn' : 'tMuteOff'); });
  bAgain.addEventListener('click', function () { audioInit(); newRun(); });
  bCopy.addEventListener('click', function () {
    audioInit();
    var text = lastShare;
    var done = function () { copied = true; renderTexts(); toast('tCopied'); sfx.ui(); };
    var fallback = function () {
      try {
        var ta = document.createElement('textarea');
        ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
        document.body.appendChild(ta); ta.select();
        var okc = document.execCommand('copy'); document.body.removeChild(ta);
        if (okc) done(); else toast('tCopyFail');
      } catch (e) { toast('tCopyFail'); }
    };
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback);
    else fallback();
  });
  document.querySelectorAll('.mode').forEach(function (b) {
    b.addEventListener('click', function () {
      mode = b.getAttribute('data-mode'); store.set('yaril-mode', mode);
      renderTexts(); toast(mode === 'daily' ? 'tModeDaily' : 'tModeNormal'); audioInit(); sfx.ui();
    });
  });

  /* ---------------- Olaylar → efekt ---------------- */
  function spark(x, y, n, color, spd, life, size) {
    for (var i = 0; i < n; i++) {
      var a = Math.random() * Math.PI * 2, v = spd * (0.3 + Math.random());
      parts.push({ x: x, y: y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: life * (0.6 + Math.random() * 0.6), max: life, c: color, s: size * (0.6 + Math.random() * 0.8) });
    }
  }
  function floatText(text, x, y, color, size) { floats.push({ text: text, x: x, y: y, life: 0.9, c: color, s: size }); }
  function handleEvents(evs) {
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i], py = view.py;
      if (e.t === 'clap') {
        sfx.clap(e.str, e.crush);
        rings.push({ x: CX, y: py, r: 8, life: 0.35, max: 0.35, c: e.crush ? '#ffc93c' : '#35f0ff', w: e.strong ? 4 : 2 });
        shake = Math.max(shake, e.strong ? 5 : 2);
        spark(CX, py, e.strong ? 10 : 4, '#bff8ff', 160, 0.25, 2);
      } else if (e.t === 'crush') {
        sfx.crush(e.combo, e.gold);
        var col = e.gold ? '#ffc93c' : '#35f0ff';
        spark(CX, py - e.rel, e.gold ? 70 : 44, col, e.gold ? 420 : 320, 0.6, 3);
        spark(CX, py - e.rel, 18, '#ffffff', 220, 0.35, 2);
        rings.push({ x: CX, y: py - e.rel, r: 10, life: 0.5, max: 0.5, c: col, w: 5 });
        shake = Math.max(shake, e.gold ? 11 : 8); flash = e.gold ? 0.35 : 0.2;
        floatText((e.gold ? t('gold') : t('crush')) + ' ×' + e.mult, CX, py - 70, col, e.gold ? 26 : 22);
        floatText('+' + e.pts, CX, py - 44, '#ffffff', 15);
        hMult.classList.add('pop'); setTimeout(function () { hMult.classList.remove('pop'); }, 120);
      } else if (e.t === 'milim') {
        sfx.milim();
        var sx = CX + e.side * (st.body.sep + R);
        spark(sx, py, 14, '#ffe27a', 240, 0.35, 2);
        floatText(t('milim'), CX + e.side * 70, py - 30, '#ffe27a', 15);
      } else if (e.t === 'escape') {
        sfx.escape(); floatText(t('escape'), CX, py - 60, '#7f93a6', 14);
      } else if (e.t === 'death') {
        sfx.death();
        shake = 16; flash = 0.5;
        var sep = st.body.sep;
        deathShards = [];
        for (var k = 0; k < 18; k++) {
          var side = k % 2 ? 1 : -1, a = Math.random() * Math.PI * 2, v = 120 + Math.random() * 260;
          deathShards.push({ x: CX + side * (sep + R * 0.5), y: py, vx: Math.cos(a) * v + side * 60, vy: Math.sin(a) * v - 80, r: Math.random() * 6, va: (Math.random() - 0.5) * 12, s: 4 + Math.random() * 7 });
        }
        spark(CX, py, 70, '#ff3d5a', 380, 0.8, 3);
        spark(CX, py, 40, '#35f0ff', 300, 0.7, 2.5);
        rings.push({ x: CX, y: py, r: 10, life: 0.6, max: 0.6, c: '#ff3d5a', w: 6 });
      }
    }
  }

  /* ---------------- HUD ---------------- */
  var hudCache = {};
  function setText(el, key, val) { if (hudCache[key] !== val) { hudCache[key] = val; el.textContent = val; } }
  function updateHud(force) {
    if (force) hudCache = {};
    var d = st ? Math.floor(st.dist) : 0;
    if (hudCache.d !== d) { hudCache.d = d; hDist.innerHTML = d + '<small>m</small>'; }
    setText(hScore, 's', String(st ? st.score : 0));
    var m = st ? st.mult : 1;
    setText(hMult, 'm', '×' + m);
    hMult.classList.toggle('x1', m === 1);
  }

  /* ---------------- Çizim ---------------- */
  function rr(x, y, w, h) { ctx.fillRect(x, y, w, h); }
  function drawBackground() {
    var vh = view.vh, ps = st ? st.ps : time * 120;
    var g = ctx.createLinearGradient(0, 0, 0, vh);
    g.addColorStop(0, '#080a11'); g.addColorStop(1, '#0d111a');
    ctx.fillStyle = g; rr(0, 0, W, vh);
    // hız çizgileri (dünya ızgarası)
    ctx.strokeStyle = 'rgba(53,240,255,0.05)'; ctx.lineWidth = 1;
    var step = 64, off = ps % step;
    ctx.beginPath();
    for (var y = view.py + off - Math.ceil((view.py + 100) / step) * step; y < vh + step; y += step) { ctx.moveTo(0, y); ctx.lineTo(W, y); }
    for (var x = 45; x < W; x += 90) { ctx.moveTo(x, 0); ctx.lineTo(x, vh); }
    ctx.stroke();
    // merkez rehber çizgisi
    ctx.strokeStyle = 'rgba(53,240,255,0.07)'; ctx.setLineDash([6, 10]); ctx.lineDashOffset = -ps % 16;
    ctx.beginPath(); ctx.moveTo(CX, 0); ctx.lineTo(CX, vh); ctx.stroke(); ctx.setLineDash([]);
    // koridor kenarları
    ctx.fillStyle = 'rgba(53,240,255,0.35)'; rr(0, 0, 1.5, vh); rr(W - 1.5, 0, 1.5, vh);
  }
  function spikesV(x, y0, y1, dir, size) { // dikey kenar boyunca dikenler, dir: +1 sağa bakar
    ctx.beginPath();
    for (var y = y0; y < y1 - 1; y += size) {
      var ye = Math.min(y + size, y1);
      ctx.moveTo(x, y); ctx.lineTo(x + dir * size * 0.75, (y + ye) / 2); ctx.lineTo(x, ye);
    }
    ctx.fill();
  }
  function redBlock(x0, x1, y0, y1, spikeL, spikeR) {
    var g = ctx.createLinearGradient(x0, 0, x1, 0);
    g.addColorStop(0, '#3a0a14'); g.addColorStop(1, '#5c1020');
    ctx.fillStyle = g; rr(x0, y0, x1 - x0, y1 - y0);
    ctx.fillStyle = '#ff3d5a';
    ctx.shadowColor = '#ff3d5a'; ctx.shadowBlur = 10;
    if (spikeR) spikesV(x1, y0, y1, 1, 10);
    if (spikeL) spikesV(x0, y0, y1, -1, 10);
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#ff6b80'; ctx.lineWidth = 1.5; ctx.strokeRect(x0 + 0.75, y0 + 0.75, x1 - x0 - 1.5, y1 - y0 - 1.5);
  }
  function drawObj(o) {
    var rel = o.s - st.ps, y = view.py - rel;
    if (y < -o.h - 60 || y > view.vh + o.h + 60) return;
    var top = y - o.h, bot = y + o.h;
    switch (o.k) {
      case 'saw': {
        var a = st.ps * 0.035, n = 12;
        ctx.save(); ctx.translate(CX, y); ctx.rotate(a);
        ctx.shadowColor = '#ff3d5a'; ctx.shadowBlur = 16; ctx.fillStyle = '#ff3d5a';
        ctx.beginPath();
        for (var i = 0; i < n * 2; i++) { var rr2 = i % 2 ? o.r - 8 : o.r, aa = i / (n * 2) * Math.PI * 2; ctx.lineTo(Math.cos(aa) * rr2, Math.sin(aa) * rr2); }
        ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
        ctx.fillStyle = '#2a0710'; ctx.beginPath(); ctx.arc(0, 0, o.r - 14, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff8a9b'; ctx.beginPath(); ctx.arc(0, 0, 4, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
        break;
      }
      case 'clamp':
        redBlock(0, CX - o.g, top, bot, false, true);
        redBlock(CX + o.g, W, top, bot, true, false);
        break;
      case 'twin':
        redBlock(CX - o.c, CX + o.c, top, bot, true, true);
        redBlock(0, CX - o.o, top, bot, false, true);
        redBlock(CX + o.o, W, top, bot, true, false);
        break;
      case 'rect':
        redBlock(o.x0, o.x1, top, bot, true, true);
        break;
      case 'laser': {
        var armed = rel < 260;
        for (var j = 0; j < o.d.length; j++) for (var sd = -1; sd <= 1; sd += 2) {
          var lx = CX + sd * o.d[j];
          ctx.fillStyle = '#ff3d5a'; rr(lx - 5, top - 4, 10, 4); rr(lx - 5, bot, 10, 4);
          if (armed) {
            var fl = 0.75 + 0.25 * Math.sin(time * 60 + j);
            ctx.shadowColor = '#ff3d5a'; ctx.shadowBlur = 14;
            ctx.fillStyle = 'rgba(255,61,90,' + fl + ')'; rr(lx - C.LASER_HW, top, C.LASER_HW * 2, bot - top);
            ctx.fillStyle = '#ffe3e8'; rr(lx - 0.75, top, 1.5, bot - top);
            ctx.shadowBlur = 0;
          } else {
            ctx.strokeStyle = 'rgba(255,61,90,0.55)'; ctx.lineWidth = 1; ctx.setLineDash([4, 6]);
            ctx.beginPath(); ctx.moveTo(lx, top); ctx.lineTo(lx, bot); ctx.stroke(); ctx.setLineDash([]);
          }
        }
        break;
      }
      case 'corr': {
        var y0 = Math.max(top, -20), y1 = Math.min(bot, view.vh + 20);
        if (y1 <= y0) break;
        var pts = [];
        for (var yy = y1; yy >= y0 - 0.1; yy -= 6) pts.push([yy, o.gB + o.gA * Math.cos(2 * Math.PI * (bot - yy) / o.lam)]);
        for (var side = -1; side <= 1; side += 2) {
          ctx.beginPath();
          ctx.moveTo(side < 0 ? 0 : W, y1);
          for (var p = 0; p < pts.length; p++) ctx.lineTo(CX + side * pts[p][1], pts[p][0]);
          ctx.lineTo(side < 0 ? 0 : W, pts[pts.length - 1][0]);
          ctx.closePath();
          ctx.fillStyle = 'rgba(70,12,24,0.92)'; ctx.fill();
          ctx.beginPath();
          for (p = 0; p < pts.length; p++) ctx[p ? 'lineTo' : 'moveTo'](CX + side * pts[p][1], pts[p][0]);
          ctx.strokeStyle = '#ff3d5a'; ctx.lineWidth = 2.5; ctx.shadowColor = '#ff3d5a'; ctx.shadowBlur = 10; ctx.stroke(); ctx.shadowBlur = 0;
        }
        break;
      }
      case 'cry': {
        var gold = o.gold, col = gold ? '#ffc93c' : '#35f0ff', rr3 = o.r + 3;
        var ready = readyObj === o;
        ctx.save(); ctx.translate(CX, y);
        ctx.rotate(Math.sin(time * 3 + o.id) * 0.25);
        ctx.shadowColor = col; ctx.shadowBlur = ready ? 26 : 14;
        ctx.fillStyle = col;
        ctx.beginPath(); ctx.moveTo(0, -rr3 * 1.25); ctx.lineTo(rr3, 0); ctx.lineTo(0, rr3 * 1.25); ctx.lineTo(-rr3, 0); ctx.closePath(); ctx.fill();
        ctx.shadowBlur = 0;
        ctx.fillStyle = 'rgba(255,255,255,0.75)';
        ctx.beginPath(); ctx.moveTo(0, -rr3 * 1.25); ctx.lineTo(rr3 * 0.45, -rr3 * 0.1); ctx.lineTo(-rr3 * 0.2, 0); ctx.closePath(); ctx.fill();
        if (gold) { ctx.strokeStyle = '#fff4c2'; ctx.lineWidth = 1.5; ctx.stroke(); }
        if (ready) { ctx.strokeStyle = '#ffc93c'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, rr3 + 8 + Math.sin(time * 30) * 2, 0, Math.PI * 2); ctx.stroke(); }
        ctx.restore();
        break;
      }
    }
  }
  var readyObj = null;
  function halfPath(fx, dir, py) {
    ctx.beginPath();
    if (dir < 0) ctx.arc(fx, py, R, Math.PI / 2, Math.PI * 1.5, false);
    else ctx.arc(fx, py, R, -Math.PI / 2, Math.PI / 2, false);
    ctx.closePath();
  }
  function drawPlayer() {
    var py = view.py, b = st ? st.body : { sep: 0, vSep: 0 };
    var sep = b.sep, k = sep / C.SEP_MAX;
    if ((st && st.dead && deathShards) || phase === 'menu') return;
    // ezme hedef parantezi
    if (sep > 14) {
      var gold = !!readyObj, bx = Math.min(sep - 2, 30), bh = 26;
      ctx.strokeStyle = gold ? '#ffc93c' : 'rgba(53,240,255,0.35)';
      ctx.lineWidth = gold ? 3 : 1.5;
      if (gold) { ctx.shadowColor = '#ffc93c'; ctx.shadowBlur = 16; }
      ctx.beginPath();
      ctx.moveTo(CX - bx + 7, py - bh); ctx.lineTo(CX - bx, py - bh); ctx.lineTo(CX - bx, py + bh); ctx.lineTo(CX - bx + 7, py + bh);
      ctx.moveTo(CX + bx - 7, py - bh); ctx.lineTo(CX + bx, py - bh); ctx.lineTo(CX + bx, py + bh); ctx.lineTo(CX + bx - 7, py + bh);
      ctx.stroke(); ctx.shadowBlur = 0;
      // ezme eşiği işaretleri
      ctx.fillStyle = sep >= C.GOLD_SEP ? 'rgba(255,201,60,0.8)' : sep >= C.CRUSH_MIN_SEP ? 'rgba(53,240,255,0.7)' : 'rgba(120,140,160,0.4)';
      rr(CX - 3, py + R + 8, 6, 3);
    }
    // enerji yayı
    if (sep > 2) {
      var amp = 3 + k * 6, segs = Math.max(6, Math.floor(sep / 5));
      ctx.strokeStyle = 'rgba(53,240,255,' + (0.35 + 0.6 * k) + ')';
      ctx.lineWidth = 1.5 + k * 1.5; ctx.shadowColor = '#35f0ff'; ctx.shadowBlur = 8 + 14 * k;
      ctx.beginPath(); ctx.moveTo(CX - sep, py);
      for (var i = 1; i < segs * 2; i++) {
        var x = CX - sep + (2 * sep) * i / (segs * 2);
        ctx.lineTo(x, py + Math.sin(i * 1.7 + time * 40) * amp * Math.sin(Math.PI * i / (segs * 2)));
      }
      ctx.lineTo(CX + sep, py); ctx.stroke(); ctx.shadowBlur = 0;
    }
    // iki yarım küre
    for (var s = -1; s <= 1; s += 2) {
      var fx = CX + s * sep;
      var g = ctx.createRadialGradient(fx + s * R * 0.35, py - R * 0.3, 2, fx, py, R * 1.1);
      g.addColorStop(0, '#eaffff'); g.addColorStop(0.35, '#5ff4ff'); g.addColorStop(1, '#0a6f8a');
      ctx.fillStyle = g; ctx.shadowColor = '#35f0ff'; ctx.shadowBlur = 18 + 10 * k;
      halfPath(fx, s, py); ctx.fill(); ctx.shadowBlur = 0;
      ctx.fillStyle = 'rgba(255,255,255,' + (0.5 + 0.5 * k) + ')';
      rr(fx - (s < 0 ? 1.5 : 0), py - R, 1.5, R * 2);
    }
    // birleşik çekirdekte koyu mavi saat çizgisi (marka köprüsü)
    if (sep < 1) {
      ctx.strokeStyle = 'rgba(10,40,90,0.85)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(CX, view.py, R * 0.55, 0, Math.PI * 2); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(CX, view.py); ctx.lineTo(CX, view.py - R * 0.4); ctx.moveTo(CX, view.py); ctx.lineTo(CX + R * 0.3, view.py); ctx.stroke();
    }
  }
  function drawFx(dt) {
    var i, p;
    for (i = rings.length - 1; i >= 0; i--) {
      p = rings[i]; p.life -= dt; p.r += 420 * dt;
      if (p.life <= 0) { rings.splice(i, 1); continue; }
      ctx.globalAlpha = p.life / p.max; ctx.strokeStyle = p.c; ctx.lineWidth = p.w;
      ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2); ctx.stroke();
    }
    for (i = parts.length - 1; i >= 0; i--) {
      p = parts[i]; p.life -= dt;
      if (p.life <= 0) { parts.splice(i, 1); continue; }
      p.x += p.vx * dt; p.y += p.vy * dt; p.vx *= 0.94; p.vy = p.vy * 0.94 + 260 * dt;
      ctx.globalAlpha = Math.min(1, p.life / p.max * 1.5); ctx.fillStyle = p.c;
      rr(p.x - p.s / 2, p.y - p.s / 2, p.s, p.s);
    }
    if (deathShards) {
      ctx.globalAlpha = 1;
      for (i = 0; i < deathShards.length; i++) {
        p = deathShards[i]; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 600 * dt; p.r += p.va * dt;
        ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillStyle = i % 3 ? '#35f0ff' : '#eaffff';
        ctx.beginPath(); ctx.moveTo(-p.s, -p.s * 0.4); ctx.lineTo(p.s, 0); ctx.lineTo(-p.s * 0.3, p.s * 0.6); ctx.closePath(); ctx.fill(); ctx.restore();
      }
    }
    ctx.globalAlpha = 1;
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (i = floats.length - 1; i >= 0; i--) {
      p = floats[i]; p.life -= dt; p.y -= 50 * dt;
      if (p.life <= 0) { floats.splice(i, 1); continue; }
      ctx.globalAlpha = Math.min(1, p.life * 2.5);
      ctx.font = '900 ' + p.s + 'px system-ui, "Segoe UI", sans-serif';
      ctx.fillStyle = p.c; ctx.shadowColor = p.c; ctx.shadowBlur = 10;
      ctx.fillText(p.text, p.x, p.y); ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;
  }
  function render(dt) {
    var d = view.dpr, s = view.s;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = '#05060a'; ctx.fillRect(0, 0, cv.width, cv.height);
    var sx = 0, sy = 0;
    if (shake > 0.1) { sx = (Math.random() - 0.5) * shake; sy = (Math.random() - 0.5) * shake; shake *= Math.pow(0.0008, dt); } else shake = 0;
    ctx.setTransform(d * s, 0, 0, d * s, d * (view.ox + sx * s), d * sy * s);
    ctx.save(); ctx.beginPath(); ctx.rect(0, -40, W, view.vh + 80); ctx.clip();
    drawBackground();
    readyObj = st && !st.dead ? E.crushReady(st) : null;
    if (st) for (var i = 0; i < st.objs.length; i++) { var o = st.objs[i]; if (!o.done || (o.k !== 'cry' && o.s - st.ps > -o.h - 200)) drawObj(o); }
    drawPlayer();
    drawFx(dt);
    if (flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + Math.min(0.5, flash) + ')'; rr(0, -40, W, view.vh + 80); flash -= dt * 2.5; }
    ctx.restore();
  }

  /* ---------------- Döngü ---------------- */
  function frameLoop(now) {
    var dt = Math.min(0.1, (now - (lastT || now)) / 1000);
    lastT = now; time += dt;
    if (phase === 'play' && st && !paused) {
      acc += dt;
      var n = 0;
      while (acc >= DT && n < 6) {
        acc -= DT; n++;
        if (st.hitStop > 0) { st.hitStop -= DT; continue; }
        E.step(st, held);
        handleEvents(st.events);
        if (st.dead) { onDeath(); break; }
      }
      if (acc > DT * 6) acc = 0;
      sfx.tension(st.body.sep, held && !st.dead);
      updateHud();
    }
    render(dt);
    requestAnimationFrame(frameLoop);
  }

  /* ---------------- Test kancası (chrome-check.mjs) ---------------- */
  window.__yaril = {
    get state() { return st; }, get phase() { return phase; }, get held() { return held; },
    get lang() { return lang; }, get lastShare() { return lastShare; }, view: view,
    debug: {
      pause: function (p) { paused = !!p; },
      step: function (n) {
        for (var i = 0; i < (n || 1) && st && !st.dead; i++) {
          E.step(st, held); handleEvents(st.events);
          if (st.dead) { onDeath(); break; }
        }
        updateHud(); return st && { sep: st.body.sep, dist: st.dist, dead: st.dead, crushes: st.crushes };
      },
      clear: function () { st.objs = st.objs.filter(function (o) { return o.s - st.ps < -50; }); st.noGen = true; },
      place: function (k, props, rel) { var o = E.mk(st, k, props || {}); o.s = st.ps + rel; st.objs.push(o); return o.id; },
      snapRel: function () { return E.speedAt(st.dist) * E.snapTime(st.body.sep); }
    }
  };

  /* ---------------- Başlat ---------------- */
  window.addEventListener('resize', resize);
  if (window.visualViewport) window.visualViewport.addEventListener('resize', resize);
  resize(); setMute(muted); renderTexts();
  requestAnimationFrame(frameLoop);

  if ('serviceWorker' in navigator && /^https?:$/.test(location.protocol)) {
    window.addEventListener('load', function () { navigator.serviceWorker.register('./sw.js').catch(function () { /* sessiz */ }); });
  }
})();
