/* YARIL! / SPLIT CORE! — DOM'suz deterministik oyun motoru (dt = 1/60, mulberry32).
   Tarayıcıda window.YarilEngine, Node'da module.exports olarak kullanılır. */
(function (root, factory) {
  'use strict';
  var Y = factory();
  if (typeof module === 'object' && module.exports) module.exports = Y;
  else root.YarilEngine = Y;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var DT = 1 / 60;
  var C = {
    DT: DT,
    W: 360, CX: 180, R: 18, SEP_MAX: 130,
    SPLIT_SPEED: 520, SPLIT_ACC: 6000, SNAP_ACC: 6500, SNAP_VMAX: 1600,
    CRUSH_MIN_SEP: 55, GOLD_SEP: 97.5, CRYSTAL_R: 12, GOLD_R: 14,
    MILIM: 8, MILIM_PTS: 25, CRUSH_PTS: 100,
    M: 10,                       // 10 birim = 1 metre
    V0: 250, VK: 0.18, VK2: 0.1, VMAX: 660,
    SAW_R: 36, CLAMP_G: 40, TWIN_C: 20, TWIN_O: 130, TWIN_FROM_M: 250, LASER_HW: 2,
    REACT: 0.16,
    PH_FACTOR: [1.6, 1.3, 1.3, 1.15],
    PH_MIN: [0.95, 0.6, 0.55, 0.45],
    AHEAD: 1500, FIRST_S: 300,
    HIT_STOP: 0.045,
    MULTS: [1, 2, 4, 8]
  };

  /* ---------- RNG & seed ---------- */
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
    for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619) >>> 0; }
    return h >>> 0;
  }
  function todayStr(d) {
    d = d || new Date();
    var p = function (n) { return (n < 10 ? '0' : '') + n; };
    return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate());
  }
  function dailySeed(date) { return hashStr('yaril:' + date); }

  /* ---------- Tempo ---------- */
  function speedAt(m) {
    if (m < 800) return C.V0 + C.VK * m;
    return Math.min(C.VMAX, C.V0 + C.VK * 800 + C.VK2 * (m - 800));
  }
  function phaseAt(m) { return m < 150 ? 0 : m < 400 ? 1 : m < 800 ? 2 : 3; }

  /* ---------- Ayrılma / birleşme fiziği ---------- */
  function newBody() { return { sep: 0, vSep: 0, closing: false, snapFrom: 0 }; }
  function copyBody(b) { return { sep: b.sep, vSep: b.vSep, closing: b.closing, snapFrom: b.snapFrom }; }
  // Bir kare ilerletir. Merkezde çarpışma olursa çarpışmanın başladığı açıklığı (snapFrom) döndürür, yoksa 0.
  function stepBody(b, held) {
    var impact = 0;
    if (held) {
      if (b.vSep < 0) b.vSep = 0;          // mıknatıs kopar, anında açılmaya başlar
      b.vSep = Math.min(C.SPLIT_SPEED, b.vSep + C.SPLIT_ACC * DT);
      b.closing = false;
    } else {
      if (!b.closing && b.sep > 0.01) { b.closing = true; b.snapFrom = b.sep; }
      if (b.vSep > 0) b.vSep = 0;
      b.vSep = Math.max(-C.SNAP_VMAX, b.vSep - C.SNAP_ACC * DT);
    }
    b.sep += b.vSep * DT;
    if (b.sep >= C.SEP_MAX) { b.sep = C.SEP_MAX; if (b.vSep > 0) b.vSep = 0; }
    if (b.sep <= 0) {
      b.sep = 0;
      if (b.closing) impact = Math.max(b.snapFrom, 0.001);
      b.vSep = 0; b.closing = false;
    }
    return impact;
  }
  // Bırakıldığında sep'ten merkeze çarpışma süresi (sürekli yaklaşım).
  function snapTime(sep, v0) {
    v0 = Math.min(v0 || 0, 0);
    return (v0 + Math.sqrt(v0 * v0 + 2 * C.SNAP_ACC * sep)) / C.SNAP_ACC;
  }
  function openTime(from, to) {
    if (to <= from) return 0;
    var accT = C.SPLIT_SPEED / C.SPLIT_ACC, accD = 0.5 * C.SPLIT_SPEED * accT;
    var d = to - from;
    if (d <= accD) return Math.sqrt(2 * d / C.SPLIT_ACC);
    return accT + (d - accD) / C.SPLIT_SPEED;
  }

  /* ---------- Geometri: her yarım bir D şekli (yarım daire) ----------
     Sol yarımın düz kenarı x = CX - sep'te, gövdesi sola şişer; sağ yarım aynası.
     Oyuncu y = 0'da; nesneler rel (ileri = +) y'sinde. */
  var R = C.R;
  function distPointHalf(px, py, fx, dir) {
    var lx = (px - fx) * dir;
    if (lx >= 0) return Math.max(0, Math.sqrt(lx * lx + py * py) - R);
    var gy = Math.abs(py) - R; if (gy < 0) gy = 0;
    return Math.sqrt(lx * lx + gy * gy);
  }
  function distRectHalf(x0, x1, y0, y1, fx, dir) {
    var a = (x0 - fx) * dir, b = (x1 - fx) * dir, t;
    if (a > b) { t = a; a = b; b = t; }
    if (b < 0) {
      var gy = Math.max(0, y0 - R, -R - y1);
      return Math.sqrt(b * b + gy * gy);
    }
    var qx = a > 0 ? a : 0;
    var qy = y0 > 0 ? y0 : (y1 < 0 ? y1 : 0);
    return Math.max(0, Math.sqrt(qx * qx + qy * qy) - R);
  }
  var BEST = 0, BSIDE = 0;
  function acc(d, side) { if (d < BEST) { BEST = d; BSIDE = side; } }
  function rectBoth(x0, x1, y0, y1, sep) {
    acc(distRectHalf(x0, x1, y0, y1, C.CX - sep, -1), -1);
    acc(distRectHalf(x0, x1, y0, y1, C.CX + sep, 1), 1);
  }
  function circBoth(x, y, r, sep) {
    acc(distPointHalf(x, y, C.CX - sep, -1) - r, -1);
    acc(distPointHalf(x, y, C.CX + sep, 1) - r, 1);
  }
  function corrG(o, u) { return o.gB + o.gA * Math.cos(2 * Math.PI * u / o.lam); }
  // Engelin iki yarıma en yakın mesafesi (<= 0 çarpışma). lastSide: -1 sol, +1 sağ.
  function objDist(o, rel, sep) {
    BEST = Infinity; BSIDE = 0;
    var W = C.W, CX = C.CX;
    switch (o.k) {
      case 'saw': circBoth(CX, rel, o.r, sep); break;
      case 'circ': circBoth(o.x, rel, o.r, sep); break;
      case 'cry': circBoth(CX, rel, o.r, sep); break;
      case 'clamp':
        rectBoth(0, CX - o.g, rel - o.h, rel + o.h, sep);
        rectBoth(CX + o.g, W, rel - o.h, rel + o.h, sep); break;
      case 'twin':
        rectBoth(CX - o.c, CX + o.c, rel - o.h, rel + o.h, sep);
        rectBoth(0, CX - o.o, rel - o.h, rel + o.h, sep);
        rectBoth(CX + o.o, W, rel - o.h, rel + o.h, sep); break;
      case 'laser':
        for (var i = 0; i < o.d.length; i++) {
          var d = o.d[i];
          rectBoth(CX - d - C.LASER_HW, CX - d + C.LASER_HW, rel - o.h, rel + o.h, sep);
          rectBoth(CX + d - C.LASER_HW, CX + d + C.LASER_HW, rel - o.h, rel + o.h, sep);
        }
        break;
      case 'rect': rectBoth(o.x0, o.x1, rel - o.h, rel + o.h, sep); break;
      case 'corr': {
        var y0 = Math.max(rel - o.h, -R), y1 = Math.min(rel + o.h, R);
        if (y1 < y0) break;
        var gmin = Infinity;
        for (var j = 0; j <= 4; j++) {
          var yy = y0 + (y1 - y0) * j / 4;
          var g = corrG(o, yy - (rel - o.h));
          if (g < gmin) gmin = g;
        }
        rectBoth(0, CX - gmin, y0, y1, sep);
        rectBoth(CX + gmin, W, y0, y1, sep);
        break;
      }
    }
    objDist.side = BSIDE;
    return BEST;
  }
  objDist.side = 0;

  function needOf(o) { return o.gold ? C.GOLD_SEP : C.CRUSH_MIN_SEP; }
  // Bir engel için güvenli açıklık aralıkları (rel = 0, en kötü an).
  function safeIntervals(o) {
    var out = [], start = -1;
    for (var s = 0; s <= C.SEP_MAX + 1e-9; s += 0.5) {
      var ok = objDist(o, 0, s) >= 1;
      if (ok && start < 0) start = s;
      if (!ok && start >= 0) { out.push([start, s - 0.5]); start = -1; }
    }
    if (start >= 0) out.push([start, C.SEP_MAX]);
    return out;
  }
  // fromSet aralıklarından toSet'e geçmek için gereken en kısa fiziksel süre.
  function moveTime(fromSet, toSet) {
    var best = Infinity;
    for (var i = 0; i < fromSet.length; i++) for (var j = 0; j < toSet.length; j++) {
      var a = fromSet[i], b = toSet[j];
      if (Math.min(a[1], b[1]) - Math.max(a[0], b[0]) >= 4) return 0;
      // hedef yukarıdaysa (ya da sınırda değiyorsa) açıl, aşağıdaysa birleş
      var t = b[0] >= a[0] ? openTime(a[1], b[0] + 2) : snapTime(Math.max(0, a[0] - b[1] + 2));
      if (t < best) best = t;
    }
    return best;
  }

  /* ---------- Parkur üretici ---------- */
  var KIND_CAUSE = { saw: 'saw', clamp: 'clamp', twin: 'twin', laser: 'laser', corr: 'corr', cry: 'crystal', rect: 'wall', circ: 'wall' };

  function mk(st, k, p) {
    var o = { id: ++st.gen.id, k: k, s: 0, h: 0, done: false, passed: false, minD: Infinity };
    for (var key in p) o[key] = p[key];
    if (k === 'cry') {
      o.r = o.gold ? C.GOLD_R : C.CRYSTAL_R; o.h = o.r;
      o.setIn = [[needOf(o), C.SEP_MAX]]; o.setOut = [[0, 4]];
    } else if (k === 'corr') {
      o.setIn = [[0, o.gB + o.gA - R - 2]]; o.setOut = o.setIn;
    } else {
      o.setIn = safeIntervals(o); o.setOut = o.setIn;
    }
    return o;
  }

  var PATTERNS = {
    cry: function (st, r) { return [mk(st, 'cry', {})]; },
    gold: function (st, r) { return [mk(st, 'cry', { gold: true })]; },
    saw: function (st, r) { return [mk(st, 'saw', { r: C.SAW_R, h: C.SAW_R })]; },
    clamp: function (st, r) { return [mk(st, 'clamp', { g: C.CLAMP_G, h: 30 + Math.floor(r() * 45) })]; },
    twin: function (st, r) { return [mk(st, 'twin', { c: C.TWIN_C, o: C.TWIN_O, h: 14 + Math.floor(r() * 9) })]; },
    laser: function (st, r) {
      var opts = [[64], [52], [82], [44, 100]];
      return [mk(st, 'laser', { d: opts[Math.floor(r() * opts.length)], h: 50 + Math.floor(r() * 60) })];
    },
    dbl: function (st, r) { return { tight: true, list: [mk(st, 'cry', {}), mk(st, 'cry', {})] }; },
    triple: function (st, r) { return { tight: true, list: [mk(st, 'cry', {}), mk(st, 'cry', {}), mk(st, 'cry', { gold: true })] }; },
    sawcry: function (st, r) { return { tight: true, list: PATTERNS.saw(st, r).concat(PATTERNS.cry(st, r)) }; },
    sawgold: function (st, r) { return { tight: true, list: PATTERNS.saw(st, r).concat(PATTERNS.gold(st, r)) }; },
    clampcry: function (st, r) { return { tight: true, list: PATTERNS.clamp(st, r).concat(PATTERNS.cry(st, r)) }; },
    twincry: function (st, r) { return { tight: true, list: PATTERNS.twin(st, r).concat(PATTERNS.cry(st, r)) }; },
    lasercry: function (st, r) { return { tight: true, list: PATTERNS.laser(st, r).concat(PATTERNS.cry(st, r)) }; },
    sawclamp: function (st, r) { return { tight: true, list: PATTERNS.saw(st, r).concat(PATTERNS.clamp(st, r)) }; },
    sawtwin: function (st, r) { return { tight: true, list: PATTERNS.saw(st, r).concat(PATTERNS.twin(st, r)) }; },
    corr: 'special'
  };
  var POOLS = [
    { cry: 3, saw: 2, clamp: 2, dbl: 0.6 },
    { cry: 1.6, saw: 1.4, clamp: 1.4, twin: 1.3, dbl: 2, gold: 1, twincry: 1 },
    { cry: 1, saw: 1, clamp: 1, twin: 1.1, dbl: 1.2, gold: 1, sawcry: 2, laser: 2, lasercry: 1, corr: 1.2, clampcry: 1, sawclamp: 1, twincry: 0.8 },
    { cry: 0.8, saw: 0.8, clamp: 0.8, twin: 1.2, dbl: 1.2, gold: 1, sawcry: 2, sawgold: 0.8, laser: 1.6, lasercry: 1.2, corr: 1.2, clampcry: 1, sawclamp: 1, sawtwin: 1, twincry: 1, triple: 1 }
  ];
  var SCRIPT = ['cry', 'clamp', 'saw'];

  var TWIN_PATS = { twin: 1, twincry: 1, sawtwin: 1 };
  // İkiz orta geçit desenleri yalnızca TWIN_FROM_M metreden sonra.
  function poolAt(phase, m) {
    var pool = POOLS[phase];
    if (m >= C.TWIN_FROM_M) return pool;
    var out = {};
    for (var k in pool) if (!TWIN_PATS[k]) out[k] = pool[k];
    return out;
  }
  function pick(pool, r) {
    var tot = 0, k;
    for (k in pool) tot += pool[k];
    var x = r() * tot;
    for (k in pool) { x -= pool[k]; if (x <= 0) return k; }
    return k;
  }

  function fairGapT(prevOut, o, tight, phase) {
    var t = moveTime(prevOut, o.setIn) + C.REACT;
    if (o.k === 'cry') t += snapTime(needOf(o));
    if (tight) return t;
    return Math.max(t * C.PH_FACTOR[phase], C.PH_MIN[phase]);
  }

  function place(st, o, tight, phase) {
    var g = st.gen;
    if (g.end === null) { o.s = C.FIRST_S; }
    else {
      var v = speedAt((g.end + 200) / C.M);
      var gap = v * fairGapT(g.prevOut, o, tight, phase) + 2 * R;
      o.s = g.end + gap + o.h;
    }
    if (!isFinite(o.s)) throw new Error('YARIL: geçersiz yerleşim (' + o.k + ')');
    g.end = o.s + o.h; g.prevOut = o.setOut;
    o.fairV = speedAt((o.s - o.h) / C.M);
    st.objs.push(o); st.course.push(o);
  }

  function placeCorridor(st, r, phase) {
    var g = st.gen;
    var v = speedAt((g.end + 400) / C.M);
    var lam = Math.max(420, v * 1.25);
    var n = phase >= 3 && r() < 0.5 ? 3 : 2;
    var o = mk(st, 'corr', { gB: 78, gA: 46, lam: lam, h: n * lam / 2 });
    place(st, o, false, phase);
    var near = o.s - o.h;
    for (var i = 1; i < n; i++) {
      var s = near + i * lam;
      var e = (phase >= 2 && r() < 0.5) ? mk(st, 'saw', { r: C.SAW_R, h: C.SAW_R }) : mk(st, 'cry', {});
      e.s = s; e.inCorr = o.id; e.fairV = speedAt(s / C.M);
      st.objs.push(e); st.course.push(e);
    }
  }

  function genPattern(st) {
    var g = st.gen, r = g.rng;
    var m = (g.end === null ? 0 : g.end) / C.M;
    var phase = phaseAt(m);
    var name = g.n < SCRIPT.length ? SCRIPT[g.n] : pick(poolAt(phase, m), r);
    g.n++;
    if (name === 'corr') { placeCorridor(st, r, phase); return; }
    var res = PATTERNS[name](st, r);
    var list = Array.isArray(res) ? res : res.list, tight = !Array.isArray(res);
    for (var i = 0; i < list.length; i++) {
      list[i].pat = name;
      place(st, list[i], tight && i > 0, phase);
    }
  }

  function extendCourse(st, until) { while (st.gen.end === null || st.gen.end < until) genPattern(st); }
  function ensureCourse(st) {
    if (st.noGen) return;
    while (st.gen.end === null || st.gen.end < st.ps + C.AHEAD) genPattern(st);
  }

  /* ---------- Oyun durumu ---------- */
  function createGame(opts) {
    opts = opts || {};
    var seed = opts.seed >>> 0;
    var st = {
      seed: seed, mode: opts.mode || 'normal', date: opts.date || null,
      frame: 0, ps: 0, v: C.V0, dist: 0, score: 0, bonus: 0,
      body: newBody(), held: false,
      combo: 0, mult: 1, maxMult: 1, crushes: 0, golds: 0, milims: 0, escapes: 0,
      dead: false, cause: null, side: 0, hitStop: 0,
      objs: [], course: [], events: [],
      noGen: !!opts.noGen,
      gen: { rng: mulberry32(seed), end: null, prevOut: [[0, 4]], n: 0, id: 0 }
    };
    ensureCourse(st);
    return st;
  }

  function die(st, cause, side) {
    if (st.dead) return;
    st.dead = true; st.cause = cause; st.side = side;
    st.events.push({ t: 'death', cause: cause, side: side, dist: st.dist });
  }

  // Ezme hizası: şimdi bırakılırsa ezilecek kristal var mı? (hedef parantezi altın parlar)
  function crushReady(st) {
    var b = st.body;
    if (b.sep < C.CRUSH_MIN_SEP - 0.01 && !b.closing) return null;
    var from = b.closing ? b.snapFrom : b.sep;
    var t = b.closing ? snapTime(b.sep, b.vSep) : snapTime(b.sep);
    for (var i = 0; i < st.objs.length; i++) {
      var o = st.objs[i];
      if (o.k !== 'cry' || o.done) continue;
      var relAt = (o.s - st.ps) - st.v * t;
      if (Math.abs(relAt) <= R + o.r && from >= needOf(o) - 0.01) return o;
    }
    return null;
  }

  function step(st, held) {
    st.events.length = 0;
    if (st.dead) return st;
    st.frame++;
    var b = st.body;
    if (held && !st.held) st.events.push({ t: 'split' });
    if (!held && st.held && b.sep > 2) st.events.push({ t: 'release', sep: b.sep });
    st.held = !!held;
    var impact = stepBody(b, st.held);

    st.v = speedAt(st.ps / C.M);
    st.ps += st.v * DT;
    st.dist = st.ps / C.M;
    ensureCourse(st);

    var objs = st.objs, i, o, rel, d;
    if (impact > 0) {
      var crushed = 0;
      for (i = 0; i < objs.length; i++) {
        o = objs[i];
        if (o.k !== 'cry' || o.done) continue;
        rel = o.s - st.ps;
        if (Math.abs(rel) <= R + o.r) {
          if (impact >= needOf(o) - 0.01) {
            o.done = true; o.crushed = true; crushed++;
            st.combo++; st.crushes++;
            if (o.gold) st.golds++;
            st.mult = C.MULTS[Math.min(st.combo - 1, C.MULTS.length - 1)];
            if (st.mult > st.maxMult) st.maxMult = st.mult;
            var pts = C.CRUSH_PTS * st.mult * (o.gold ? 3 : 1);
            st.bonus += pts;
            st.hitStop = C.HIT_STOP;
            st.events.push({ t: 'crush', gold: !!o.gold, mult: st.mult, combo: st.combo, pts: pts, rel: rel });
          } else {
            die(st, 'crystal', 0);
          }
        }
      }
      st.events.push({ t: 'clap', str: impact / C.SEP_MAX, crush: crushed > 0, strong: impact >= C.CRUSH_MIN_SEP });
    }

    for (i = 0; i < objs.length && !st.dead; i++) {
      o = objs[i];
      if (o.done) continue;
      rel = o.s - st.ps;
      if (o.k === 'cry') {
        if (rel < -(R + o.r)) {
          o.done = true; o.escaped = true; st.escapes++;
          if (st.combo > 0) st.events.push({ t: 'escape', combo: st.combo });
          st.combo = 0; st.mult = 1;
          continue;
        }
        if (rel > R + o.r) continue;
        d = objDist(o, rel, b.sep);
        if (d < 0 && !(b.closing && b.snapFrom >= needOf(o) - 0.01)) die(st, 'crystal', objDist.side);
        continue;
      }
      if (Math.abs(rel) <= o.h + R) {
        d = objDist(o, rel, b.sep);
        if (d < 0.01) { die(st, KIND_CAUSE[o.k] || 'wall', objDist.side); break; }
        if (d < o.minD) { o.minD = d; o.minSide = objDist.side; }
      } else if (rel < -(o.h + R) && !o.passed) {
        o.passed = true; o.done = true;
        if (o.minD < C.MILIM) {
          st.milims++; st.bonus += C.MILIM_PTS;
          st.events.push({ t: 'milim', side: o.minSide, pts: C.MILIM_PTS });
        }
      }
    }
    // temizlik
    if (st.frame % 30 === 0) {
      st.objs = objs.filter(function (q) { return (q.s - st.ps) > -(q.h + 300); });
    }
    st.score = Math.floor(st.dist) + st.bonus;
    return st;
  }

  /* ---------- Paylaşım kartı ---------- */
  var CAUSE_TXT = {
    tr: {
      saw: '{m}m\'de merkez testeresine çarptın!', clamp: '{m}m\'de yan kıskaca takıldın!',
      twin: '{m}m\'de ikiz orta geçitte sıkıştın!', laser: '{m}m\'de lazer kapısında yandın!',
      corr: '{m}m\'de nefes alan koridora sürtündün!', crystal: '{m}m\'de kristale erken kapandın!',
      wall: '{m}m\'de duvara çarptın!'
    },
    en: {
      saw: 'Shredded by the center saw at {m}m!', clamp: 'Caught by a side clamp at {m}m!',
      twin: 'Squeezed in the twin gate at {m}m!', laser: 'Fried by a laser gate at {m}m!',
      corr: 'Scraped the breathing corridor at {m}m!', crystal: 'Snapped shut on a crystal too early at {m}m!',
      wall: 'Hit a wall at {m}m!'
    }
  };
  function causeText(cause, m, lang) {
    var t = (CAUSE_TXT[lang] || CAUSE_TXT.tr)[cause] || CAUSE_TXT[lang].wall;
    return t.replace('{m}', m);
  }
  function progressRow(m) {
    var n = Math.min(10, Math.floor(m / 100)), s = '';
    for (var i = 0; i < n; i++) s += i < 2 ? '🟦' : i === 2 ? '🟨' : i === 3 ? '🟧' : i < 8 ? '🟥' : '🟪';
    return s + '💥';
  }
  function shareCard(res, lang) {
    lang = lang === 'en' ? 'en' : 'tr';
    var m = Math.floor(res.dist);
    var tag = res.date ? '#' + res.date : (lang === 'en' ? '#Endless' : '#Normal');
    var l1 = '⚡ ' + (lang === 'en' ? 'SPLIT CORE!' : 'YARIL!') + ' ' + tag;
    var l2 = '🚀 ' + m + 'm | 💎 ' + res.crushes + (lang === 'en' ? ' Crush' : ' Ezme') +
      ' | 🔥 ' + (lang === 'en' ? 'Max' : 'Maks') + ' ×' + res.maxMult;
    return [l1, l2, progressRow(m), '💥 ' + causeText(res.cause || 'wall', m, lang)].join('\n');
  }

  return {
    C: C, DT: DT, mulberry32: mulberry32, hashStr: hashStr, todayStr: todayStr, dailySeed: dailySeed,
    speedAt: speedAt, phaseAt: phaseAt, newBody: newBody, copyBody: copyBody, stepBody: stepBody,
    snapTime: snapTime, openTime: openTime, objDist: objDist, needOf: needOf, safeIntervals: safeIntervals,
    moveTime: moveTime, fairGapT: fairGapT, createGame: createGame, step: step, crushReady: crushReady,
    mk: mk, extendCourse: extendCourse, shareCard: shareCard, causeText: causeText, progressRow: progressRow, KIND_CAUSE: KIND_CAUSE
  };
});
