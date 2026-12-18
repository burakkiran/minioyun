/* ZARKOMBO — saf oyun motoru (DOM/Canvas yok).
 * Tarayıcıda: <script defer src="engine.js"> → window.ZKEngine
 * Node'da:    require('./engine.js') veya import E from './engine.js'
 *
 * Taş kodlaması (tek tamsayı, kopyalaması ucuz):
 *   0      = boş
 *   1..6   = zar değeri
 *   7      = Joker
 *   |8     = Altın bayrağı (puanı ×2)
 */
(function (root, factory) {
  'use strict';
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.ZKEngine = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var N = 5, CELLS = 25;
  var JOKER = 7, GOLD = 8;
  var MAX_STEPS = 64;          // tek yerleştirmede en fazla zincir halkası (sonsuz döngü koruması)
  var MAX_GRAVITY_PASSES = 8;  // yerçekimi tekrar sınırı
  var ROUND_COUNT = 8;
  var BASE_MOVES = 20;
  var MAX_RELICS = 5;
  // Denge simülasyonuyla ayarlanmış hedef eğrisi (bkz. test.mjs)
  var TARGETS = [300, 420, 560, 620, 1050, 1450, 1700, 1800];
  var DRAW_WEIGHTS = [30, 26, 20, 13, 7, 4];
  var ODD_WEIGHTS = [34, 0, 26, 0, 12, 0];
  var JOKER_CHANCE = 0.03, GOLD_CHANCE = 0.04;

  // ---------- RNG ----------
  function mulberry32(a) {
    return function () {
      a = (a + 0x6D2B79F5) | 0;
      var t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Durum içinde saklanan (serileştirilebilir) mulberry32 adımı
  function rnd(state, stream) {
    var a = (state.rng[stream] + 0x6D2B79F5) | 0;
    state.rng[stream] = a;
    var t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  function hashString(str) { // FNV-1a 32
    var h = 0x811c9dc5;
    for (var i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193); }
    return h >>> 0;
  }
  function pad2(n) { return (n < 10 ? '0' : '') + n; }
  function dateKey(d) {
    d = d || new Date();
    return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate());
  }
  function dailySeed(key) { return hashString('ZARKOMBO-DAILY-' + key); }

  // ---------- Relikler ----------
  // rarity: C = Sıradan, R = Nadir, E = Efsanevi
  var RELICS = [
    { id: 'capraz_ates', rarity: 'R', icon: '✖️' },
    { id: 'bulasici_kivilcim', rarity: 'R', icon: '⚡' },
    { id: 'zincir_reaktoru', rarity: 'E', icon: '☢️' },
    { id: 'tek_sayi_tarikati', rarity: 'C', icon: '🕯️' },
    { id: 'son_nefes', rarity: 'C', icon: '💨' },
    { id: 'kirik_zar', rarity: 'R', icon: '🎲' },
    { id: 'klon_makinesi', rarity: 'R', icon: '🧬' },
    { id: 'midas_boslugu', rarity: 'E', icon: '👑' },
    { id: 'asiri_yuk', rarity: 'R', icon: '🔋' },
    { id: 'kumarbaz', rarity: 'C', icon: '🃏' },
    { id: 'ayna', rarity: 'R', icon: '🪞' },
    { id: 'fazla_mesai', rarity: 'C', icon: '⏱️' },
    { id: 'kum_saati', rarity: 'C', icon: '⏳' },
    { id: 'yercekimi', rarity: 'R', icon: '🌍' },
    { id: 'kara_delik', rarity: 'E', icon: '🕳️' },
    { id: 'kisa_devre', rarity: 'E', icon: '🔌' },
    { id: 'momentum', rarity: 'C', icon: '🚂' },
    { id: 'bos_alan', rarity: 'C', icon: '🌌' },
    { id: 'kanibal', rarity: 'R', icon: '🦈' },
    { id: 'altin_dokunus', rarity: 'C', icon: '✨' }
  ];
  var RELIC_MAP = {};
  RELICS.forEach(function (r) { RELIC_MAP[r.id] = r; });
  var RARITY_WEIGHT = { C: 60, R: 30, E: 12 };

  // ---------- Yardımcılar ----------
  function val(t) { return t & 7; }
  function isGold(t) { return (t & GOLD) !== 0; }
  function isJoker(t) { return (t & 7) === JOKER; }
  function rc(i) { return [Math.floor(i / N), i % N]; }
  function has(state, id) { return state.relics.indexOf(id) !== -1; }
  function orth(i) {
    var r = Math.floor(i / N), c = i % N, out = [];
    if (r > 0) out.push(i - N);
    if (c > 0) out.push(i - 1);
    if (c < N - 1) out.push(i + 1);
    if (r < N - 1) out.push(i + N);
    return out;
  }
  function neigh(i, diag) {
    if (!diag) return orth(i);
    var r = Math.floor(i / N), c = i % N, out = [];
    for (var dr = -1; dr <= 1; dr++) for (var dc = -1; dc <= 1; dc++) {
      if (!dr && !dc) continue;
      var rr = r + dr, cc = c + dc;
      if (rr >= 0 && rr < N && cc >= 0 && cc < N) out.push(rr * N + cc);
    }
    return out;
  }
  function emptyCount(state) {
    var n = 0;
    for (var i = 0; i < CELLS; i++) if (!state.board[i] && !state.locked[i]) n++;
    return n;
  }

  function makeCtx(state) {
    return {
      diag: has(state, 'capraz_ates'),
      spread: has(state, 'bulasici_kivilcim'),
      square: has(state, 'zincir_reaktoru'),
      odd: has(state, 'tek_sayi_tarikati'),
      lastBreath: has(state, 'son_nefes'),
      broken: has(state, 'kirik_zar'),
      clone: has(state, 'klon_makinesi'),
      midas: has(state, 'midas_boslugu'),
      overload: has(state, 'asiri_yuk'),
      gambler: has(state, 'kumarbaz'),
      mirror: has(state, 'ayna'),
      overtime: has(state, 'fazla_mesai'),
      hourglass: has(state, 'kum_saati'),
      gravity: has(state, 'yercekimi'),
      blackHole: has(state, 'kara_delik'),
      shortCircuit: has(state, 'kisa_devre'),
      momentum: has(state, 'momentum'),
      void: has(state, 'bos_alan'),
      cannibal: has(state, 'kanibal'),
      goldTouch: has(state, 'altin_dokunus')
    };
  }

  // ---------- Torba ----------
  function pickWeighted(weights, r) {
    var sum = 0, i;
    for (i = 0; i < weights.length; i++) sum += weights[i];
    var x = r * sum;
    for (i = 0; i < weights.length; i++) { x -= weights[i]; if (x < 0) return i; }
    return weights.length - 1;
  }
  // Her çekiliş torba akışından TAM 3 sayı tüketir → relikler değişse de sıra hizalı kalır.
  function drawTile(state) {
    var r1 = rnd(state, 'bag'), r2 = rnd(state, 'bag'), r3 = rnd(state, 'bag');
    var luck = has(state, 'kumarbaz') ? 3 : 1;
    if (r1 < JOKER_CHANCE * luck) return JOKER;
    var v = pickWeighted(has(state, 'tek_sayi_tarikati') ? ODD_WEIGHTS : DRAW_WEIGHTS, r2) + 1;
    if (r3 < GOLD_CHANCE * luck) v |= GOLD;
    return v;
  }

  // ---------- Grup bulma ----------
  function isWild(t, V, ctx) {
    var v = t & 7;
    return v === JOKER || (ctx.broken && v === 1 && V !== 1);
  }
  function matches(t, V, ctx) {
    if (!t) return false;
    return (t & 7) === V || isWild(t, V, ctx);
  }
  function minGroupFor(V, ctx) {
    if (V === 6 && ctx.blackHole) return 2;
    return ctx.shortCircuit ? 2 : 3;
  }
  function flood(board, start, V, ctx) {
    var seen = {}, out = [], q = [start];
    seen[start] = true;
    while (q.length) {
      var c = q.shift();
      out.push(c);
      var ns = neigh(c, ctx.diag);
      for (var k = 0; k < ns.length; k++) {
        var n = ns[k];
        if (!seen[n] && matches(board[n], V, ctx)) { seen[n] = true; q.push(n); }
      }
    }
    return out;
  }
  function findGroup(board, i, ctx) {
    var t = board[i];
    if (!t) return null;
    var v = t & 7;
    var wildOrigin = v === JOKER || (ctx.broken && v === 1);
    var cands = wildOrigin ? [6, 5, 4, 3, 2, 1] : [v];
    for (var k = 0; k < cands.length; k++) {
      var V = cands[k];
      var cells = flood(board, i, V, ctx);
      if (wildOrigin) {
        var real = false;
        for (var j = 0; j < cells.length; j++) if ((board[cells[j]] & 7) === V) { real = true; break; }
        if (!real) continue;
      }
      if (cells.length >= minGroupFor(V, ctx)) return { V: V, cells: cells };
    }
    return null;
  }

  // ---------- Yerçekimi ----------
  // Kilitli kareler zemin gibi davranır. Dönüş: [[from,to],...]
  function applyGravity(state) {
    var b = state.board, L = state.locked, moves = [];
    for (var c = 0; c < N; c++) {
      var write = N - 1;
      for (var r = N - 1; r >= 0; r--) {
        var i = r * N + c;
        if (L[i]) { write = r - 1; continue; }
        if (b[i]) {
          if (r !== write) {
            var j = write * N + c;
            b[j] = b[i]; b[i] = 0;
            moves.push([i, j]);
          }
          write--;
        }
      }
    }
    return moves;
  }

  // ---------- Boss ----------
  function bossFor(round) {
    if (round % 4 !== 0) return null;
    return (round / 4) % 2 === 1 ? 'kilit' : 'kisit';
  }
  function targetFor(round) {
    if (round <= ROUND_COUNT) return TARGETS[round - 1];
    var t = TARGETS[ROUND_COUNT - 1] * Math.pow(1.45, round - ROUND_COUNT);
    return Math.round(t / 50) * 50;
  }
  function holdDisabled(state) {
    return has(state, 'fazla_mesai') || state.boss === 'kisit';
  }

  // ---------- Oyun oluşturma ----------
  function createGame(opts) {
    opts = opts || {};
    var mode = opts.mode || 'normal';
    var seedLabel = opts.seed != null ? String(opts.seed) : String(Date.now());
    var seed = typeof opts.seed === 'number' ? (opts.seed >>> 0)
      : (mode === 'daily' ? dailySeed(opts.dateKey || dateKey()) : hashString(seedLabel));
    var state = {
      version: 1,
      mode: mode,
      dateKey: mode === 'daily' ? (opts.dateKey || dateKey()) : null,
      seed: seed,
      rng: { bag: (seed ^ 0xA5A5A5A5) | 0, relic: (seed ^ 0x5F3759DF) | 0, fx: (seed ^ 0x9E3779B9) | 0 },
      maxSteps: opts.maxSteps || MAX_STEPS,
      round: 0, target: 0, boss: null, endless: false, won: false,
      movesMax: 0, movesLeft: 0, roundScore: 0, totalScore: 0, momentum: 0,
      board: new Array(CELLS).fill(0),
      locked: new Array(CELLS).fill(false),
      hand: [0, 0, 0], hold: 0, holdUsed: false,
      relics: [], offers: [], freeRerolls: 0, rerollCount: 0,
      phase: 'play', overReason: null,
      stats: { placements: 0, links: 0, maxChain: 0, explosions: 0, capped: 0, bestPlacement: 0 }
    };
    state.hand = [drawTile(state), drawTile(state), drawTile(state)];
    startRound(state, 1);
    return state;
  }

  function startRound(state, round) {
    state.round = round;
    state.endless = round > ROUND_COUNT;
    state.target = targetFor(round);
    state.boss = bossFor(round);
    state.board = new Array(CELLS).fill(0);
    state.locked = new Array(CELLS).fill(false);
    state.roundScore = 0;
    state.momentum = 0;
    state.holdUsed = false;
    var moves = BASE_MOVES + (has(state, 'fazla_mesai') ? 3 : 0);
    if (state.boss === 'kilit') {
      [6, 8, 12, 16, 18].forEach(function (i) { state.locked[i] = true; });
    } else if (state.boss === 'kisit') {
      moves = Math.ceil(moves * 0.75);
    }
    state.movesMax = moves;
    state.movesLeft = moves;
    state.phase = 'play';
  }

  function cloneState(s) {
    return {
      version: s.version, mode: s.mode, dateKey: s.dateKey, seed: s.seed,
      rng: { bag: s.rng.bag, relic: s.rng.relic, fx: s.rng.fx },
      maxSteps: s.maxSteps, round: s.round, target: s.target, boss: s.boss,
      endless: s.endless, won: s.won, movesMax: s.movesMax, movesLeft: s.movesLeft,
      roundScore: s.roundScore, totalScore: s.totalScore, momentum: s.momentum,
      board: s.board.slice(), locked: s.locked.slice(), hand: s.hand.slice(),
      hold: s.hold, holdUsed: s.holdUsed, relics: s.relics.slice(), offers: s.offers.slice(),
      freeRerolls: s.freeRerolls, rerollCount: s.rerollCount, phase: s.phase, overReason: s.overReason,
      stats: {
        placements: s.stats.placements, links: s.stats.links, maxChain: s.stats.maxChain,
        explosions: s.stats.explosions, capped: s.stats.capped, bestPlacement: s.stats.bestPlacement
      }
    };
  }

  function canPlaceAt(state, cell) {
    return cell >= 0 && cell < CELLS && !state.locked[cell] && !state.board[cell];
  }

  // ---------- Çözümleme (zincir motoru) ----------
  // Deterministik FIFO kuyruğu + adım sınırı. Kuyruğa yalnızca değişen kareler eklenir.
  function resolve(state, origins, ctx, events, flags) {
    var b = state.board;
    var queue = origins.slice();
    var steps = 0, k = 0, points = 0, links = 0, capped = false, created = [];
    var gravityPasses = 0;
    function snap() { return b.slice(); }

    if (ctx.gravity) {
      var mv0 = applyGravity(state);
      if (mv0.length) {
        gravityPasses++;
        events.push({ type: 'gravity', moves: mv0, board: snap() });
        queue = queue.map(function (o) {
          for (var m = 0; m < mv0.length; m++) if (mv0[m][0] === o) return mv0[m][1];
          return o;
        });
      }
    }

    for (;;) {
      while (queue.length) {
        var c = queue.shift();
        var g = findGroup(b, c, ctx);
        if (!g) continue;
        if (steps >= state.maxSteps) { capped = true; break; }
        steps++;
        links++;
        var V = g.V, size = g.cells.length;
        k += 1;
        if (ctx.overload && size >= 5) k += 1;

        var goldMul = 1, j;
        for (j = 0; j < size; j++) if (isGold(b[g.cells[j]])) goldMul = Math.min(8, goldMul * 2);
        var mult = (ctx.square ? k * k : k) * goldMul;
        if (ctx.odd && V % 2 === 1) mult *= 2;
        if (ctx.lastBreath && flags.lastBreath) mult *= 3;
        if (ctx.momentum) { mult *= 1 + state.momentum; state.momentum += 0.25; }
        if (ctx.void) mult *= 1 + emptyCount(state) / 10;

        var newV = V + 1 + (ctx.overload && size >= 5 ? 1 : 0);
        var base, pts, ev;
        if (V === 6 || newV > 6) {
          // ---- Süper Patlama ----
          var radius = ctx.blackHole ? 2 : 1;
          var oc = rc(c), cleared = [], sum = 0, seen = {};
          for (j = 0; j < size; j++) { seen[g.cells[j]] = true; cleared.push(g.cells[j]); }
          for (var dr = -radius; dr <= radius; dr++) for (var dc = -radius; dc <= radius; dc++) {
            var rr = oc[0] + dr, cc = oc[1] + dc;
            if (rr < 0 || rr >= N || cc < 0 || cc >= N) continue;
            var ii = rr * N + cc;
            if (!seen[ii] && b[ii]) { seen[ii] = true; cleared.push(ii); }
          }
          var clearedTiles = [];
          for (j = 0; j < cleared.length; j++) {
            var tv = b[cleared[j]] & 7;
            sum += tv === JOKER ? 6 : tv;
            clearedTiles.push(b[cleared[j]]);
            b[cleared[j]] = 0;
          }
          base = 300 + 20 * sum;
          mult = (mult + 2) * (ctx.blackHole ? 2 : 1);
          if (ctx.shortCircuit) base *= 0.5;
          pts = Math.round(base * mult);
          state.stats.explosions++;
          ev = { type: 'explode', origin: c, group: g.cells.slice(), cells: cleared, tiles: clearedTiles, V: V,
            base: base, mult: mult, points: pts, chain: k, board: snap() };
          events.push(ev);
        } else {
          // ---- Birleşme ----
          base = V * size * 10;
          var eaten = [];
          if (ctx.cannibal) {
            var on = orth(c);
            for (j = 0; j < on.length; j++) {
              var t2 = b[on[j]];
              if (t2 && g.cells.indexOf(on[j]) === -1 && !isJoker(t2) && (t2 & 7) < newV) {
                base += (t2 & 7) * 30;
                eaten.push(on[j]);
              }
            }
          }
          if (ctx.shortCircuit) base *= 0.5;
          pts = Math.round(base * mult);
          var tiles = g.cells.map(function (x) { return b[x]; });
          for (j = 0; j < size; j++) if (g.cells[j] !== c) b[g.cells[j]] = 0;
          for (j = 0; j < eaten.length; j++) b[eaten[j]] = 0;
          var nt = newV;
          if (ctx.goldTouch && rnd(state, 'fx') < 0.25) nt |= GOLD;
          b[c] = nt;
          created.push(nt);
          ev = { type: 'merge', origin: c, cells: g.cells.slice(), tiles: tiles, eaten: eaten, V: V, to: newV, tile: nt,
            base: base, mult: mult, points: pts, chain: k, board: snap() };
          events.push(ev);
          queue.unshift(c);
          if (ctx.spread) {
            var sp = [], on2 = orth(c);
            for (j = 0; j < on2.length; j++) {
              var t3 = b[on2[j]];
              if (t3 && !isJoker(t3) && (t3 & 7) < 6) { b[on2[j]] = ((t3 & 7) + 1) | (t3 & GOLD); sp.push(on2[j]); }
            }
            if (sp.length) {
              var spPts = 25 * sp.length * k; // her yükseltilen taş zincir halkası başına bonus
              points += spPts;
              events.push({ type: 'spread', origin: c, cells: sp, points: spPts, board: snap() });
              for (j = 0; j < sp.length; j++) queue.push(sp[j]);
            }
          }
        }
        points += pts;
      }
      if (capped) break;
      if (ctx.gravity && gravityPasses < MAX_GRAVITY_PASSES) {
        var mv = applyGravity(state);
        if (mv.length) {
          gravityPasses++;
          events.push({ type: 'gravity', moves: mv, board: snap() });
          for (var m2 = 0; m2 < mv.length; m2++) queue.push(mv[m2][1]);
          queue.sort(function (a, z) { return a - z; });
          continue;
        }
      }
      break;
    }
    if (capped) { state.stats.capped++; events.push({ type: 'cap', steps: steps, board: snap() }); }
    return { points: points, links: links, chain: k, capped: capped, created: created, steps: steps };
  }

  // ---------- Hamleler ----------
  function place(state, handIdx, cell) {
    if (state.phase !== 'play') return { ok: false, reason: 'phase' };
    if (handIdx < 0 || handIdx > 2 || !state.hand[handIdx]) return { ok: false, reason: 'hand' };
    if (!canPlaceAt(state, cell)) return { ok: false, reason: 'cell' };
    var ctx = makeCtx(state);
    var events = [];
    var b = state.board;
    var tile0 = state.hand[handIdx];
    var tile = tile0;
    if (ctx.midas && !isJoker(tile)) {
      var iso = true, on = orth(cell);
      for (var i = 0; i < on.length; i++) if (b[on[i]]) iso = false;
      if (iso) tile |= GOLD;
    }
    b[cell] = tile;
    events.push({ type: 'place', cell: cell, tile: tile, board: b.slice() });
    state.hand[handIdx] = drawTile(state);
    state.holdUsed = false;
    var movesBefore = state.movesLeft;
    state.movesLeft--;
    state.stats.placements++;

    var origins = [cell];
    if (ctx.mirror) {
      var p = rc(cell), m = p[0] * N + (N - 1 - p[1]);
      if (m !== cell && canPlaceAt(state, m)) {
        b[m] = tile0;
        events.push({ type: 'mirror', cell: m, tile: tile0, board: b.slice() });
        origins.push(m);
      }
    }

    var res = resolve(state, origins, ctx, events, { lastBreath: movesBefore <= 2 });
    state.roundScore += res.points;
    state.totalScore += res.points;
    state.stats.links += res.links;
    if (res.chain > state.stats.maxChain) state.stats.maxChain = res.chain;
    if (res.points > state.stats.bestPlacement) state.stats.bestPlacement = res.points;

    if (ctx.hourglass && res.links >= 2) {
      state.movesLeft++;
      events.push({ type: 'refund', amount: 1 });
    }
    if (ctx.clone && res.created.length && !state.hold && !holdDisabled(state)) {
      var best = 0;
      for (var c2 = 0; c2 < res.created.length; c2++) if ((res.created[c2] & 7) > (best & 7)) best = res.created[c2] & 7;
      state.hold = best;
      events.push({ type: 'clone', tile: best });
    }

    if (state.roundScore >= state.target) {
      var bonus = state.movesLeft * 25 * state.round;
      state.totalScore += bonus;
      events.push({ type: 'roundClear', round: state.round, bonus: bonus });
      if (state.round === ROUND_COUNT && !state.won) {
        state.won = true;
        events.push({ type: 'victory' });
      }
      state.phase = 'relic';
      state.freeRerolls = 1;
      state.rerollCount = 0;
      genOffers(state);
    } else if (state.movesLeft <= 0) {
      state.phase = 'over'; state.overReason = 'moves';
      events.push({ type: 'gameOver', reason: 'moves' });
    } else if (emptyCount(state) === 0) {
      state.phase = 'over'; state.overReason = 'full';
      events.push({ type: 'gameOver', reason: 'full' });
    }
    return { ok: true, events: events, points: res.points, links: res.links, chain: res.chain, capped: res.capped };
  }

  // Canlı önizleme: durumun kopyasında gerçek hamleyi oynatır.
  function previewPlacement(state, handIdx, cell) {
    if (state.phase !== 'play' || !state.hand[handIdx] || !canPlaceAt(state, cell)) return { valid: false };
    var s = cloneState(state);
    var r = place(s, handIdx, cell);
    var group = [], landing = cell, mirror = -1;
    for (var i = 0; i < r.events.length; i++) {
      var e = r.events[i];
      if (e.type === 'mirror') mirror = e.cell;
      if (e.type === 'gravity' && i <= 2) {
        for (var m = 0; m < e.moves.length; m++) if (e.moves[m][0] === landing) { landing = e.moves[m][1]; break; }
      }
      if ((e.type === 'merge' || e.type === 'explode') && !group.length) group = (e.group || e.cells).slice();
    }
    return { valid: true, group: group, landing: landing, mirror: mirror, points: r.points, links: r.links, chain: r.chain,
      explode: r.events.some(function (e) { return e.type === 'explode'; }) };
  }

  function holdSwap(state, handIdx) {
    if (state.phase !== 'play' || holdDisabled(state) || state.holdUsed) return false;
    if (handIdx < 0 || handIdx > 2 || !state.hand[handIdx]) return false;
    var t = state.hand[handIdx];
    if (state.hold) { state.hand[handIdx] = state.hold; }
    else { state.hand[handIdx] = drawTile(state); }
    state.hold = t;
    state.holdUsed = true;
    return true;
  }

  // ---------- Relik seçimi ----------
  function genOffers(state) {
    var pool = RELICS.filter(function (r) { return !has(state, r.id); });
    var out = [];
    while (out.length < 3 && pool.length) {
      var w = pool.map(function (r) { return RARITY_WEIGHT[r.rarity]; });
      var idx = pickWeighted(w, rnd(state, 'relic'));
      out.push(pool[idx].id);
      pool.splice(idx, 1);
    }
    state.offers = out;
    return out;
  }
  function rerollCost(state) {
    return state.freeRerolls > 0 ? 0 : 150 * state.round * (state.rerollCount + 1);
  }
  function rerollOffers(state) {
    if (state.phase !== 'relic') return false;
    var cost = rerollCost(state);
    if (cost > state.totalScore) return false;
    if (state.freeRerolls > 0) state.freeRerolls--;
    else { state.totalScore -= cost; state.rerollCount++; }
    genOffers(state);
    return true;
  }
  function nextRound(state) {
    state.offers = [];
    startRound(state, state.round + 1);
  }
  function chooseRelic(state, offerIdx, replaceIdx) {
    if (state.phase !== 'relic') return false;
    var id = state.offers[offerIdx];
    if (!id || has(state, id)) return false;
    if (state.relics.length >= MAX_RELICS) {
      if (replaceIdx == null || replaceIdx < 0 || replaceIdx >= state.relics.length) return false;
      state.relics[replaceIdx] = id;
    } else {
      state.relics.push(id);
    }
    nextRound(state);
    return true;
  }
  function skipRelic(state) {
    if (state.phase !== 'relic') return false;
    nextRound(state);
    return true;
  }

  return {
    N: N, CELLS: CELLS, JOKER: JOKER, GOLD: GOLD, MAX_STEPS: MAX_STEPS, MAX_RELICS: MAX_RELICS,
    ROUND_COUNT: ROUND_COUNT, BASE_MOVES: BASE_MOVES, TARGETS: TARGETS,
    RELICS: RELICS, RELIC_MAP: RELIC_MAP,
    mulberry32: mulberry32, hashString: hashString, dateKey: dateKey, dailySeed: dailySeed,
    val: val, isGold: isGold, isJoker: isJoker,
    createGame: createGame, startRound: startRound, cloneState: cloneState,
    place: place, previewPlacement: previewPlacement, holdSwap: holdSwap, holdDisabled: holdDisabled,
    canPlaceAt: canPlaceAt, findGroup: findGroup, makeCtx: makeCtx, drawTile: drawTile,
    genOffers: genOffers, rerollOffers: rerollOffers, rerollCost: rerollCost,
    chooseRelic: chooseRelic, skipRelic: skipRelic, nextRound: nextRound,
    targetFor: targetFor, bossFor: bossFor, emptyCount: emptyCount, applyGravity: applyGravity
  };
});
