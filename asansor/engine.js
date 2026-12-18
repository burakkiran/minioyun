/* ASANSÖRDE GÖZ TEMASI! — saf oyun motoru (DOM yok).
 * Tarayıcıda: window.AsansorEngine. Node'da: vm ile yüklenir ya da module.exports.
 * Koordinatlar: kabin x∈[-5,5], y∈[-5,5]; y aşağı (kapı altta, arka duvar/ayna üstte).
 * Açılar radyan, 0 = sağ, +π/2 = aşağı (kapıya doğru). */
(function (root) {
  'use strict';

  var TAU = Math.PI * 2;
  var DEG = Math.PI / 180;

  // ---------------------------------------------------------------- yapılandırma
  var CONFIG = {
    PLAYER: { x: 0, y: 0.2 },
    PLAYER_HALF: 36 * DEG,       // oyuncu bakış konisi yarı açısı (denge botu ile ayarlandı)
    PLAYER_TURN_AIM: 7,          // rad/sn — kafa dönüş hızı (fare/dokunma hedefe)
    PLAYER_TURN_KEY: 3.6,        // rad/sn (A/D, ←/→)
    CONTACT_LIMIT: 0.55,         // sn — dolarsa ZORUNLU SOHBET
    SWEAT_MIN: 0.38,             // sn — buradan sonra kaçarsan Soğuk Ter
    SWEAT_BONUS: 50,
    FLOOR_POINTS: 100,
    BATTERY_START: 15,
    BATTERY_DRAIN: 15 / 4.5,     // %/sn → ~4.5 sn toplam kullanım
    STILL_LIMIT: 3.5,            // sn — sabit bakış sınırı
    STILL_TOL: 30 * DEG,         // bu kadar dönmezsen "kıpırdamadın" sayılır
    LEAN_SPEED: 1.5,
    NOTICE_TIME: 0.8,            // sn — birine bu kadar bakarsan fark edip sana döner
    NOTICE_FORGET: 1.2,          // sn — bakışını çekince unutma süresi
    NOTICE_TURN: 2.2,            // rad/sn — fark eden yolcunun dönüş hızı             // şüpheli yolcunun yanaşma hızı (birim/sn)
    FLOOR_TIME: 2.0,             // sn / kat (1–30)
    FLOOR_TIME_ENDLESS: 1.8,
    STOP_OPEN: 0.5, STOP_BOARD: 1.6, STOP_CLOSE: 0.5,
    STUCK_FLOOR: 22, STUCK_TIME: 2.5,
    MIRROR_FLOOR: 18, MIRROR_Y: -4.75, MIRROR_X: 3.8,
    GOAL: 30,
    MAX_PASSENGERS: 10,
    SEGMENT_FLOORS: 4,
    CROWD_FLOORS: 3,             // her N katta hedef kalabalık +1
    DIFF_PER_FLOOR: 0.02,       // kat başına yolcu hız/dikkat artışı
    DIFF_ENDLESS: 0.015,
    LOOK_BIAS: 1.5,              // yolcuların oyuncuya bakma eğilimi çarpanı
    GENC_NOTICE: 0.8,           // aşağı bakan genç ne kadar hızlı fark eder
    GENC_DOWN: 2.2               // genç en az kaç sn aşağı bakar
  };

  var SLOTS = [
    { x: -3.2, y: -4.05 }, { x: 0, y: -4.15 }, { x: 3.2, y: -4.05 },
    { x: -4.1, y: -1.2 }, { x: 4.1, y: -1.2 },
    { x: -4.1, y: 1.9 }, { x: 4.1, y: 1.9 },
    { x: -2.9, y: 3.95 }, { x: 2.9, y: 3.95 },
    { x: 0, y: 4.15 }
  ];
  var DOOR = { x: 0, y: 5.2 };

  var TYPES = {
    teyze:  { emoji: '👵', half: 38 * DEG, turn: 0.9, fill: 1.0, color: '#e07a9a' },
    patron: { emoji: '👔', half: 18 * DEG, turn: 4.2, fill: 1.0, color: '#4a6fa5' },
    geveze: { emoji: '🗣️', half: 24 * DEG, turn: 0.5, fill: 1.0, color: '#e9a23b' },
    eski:   { emoji: '💔', half: 22 * DEG, turn: 1.7, fill: 1.5, color: '#c0392b', minFloor: 12 },
    genc:   { emoji: '🎧', half: 20 * DEG, turn: 6.0, fill: 1.0, color: '#7b5ea7' }
  };
  var TYPE_KEYS = ['teyze', 'patron', 'geveze', 'eski', 'genc'];

  // ---------------------------------------------------------------- metinler
  var STRINGS = {
    tr: {
      title: 'ASANSÖRDE GÖZ TEMASI!',
      subtitle: 'Sosyal Anksiyete Hayatta Kalma',
      freeTag: 'Serbest',
      names: { teyze: 'Komşu Teyze', patron: 'Patron', geveze: 'Geveze Tanıdık', eski: 'Eski Sevgili', genc: 'Kulaklıklı Genç' },
      quotes: {
        teyze: 'Aa büyümüşsün, evlilik ne zaman?',
        patron: 'Hafta sonu ufak bir rapor vardı, müsait misin?',
        geveze: 'Kanka ben de kriptoya girdim, bak dinle...',
        eski: 'Beni hâlâ takip ediyor musun?',
        genc: "Pardon 19'a basar mısın?"
      },
      floorCard: function (f, g) { return f > g ? f + '. Kat ♾️ (' + g + '/' + g + ' ✅)' : f + '/' + g + '. Kat'; },
      batteryCard: function (b) { return '%' + b + ' Şarj'; },
      sweatCard: function (n) { return n + ' Soğuk Ter'; },
      floorLabel: 'Kat', battery: 'Şarj', score: 'Skor', sweat: 'Soğuk Ter',
      boarded: 'bindi!', left: 'indi', floorShort: function (f) { return f + '. Kat'; },
      coldSweat: 'SOĞUK TER! +50', suspicious: 'Şüpheli Dikkat!', batteryDead: 'Şarj bitti!',
      batteryLow: 'Şarj azalıyor!', stuck: 'Asansör takıldı...', mirror: 'Arka duvarda AYNA var!',
      victory: 'ZAFER! 30. Kat! Sonsuz Gökdelen Modu', caught: 'ZORUNLU SOHBET BAŞLADI', gameOver: 'OYUN BİTTİ!',
      pat: 'PAT!', start: 'BAŞLA', restart: 'Tekrar (R)', copy: 'Skoru Kopyala', copied: 'Kopyalandı!',
      phone: 'TELEFON', normal: 'Normal', daily: 'Günlük', best: 'En iyi', newBest: 'YENİ REKOR!',
      howto: [
        'Bakışını çevir: fare / A-D / ←→ / parmakla sürükle',
        'Kimseyle 0.55 sn göz göze gelme!',
        '📱 Telefon: Space / tık / düğmeyi basılı tut (şarj %15)',
        'Aynı yöne 3.5 sn bakma — şüpheli dikkat çekersin'
      ],
      hint: 'Göz temasından kaç, 30. kata çık!'
    },
    en: {
      title: 'AVOID EYE CONTACT!',
      subtitle: 'Social Anxiety Survival',
      freeTag: 'Free',
      names: { teyze: 'Neighbor Auntie', patron: 'The Boss', geveze: 'Chatty Acquaintance', eski: 'The Ex', genc: 'Headphone Kid' },
      quotes: {
        teyze: "Oh look how you've grown, when's the wedding?",
        patron: "There's a tiny weekend report, are you free?",
        geveze: 'Bro, I got into crypto too, listen...',
        eski: 'Do you still follow me?',
        genc: 'Sorry, can you press 19?'
      },
      floorCard: function (f, g) { return f > g ? 'Floor ' + f + ' ♾️ (' + g + '/' + g + ' ✅)' : 'Floor ' + f + '/' + g; },
      batteryCard: function (b) { return b + '% Battery'; },
      sweatCard: function (n) { return n + ' Cold Sweat' + (n === 1 ? '' : 's'); },
      floorLabel: 'Floor', battery: 'Battery', score: 'Score', sweat: 'Cold Sweat',
      boarded: 'got in!', left: 'got off', floorShort: function (f) { return 'Floor ' + f; },
      coldSweat: 'COLD SWEAT! +50', suspicious: 'Suspicious Stare!', batteryDead: 'Battery dead!',
      batteryLow: 'Battery low!', stuck: 'Elevator stuck...', mirror: 'The back wall is a MIRROR!',
      victory: 'VICTORY! Floor 30! Endless Skyscraper Mode', caught: 'SMALL TALK STARTED', gameOver: 'GAME OVER!',
      pat: 'POP!', start: 'START', restart: 'Retry (R)', copy: 'Copy Score', copied: 'Copied!',
      phone: 'PHONE', normal: 'Normal', daily: 'Daily', best: 'Best', newBest: 'NEW BEST!',
      howto: [
        'Turn your gaze: mouse / A-D / ←→ / drag a finger',
        "Don't hold anyone's eyes for 0.55 s!",
        '📱 Phone: hold Space / click / the button (15% battery)',
        "Don't stare one way for 3.5 s — it looks suspicious"
      ],
      hint: 'Dodge eye contact, reach floor 30!'
    }
  };

  // ---------------------------------------------------------------- yardımcılar
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashString(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function dailySeed(dateStr) { return hashString('asansor-goz-temasi:' + dateStr); }
  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function normAngle(a) { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; }
  function angleDiff(a, b) { return Math.abs(normAngle(a - b)); }
  function angleTo(from, to) { return Math.atan2(to.y - from.y, to.x - from.x); }
  function inCone(origin, dir, half, target) { return angleDiff(dir, angleTo(origin, target)) <= half; }
  function turnToward(cur, target, maxStep) {
    var d = normAngle(target - cur);
    if (Math.abs(d) <= maxStep) return normAngle(target);
    return normAngle(cur + (d > 0 ? maxStep : -maxStep));
  }
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }

  // Ayna: arka duvar y = MIRROR_Y düzlemi
  function mirrorPoint(pt) { return { x: pt.x, y: 2 * CONFIG.MIRROR_Y - pt.y }; }
  function mirrorHitX(a, reflected) {
    var dy = reflected.y - a.y;
    if (Math.abs(dy) < 1e-9) return null;
    var t = (CONFIG.MIRROR_Y - a.y) / dy;
    if (t < 0 || t > 1) return null;
    return a.x + t * (reflected.x - a.x);
  }

  // ---------------------------------------------------------------- bakış testleri
  function passengerCanSee(p) { return !(p.type === 'genc' && p.mode === 'down') && !p.entering; }
  function passengerSees(p, target) { return passengerCanSee(p) && inCone(p, p.dir, p.half, target); }

  /** Doğrudan karşılıklı bakış: oyuncunun konisi yolcuyu, yolcunun konisi oyuncuyu içerir. */
  function directContact(player, p) {
    return inCone(player, player.dir, CONFIG.PLAYER_HALF, p) && passengerSees(p, player);
  }
  /** Ayna üzerinden karşılıklı bakış (yansıma). */
  function mirrorContact(player, p) {
    var pr = mirrorPoint(p);
    var hx = mirrorHitX(player, pr);
    if (hx === null || Math.abs(hx) > CONFIG.MIRROR_X) return false;
    if (!inCone(player, player.dir, CONFIG.PLAYER_HALF, pr)) return false;
    return passengerSees(p, mirrorPoint(player));
  }

  // ---------------------------------------------------------------- oluşturma
  function createGame(opts) {
    opts = opts || {};
    var mode = opts.mode === 'daily' ? 'daily' : 'normal';
    var dateStr = opts.dateStr || todayStr();
    var seed = opts.seed != null ? (opts.seed >>> 0) : (mode === 'daily' ? dailySeed(dateStr) : (Math.random() * 4294967296) >>> 0);
    var st = {
      seed: seed, mode: mode, dateStr: dateStr, rng: mulberry32(seed),
      time: 0, floor: 1, progress: 0, score: 0, sweats: 0,
      player: { x: CONFIG.PLAYER.x, y: CONFIG.PLAYER.y, dir: Math.PI / 2, phone: false, tension: 0 },
      battery: CONFIG.BATTERY_START, phoneLocked: false, phoneTime: 0,
      anchor: Math.PI / 2, stillT: 0,
      passengers: [], nextId: 1,
      nextStop: 0, stop: null, stuck: 0, stuckDone: false, door: 0,
      mirror: false, won: false, over: false, caughtBy: null, caughtVia: null,
      segments: ['g'], events: [], lastBatteryBeep: 99,
      grace: opts.grace || 0          // başlangıçta temas sayılmayan nefes payı (sn)
    };
    st.nextStop = 1 + 3 + Math.floor(st.rng() * 2);
    if (opts.startFloor) { st.floor = opts.startFloor; st.nextStop = st.floor + 3; }
    var initial = opts.initial || ['teyze', 'patron', 'genc'];
    for (var i = 0; i < initial.length; i++) addPassenger(st, initial[i], opts.slots ? opts.slots[i] : undefined, true);
    if (st.floor >= CONFIG.MIRROR_FLOOR) st.mirror = true;
    return st;
  }

  function freeSlots(st) {
    var used = {};
    st.passengers.forEach(function (p) { used[p.slot] = true; });
    var out = [];
    for (var i = 0; i < SLOTS.length; i++) if (!used[i]) out.push(i);
    return out;
  }

  function addPassenger(st, type, slot, instant) {
    var free = freeSlots(st);
    if (!free.length) return null;
    if (slot === undefined || free.indexOf(slot) < 0) slot = free[Math.floor(st.rng() * free.length)];
    var t = TYPES[type];
    var s = SLOTS[slot];
    var base = angleTo(s, st.player);
    var p = {
      id: st.nextId++, type: type, slot: slot,
      x: instant ? s.x : DOOR.x, y: instant ? s.y : DOOR.y, hx: s.x, hy: s.y,
      dir: normAngle(base + (st.rng() < 0.5 ? 1 : -1) * (1.2 + st.rng() * 1.2)),
      half: t.half, turn: t.turn, fill: t.fill,
      target: base, hold: 0.3 + st.rng() * 1.2, phase: st.rng() * TAU,
      mode: type === 'genc' ? 'down' : (type === 'geveze' ? 'rest' : 'look'),
      timer: 1.5 + st.rng() * 2.5, stare: 0, glances: 0,
      contact: 0, via: null, suspicious: false, entering: !instant, sweatCool: 0,
      notice: 0, noticing: false, forget: 0
    };
    st.passengers.push(p);
    return p;
  }

  function diffMul(st) {
    var f = st.floor;
    return 1 + Math.min(f, CONFIG.GOAL) * CONFIG.DIFF_PER_FLOOR + Math.max(0, f - CONFIG.GOAL) * CONFIG.DIFF_ENDLESS;
  }

  // ---------------------------------------------------------------- yolcu davranışları
  function updatePassenger(st, p, dt) {
    var rng = st.rng, mul = diffMul(st);
    var base = angleTo(p, st.player);
    var turn = p.turn * mul;

    // kapıdan giriş animasyonu
    if (p.entering) {
      var dx = p.hx - p.x, dy = p.hy - p.y, d = Math.hypot(dx, dy), sp = 6 * dt;
      if (d <= sp) { p.x = p.hx; p.y = p.hy; p.entering = false; }
      else { p.x += dx / d * sp; p.y += dy / d * sp; }
      p.dir = turnToward(p.dir, angleTo(p, { x: p.hx, y: p.hy }) , 8 * dt);
      return;
    }

    // Şüpheli Dikkat: yolcu oyuncuya döner ve bakış hattına yanaşır
    var home = { x: SLOTS[p.slot].x, y: SLOTS[p.slot].y };
    var goal = home;
    if (p.suspicious) {
      var dist = Math.hypot(home.x - st.player.x, home.y - st.player.y) * 0.85;
      goal = {
        x: clamp(st.player.x + Math.cos(st.player.dir) * dist, -4.2, 4.2),
        y: clamp(st.player.y + Math.sin(st.player.dir) * dist, -4.2, 4.2)
      };
    }
    var gx = goal.x - p.x, gy = goal.y - p.y, gd = Math.hypot(gx, gy), gs = CONFIG.LEAN_SPEED * dt;
    if (gd > 1e-6) { if (gd <= gs) { p.x = goal.x; p.y = goal.y; } else { p.x += gx / gd * gs; p.y += gy / gd * gs; } }
    base = angleTo(p, st.player);

    if (p.suspicious) {
      if (p.type === 'genc' && p.mode === 'down') { p.mode = 'scan'; p.glances = 2; p.hold = 0; }
      p.dir = turnToward(p.dir, base, Math.max(turn, 1.3) * dt);
      return;
    }

    // Fark etme: oyuncu sana uzun bakarsa sen de ona dönersin
    var watched = !st.player.phone && inCone(st.player, st.player.dir, CONFIG.PLAYER_HALF, p);
    if (watched) {
      p.forget = 0;
      p.notice += dt * (p.type === 'genc' && p.mode === 'down' ? CONFIG.GENC_NOTICE : 1) * mul;
      if (p.notice >= CONFIG.NOTICE_TIME && !p.noticing) {
        p.noticing = true;
        if (p.type === 'genc' && p.mode !== 'scan') { p.mode = 'scan'; p.glances = 1; p.hold = 0.4; }
        st.events.push({ type: 'notice', id: p.id, who: p.type });
      }
    } else {
      p.forget += dt;
      if (p.forget >= CONFIG.NOTICE_FORGET) { p.notice = 0; p.noticing = false; }
    }
    if (p.noticing) {
      p.dir = turnToward(p.dir, base, Math.max(turn, CONFIG.NOTICE_TURN * mul) * dt);
      return;
    }

    switch (p.type) {
      case 'teyze': {
        p.phase += dt * 0.55 * mul;
        p.target = base + 1.35 * Math.sin(p.phase);
        p.dir = turnToward(p.dir, p.target, turn * dt);
        break;
      }
      case 'patron': {
        p.dir = turnToward(p.dir, p.target, turn * dt);
        if (angleDiff(p.dir, p.target) < 0.02) {
          p.hold -= dt;
          if (p.hold <= 0) {
            p.target = rng() < Math.min(0.9, 0.3 * CONFIG.LOOK_BIAS) ? base + (rng() - 0.5) * 0.2 : base + (rng() * 2 - 1) * 1.7;
            p.hold = (0.45 + rng() * 0.6) / mul;
          }
        }
        break;
      }
      case 'geveze': {
        if (p.mode === 'rest') {
          p.timer -= dt;
          p.dir = turnToward(p.dir, p.target, turn * dt);
          if (p.timer <= 0) { p.mode = 'track'; p.stare = 0; }
        } else {
          p.target = base + 0.12 * Math.sin(st.time * 1.7 + p.id);
          p.dir = turnToward(p.dir, p.target, turn * dt);
          if (angleDiff(p.dir, base) < p.half) p.stare += dt;
          if (p.stare > 3.2) {
            p.mode = 'rest'; p.timer = (2.0 + rng() * 1.8) / mul;
            p.target = base + (rng() < 0.5 ? 1 : -1) * (1.3 + rng() * 0.6);
          }
        }
        break;
      }
      case 'eski': {
        p.dir = turnToward(p.dir, p.target, turn * dt);
        if (angleDiff(p.dir, p.target) < 0.03) {
          p.hold -= dt;
          if (p.hold <= 0) {
            p.target = rng() < Math.min(0.9, 0.35 * CONFIG.LOOK_BIAS) ? base + (rng() - 0.5) * 0.5 : base + (rng() * 2 - 1) * 1.9;
            p.hold = (0.6 + rng() * 0.9) / mul;
          }
        }
        break;
      }
      case 'genc': {
        if (p.mode === 'down') {
          p.timer -= dt;
          p.dir = turnToward(p.dir, Math.PI / 2, 3 * dt);
          if (p.timer <= 0) { p.mode = 'alert'; p.timer = 0.35; p.dir = normAngle(base + (rng() < 0.5 ? 1 : -1) * 1.4); }
        } else if (p.mode === 'alert') {
          p.timer -= dt;
          if (p.timer <= 0) { p.mode = 'scan'; p.glances = 1 + Math.floor(rng() * 2); p.hold = 0; p.target = p.dir; }
        } else { // scan — hızlı bakış taraması
          p.dir = turnToward(p.dir, p.target, turn * dt);
          if (angleDiff(p.dir, p.target) < 0.03) {
            p.hold -= dt;
            if (p.hold <= 0) {
              if (p.glances <= 0) { p.mode = 'down'; p.timer = (CONFIG.GENC_DOWN + rng() * CONFIG.GENC_DOWN) / mul; }
              else {
                p.glances--;
                p.target = rng() < Math.min(0.9, 0.45 * CONFIG.LOOK_BIAS) ? base + (rng() - 0.5) * 0.2 : base + (rng() * 2 - 1) * 1.5;
                p.hold = 0.5 + rng() * 0.25;
              }
            }
          }
        }
        break;
      }
    }
  }

  // ---------------------------------------------------------------- kat/durak akışı
  function curSegment(st) { return Math.floor((st.floor - 1) / CONFIG.SEGMENT_FLOORS); }

  function arrive(st) {
    st.score += CONFIG.FLOOR_POINTS;
    var seg = curSegment(st);
    while (st.segments.length <= seg) st.segments.push('g');
    st.events.push({ type: 'floor', floor: st.floor });
    if (st.floor === CONFIG.GOAL && !st.won) { st.won = true; st.events.push({ type: 'victory', floor: st.floor }); }
    if (st.floor === CONFIG.MIRROR_FLOOR && !st.mirror) { st.mirror = true; st.events.push({ type: 'mirror' }); }
    if (st.floor === CONFIG.STUCK_FLOOR && !st.stuckDone) {
      st.stuck = CONFIG.STUCK_TIME; st.stuckDone = true; st.events.push({ type: 'stuck' });
      return;
    }
    if (st.floor >= st.nextStop) beginStop(st);
  }

  function beginStop(st) {
    st.stop = { phase: 'open', t: 0, boarded: false };
    st.nextStop = st.floor + 3 + Math.floor(st.rng() * 2);
    st.events.push({ type: 'ding', floor: st.floor });
    st.events.push({ type: 'doorOpen' });
  }

  function targetCount(st) { return Math.min(CONFIG.MAX_PASSENGERS, 3 + Math.floor(st.floor / CONFIG.CROWD_FLOORS)); }

  function chooseType(st) {
    var counts = {};
    TYPE_KEYS.forEach(function (k) { counts[k] = 0; });
    st.passengers.forEach(function (p) { counts[p.type]++; });
    var pool = TYPE_KEYS.filter(function (k) {
      if (TYPES[k].minFloor && st.floor < TYPES[k].minFloor) return false;
      if (k === 'eski' && counts.eski >= 1) return false;
      return counts[k] < 2;
    });
    if (!pool.length) pool = ['teyze'];
    var minC = Math.min.apply(null, pool.map(function (k) { return counts[k]; }));
    var best = pool.filter(function (k) { return counts[k] === minC; });
    // 12. kattan sonra Eski Sevgili öncelikli gelsin (twist net görünsün)
    if (best.indexOf('eski') >= 0 && st.rng() < 0.6) return 'eski';
    return best[Math.floor(st.rng() * best.length)];
  }

  function doBoarding(st) {
    var left = null, boarded = [];
    if (st.passengers.length >= 3) {
      var idx = Math.floor(st.rng() * st.passengers.length);
      left = st.passengers[idx].type;
      st.passengers.splice(idx, 1);
    }
    var n = Math.max(1, targetCount(st) - st.passengers.length);
    for (var i = 0; i < n; i++) {
      var p = addPassenger(st, chooseType(st), undefined, false);
      if (p) boarded.push(p.type);
    }
    st.events.push({ type: 'board', floor: st.floor, boarded: boarded, left: left });
  }

  function updateElevator(st, dt) {
    if (st.stop) {
      var s = st.stop;
      s.t += dt;
      if (s.phase === 'open') {
        st.door = Math.min(1, s.t / CONFIG.STOP_OPEN);
        if (s.t >= CONFIG.STOP_OPEN) { s.phase = 'board'; s.t = 0; doBoarding(st); }
      } else if (s.phase === 'board') {
        st.door = 1;
        if (s.t >= CONFIG.STOP_BOARD) { s.phase = 'close'; s.t = 0; st.events.push({ type: 'doorClose' }); }
      } else {
        st.door = Math.max(0, 1 - s.t / CONFIG.STOP_CLOSE);
        if (s.t >= CONFIG.STOP_CLOSE) { st.door = 0; st.stop = null; }
      }
      return;
    }
    if (st.stuck > 0) {
      st.stuck -= dt;
      if (st.stuck <= 0) { st.stuck = 0; st.events.push({ type: 'stuckEnd' }); if (st.floor >= st.nextStop) beginStop(st); }
      return;
    }
    var ft = st.floor >= CONFIG.GOAL ? CONFIG.FLOOR_TIME_ENDLESS : CONFIG.FLOOR_TIME;
    st.progress += dt / ft;
    if (st.progress >= 1) { st.progress -= 1; st.floor++; arrive(st); }
  }

  // ---------------------------------------------------------------- oyuncu
  function updatePlayer(st, input, dt) {
    var pl = st.player;
    var wantPhone = !!input.phone;
    var phone = wantPhone && !st.phoneLocked && st.battery > 0;
    if (phone && !pl.phone) st.events.push({ type: 'phoneOn' });
    if (!phone && pl.phone) st.events.push({ type: 'phoneOff' });
    if (wantPhone && st.phoneLocked && !pl._lockNotified) { pl._lockNotified = true; st.events.push({ type: 'phoneLocked' }); }
    if (!wantPhone) pl._lockNotified = false;
    pl.phone = phone;
    if (phone) {
      st.battery = Math.max(0, st.battery - CONFIG.BATTERY_DRAIN * dt);
      st.phoneTime += dt;
      var whole = Math.ceil(st.battery);
      if (st.battery > 0 && whole <= 5 && whole < st.lastBatteryBeep) { st.lastBatteryBeep = whole; st.events.push({ type: 'batteryLow', battery: whole }); }
      if (st.battery <= 0) { st.phoneLocked = true; pl.phone = false; st.events.push({ type: 'batteryDead' }); }
    }

    if (input.aim != null && isFinite(input.aim)) pl.dir = turnToward(pl.dir, input.aim, CONFIG.PLAYER_TURN_AIM * dt);
    else if (input.turn) pl.dir = normAngle(pl.dir + clamp(input.turn, -1, 1) * CONFIG.PLAYER_TURN_KEY * dt);

    // Sabit bakış → Şüpheli Dikkat
    if (angleDiff(pl.dir, st.anchor) > CONFIG.STILL_TOL) {
      st.anchor = pl.dir; st.stillT = 0;
      st.passengers.forEach(function (p) { p.suspicious = false; });
    } else if (!pl.phone) {
      st.stillT += dt;
      if (st.stillT > CONFIG.STILL_LIMIT && !st.passengers.some(function (p) { return p.suspicious; })) {
        var best = null, bestD = Infinity;
        st.passengers.forEach(function (p) {
          if (p.entering) return;
          var d = angleDiff(pl.dir, angleTo(pl, p));
          if (d < bestD) { bestD = d; best = p; }
        });
        if (best) { best.suspicious = true; st.events.push({ type: 'suspicious', id: best.id, who: best.type }); }
      }
    }
  }

  // ---------------------------------------------------------------- göz teması
  function updateContacts(st, dt) {
    var pl = st.player, maxT = 0;
    for (var i = 0; i < st.passengers.length; i++) {
      var p = st.passengers[i];
      if (p.sweatCool > 0) p.sweatCool -= dt;
      var via = null;
      if (!pl.phone && st.time >= st.grace) {
        if (directContact(pl, p)) via = 'direct';
        else if (st.mirror && mirrorContact(pl, p)) via = 'mirror';
      }
      if (via) {
        if (p.contact === 0) st.events.push({ type: 'contactStart', id: p.id, who: p.type, via: via });
        p.contact += dt * p.fill;
        p.via = via;
        if (p.contact >= CONFIG.CONTACT_LIMIT) {
          p.contact = CONFIG.CONTACT_LIMIT;
          st.over = true; st.caughtBy = p.type; st.caughtId = p.id; st.caughtVia = via;
          st.segments[curSegment(st)] = 'r';
          st.events.push({ type: 'caught', who: p.type, id: p.id, via: via, floor: st.floor, score: st.score });
          return;
        }
      } else if (p.contact > 0) {
        if (p.contact >= CONFIG.SWEAT_MIN && p.sweatCool <= 0) {
          st.sweats++; st.score += CONFIG.SWEAT_BONUS; p.sweatCool = 1.0;
          var seg = curSegment(st);
          if (st.segments[seg] === 'g') st.segments[seg] = 'y';
          st.events.push({ type: 'coldSweat', id: p.id, who: p.type, bonus: CONFIG.SWEAT_BONUS });
        }
        p.contact = 0; p.via = null;
      }
      if (p.contact > maxT) maxT = p.contact;
    }
    pl.tension = maxT / CONFIG.CONTACT_LIMIT;
  }

  // ---------------------------------------------------------------- adım
  function step(st, input, dt) {
    if (st.over) return st.events;
    input = input || {};
    st.time += dt;
    updatePlayer(st, input, dt);
    updateElevator(st, dt);
    for (var i = 0; i < st.passengers.length; i++) updatePassenger(st, st.passengers[i], dt);
    updateContacts(st, dt);
    return st.events;
  }
  function drainEvents(st) { var e = st.events; st.events = []; return e; }

  // ---------------------------------------------------------------- paylaşım kartı
  function shortQuote(q) {
    var c = q.indexOf(',');
    if (c > 0) return q.slice(0, c) + '...';
    if (q.length > 34) { var cut = q.slice(0, 34); return cut.slice(0, cut.lastIndexOf(' ')) + '...'; }
    return q;
  }
  function segmentRow(segs) {
    var map = { g: '🟩', y: '🟨', r: '🟥' };
    var s = segs.slice(-15).map(function (x) { return map[x]; }).join('');
    return (segs.length > 15 ? '…' : '') + s;
  }
  function buildShareCard(st, lang) {
    var S = STRINGS[lang] || STRINGS.tr;
    var tag = st.mode === 'daily' ? st.dateStr : S.freeTag;
    var lines = [
      '🛗 ' + S.title + ' #' + tag,
      '🏢 ' + S.floorCard(st.floor, CONFIG.GOAL) + ' | 🔋 ' + S.batteryCard(Math.round(st.battery)) + ' | 😅 ' + S.sweatCard(st.sweats),
      segmentRow(st.segments)
    ];
    if (st.caughtBy) lines.push('💬 ' + S.names[st.caughtBy] + ': "' + shortQuote(S.quotes[st.caughtBy]) + '"');
    return lines.join('\n');
  }

  var API = {
    CONFIG: CONFIG, SLOTS: SLOTS, DOOR: DOOR, TYPES: TYPES, TYPE_KEYS: TYPE_KEYS, STRINGS: STRINGS,
    mulberry32: mulberry32, hashString: hashString, dailySeed: dailySeed, todayStr: todayStr,
    normAngle: normAngle, angleDiff: angleDiff, angleTo: angleTo, inCone: inCone, turnToward: turnToward,
    mirrorPoint: mirrorPoint, mirrorHitX: mirrorHitX, passengerSees: passengerSees, passengerCanSee: passengerCanSee,
    directContact: directContact, mirrorContact: mirrorContact,
    createGame: createGame, addPassenger: addPassenger, step: step, drainEvents: drainEvents,
    buildShareCard: buildShareCard, shortQuote: shortQuote, targetCount: targetCount
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = API;
  root.AsansorEngine = API;
})(typeof window !== 'undefined' ? window : globalThis);
