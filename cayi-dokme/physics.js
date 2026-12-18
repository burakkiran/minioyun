/* ÇAYI DÖKME! — Fizik motoru
 * DOM'dan bağımsız, sabit adım dt = 1/120, deterministik (mulberry32).
 * Tarayıcıda: window.DS   ·   Node'da: require('./physics.js')
 *
 * Koordinatlar (tepsi çerçevesi):
 *   u  : nesnenin tepsi üzerindeki konumu (m), + = ileri (ekranda sağ)
 *   θ  : tepsi eğimi (rad), + = ön taraf aşağı → nesneler +u yönüne kayar
 *   φ  : sıvı yüzeyinin bardağa göre açısı (rad), + = sıvı ön tarafa yığılmış
 */
(function (root) {
  'use strict';

  var DEG = Math.PI / 180;

  // ---- Ayarlanabilir sabitler (fizik dengesi test.mjs botu ile ayarlandı) ----
  var C = {
    DT: 1 / 120,
    G: 9.81,               // tepsi çerçevesi yerçekimi
    TRAY_L: 0.30,          // tepsi yarı genişliği (m)
    TILT_MAX: 32 * DEG,
    TILT_SMOOTH: 11,       // giriş → tepsi yumuşatma (1/s)
    JUMP_G: 26,            // koşucu (arcade) yerçekimi
    JUMP_V: 8.6,
    COYOTE: 0.08,
    JUMP_BUFFER: 0.12,
    AIR_N: 0.45,           // havadayken kolların yumuşattığı normal kuvvet çarpanı
    SPEED0: 4.6,
    SPEED_K: 0.011,
    SPEED_MAX: 10.5,
    SPEED_LOAD_BONUS: 0.35, // 200 m sonrası her yeni yükte tempo artışı
    SAG_K: 34,             // tepsi sarkma yayı
    SAG_C: 7,              // tepsi sarkma sönümü
    SAG_COM: 16,           // ağırlık merkezi kaçıklığının tepsiyi devirme etkisi
    TRAY_MASS: 0.6,
    GAIT_NOISE: 0.45,      // her adımda el titremesi (rad/s)
    GAIT_SLOSH: 0.35,      // her adımda sıvı titremesi (rad/s)
    SPILL_RATE: 2.4,       // taşma → doluluk kaybı hızı
    CRIT_K: 0.62,          // boşaldıkça taşma eşiği artışı
    LOSE_FILL: 0.20,
    PLAYER_HW: 0.22,       // koşucu yarı genişliği (m)
    REACT: 0.55,           // engel üreticide tepki payı (s)
    MILIM_RAD: 0.035,      // ≈ 2 mm ağız payı
    MILIM_EDGE: 0.012,     // ≈ 5 px kenar payı
    MILIM_BONUS: 50
  };
  C.AIR_TIME = 2 * C.JUMP_V / C.JUMP_G;

  // ---- RNG ----
  function mulberry32(a) {
    a = a >>> 0;
    return function () {
      a = (a + 0x6D2B79F5) >>> 0;
      var t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function hashStr(s) {
    var h = 2166136261 >>> 0;
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
    h ^= h >>> 13; h = Math.imul(h, 0x5bd1e995); h ^= h >>> 15;
    return h >>> 0;
  }
  function dailySeed(dateStr) { return hashStr('cayi-dokme:' + dateStr); }
  function todayStr(d) {
    d = d || new Date();
    var m = d.getMonth() + 1, day = d.getDate();
    return d.getFullYear() + '-' + (m < 10 ? '0' : '') + m + '-' + (day < 10 ? '0' : '') + day;
  }
  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function sgn(x) { return x > 0 ? 1 : x < 0 ? -1 : 0; }

  // ---- Yük tanımları ----
  var KINDS = {
    tea:    { m: 0.25, r: 0.030, mus: 0.42, muk: 0.30, tipRatio: 0.80, tipDv: 1.55, windK: 1.0, liquid: true,  w: 10, z: 0.10, crit0: 0.40, h: 0.105 },
    sugar:  { m: 0.50, r: 0.046, mus: 0.24, muk: 0.15, tipRatio: 2.0,  tipDv: 9.0,  windK: 1.35, liquid: false, w: 0,  z: 0,    crit0: 0,    h: 0.075 },
    coffee: { m: 0.34, r: 0.034, mus: 0.60, muk: 0.45, tipRatio: 0.56, tipDv: 1.15, windK: 0.8, liquid: true,  w: 13, z: 0.14, crit0: 0.46, h: 0.085 }
  };
  // Yük çizelgesi: mesafe → tür
  function loadAt(threshold) {
    if (threshold === 50) return 'tea';
    if (threshold === 100) return 'sugar';
    if (threshold === 150) return 'coffee';
    return 'tea';
  }
  var MAX_ITEMS = 8;

  function speedAt(dist, extraLoads) {
    var v = C.SPEED0 + dist * C.SPEED_K + (extraLoads || 0) * C.SPEED_LOAD_BONUS;
    return Math.min(C.SPEED_MAX, v);
  }
  function extraLoadsAt(dist) { return dist >= 200 ? Math.floor((dist - 200) / 50) + 1 : 0; }
  function minGap(v) { return v * (C.AIR_TIME + C.REACT) + 0.5; }

  // ---- Engel üretici (adil) ----
  var OB = {
    curb:   { h: 0.28, jump: true },
    cat:    { h: 0.45, jump: true },
    puddle: { h: 0.0,  jump: true },
    door:   { h: 1.00, jump: true },
    wind:   { h: 0,    jump: false }
  };

  function makeCourse(seed) {
    return { rng: mulberry32(seed ^ 0xC0FFEE), nextX: 0, lastJumpEnd: 0, lastWindEnd: -99, list: [], id: 0, first: true };
  }

  function pickType(c, x) {
    var r = c.rng();
    var wts = [['curb', 1.0], ['cat', 1.0]];
    if (x > 30) wts.push(['wind', 0.75]);
    if (x > 45) wts.push(['puddle', 0.8]);
    if (x > 75) wts.push(['door', 0.7]);
    var sum = 0, i;
    for (i = 0; i < wts.length; i++) sum += wts[i][1];
    r *= sum;
    for (i = 0; i < wts.length; i++) { r -= wts[i][1]; if (r <= 0) return wts[i][0]; }
    return wts[wts.length - 1][0];
  }

  function genCourse(c, upTo) {
    while (c.nextX < upTo) {
      var x, type, o;
      if (c.first) {
        c.first = false;
        x = 13 + c.rng() * 3;
        type = 'curb';
      } else {
        x = c.nextX;
        type = pickType(c, x);
      }
      var v = speedAt(x, extraLoadsAt(x)) + 0.2;
      if (type === 'wind') {
        if (x < c.lastWindEnd + 6) { c.nextX = c.lastWindEnd + 6; continue; }
        var len = 7 + c.rng() * 4;
        var str = Math.min(5.6, 3.3 + x * 0.008);
        o = { id: c.id++, type: 'wind', x: x, w: len, h: 0, jump: false, dir: c.rng() < 0.5 ? -1 : 1, strength: str };
        c.lastWindEnd = x + len;
        c.list.push(o);
        // rüzgar sırasında engel: 120 m sonrasında izin var (kombo)
        if (x > 120) c.nextX = x + 2 + c.rng() * len;
        else c.nextX = x + len + 2;
        c.nextX = Math.max(c.nextX, c.lastJumpEnd + minGap(v));
        continue;
      }
      // zıplama engelleri: önceki zıplama engeline en az minGap
      var need = c.lastJumpEnd + minGap(v);
      if (x < need) x = need;
      var w;
      if (type === 'curb') w = 0.5;
      else if (type === 'cat') w = 0.7;
      else if (type === 'puddle') w = 1.5 + c.rng() * 0.7;
      else w = 0.3;
      o = { id: c.id++, type: type, x: x, w: w, h: OB[type].h, jump: true, hit: false, cleared: false };
      if (type === 'cat') { o.sleep = c.rng() < 0.35; o.phase = c.rng() * 6.28; o.flee = 0; }
      c.list.push(o);
      c.lastJumpEnd = x + w;
      var range = x < 40 ? 3 : 3 + 9 * Math.max(0.25, 1 - x / 400);
      c.nextX = x + w + minGap(v) + c.rng() * range;
    }
  }

  function catOffset(o, t) { return o.sleep || o.flee ? 0 : 0.28 * Math.sin(o.phase + t * 1.6); }

  // ---- Oyun oluştur ----
  function createGame(opts) {
    opts = opts || {};
    var seed = (opts.seed == null ? 12345 : opts.seed) >>> 0;
    var g = {
      seed: seed, mode: opts.mode || 'normal', date: opts.date || null,
      t: 0, dist: 0, v: C.SPEED0, y: 0, vy: 0, grounded: true, coyote: 0, jumpBuf: 0,
      tiltIn: 0, sag: 0, dsag: 0, nMul: 1, stepPhase: 0, stumble: 0, slipping: false,
      items: [], nextLoad: 50, extraLoads: 0, teaCount: 0,
      course: makeCourse(seed), noise: mulberry32(seed ^ 0x9E3779B9),
      wind: 0, windDir: 0, windOb: null,
      lastCause: 'drift', lastCauseT: -99,
      milim: 0, bonus: 0, segs: [], events: [],
      dead: false, deadT: 0, death: null, nextOrdinal: 1
    };
    addItem(g, 'tea', 0);
    genCourse(g.course, 60);
    return g;
  }

  function emit(g, e) { g.events.push(e); if (g.events.length > 300) g.events.splice(0, 100); }

  function addItem(g, kind, pos) {
    var k = KINDS[kind];
    var it = {
      kind: kind, n: kind === 'tea' ? ++g.teaCount : 0, ord: g.nextOrdinal++,
      m: k.m, r: k.r, mus: k.mus, muk: k.muk, tipRatio: k.tipRatio, tipDv: k.tipDv, windK: k.windK,
      liquid: k.liquid, w: k.w, z: k.z, crit0: k.crit0, h: k.h,
      u: 0, du: 0, phi: 0, dphi: 0, fill: 1, state: 'ok', tipT: 0, lean: 0,
      armLiq: false, armEdge: false, milimCd: 0, fallT: 0
    };
    if (pos == null) pos = freeSpot(g, it.r);
    it.u = pos;
    g.items.push(it);
    return it;
  }

  function freeSpot(g, r) {
    var L = C.TRAY_L - r - 0.01, best = 0, bestD = -1;
    for (var i = 0; i <= 40; i++) {
      var p = -L + (2 * L) * i / 40;
      var d = 1e9;
      for (var j = 0; j < g.items.length; j++) {
        var o = g.items[j];
        d = Math.min(d, Math.abs(o.u - p) - o.r - r);
      }
      d -= Math.abs(p) * 0.15; // merkeze yakın tercih
      if (d > bestD) { bestD = d; best = p; }
    }
    return best;
  }

  function setCause(g, c) { g.lastCause = c; g.lastCauseT = g.t; }
  function markSeg(g, level) {
    var i = Math.floor(g.dist / 10);
    var cur = g.segs[i] || 0;
    if (level > cur) g.segs[i] = level;
  }

  /** Darbe: dv = tepsiye göre hız değişimi (+ ileri), dphi = sıvı açısal tekme, ds = sarkma tekmesi, rnd = rastgele saçılım */
  function shock(g, dv, dphi, ds, rnd) {
    var nz = g.noise;
    g.dsag += ds;
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.state !== 'ok') continue;
      var kick = dv + (nz() * 2 - 1) * rnd;
      // statik sürtünmenin darbe sırasında soğurduğu kısım
      var absorb = it.muk * C.G * 0.05;
      var eff = Math.abs(kick) > absorb ? kick - sgn(kick) * absorb : 0;
      if (Math.abs(kick) > it.tipDv) { it.state = 'tipped'; it.fallDir = sgn(kick) || 1; continue; }
      it.du += eff;
      if (it.liquid) {
        var dir = sgn(kick) || sgn(it.phi) || (nz() < 0.5 ? -1 : 1);
        it.dphi += dir * dphi * (0.8 + nz() * 0.4);
      }
    }
  }

  function trayAngle(g) { return g.tiltIn + g.sag; }

  /** inp: { tilt: -1..1, jump: bool } */
  function step(g, inp) {
    var DT = C.DT;
    if (g.dead) { g.deadT += DT; return g; }
    inp = inp || {};
    g.t += DT;

    // --- giriş ---
    var target = clamp(+inp.tilt || 0, -1, 1) * C.TILT_MAX;
    g.tiltIn += (target - g.tiltIn) * (1 - Math.exp(-C.TILT_SMOOTH * DT));
    if (inp.jump) g.jumpBuf = C.JUMP_BUFFER; else g.jumpBuf -= DT;

    // --- koşucu ---
    var vT = speedAt(g.dist, g.extraLoads);
    if (g.stumble > 0) { g.stumble -= DT; vT *= 0.55; }
    g.v += (vT - g.v) * (1 - Math.exp(-4 * DT));
    var prevDist = g.dist;
    g.dist += g.v * DT;

    if (g.grounded) {
      g.coyote = C.COYOTE;
    } else g.coyote -= DT;

    if (g.jumpBuf > 0 && g.coyote > 0 && g.y <= 0.001) {
      g.vy = C.JUMP_V; g.grounded = false; g.coyote = 0; g.jumpBuf = 0;
      emit(g, { type: 'jump' });
      shock(g, -0.05, 0.8, -0.6, 0.06);
    }
    if (!g.grounded) {
      g.vy -= C.JUMP_G * DT;
      g.y += g.vy * DT;
      g.nMul = C.AIR_N;
      if (g.y <= 0) {
        var impact = -g.vy;
        g.y = 0; g.vy = 0; g.grounded = true; g.nMul = 1.9;
        emit(g, { type: 'land', v: impact });
        var inPud = inPuddle(g);
        var k = impact / C.JUMP_V;
        shock(g, 0, 1.9 * k, (g.noise() * 2 - 1) * 1.3 * k, 0.16 * k);
        if (g.t - g.lastCauseT > 0.9) setCause(g, 'landing');
        if (inPud) slip(g, 2.2);
      }
    } else {
      g.nMul += (1 - g.nMul) * (1 - Math.exp(-14 * DT));
    }

    // --- adımlar ---
    if (g.grounded) {
      var prevPh = g.stepPhase;
      g.stepPhase += g.v * DT / 1.15;
      g.nMul = g.nMul + 0.10 * Math.sin(g.stepPhase * Math.PI * 2) * 0.12;
      if (Math.floor(g.stepPhase) !== Math.floor(prevPh)) {
        emit(g, { type: 'step', slip: g.slipping });
        var nz = g.noise;
        g.dsag += (nz() * 2 - 1) * C.GAIT_NOISE;
        for (var s = 0; s < g.items.length; s++) {
          var it0 = g.items[s];
          if (it0.liquid && it0.state === 'ok') it0.dphi += (nz() * 2 - 1) * C.GAIT_SLOSH;
        }
        if (g.slipping) slip(g, 1);
      }
    }

    // --- engeller ---
    genCourse(g.course, g.dist + 60);
    var list = g.course.list, px0 = g.dist - C.PLAYER_HW, px1 = g.dist + C.PLAYER_HW;
    g.slipping = false;
    var windNow = 0, windDir = 0, windOb = null;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.x + o.w < g.dist - 20) { list.splice(i, 1); i--; continue; }
      if (o.x > g.dist + 30) break;
      if (o.type === 'wind') {
        if (!o.warned && g.dist >= o.x - g.v * 1.2) { o.warned = true; emit(g, { type: 'windWarn', dir: o.dir }); }
        if (g.dist >= o.x && g.dist <= o.x + o.w) {
          var p = (g.dist - o.x) / o.w;
          var env = Math.min(1, p * 6, (1 - p) * 6);
          windNow = o.strength * env; windDir = o.dir; windOb = o;
          if (!o.started) { o.started = true; emit(g, { type: 'windStart', dir: o.dir }); }
          setCause(g, 'wind');
        }
        continue;
      }
      if (o.type === 'cat' && !o.meowed && o.x - g.dist < g.v * 1.3) { o.meowed = true; emit(g, { type: 'meow', id: o.id }); }
      if (o.type === 'door' && !o.opened && o.x - g.dist < 7) { o.opened = true; o.openT = g.t; emit(g, { type: 'door', id: o.id }); }
      var ox = o.x + (o.type === 'cat' ? catOffset(o, g.t) : 0);
      var overlap = px1 > ox && px0 < ox + o.w;
      if (o.type === 'puddle') {
        if (overlap && g.grounded) {
          g.slipping = true;
          if (!o.hit) { o.hit = true; setCause(g, 'puddle'); markSeg(g, 1); emit(g, { type: 'splash' }); slip(g, 1.6); }
          setCause(g, 'puddle');
        }
        if (!overlap && px0 >= ox + o.w && !o.cleared) { o.cleared = true; }
        continue;
      }
      if (overlap && !o.hit && !o.cleared && g.y < o.h) {
        o.hit = true; markSeg(g, 1);
        if (o.type === 'curb') {
          setCause(g, 'curbHit'); emit(g, { type: 'hit', what: 'curb' });
          g.stumble = 0.45; g.v *= 0.7;
          shock(g, 1.2, 6.5, 4.5, 0.2);
        } else if (o.type === 'cat') {
          setCause(g, 'catHit'); emit(g, { type: 'hit', what: 'cat', id: o.id });
          o.flee = 1; o.fleeT = g.t;
          var sd = g.noise() < 0.5 ? -1 : 1;
          g.stumble = 0.35;
          shock(g, sd * 1.05, 7.0, sd * 5.0, 0.35);
        } else if (o.type === 'door') {
          setCause(g, 'doorHit'); emit(g, { type: 'hit', what: 'door' });
          g.stumble = 0.7; g.v *= 0.4;
          shock(g, 1.35, 9.0, 6.0, 0.25);
        }
      }
      if (!o.hit && !o.cleared && px0 > ox + o.w) {
        o.cleared = true;
        if (!g.grounded || g.y > 0) setCause(g, o.type === 'cat' ? 'catJump' : o.type === 'door' ? 'doorJump' : 'curbJump');
        emit(g, { type: 'clear', what: o.type });
      }
    }
    if (windOb !== g.windOb && !windOb) emit(g, { type: 'windEnd' });
    g.wind = windNow; g.windDir = windDir; g.windOb = windOb;

    // --- tepsi sarkması (ağırlık merkezi geri beslemesi) ---
    var mSum = C.TRAY_MASS, mu = 0;
    for (var a = 0; a < g.items.length; a++) {
      var ia = g.items[a];
      if (ia.state === 'ok') { mSum += ia.m; mu += ia.m * ia.u; }
    }
    var com = mu / mSum;
    var dds = -C.SAG_K * g.sag - C.SAG_C * g.dsag + C.SAG_COM * com;
    g.dsag += dds * DT;
    g.sag += g.dsag * DT;
    g.sag = clamp(g.sag, -0.5, 0.5);

    // --- nesneler ---
    var th = trayAngle(g), cth = Math.cos(th), sth = Math.sin(th);
    var N = C.G * cth * g.nMul;
    for (var b = 0; b < g.items.length; b++) {
      var it = g.items[b];
      if (it.state !== 'ok') { it.fallT += DT; continue; }
      it.milimCd -= DT;
      var windA = g.wind * g.windDir * it.windK * cth;
      var aDrive = C.G * sth + windA;
      var acc;
      if (Math.abs(it.du) < 1e-3) {
        if (Math.abs(aDrive) <= it.mus * N) { acc = 0; it.du = 0; }
        else acc = aDrive - it.muk * N * sgn(aDrive);
        it.du += acc * DT;
      } else {
        acc = aDrive - it.muk * N * sgn(it.du);
        var nd = it.du + acc * DT;
        if (sgn(nd) !== sgn(it.du) && Math.abs(aDrive) <= it.mus * N) { nd = 0; }
        it.du = nd;
      }
      it.u += it.du * DT;

      // statik devrilme
      var ratio = Math.abs(aDrive) / Math.max(0.5, C.G * cth);
      it.lean = clamp(ratio / it.tipRatio, 0, 1.2) * sgn(aDrive);
      if (ratio > it.tipRatio) it.tipT += DT; else it.tipT = Math.max(0, it.tipT - DT * 2);
      if (it.tipT > 0.14) { it.state = 'tipped'; it.fallDir = sgn(aDrive) || 1; continue; }

      // sıvı çalkalanması (yay-sönümleyici sarkaç)
      if (it.liquid) {
        var Neff = Math.max(2.5, N);
        var phiEq = Math.atan2(C.G * sth - acc * 0.9 + windA * 0.12, Neff);
        var w = it.w * Math.sqrt(Math.max(0.35, g.nMul));
        var ddphi = -w * w * (it.phi - phiEq) - 2 * it.z * w * it.dphi;
        it.dphi += ddphi * DT;
        it.phi += it.dphi * DT;
        var crit = it.crit0 + C.CRIT_K * (1 - it.fill);
        var ap = Math.abs(it.phi), margin = crit - ap;
        if (margin < 0) {
          var amt = C.SPILL_RATE * (-margin) * DT * (1 + Math.abs(it.dphi) * 0.25);
          it.fill -= amt;
          emit(g, { type: 'spill', idx: b, amt: amt, dir: sgn(it.phi) });
          it.armLiq = false;
          markSeg(g, 1);
          if (ap > crit + 0.3) { it.phi = sgn(it.phi) * (crit + 0.3); it.dphi *= 0.5; }
        } else if (margin < C.MILIM_RAD && ap > 0.2) {
          it.armLiq = true;
        } else if (it.armLiq && ap < crit * 0.5) {
          it.armLiq = false;
          if (it.milimCd <= 0) milimHit(g, b, 'liquid');
        }
        if (it.fill < C.LOSE_FILL) { it.state = 'spilled'; continue; }
      }
    }

    // --- nesne çarpışmaları (1B) ---
    var ok = [];
    for (var q = 0; q < g.items.length; q++) if (g.items[q].state === 'ok') ok.push(g.items[q]);
    ok.sort(function (A, B) { return A.u - B.u; });
    for (var it2 = 0; it2 < 2; it2++) {
      for (var j = 0; j + 1 < ok.length; j++) {
        var A = ok[j], B = ok[j + 1];
        var ov = A.r + B.r - (B.u - A.u);
        if (ov > 0) {
          var tm = A.m + B.m;
          A.u -= ov * B.m / tm; B.u += ov * A.m / tm;
          var rel = A.du - B.du;
          if (rel > 0) {
            var vc = (A.m * A.du + B.m * B.du) / tm, e = 0.25;
            A.du = vc - e * (A.du - vc) * 1; B.du = vc - e * (B.du - vc);
            if (rel > 0.15) {
              emit(g, { type: 'clink', v: rel });
              if (A.liquid) A.dphi += rel * 3; if (B.liquid) B.dphi -= rel * 3;
            }
          }
        }
      }
    }
    // kenar kontrolü + milim
    for (var e2 = 0; e2 < ok.length; e2++) {
      var I = ok[e2];
      var edge = C.TRAY_L - Math.abs(I.u) - I.r;
      if (Math.abs(I.u) > C.TRAY_L - I.r * 0.3) { I.state = 'fell'; I.fallDir = sgn(I.u); continue; }
      if (edge < C.MILIM_EDGE) I.armEdge = true;
      else if (I.armEdge && Math.abs(I.u) < C.TRAY_L * 0.6) {
        I.armEdge = false;
        if (I.milimCd <= 0) milimHit(g, g.items.indexOf(I), 'edge');
      }
    }

    // --- yeni yük ---
    if (g.dist >= g.nextLoad) {
      var thr = g.nextLoad;
      g.nextLoad += 50;
      var alive = 0;
      for (var z = 0; z < g.items.length; z++) if (g.items[z].state === 'ok') alive++;
      if (alive < MAX_ITEMS) {
        var kind = loadAt(thr);
        var nit = addItem(g, kind);
        emit(g, { type: 'addItem', kind: kind, idx: g.items.indexOf(nit), at: thr });
      }
      if (thr >= 200) g.extraLoads++;
    }

    // --- ölüm ---
    for (var d = 0; d < g.items.length; d++) {
      var D = g.items[d];
      if (D.state !== 'ok') {
        var fail = D.state === 'fell' ? 'fall' : D.state === 'tipped' ? 'tip' : 'spill';
        var cause = (g.t - g.lastCauseT < 2.0) ? g.lastCause : 'drift';
        if (cause === 'landing' && g.t - g.lastCauseT > 1.2) cause = 'drift';
        g.dead = true;
        g.death = { cause: cause, fail: fail, item: { kind: D.kind, n: D.n }, idx: d, dist: g.dist };
        markSeg(g, 2);
        emit(g, { type: 'death', idx: d, fail: fail });
        break;
      }
    }
    if (!g.segs[Math.floor(g.dist / 10)]) g.segs[Math.floor(g.dist / 10)] = g.segs[Math.floor(g.dist / 10)] || 0;
    void prevDist;
    return g;
  }

  function slip(g, k) {
    var nz = g.noise, d = nz() < 0.5 ? -1 : 1;
    g.dsag += d * 2.2 * k;
    for (var i = 0; i < g.items.length; i++) {
      var it = g.items[i];
      if (it.state !== 'ok') continue;
      it.du += (nz() * 2 - 1) * 0.12 * k;
      if (it.liquid) it.dphi += (nz() * 2 - 1) * 1.6 * k;
    }
  }

  function inPuddle(g) {
    var list = g.course.list;
    for (var i = 0; i < list.length; i++) {
      var o = list[i];
      if (o.type === 'puddle' && g.dist + C.PLAYER_HW > o.x && g.dist - C.PLAYER_HW < o.x + o.w) return true;
    }
    return false;
  }

  function milimHit(g, idx, kind) {
    var it = g.items[idx];
    if (!it) return;
    it.milimCd = 1.2;
    g.milim++;
    g.bonus += C.MILIM_BONUS;
    emit(g, { type: 'milim', idx: idx, kind: kind });
  }

  function score(g) { return Math.floor(g.dist) + g.bonus; }
  function aliveCount(g) { var n = 0; for (var i = 0; i < g.items.length; i++) if (g.items[i].state === 'ok' || g.dead) n++; return n; }

  // ---- Paylaşım kartı ----
  function shareText(g, lang, I18) {
    var t = function (k) { return I18.t(lang, k); };
    var tag = g.mode === 'daily' ? '#' + g.date : '#' + t('freeMode');
    var m = Math.floor(g.dist);
    var cnt = g.items.length;
    var mil = lang === 'en' ? (g.milim + ' Close call' + (g.milim === 1 ? '' : 's')) : (g.milim + ' Milim');
    var line1 = t('shareTitle') + ' ' + tag + ' | 🏃 ' + m + 'm | 🫖 ' + cnt + ' ' + (lang === 'en' && cnt === 1 ? 'Glass' : t('shareGlass')) + ' | 😱 ' + mil;
    var nSeg = Math.max(1, Math.floor(g.dist / 10) + 1);
    var per = Math.ceil(nSeg / 20);
    var sq = '';
    for (var i = 0; i < nSeg; i += per) {
      var lv = 0;
      for (var j = i; j < Math.min(nSeg, i + per); j++) lv = Math.max(lv, g.segs[j] || 0);
      sq += lv === 2 ? '🟥' : lv === 1 ? '🟨' : '🟩';
    }
    var line3 = '💥 ' + I18.deathText(lang, g.death);
    return line1 + '\n' + sq + '\n' + line3;
  }

  var api = {
    C: C, KINDS: KINDS, OB: OB, mulberry32: mulberry32, hashStr: hashStr, dailySeed: dailySeed, todayStr: todayStr,
    createGame: createGame, step: step, addItem: addItem, shock: shock, trayAngle: trayAngle,
    genCourse: genCourse, makeCourse: makeCourse, minGap: minGap, speedAt: speedAt, extraLoadsAt: extraLoadsAt,
    catOffset: catOffset, score: score, aliveCount: aliveCount, shareText: shareText
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.DS = api;
})(typeof self !== 'undefined' ? self : this);
