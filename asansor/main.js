/* Oyun döngüsü, girdi, HUD, dil, kayıt ve paylaşım. */
(function () {
  'use strict';
  var E = window.AsansorEngine, AU = window.AsansorAudio, C = E.CONFIG;
  var $ = function (id) { return document.getElementById(id); };
  var cv = $('cv'), R = new window.AsansorRenderer(cv);

  // ------------------------------------------------------------------ kalıcı ayarlar
  function load(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function save(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* özel mod */ } }

  var lang = load('agt:lang', 'tr');
  var mode = load('agt:mode', 'normal');
  var musicOn = load('agt:music', true);
  AU.musicOn = musicOn;

  var phase = 'menu'; // menu | play | over
  var st = null;
  var input = { aim: null, turn: 0, phone: false };
  var keys = { left: false, right: false, phoneKey: false, phoneMouse: false, phoneBtn: false };
  var view = { time: 0, fx: [], flash: 0, sweatPulse: 0, phoneLockedFlash: 0 };
  var overAt = 0;

  function S() { return E.STRINGS[lang]; }
  function bestKey() { return mode === 'daily' ? 'agt:best:daily:' + E.todayStr() : 'agt:best:normal'; }

  // ------------------------------------------------------------------ dil
  function applyLang() {
    var s = S();
    document.documentElement.lang = lang;
    document.title = s.title;
    document.querySelectorAll('[data-i18n]').forEach(function (el) { var v = s[el.getAttribute('data-i18n')]; if (typeof v === 'string') el.textContent = v; });
    $('btnLang').textContent = lang === 'tr' ? 'EN' : 'TR';
    $('howto').innerHTML = '';
    s.howto.forEach(function (h) { var li = document.createElement('li'); li.textContent = h; $('howto').appendChild(li); });
    $('hint').textContent = lang === 'tr' ? 'Fare/A-D: bak • Space/Tık basılı: 📱 • R: tekrar • M: müzik' : 'Mouse/A-D: look • hold Space/Click: 📱 • R: retry • M: music';
    $('btnMode').textContent = mode === 'daily' ? '📅 ' + s.daily : s.normal;
    document.querySelectorAll('.seg').forEach(function (b) { b.classList.toggle('on', b.getAttribute('data-mode') === mode); });
    updateBest();
    if (phase === 'over') fillOver(false);
    updateHud(true);
  }
  function updateBest() {
    var b = load(bestKey(), null), s = S();
    $('bestLine').textContent = b ? s.best + ': ' + s.floorShort(b.floor) + ' • ' + b.score + (mode === 'daily' ? ' (' + E.todayStr() + ')' : '') : (mode === 'daily' ? '📅 ' + E.todayStr() : s.hint);
  }

  // ------------------------------------------------------------------ oyun akışı
  function start() {
    AU.init();
    st = E.createGame({ mode: mode, dateStr: E.todayStr(), grace: 1.0 });
    input.aim = null; input.turn = 0;
    phase = 'play';
    view.fx = []; view.flash = 0; view.sweatPulse = 0;
    $('menu').classList.remove('show'); $('over').classList.remove('show');
    $('toasts').innerHTML = '';
    toast(S().hint, 'good', 1600);
    updateHud(true);
  }
  function restart() { start(); }

  function gameOver() {
    phase = 'over'; overAt = performance.now();
    var key = bestKey(), b = load(key, null), isBest = !b || st.floor > b.floor || (st.floor === b.floor && st.score > b.score);
    if (isBest) save(key, { floor: st.floor, score: st.score });
    $('newBest').classList.toggle('show', isBest);
    fillOver(true);
    setTimeout(function () { if (phase === 'over') $('over').classList.add('show'); }, 380);
    if (navigator.vibrate) try { navigator.vibrate([60, 40, 120]); } catch (e) { /* yok */ }
  }
  function fillOver() {
    if (!st || !st.caughtBy) return;
    var s = S(), T = E.TYPES[st.caughtBy];
    $('pat').textContent = s.pat;
    $('overWho').textContent = T.emoji + ' ' + s.names[st.caughtBy] + (st.caughtVia === 'mirror' ? (lang === 'tr' ? ' (aynadan!)' : ' (in the mirror!)') : '');
    $('overQuote').textContent = '"' + s.quotes[st.caughtBy] + '"';
    $('overTitle').textContent = s.caught;
    $('shareText').textContent = E.buildShareCard(st, lang);
  }

  // ------------------------------------------------------------------ HUD & bildirimler
  var lastHud = '';
  function updateHud(force) {
    var s = S();
    if (!st) { $('hFloor').textContent = '1/' + C.GOAL; return; }
    var b = Math.max(0, st.battery), bat = Math.ceil(b);
    var key = st.floor + '|' + bat + '|' + st.sweats + '|' + st.score + '|' + st.phoneLocked + '|' + st.player.phone + '|' + lang;
    if (!force && key === lastHud) return;
    lastHud = key;
    $('hFloor').textContent = st.floor > C.GOAL ? st.floor + ' ♾️' : st.floor + '/' + C.GOAL;
    $('hBat').textContent = lang === 'tr' ? '%' + bat : bat + '%';
    $('phoneBat').textContent = st.phoneLocked ? '🪫 0' : (lang === 'tr' ? '%' + bat : bat + '%');
    $('hBatFill').style.width = (b / C.BATTERY_START * 100) + '%';
    $('hBatFill').parentNode.classList.toggle('low', b <= 5);
    $('hSweat').textContent = st.sweats;
    $('hScore').textContent = st.score;
    $('btnPhone').classList.toggle('on', st.player.phone);
    $('btnPhone').classList.toggle('dead', st.phoneLocked);
  }
  function toast(text, cls, ms) {
    var box = $('toasts');
    while (box.children.length > 2) box.removeChild(box.firstChild);
    var d = document.createElement('div'); d.className = 'toast ' + (cls || ''); d.textContent = text;
    box.appendChild(d);
    setTimeout(function () { if (d.parentNode) d.parentNode.removeChild(d); }, ms || 1800);
  }
  function fx(text, color, size) {
    var h = R.headScreen(st.player.x, st.player.y, true);
    view.fx.push({ text: text, color: color, x: h.x, y: h.y - R.L.u * 0.9, t: 0, dur: 1.1, size: size });
  }

  function handleEvents() {
    var evs = E.drainEvents(st), s = S();
    for (var i = 0; i < evs.length; i++) {
      var e = evs[i];
      switch (e.type) {
        case 'ding': AU.ding(); break;
        case 'doorOpen': case 'doorClose': AU.door(); break;
        case 'board': {
          var parts = [];
          if (e.boarded.length) parts.push(e.boarded.map(function (k) { return E.TYPES[k].emoji + ' ' + s.names[k]; }).join(', ') + ' ' + s.boarded);
          if (e.left) parts.push(s.names[e.left] + ' ' + s.left);
          toast(s.floorShort(e.floor) + ' — ' + parts.join(' • '), '', 2200);
          break;
        }
        case 'coldSweat': AU.relief(); fx(s.coldSweat, '#7fd3ff'); view.sweatPulse = 1; break;
        case 'suspicious': AU.alert(); toast('👀 ' + s.suspicious + ' — ' + s.names[e.who], 'warn', 1600); break;
        case 'batteryLow': AU.beep(); if (e.battery === 5) toast('🔋 ' + s.batteryLow, 'warn', 1200); break;
        case 'batteryDead': AU.dead(); toast('🪫 ' + s.batteryDead, 'warn', 2000); view.phoneLockedFlash = 1.5; break;
        case 'phoneLocked': AU.dead(); view.phoneLockedFlash = 1; toast('🪫 ' + s.batteryDead, 'warn', 1200); break;
        case 'phoneOn': case 'phoneOff': AU.click(); break;
        case 'stuck': AU.stuck(); toast('⚠️ ' + s.stuck, 'warn', 2500); R.shake = 8; break;
        case 'mirror': toast('🪞 ' + s.mirror, 'big', 2600); view.flash = 0.5; break;
        case 'victory': AU.fanfare(); toast('🏆 ' + s.victory, 'big', 3200); view.flash = 0.6; break;
        case 'caught': AU.setTension(0, 0); AU.caught(); R.shake = 14; gameOver(); break;
      }
    }
  }

  // ------------------------------------------------------------------ girdi
  function aimFromScreen(sx, sy) {
    if (!st || !R.L) return;
    var h = R.headScreen(st.player.x, st.player.y, true);
    var dx = sx - h.x, dy = (sy - h.y) / 0.85;
    if (dx * dx + dy * dy < 16) return;
    input.aim = Math.atan2(dy, dx);
  }
  function localXY(ev) { var r = cv.getBoundingClientRect(); return { x: ev.clientX - r.left, y: ev.clientY - r.top }; }

  cv.addEventListener('pointermove', function (ev) { var p = localXY(ev); aimFromScreen(p.x, p.y); });
  cv.addEventListener('pointerdown', function (ev) {
    ev.preventDefault();
    var p = localXY(ev);
    if (phase === 'menu') return;
    if (phase === 'over') return;
    aimFromScreen(p.x, p.y);
    if (ev.pointerType === 'mouse') { keys.phoneMouse = true; }
    try { cv.setPointerCapture(ev.pointerId); } catch (e) { /* yok */ }
  });
  function mouseUp(ev) { if (ev.pointerType === 'mouse') keys.phoneMouse = false; }
  cv.addEventListener('pointerup', mouseUp);
  cv.addEventListener('pointercancel', mouseUp);
  cv.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  var bp = $('btnPhone');
  bp.addEventListener('pointerdown', function (ev) { ev.preventDefault(); AU.init(); if (phase === 'menu') { start(); return; } keys.phoneBtn = true; try { bp.setPointerCapture(ev.pointerId); } catch (e) { /* yok */ } });
  ['pointerup', 'pointercancel', 'lostpointercapture'].forEach(function (n) { bp.addEventListener(n, function () { keys.phoneBtn = false; }); });
  bp.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });

  window.addEventListener('keydown', function (ev) {
    var k = ev.key;
    if (k === ' ' || k === 'ArrowLeft' || k === 'ArrowRight' || k === 'ArrowUp' || k === 'ArrowDown') ev.preventDefault();
    if (ev.repeat && (k === ' ' || k === 'r' || k === 'R')) return;
    if (k === 'r' || k === 'R') { if (phase !== 'menu') restart(); return; }
    if (k === 'm' || k === 'M') { toggleMusic(); return; }
    if (phase === 'menu') { if (k === ' ' || k === 'Enter') start(); return; }
    if (phase === 'over') { if ((k === ' ' || k === 'Enter') && performance.now() - overAt > 150) restart(); return; }
    if (k === ' ') keys.phoneKey = true;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') { keys.left = true; input.aim = null; }
    if (k === 'd' || k === 'D' || k === 'ArrowRight') { keys.right = true; input.aim = null; }
  });
  window.addEventListener('keyup', function (ev) {
    var k = ev.key;
    if (k === ' ') keys.phoneKey = false;
    if (k === 'a' || k === 'A' || k === 'ArrowLeft') keys.left = false;
    if (k === 'd' || k === 'D' || k === 'ArrowRight') keys.right = false;
  });
  window.addEventListener('blur', function () { keys.left = keys.right = keys.phoneKey = keys.phoneMouse = keys.phoneBtn = false; });

  // ------------------------------------------------------------------ butonlar
  $('btnStart').addEventListener('click', start);
  $('btnRetry').addEventListener('click', restart);
  $('btnLang').addEventListener('click', function () { lang = lang === 'tr' ? 'en' : 'tr'; save('agt:lang', lang); applyLang(); });
  function setMode(m) { mode = m; save('agt:mode', m); applyLang(); }
  $('btnMode').addEventListener('click', function () { setMode(mode === 'daily' ? 'normal' : 'daily'); if (phase !== 'menu') { phase = 'menu'; $('over').classList.remove('show'); $('menu').classList.add('show'); } });
  document.querySelectorAll('.seg').forEach(function (b) { b.addEventListener('click', function () { setMode(b.getAttribute('data-mode')); }); });
  function toggleMusic() { musicOn = !musicOn; save('agt:music', musicOn); AU.init(); AU.setMusic(musicOn); $('btnMusic').classList.toggle('off', !musicOn); }
  $('btnMusic').addEventListener('click', toggleMusic);
  $('btnMusic').classList.toggle('off', !musicOn);

  $('btnCopy').addEventListener('click', function () {
    var text = E.buildShareCard(st, lang), done = function () { $('btnCopy').textContent = '✅ ' + S().copied; setTimeout(function () { $('btnCopy').textContent = S().copy; }, 1500); };
    function fallback() {
      var ta = document.createElement('textarea'); ta.value = text; ta.setAttribute('readonly', ''); ta.style.position = 'fixed'; ta.style.opacity = '0';
      document.body.appendChild(ta); ta.select();
      try { document.execCommand('copy'); } catch (e) { /* yok */ }
      document.body.removeChild(ta); done();
    }
    if (navigator.clipboard && window.isSecureContext) navigator.clipboard.writeText(text).then(done, fallback); else fallback();
  });

  // ------------------------------------------------------------------ döngü
  var last = performance.now(), acc = 0, STEP = 1 / 60;
  function frame(now) {
    var dt = Math.min(0.05, (now - last) / 1000); last = now;
    view.time += dt;
    if (phase === 'play' && st) {
      input.turn = (keys.right ? 1 : 0) - (keys.left ? 1 : 0);
      input.phone = keys.phoneKey || keys.phoneMouse || keys.phoneBtn;
      acc += dt;
      while (acc >= STEP && phase === 'play') { E.step(st, input, STEP); acc -= STEP; handleEvents(); }
      if (phase === 'play') AU.setTension(st.player.tension, dt);
      updateHud(false);
    } else {
      acc = 0; if (AU.ctx) AU.setTension(0, dt);
      if (!st) { demoState.battery = C.BATTERY_START; demoState.stillT = 0; E.step(demoState, { phone: true }, dt); E.drainEvents(demoState); }
    }
    view.fx.forEach(function (f) { f.t += dt; });
    view.fx = view.fx.filter(function (f) { return f.t < f.dur; });
    view.flash = Math.max(0, view.flash - dt * 1.5);
    view.sweatPulse = Math.max(0, view.sweatPulse - dt);
    view.phoneLockedFlash = Math.max(0, view.phoneLockedFlash - dt);
    if (st) R.draw(st, view); else R.draw(demoState, view);
    requestAnimationFrame(frame);
  }

  // menü arkasında demo kabin
  var demoState = E.createGame({ seed: 7, initial: ['teyze', 'patron', 'genc', 'geveze'] });
  demoState.player.dir = -Math.PI / 2;

  function onResize() { R.resize(); }
  window.addEventListener('resize', onResize);
  if (window.ResizeObserver) new ResizeObserver(onResize).observe($('stage'));
  document.addEventListener('visibilitychange', function () { if (document.hidden) { keys.phoneKey = keys.phoneMouse = keys.phoneBtn = false; } });

  // ------------------------------------------------------------------ PWA (file:// ise sessizce atla)
  if (/^https?:$/.test(location.protocol)) {
    var lm = document.createElement('link'); lm.rel = 'manifest'; lm.href = 'manifest.json'; document.head.appendChild(lm);
    if ('serviceWorker' in navigator) window.addEventListener('load', function () { navigator.serviceWorker.register('sw.js').catch(function () { /* sessiz */ }); });
  }

  applyLang();
  onResize();
  requestAnimationFrame(frame);

  // test/hata ayıklama kancası
  window.__agt = { get state() { return st; }, get phase() { return phase; }, start: start, restart: restart, get lang() { return lang; } };
})();
