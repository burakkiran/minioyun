/* DURURSAN ERİRSİN! / MOVE OR MELT! — saf oyun motoru (DOM'suz, deterministik).
 * Tarayıcıda: window.Erirsin   |   Node'da: require('./engine.js')
 * Hareket = Zaman: dünya yalnızca oyuncunun hızıyla akar. Durmak = erimek. */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.Erirsin = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  // ---------- Ayarlanabilir sabitler (test.mjs kalibrasyonu bunlarla oynar) ----------
  var C = {
    W: 360, H: 640, DT: 1 / 60,
    BASE_R: 14,                 // %100 boyda hitbox = görsel yarıçap
    TS_MIN: 0.03, TS_MAX: 1.8,  // donma ↔ akış
    V_FULL: 420,                // bu hızda (px/s) timeScale = TS_MAX
    MELT_TS: 0.35,              // altında erime
    TS_SMOOTH: 14,
    MAXV: 520, KEY_V: 300,      // fare takibi / klavye hızı
    MELT_RATE: 0.9,             // boyut / sn (durunca)
    DEATH_SIZE: 0.15,
    START_GRACE: 1.2,           // ilk saniyelerde erime yok
    WIGGLE_WIN: 0.45, WIGGLE_MIN_DISP: 24, FAST_WIN: 0.1,
    SCROLL: 150, PX_PER_M: 10, SCORE_PER_M: 5,
    CORE_GAIN: 0.28, CORE_MULT: 0.25, MULT_MAX: 6, CORE_R: 9, CORE_SCORE: 50,
    GRAZE_DIST: 10, GRAZE_BONUS: 25, GRAZE_GROW: 0.04,
    PLAYER_MIN_Y: 90, PLAYER_MAX_Y_PAD: 14,
    // dalga yoğunluğu
    SPACING: [280, 255, 225, 212], HELL_SPACING_MIN: 145, HELL_RAMP: 0.07,
    SPEED_RAMP: 1600, SPEED_RAMP_MAX: 0.5,
    GATE_FIT: [[0.74, 0.86], [0.74, 0.86], [0.64, 0.78], [0.58, 0.72]],
    ROW_GAP: [112, 74, 66, 60],
    LASER_GAP: 72, LASER_WARN: 1.1, LASER_FIRE: 0.55, LASER_OFF: 0.9,
    SNIPER_WARN: 1.1, SNIPER_LOCK: 0.25, NEEDLE_V: 400
  };

  // ---------- RNG / tarih ----------
  function mulberry32(a) {
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    return h >>> 0;
  }
  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function dailySeed(dateStr) { return hashStr('erirsin|' + dateStr); }

  // ---------- Çekirdek dönüşümler ----------
  function clamp(v, a, b) { return v < a ? a : v > b ? b : v; }
  function speedToTimeScale(v) {
    var k = clamp(v / C.V_FULL, 0, 1);
    return C.TS_MIN + (C.TS_MAX - C.TS_MIN) * k;
  }
  function phaseOf(m) { return m < 200 ? 0 : m < 500 ? 1 : m < 900 ? 2 : 3; }
  function hitRadius(size) { return C.BASE_R * size; }

  // ---------- Oyun ----------
  function createGame(opts) {
    opts = opts || {};
    var seed = (opts.seed === undefined ? 12345 : opts.seed) >>> 0;
    var g = {
      seed: seed, mode: opts.mode || 'normal', date: opts.date || null,
      rng: mulberry32(seed),
      t: 0, gt: 0, frame: 0,
      x: C.W / 2, y: C.H * 0.78,
      size: 1, ts: C.TS_MIN, vEff: 0,
      hist: [],
      scroll: 0, distance: 0, score: 0, mult: 1, grazes: 0, coreCount: 0,
      melting: false, dead: false, cause: null,
      haz: [], pick: [],
      nextSpawn: 90,
      events: [],
      hasMoved: false
    };
    // Isınma: başta birkaç enerji çekirdeği
    g.pick.push({ x: C.W * 0.3, y: C.H * 0.45 }, { x: C.W * 0.7, y: C.H * 0.3 });
    return g;
  }

  function speedMul(m) { return 1 + clamp((m - 200) / C.SPEED_RAMP, 0, C.SPEED_RAMP_MAX); }
  function spacing(m) {
    var ph = phaseOf(m);
    if (ph < 3) return C.SPACING[ph];
    return Math.max(C.HELL_SPACING_MIN, C.SPACING[3] - (m - 900) * C.HELL_RAMP);
  }
  function rr(g, a, b) { return a + (b - a) * g.rng(); }

  // ---------- Desenler (her biri adil: her zaman en az bir geçilebilir yol) ----------
  var SPAWN_Y = -50;
  function addCore(g, x, y) { g.pick.push({ x: clamp(x, 16, C.W - 16), y: y }); }

  var P = {
    row: function (g, y, ph) {
      var gw = C.ROW_GAP[ph], spd = speedMul(g.distance);
      var gc = rr(g, gw / 2 + 12, C.W - gw / 2 - 12);
      var step = ph === 0 ? 36 : 30;
      for (var x = 15; x < C.W; x += step) {
        if (Math.abs(x - gc) < gw / 2 + 5) continue;
        g.haz.push({ k: 'bullet', x: x, y: y, vx: 0, vy: (ph === 0 ? 18 : 32) * spd, r: 5 });
      }
      if (g.rng() < (ph === 0 ? 0.7 : 0.35)) addCore(g, gc, y - 34);
      return 0;
    },
    saw: function (g, y, ph) {
      var r = rr(g, 20, 27);
      var x = rr(g, r + 30, C.W - r - 30);
      g.haz.push({ k: 'saw', x: x, y: y, r: r, ang: 0, spin: 2.2, sweep: false });
      if (g.rng() < (ph === 0 ? 0.8 : 0.5)) addCore(g, x, y - r - 22);
      if (ph === 0 && g.rng() < 0.4) {
        var x2 = x < C.W / 2 ? rr(g, x + 110, C.W - 40) : rr(g, 40, x - 110);
        g.haz.push({ k: 'saw', x: clamp(x2, 40, C.W - 40), y: y - 70, r: 20, ang: 0, spin: -2, sweep: false });
      }
      return 0;
    },
    sweep: function (g, y, ph) {
      var spd = speedMul(g.distance);
      g.haz.push({ k: 'saw', x: C.W / 2, y: y, r: 22, ang: 0, spin: 3, sweep: true,
        cx: C.W / 2, amp: C.W / 2 - 40, ph: rr(g, 0, Math.PI * 2), f: rr(g, 1.2, 1.6) * spd });
      if (g.rng() < 0.45) addCore(g, C.W / 2, y - 40);
      return 0;
    },
    xsaw: function (g, y, ph) {
      var spd = speedMul(g.distance), p = rr(g, 0, Math.PI * 2), f = rr(g, 1.1, 1.4) * spd;
      for (var i = 0; i < 2; i++) {
        g.haz.push({ k: 'saw', x: C.W / 2, y: y, r: 21, ang: 0, spin: i ? -3 : 3, sweep: true,
          cx: C.W / 2, amp: C.W / 2 - 38, ph: p + i * Math.PI, f: f });
      }
      if (g.rng() < 0.5) addCore(g, C.W / 2, y - 44);
      return 20;
    },
    fan: function (g, y, ph) {
      var n = ph >= 3 ? 7 : ph === 2 ? 6 : 5;
      g.haz.push({ k: 'emitter', x: rr(g, 60, C.W - 60), y: y, n: n, spread: 0.95,
        v: 120 * speedMul(g.distance), fired: false });
      return 0;
    },
    gate: function (g, y, ph) {
      var fr = C.GATE_FIT[ph];
      var fit = rr(g, fr[0], fr[1]);
      var gw = 2 * C.BASE_R * fit;
      var gc = rr(g, gw / 2 + 34, C.W - gw / 2 - 34);
      g.haz.push({ k: 'gate', x: gc, y: y, gw: gw, th: 12, fit: fit });
      if (g.rng() < 0.85) addCore(g, gc, y - 48);
      return 50;
    },
    laser: function (g, y, ph) {
      var gw = ph >= 3 ? C.LASER_GAP - 10 : C.LASER_GAP;
      g.haz.push({ k: 'laser', x: rr(g, gw / 2 + 20, C.W - gw / 2 - 20), y: y, gw: gw, th: 8,
        st: 'off', t: C.LASER_OFF - 0.45 });
      return 30;
    },
    sniper: function (g, y, ph) {
      g.haz.push({ k: 'sniper', x: rr(g, 40, C.W - 40), y: 14, t: 0, aim: Math.PI / 2 });
      return -spacing(g.distance) * 0.45;
    },
    cores: function (g, y, ph) {
      var n = 2 + Math.floor(g.rng() * 2);
      for (var i = 0; i < n; i++) addCore(g, rr(g, 40, C.W - 40), y - i * 50);
      return -60;
    }
  };

  var TABLE = [
    [['row', 4], ['saw', 4], ['cores', 1.5]],
    [['sweep', 2.4], ['fan', 2.2], ['gate', 2.6], ['row', 1.6], ['saw', 1.2]],
    [['laser', 2], ['xsaw', 2], ['sniper', 2], ['gate', 1.8], ['fan', 1.4], ['sweep', 1], ['row', 0.8]],
    [['laser', 2], ['xsaw', 2], ['sniper', 1.6], ['gate', 2], ['fan', 1.6], ['sweep', 1.2], ['row', 1]]
  ];

  function pickPattern(g, ph) {
    var tb = TABLE[ph], tot = 0, i;
    for (i = 0; i < tb.length; i++) tot += tb[i][1];
    var r = g.rng() * tot;
    for (i = 0; i < tb.length; i++) { r -= tb[i][1]; if (r <= 0) return tb[i][0]; }
    return tb[tb.length - 1][0];
  }

  function spawnPattern(g) {
    var m = g.distance, ph = phaseOf(m);
    var name = pickPattern(g, ph);
    var extra = P[name](g, SPAWN_Y, ph) || 0;
    // Sonsuz cehennem: yoğunluk arttıkça ek keskin nişancı (bloklayıcı değil → yol garantisi bozulmaz)
    if (ph === 3 && name !== 'sniper' && g.rng() < Math.min(0.45, (m - 900) / 1500)) {
      g.haz.push({ k: 'sniper', x: rr(g, 40, C.W - 40), y: 14, t: -0.3, aim: Math.PI / 2 });
    }
    return Math.max(60, spacing(m) + extra);
  }

  // ---------- Tehlike güncelleme (RNG kullanmaz → bot tahmini için klonlanabilir) ----------
  function updateHazards(list, gdt, dy, px, py, ev) {
    var add = null;
    for (var i = 0; i < list.length; i++) {
      var h = list[i];
      switch (h.k) {
        case 'bullet':
          h.x += h.vx * gdt; h.y += h.vy * gdt + dy; break;
        case 'needle':
          h.x += h.vx * gdt; h.y += h.vy * gdt + dy; break;
        case 'saw':
          h.y += dy; h.ang += h.spin * gdt;
          if (h.sweep) { h.ph += h.f * gdt; h.x = h.cx + h.amp * Math.sin(h.ph); }
          break;
        case 'emitter':
          h.y += dy;
          if (!h.fired && h.y >= 40) {
            h.fired = true; h.dead = true;
            add = add || [];
            for (var j = 0; j < h.n; j++) {
              var a = Math.PI / 2 - h.spread + (2 * h.spread) * (j / (h.n - 1));
              add.push({ k: 'bullet', x: h.x, y: h.y, vx: Math.cos(a) * h.v, vy: Math.sin(a) * h.v, r: 5 });
            }
            if (ev) ev.push({ t: 'fan', x: h.x, y: h.y });
          }
          break;
        case 'gate':
          h.y += dy; break;
        case 'laser':
          h.y += dy; h.t += gdt;
          if (h.st === 'off' && h.t >= C.LASER_OFF) { h.st = 'warn'; h.t = 0; if (ev && h.y > -10) ev.push({ t: 'laserWarn' }); }
          else if (h.st === 'warn' && h.t >= C.LASER_WARN) { h.st = 'fire'; h.t = 0; if (ev && h.y > -10) ev.push({ t: 'laserFire' }); }
          else if (h.st === 'fire' && h.t >= C.LASER_FIRE) { h.st = 'off'; h.t = 0; }
          break;
        case 'sniper':
          h.t += gdt;
          if (h.t < C.SNIPER_WARN) h.aim = Math.atan2(py - h.y, px - h.x);
          if (h.t >= C.SNIPER_WARN + C.SNIPER_LOCK) {
            h.dead = true; add = add || [];
            add.push({ k: 'needle', x: h.x, y: h.y, vx: Math.cos(h.aim) * C.NEEDLE_V, vy: Math.sin(h.aim) * C.NEEDLE_V, r: 3, len: 16 });
            if (ev) ev.push({ t: 'sniperFire', x: h.x, y: h.y });
          }
          break;
      }
    }
    if (add) for (var q = 0; q < add.length; q++) list.push(add[q]);
  }

  function rectDist(px, py, x0, y0, x1, y1) {
    var dx = Math.max(x0 - px, 0, px - x1), dy = Math.max(y0 - py, 0, py - y1);
    return Math.sqrt(dx * dx + dy * dy);
  }
  function segDist(px, py, ax, ay, bx, by) {
    var vx = bx - ax, vy = by - ay, wx = px - ax, wy = py - ay;
    var L = vx * vx + vy * vy, t = L > 0 ? clamp((wx * vx + wy * vy) / L, 0, 1) : 0;
    var dx = px - (ax + vx * t), dy = py - (ay + vy * t);
    return Math.sqrt(dx * dx + dy * dy);
  }
  /** Oyuncu merkezinin tehlike yüzeyine uzaklığı (etkisizse Infinity). */
  function hazDist(h, px, py) {
    switch (h.k) {
      case 'bullet': case 'saw':
        return Math.hypot(px - h.x, py - h.y) - h.r;
      case 'needle': {
        var sp = Math.hypot(h.vx, h.vy) || 1;
        return segDist(px, py, h.x, h.y, h.x - h.vx / sp * h.len, h.y - h.vy / sp * h.len) - h.r;
      }
      case 'gate': case 'laser': {
        if (h.k === 'laser' && h.st !== 'fire') return Infinity;
        var y0 = h.y - h.th / 2, y1 = h.y + h.th / 2;
        var l = h.x - h.gw / 2, r = h.x + h.gw / 2;
        return Math.min(rectDist(px, py, -40, y0, l, y1), rectDist(px, py, r, y0, C.W + 40, y1));
      }
    }
    return Infinity;
  }
  function isOff(h) {
    if (h.dead) return true;
    if (h.k === 'sniper') return false;
    return h.y > C.H + 60 || h.x < -60 || h.x > C.W + 60 || h.y < -400;
  }

  // ---------- Etkin hız (Anti-Wiggle) ----------
  function measureSpeed(g, dt) {
    // vPath: son 0.15 sn'deki yol uzunluğu hızı (dönüşleri cezalandırmaz)
    // spread: son 0.45 sn içinde şu anki konuma en uzak nokta → yerinde titreme düşük kalır
    var hs = g.hist, n = hs.length;
    if (n < 2) return 0;
    var now = hs[n - 1], i;
    var winT = (n - 1) * dt;
    var spread = 0, vAge = 0, kMin = Math.round(C.FAST_WIN / dt);
    for (i = 0; i < n - 1; i++) {
      var d = Math.hypot(now[0] - hs[i][0], now[1] - hs[i][1]);
      if (d > spread) spread = d;
      var age = (n - 1 - i);
      if (age >= kMin || i === 0) { var va = d / (age * dt); if (va > vAge) vAge = va; }
    }
    var k = Math.min(n - 1, kMin), path = 0;
    for (i = n - k; i < n; i++) path += Math.hypot(hs[i][0] - hs[i - 1][0], hs[i][1] - hs[i - 1][1]);
    var vPath = path / (k * dt);
    if (winT >= C.WIGGLE_WIN - 1e-6 && spread < C.WIGGLE_MIN_DISP) return spread / winT; // titreme = durmak
    return Math.min(vPath, vAge * 2);
  }

  function die(g, cause) {
    if (g.dead) return;
    g.dead = true; g.cause = cause;
    g.events.push({ t: 'death', cause: cause });
  }

  // ---------- Ana adım ----------
  /** input: {tx,ty} hedef nokta (fare/dokunma) | {dx,dy} yön (klavye) | null (dur). */
  function step(g, input, dt) {
    if (g.dead) return g;
    dt = dt || C.DT;
    g.events.length = 0;
    g.frame++;

    // 1) Oyuncu hareketi (gerçek zamanda; dünya bundan etkilenir)
    var nx = g.x, ny = g.y;
    if (input) {
      if (input.tx !== undefined && input.tx !== null) {
        var ddx = input.tx - g.x, ddy = input.ty - g.y, d = Math.hypot(ddx, ddy), ms = C.MAXV * dt;
        if (d <= ms) { nx = input.tx; ny = input.ty; } else { nx = g.x + ddx / d * ms; ny = g.y + ddy / d * ms; }
      } else if (input.dx || input.dy) {
        var L = Math.hypot(input.dx, input.dy);
        nx = g.x + input.dx / L * C.KEY_V * dt; ny = g.y + input.dy / L * C.KEY_V * dt;
      }
    }
    g.x = clamp(nx, 8, C.W - 8);
    g.y = clamp(ny, C.PLAYER_MIN_Y, C.H - C.PLAYER_MAX_Y_PAD);
    g.hist.push([g.x, g.y]);
    var maxN = Math.round(C.WIGGLE_WIN / dt) + 1;
    while (g.hist.length > maxN) g.hist.shift();

    // 2) Hız → timeScale
    g.vEff = measureSpeed(g, dt);
    var target = speedToTimeScale(g.vEff);
    g.ts += (target - g.ts) * Math.min(1, dt * C.TS_SMOOTH);
    if (g.vEff > 60) g.hasMoved = true;
    var gdt = dt * g.ts;
    g.t += dt; g.gt += gdt;

    // 3) Erime
    g.melting = g.ts < C.MELT_TS && g.t > C.START_GRACE;
    if (g.melting) {
      g.size -= C.MELT_RATE * dt;
      if (g.size <= C.DEATH_SIZE) { g.size = C.DEATH_SIZE; die(g, 'melt'); return g; }
    }

    // 4) Dünya akışı
    var dy = C.SCROLL * gdt;
    g.scroll += dy;
    var dm = dy / C.PX_PER_M;
    g.distance += dm;
    g.score += dm * C.SCORE_PER_M * g.mult;
    var guard = 0;
    while (g.scroll >= g.nextSpawn && guard++ < 4) g.nextSpawn += spawnPattern(g);

    updateHazards(g.haz, gdt, dy, g.x, g.y, g.events);

    // 5) Toplanabilirler
    var hr = hitRadius(g.size), i;
    for (i = g.pick.length - 1; i >= 0; i--) {
      var p = g.pick[i];
      p.y += dy;
      if (Math.hypot(p.x - g.x, p.y - g.y) < hr + C.CORE_R) {
        g.pick.splice(i, 1);
        g.size = Math.min(1, g.size + C.CORE_GAIN);
        g.mult = Math.min(C.MULT_MAX, g.mult + C.CORE_MULT);
        g.coreCount++;
        g.score += C.CORE_SCORE * g.mult;
        g.events.push({ t: 'core', x: p.x, y: p.y });
        hr = hitRadius(g.size);
      } else if (p.y > C.H + 30) g.pick.splice(i, 1);
    }

    // 6) Çarpışma + TEĞET
    for (i = 0; i < g.haz.length; i++) {
      var h = g.haz[i];
      var dd = hazDist(h, g.x, g.y);
      if (dd < hr) { die(g, h.k === 'emitter' ? 'bullet' : h.k); break; }
      if (!h.grazed && g.ts > C.MELT_TS && dd < hr + C.GRAZE_DIST) {
        h.grazed = true;
        g.grazes++;
        g.score += C.GRAZE_BONUS;
        g.size = Math.min(1, g.size + C.GRAZE_GROW);
        g.events.push({ t: 'graze', x: g.x, y: g.y });
      }
    }
    // 7) Temizlik
    for (i = g.haz.length - 1; i >= 0; i--) if (isOff(g.haz[i])) g.haz.splice(i, 1);
    return g;
  }

  // ---------- Paylaşım kartı ----------
  var TXT = {
    tr: {
      title: 'DURURSAN ERİRSİN!', free: 'Serbest', graze: 'Teğet',
      melt: 'Çok düşündün, {m} metrede tamamen eridin!',
      saw: '{m} metrede testereye kafa attın!',
      bullet: '{m} metrede mermiyi göğüsledin!',
      gate: '{m} metrede geçide sığmadın!',
      laser: '{m} metrede lazerle dilimlendin!',
      needle: '{m} metrede keskin nişancı seni avladı!'
    },
    en: {
      title: 'MOVE OR MELT!', free: 'Free', graze: 'Grazes',
      melt: 'Overthought it — fully melted at {m}m!',
      saw: 'Headbutted a saw at {m}m!',
      bullet: 'Took a bullet to the core at {m}m!',
      gate: "Didn't fit the gate at {m}m!",
      laser: 'Sliced by a laser at {m}m!',
      needle: 'Sniped at {m}m!'
    }
  };
  function fmtNum(n, lang) {
    var s = String(Math.floor(n)), sep = lang === 'en' ? ',' : '.', out = '';
    while (s.length > 3) { out = sep + s.slice(-3) + out; s = s.slice(0, -3); }
    return s + out;
  }
  var SEG = [[100, '🟦'], [200, '🟦'], [350, '🟨'], [500, '🟧'], [900, '🟥']];
  function progressBar(m) {
    var out = '', prev = 0, i;
    for (i = 0; i < SEG.length; i++) {
      if (m >= prev) out += SEG[i][1];
      prev = SEG[i][0];
    }
    if (m >= 900) { var extra = Math.min(4, 1 + Math.floor((m - 900) / 200)); for (i = 0; i < extra; i++) out += '🟪'; }
    return out + '💀';
  }
  function result(g) {
    return { distance: Math.floor(g.distance), score: Math.floor(g.score), grazes: g.grazes,
      cores: g.coreCount, cause: g.cause || 'melt', mode: g.mode, date: g.date };
  }
  function shareCard(r, lang) {
    lang = lang === 'en' ? 'en' : 'tr';
    var T = TXT[lang], m = r.distance;
    var tag = r.mode === 'daily' && r.date ? '#' + r.date : '#' + T.free;
    var msg = (T[r.cause] || T.melt).replace('{m}', fmtNum(m, lang));
    return '🔥 ' + T.title + ' ' + tag + '\n' +
      '⚡ ' + fmtNum(m, lang) + 'm | ⭐ ' + fmtNum(r.score, lang) + ' | ❄️ ' + r.grazes + ' ' + T.graze + '\n' +
      progressBar(m) + '\n' +
      '💥 ' + msg;
  }

  return {
    C: C, mulberry32: mulberry32, hashStr: hashStr, todayStr: todayStr, dailySeed: dailySeed,
    speedToTimeScale: speedToTimeScale, phaseOf: phaseOf, hitRadius: hitRadius,
    createGame: createGame, step: step, updateHazards: updateHazards, hazDist: hazDist,
    measureSpeed: measureSpeed, spawnPattern: spawnPattern, patterns: P,
    result: result, shareCard: shareCard, progressBar: progressBar, fmtNum: fmtNum, TXT: TXT
  };
});
