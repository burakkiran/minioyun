/* Canvas çizimi — stilize 3/4 kuşbakışı asansör kabini (devicePixelRatio keskinliğinde). */
(function (root) {
  'use strict';
  var E = root.AsansorEngine, C = E.CONFIG;
  var YS = 0.85; // 3/4 görünüm için y basıklığı

  function Renderer(canvas) {
    this.cv = canvas; this.ctx = canvas.getContext('2d');
    this.L = null; this.pattern = null; this.shake = 0;
  }

  Renderer.prototype.resize = function () {
    var r = this.cv.getBoundingClientRect(), dpr = Math.min(3, root.devicePixelRatio || 1);
    var w = Math.max(1, Math.round(r.width)), h = Math.max(1, Math.round(r.height));
    this.cv.width = Math.round(w * dpr); this.cv.height = Math.round(h * dpr);
    var u = Math.min(w / 10.8, h / 11.4);
    var B = 2.3 * u, F = 0.6 * u, totalH = B + 10 * YS * u + F;
    var cx = w / 2, top = (h - totalH) / 2;
    this.L = { w: w, h: h, dpr: dpr, u: u, cx: cx, wallTop: top, floorTop: top + B, B: B, F: F, floorBot: top + B + 10 * YS * u };
    this.pattern = null;
  };

  Renderer.prototype.toScreen = function (x, y) {
    var L = this.L; return { x: L.cx + x * L.u, y: L.floorTop + (y + 5) * YS * L.u };
  };
  Renderer.prototype.toWorld = function (sx, sy) {
    var L = this.L; return { x: (sx - L.cx) / L.u, y: (sy - L.floorTop) / (YS * L.u) - 5 };
  };
  /** Ekrandaki baş konumu (oyuncu bakış yönü bu noktaya göre hesaplanır). */
  Renderer.prototype.headScreen = function (x, y, big) {
    var s = this.toScreen(x, y); return { x: s.x, y: s.y - (big ? 1.05 : 0.95) * this.L.u };
  };

  function carpet(ctx, u) {
    var c = document.createElement('canvas'), n = Math.max(8, Math.round(u * 1.2));
    c.width = c.height = n;
    var g = c.getContext('2d');
    g.fillStyle = '#7a2e33'; g.fillRect(0, 0, n, n);
    g.fillStyle = '#86363b';
    g.beginPath(); g.moveTo(n / 2, n * 0.12); g.lineTo(n * 0.88, n / 2); g.lineTo(n / 2, n * 0.88); g.lineTo(n * 0.12, n / 2); g.closePath(); g.fill();
    g.fillStyle = '#e0b15a'; g.globalAlpha = 0.5;
    g.beginPath(); g.arc(n / 2, n / 2, n * 0.07, 0, 7); g.fill();
    return ctx.createPattern(c, 'repeat');
  }

  // ------------------------------------------------------------------ ana çizim
  Renderer.prototype.draw = function (st, view) {
    var ctx = this.ctx, L = this.L, u = L.u, t = view.time;
    if (!L) return;
    ctx.setTransform(L.dpr, 0, 0, L.dpr, 0, 0);
    ctx.clearRect(0, 0, L.w, L.h);
    ctx.save();
    if (this.shake > 0) { ctx.translate((Math.random() - 0.5) * this.shake, (Math.random() - 0.5) * this.shake); this.shake *= 0.9; if (this.shake < 0.3) this.shake = 0; }

    var x0 = L.cx - 5 * u, x1 = L.cx + 5 * u;
    // dış çerçeve (kabin gövdesi)
    rr(ctx, x0 - 0.45 * u, L.wallTop - 0.2 * u, 10.9 * u, L.floorBot - L.wallTop + L.F + 0.3 * u, 0.4 * u);
    ctx.fillStyle = '#3b3f46'; ctx.fill();

    this.drawBackWall(st, view);
    // zemin
    if (!this.pattern) this.pattern = carpet(ctx, u);
    ctx.fillStyle = this.pattern; ctx.fillRect(x0, L.floorTop, 10 * u, L.floorBot - L.floorTop);
    // yumuşak tavan ışığı
    var lg = ctx.createRadialGradient(L.cx, L.floorTop + 3 * u, u, L.cx, L.floorTop + 4 * u, 8 * u);
    lg.addColorStop(0, 'rgba(255,230,170,0.28)'); lg.addColorStop(1, 'rgba(0,0,0,0.25)');
    ctx.fillStyle = lg; ctx.fillRect(x0, L.floorTop, 10 * u, L.floorBot - L.floorTop);
    // yan duvar pervazları
    ctx.fillStyle = '#a77b4f'; ctx.fillRect(x0, L.floorTop, 0.25 * u, L.floorBot - L.floorTop); ctx.fillRect(x1 - 0.25 * u, L.floorTop, 0.25 * u, L.floorBot - L.floorTop);
    ctx.fillStyle = '#c8a06a'; ctx.fillRect(x0 + 0.25 * u, L.floorTop, 0.06 * u, L.floorBot - L.floorTop); ctx.fillRect(x1 - 0.31 * u, L.floorTop, 0.06 * u, L.floorBot - L.floorTop);

    // bakış konileri (zemine yansır)
    ctx.save();
    ctx.beginPath(); ctx.rect(x0, L.wallTop + L.B * 0.35, 10 * u, L.floorBot - L.wallTop - L.B * 0.35); ctx.clip();
    for (var i = 0; i < st.passengers.length; i++) this.drawCone(st, st.passengers[i]);
    if (!st.player.phone) this.drawPlayerCone(st);
    ctx.restore();

    // karakterler (derinlik sıralı)
    var list = st.passengers.slice().sort(function (a, b) { return a.y - b.y; });
    var drawnPlayer = false, self = this;
    list.forEach(function (p) {
      if (!drawnPlayer && p.y > st.player.y) { self.drawPlayer(st, view); drawnPlayer = true; }
      self.drawPassenger(st, p, view);
    });
    if (!drawnPlayer) this.drawPlayer(st, view);

    this.drawLasers(st, view);
    this.drawFront(st, view);
    this.drawFx(view);

    // ışık kırpması (Kat 22) & kararan ekran
    if (st.stuck > 0) {
      var fl = (Math.sin(t * 37) + Math.sin(t * 23.3)) > 0.9 ? 0.55 : 0.18 + Math.random() * 0.1;
      ctx.fillStyle = 'rgba(10,10,20,' + fl + ')'; ctx.fillRect(0, 0, L.w, L.h);
    }
    if (view.flash > 0) { ctx.fillStyle = 'rgba(255,255,255,' + view.flash + ')'; ctx.fillRect(0, 0, L.w, L.h); }
    ctx.restore();
  };

  // ------------------------------------------------------------------ arka duvar, ayna, LED
  Renderer.prototype.drawBackWall = function (st, view) {
    var ctx = this.ctx, L = this.L, u = L.u, x0 = L.cx - 5 * u;
    var g = ctx.createLinearGradient(0, L.wallTop, 0, L.floorTop);
    g.addColorStop(0, '#c9ccd2'); g.addColorStop(1, '#9aa0a8');
    ctx.fillStyle = g; ctx.fillRect(x0, L.wallTop, 10 * u, L.B);
    // panel çizgileri
    ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1;
    for (var i = 1; i < 5; i++) { ctx.beginPath(); ctx.moveTo(x0 + i * 2 * u, L.wallTop); ctx.lineTo(x0 + i * 2 * u, L.floorTop); ctx.stroke(); }
    // tutamak
    ctx.fillStyle = '#d9b36a'; ctx.fillRect(x0 + 0.3 * u, L.floorTop - 0.45 * u, 9.4 * u, 0.12 * u);

    var mx0 = L.cx - C.MIRROR_X * u, mw = 2 * C.MIRROR_X * u, my = L.wallTop + 0.95 * u, mh = L.B - 1.25 * u;
    this.mirrorRect = { x: mx0, y: my, w: mw, h: mh };
    if (st.mirror) {
      var mg = ctx.createLinearGradient(mx0, my, mx0 + mw, my + mh);
      mg.addColorStop(0, '#dfe9f3'); mg.addColorStop(0.5, '#a9bccf'); mg.addColorStop(1, '#e6eef6');
      rr(ctx, mx0, my, mw, mh, 0.12 * u); ctx.fillStyle = mg; ctx.fill();
      ctx.lineWidth = 0.08 * u; ctx.strokeStyle = '#8c6a3c'; ctx.stroke();
      // yansımalar
      ctx.save(); rr(ctx, mx0, my, mw, mh, 0.12 * u); ctx.clip();
      var self = this;
      var all = st.passengers.map(function (p) { return { x: p.x, y: p.y, p: p }; }).concat([{ x: st.player.x, y: st.player.y, pl: true }]);
      all.sort(function (a, b) { return b.y - a.y; });
      all.forEach(function (o) {
        var depth = (o.y - C.MIRROR_Y) / 10; // 0 yakın .. 1 uzak
        var sx = L.cx + o.x * u * (1 - depth * 0.35), sy = my + mh * (0.95 - depth * 0.35), r = u * (0.32 - depth * 0.12);
        ctx.globalAlpha = 0.55 - depth * 0.25;
        ctx.fillStyle = o.pl ? '#3b82c4' : E.TYPES[o.p.type].color;
        ctx.beginPath(); ctx.ellipse(sx, sy + r * 1.5, r * 1.3, r * 0.9, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#f1c9a5'; ctx.beginPath(); ctx.arc(sx, sy, r, 0, 7); ctx.fill();
        if (!o.pl && o.p.contact > 0 && o.p.via === 'mirror') { ctx.globalAlpha = 1; ctx.strokeStyle = '#ff2d55'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r * 1.4, 0, 7); ctx.stroke(); }
      });
      ctx.globalAlpha = 1;
      // parıltı şeridi
      var sh = ((view.time * 0.35) % 1.6) - 0.3;
      var sg = ctx.createLinearGradient(mx0 + sh * mw - 0.6 * u, 0, mx0 + sh * mw + 0.6 * u, 0);
      sg.addColorStop(0, 'rgba(255,255,255,0)'); sg.addColorStop(0.5, 'rgba(255,255,255,0.7)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
      ctx.fillStyle = sg; ctx.fillRect(mx0, my, mw, mh);
      ctx.restore();
      // "AYNA" yıldız parıltıları
      for (var k = 0; k < 3; k++) {
        var a = (view.time * 2 + k * 2.1) % 3;
        if (a < 0.6) star(ctx, mx0 + mw * (0.15 + k * 0.35), my + mh * (0.25 + (k % 2) * 0.4), u * 0.22 * Math.sin(a / 0.6 * Math.PI));
      }
    } else {
      rr(ctx, mx0, my, mw, mh, 0.12 * u); ctx.fillStyle = 'rgba(255,255,255,0.12)'; ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.12)'; ctx.lineWidth = 1; ctx.stroke();
    }

    // LED kat göstergesi
    var pw = 2.6 * u, ph = 0.72 * u, px = L.cx - pw / 2, py = L.wallTop + 0.12 * u;
    rr(ctx, px, py, pw, ph, 0.12 * u); ctx.fillStyle = '#120708'; ctx.fill();
    ctx.lineWidth = 0.06 * u; ctx.strokeStyle = '#555'; ctx.stroke();
    var moving = !st.stop && !(st.stuck > 0);
    var arrow = moving ? (Math.floor(view.time * 3) % 2 ? '▲' : '△') : (st.stuck > 0 ? '!' : '■');
    ctx.font = '700 ' + Math.round(ph * 0.62) + 'px "Courier New", monospace';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = '#ff2a2a'; ctx.shadowBlur = 0.25 * u; ctx.fillStyle = '#ff3b30';
    ctx.fillText(arrow + ' ' + st.floor, L.cx, py + ph / 2 + 1);
    ctx.shadowBlur = 0;
  };

  // ------------------------------------------------------------------ ön duvar / kapılar
  Renderer.prototype.drawFront = function (st, view) {
    var ctx = this.ctx, L = this.L, u = L.u, x0 = L.cx - 5 * u, y = L.floorBot;
    ctx.fillStyle = '#6d727b'; ctx.fillRect(x0 - 0.45 * u, y, 10.9 * u, L.F + 0.1 * u);
    var dw = 4.4 * u, dx = L.cx - dw / 2, open = st.door;
    // koridor ışığı
    if (open > 0.01) {
      var hg = ctx.createLinearGradient(0, y, 0, y + L.F);
      hg.addColorStop(0, '#ffe2a1'); hg.addColorStop(1, '#f2b65a');
      ctx.fillStyle = hg; ctx.fillRect(dx, y, dw, L.F);
      ctx.fillStyle = 'rgba(255,220,140,' + (0.25 * open) + ')';
      ctx.beginPath(); ctx.moveTo(dx, y); ctx.lineTo(dx + dw, y); ctx.lineTo(dx + dw + u, y - 2.4 * u); ctx.lineTo(dx - u, y - 2.4 * u); ctx.closePath(); ctx.fill();
    }
    var half = dw / 2, slide = half * open * 0.92;
    var mg = ctx.createLinearGradient(0, y, 0, y + L.F);
    mg.addColorStop(0, '#e6e9ee'); mg.addColorStop(1, '#a4abb5');
    ctx.fillStyle = mg;
    ctx.fillRect(dx - slide, y, half, L.F); ctx.fillRect(dx + half + slide, y, half, L.F);
    ctx.strokeStyle = '#6b717a'; ctx.lineWidth = 1;
    ctx.strokeRect(dx - slide, y, half, L.F); ctx.strokeRect(dx + half + slide, y, half, L.F);
    // kat düğme paneli
    ctx.fillStyle = '#2b2f36'; rr(ctx, x0 + 0.5 * u, y + 0.08 * u, 1.2 * u, L.F - 0.16 * u, 0.08 * u); ctx.fill();
    for (var i = 0; i < 4; i++) { ctx.fillStyle = i === (st.floor % 4) ? '#ffb020' : '#8a8f98'; ctx.beginPath(); ctx.arc(x0 + (0.72 + i * 0.26) * u, y + L.F / 2, 0.07 * u, 0, 7); ctx.fill(); }
  };

  // ------------------------------------------------------------------ koniler
  function coneDir(a) { return Math.atan2(Math.sin(a) * YS, Math.cos(a)); }
  Renderer.prototype.wedge = function (hx, hy, dir, half, R) {
    var ctx = this.ctx, a0 = coneDir(dir - half), a1 = coneDir(dir + half);
    ctx.beginPath(); ctx.moveTo(hx, hy);
    var n = 18;
    for (var i = 0; i <= n; i++) {
      var a = dir - half + (2 * half) * i / n;
      ctx.lineTo(hx + Math.cos(a) * R, hy + Math.sin(a) * R * YS);
    }
    ctx.closePath();
    return [a0, a1];
  };
  Renderer.prototype.drawCone = function (st, p) {
    if (p.entering) return;
    var ctx = this.ctx, u = this.L.u, h = this.headScreen(p.x, p.y);
    var T = E.TYPES[p.type];
    if (!E.passengerCanSee(p)) { // aşağı bakan genç: küçük gri koni
      this.wedge(h.x, h.y + 0.3 * u, Math.PI / 2, 0.35, 0.9 * u);
      ctx.fillStyle = 'rgba(160,160,180,0.18)'; ctx.fill();
      return;
    }
    var sees = E.passengerSees(p, st.player) || (st.mirror && E.passengerSees(p, E.mirrorPoint(st.player)));
    var R = 6.5 * u;
    var g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, R);
    var col = sees ? '255,60,80' : hexRgb(T.color);
    g.addColorStop(0, 'rgba(' + col + ',' + (sees ? 0.42 : 0.3) + ')'); g.addColorStop(1, 'rgba(' + col + ',0)');
    this.wedge(h.x, h.y, p.dir, p.half, R);
    ctx.fillStyle = g; ctx.fill();
    if (sees || p.suspicious || p.noticing) { ctx.strokeStyle = 'rgba(' + col + ',0.55)'; ctx.lineWidth = 1.2; ctx.stroke(); }
  };
  Renderer.prototype.drawPlayerCone = function (st) {
    var ctx = this.ctx, u = this.L.u, pl = st.player, h = this.headScreen(pl.x, pl.y, true), R = 7.5 * u;
    var g = ctx.createRadialGradient(h.x, h.y, 0, h.x, h.y, R);
    g.addColorStop(0, 'rgba(90,190,255,0.42)'); g.addColorStop(1, 'rgba(90,190,255,0)');
    this.wedge(h.x, h.y, pl.dir, C.PLAYER_HALF, R);
    ctx.fillStyle = g; ctx.fill();
    ctx.setLineDash([4, 5]); ctx.strokeStyle = 'rgba(120,210,255,0.75)'; ctx.lineWidth = 1.4; ctx.stroke(); ctx.setLineDash([]);
  };

  // ------------------------------------------------------------------ karakterler
  function face(ctx, hx, hy, r, dir, opts) {
    var ox = Math.cos(dir), oy = Math.sin(dir) * YS;
    // kafa 3/4: yüz bakış yönüne hafif kayar
    var fx = hx + ox * r * 0.18, fy = hy + oy * r * 0.12;
    var back = Math.sin(dir) < -0.55; // arkasını dönmüş (arka duvara bakıyor)
    ctx.fillStyle = opts.skin; ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7); ctx.fill();
    if (opts.phoneGlow) {
      var pg = ctx.createRadialGradient(hx, hy + r * 0.4, r * 0.1, hx, hy + r * 0.3, r * 1.2);
      pg.addColorStop(0, 'rgba(120,200,255,0.75)'); pg.addColorStop(1, 'rgba(120,200,255,0)');
      ctx.fillStyle = pg; ctx.beginPath(); ctx.arc(hx, hy, r, 0, 7); ctx.fill();
    }
    if (opts.blush) { ctx.fillStyle = 'rgba(255,90,110,' + opts.blush + ')'; ctx.beginPath(); ctx.ellipse(hx - r * 0.5, hy + r * 0.25, r * 0.22, r * 0.13, 0, 0, 7); ctx.ellipse(hx + r * 0.5, hy + r * 0.25, r * 0.22, r * 0.13, 0, 0, 7); ctx.fill(); }
    if (back && !opts.down) return; // yüz görünmüyor
    var ex = r * 0.34, ey = -r * 0.05, er = r * 0.24 * (opts.wide ? 1.25 : 1);
    if (opts.down) {
      ctx.strokeStyle = '#2a2a2a'; ctx.lineWidth = Math.max(1, r * 0.1); ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(fx - ex - er * 0.7, fy + r * 0.05); ctx.lineTo(fx - ex + er * 0.7, fy + r * 0.12);
      ctx.moveTo(fx + ex - er * 0.7, fy + r * 0.12); ctx.lineTo(fx + ex + er * 0.7, fy + r * 0.05); ctx.stroke();
    } else {
      for (var s = -1; s <= 1; s += 2) {
        var cx = fx + s * ex, cy = fy + ey;
        ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.ellipse(cx, cy, er, er * 1.15, 0, 0, 7); ctx.fill();
        ctx.fillStyle = '#1d1d1f'; ctx.beginPath(); ctx.arc(cx + ox * er * 0.5, cy + oy * er * 0.55, er * 0.52, 0, 7); ctx.fill();
      }
    }
    // ağız
    ctx.strokeStyle = '#7a3b2e'; ctx.lineWidth = Math.max(1, r * 0.09); ctx.lineCap = 'round';
    var my = fy + r * 0.48;
    ctx.beginPath();
    if (opts.mouth === 'o') { ctx.fillStyle = '#5a1e18'; ctx.ellipse(fx, my, r * 0.18, r * 0.22, 0, 0, 7); ctx.fill(); }
    else if (opts.mouth === 'grin') { ctx.arc(fx, my - r * 0.12, r * 0.3, 0.2, Math.PI - 0.2); ctx.stroke(); }
    else if (opts.mouth === 'wobble') { ctx.moveTo(fx - r * 0.28, my); for (var k = 1; k <= 6; k++) ctx.lineTo(fx - r * 0.28 + k * r * 0.093, my + (k % 2 ? -1 : 1) * r * 0.06); ctx.stroke(); }
    else { ctx.moveTo(fx - r * 0.2, my); ctx.lineTo(fx + r * 0.2, my); ctx.stroke(); }
  }

  Renderer.prototype.drawPassenger = function (st, p, view) {
    var ctx = this.ctx, u = this.L.u, s = this.toScreen(p.x, p.y), T = E.TYPES[p.type];
    var r = 0.42 * u, hx = s.x, hy = s.y - 0.95 * u;
    var caught = st.over && st.caughtId === p.id;
    if (caught) hy += Math.sin(view.time * 30) * 1.5;
    // gölge + gövde
    ctx.fillStyle = 'rgba(0,0,0,0.25)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 0.6 * u, 0.25 * u, 0, 0, 7); ctx.fill();
    ctx.fillStyle = T.color; rr(ctx, s.x - 0.55 * u, s.y - 0.75 * u, 1.1 * u, 0.8 * u, 0.35 * u); ctx.fill();
    if (p.type === 'patron') { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(s.x - 0.16 * u, s.y - 0.72 * u); ctx.lineTo(s.x + 0.16 * u, s.y - 0.72 * u); ctx.lineTo(s.x, s.y - 0.35 * u); ctx.fill(); ctx.fillStyle = '#c0392b'; ctx.fillRect(s.x - 0.05 * u, s.y - 0.7 * u, 0.1 * u, 0.42 * u); }
    if (p.type === 'genc' && p.mode === 'down') { ctx.fillStyle = '#111'; rr(ctx, s.x - 0.14 * u, s.y - 0.5 * u, 0.28 * u, 0.2 * u, 0.04 * u); ctx.fill(); ctx.fillStyle = 'rgba(140,210,255,0.9)'; ctx.fillRect(s.x - 0.11 * u, s.y - 0.48 * u, 0.22 * u, 0.15 * u); }
    // saç / aksesuar (arka)
    hair(ctx, p.type, hx, hy, r, 'back');
    var watching = E.passengerSees(p, st.player);
    face(ctx, hx, hy, r, p.dir, {
      skin: p.type === 'geveze' ? '#d9a074' : p.type === 'patron' ? '#eac0a0' : '#f1c9a5',
      down: !E.passengerCanSee(p), wide: p.contact > 0 || p.mode === 'alert',
      blush: p.type === 'eski' && p.contact > 0 ? 0.6 : (p.contact > 0 ? 0.3 : 0),
      mouth: caught ? 'o' : (p.contact > 0 ? 'grin' : (watching ? 'grin' : 'line'))
    });
    hair(ctx, p.type, hx, hy, r, 'front');
    // rol ikonu
    ctx.fillStyle = 'rgba(255,255,255,0.92)'; ctx.beginPath(); ctx.arc(hx + r * 1.05, hy - r * 0.85, r * 0.5, 0, 7); ctx.fill();
    ctx.font = Math.round(r * 0.66) + 'px system-ui, "Segoe UI Emoji", "Apple Color Emoji", sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#000';
    ctx.fillText(T.emoji, hx + r * 1.05, hy - r * 0.82);
    // temas halkası
    if (p.contact > 0) {
      var f = p.contact / C.CONTACT_LIMIT;
      ctx.strokeStyle = f > 0.69 ? '#ffd60a' : '#ff2d55'; ctx.lineWidth = Math.max(2, 0.1 * u);
      ctx.beginPath(); ctx.arc(hx, hy, r * 1.35, -Math.PI / 2, -Math.PI / 2 + f * Math.PI * 2); ctx.stroke();
    }
    // uyarı işaretleri
    var mark = p.suspicious ? '👀' : (p.mode === 'alert' ? '❗' : (p.noticing ? '❕' : null));
    if (mark) { ctx.font = Math.round(r * 0.9) + 'px system-ui, "Segoe UI Emoji", sans-serif'; ctx.fillText(mark, hx - r * 1.1, hy - r * 1.0 + Math.sin(view.time * 10) * 2); }
  };

  function hair(ctx, type, hx, hy, r, layer) {
    if (type === 'teyze') {
      if (layer === 'back') { ctx.fillStyle = '#b8b8c0'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.95, r * 0.42, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = '#c9c9d1'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.15, r * 1.02, Math.PI * 1.05, Math.PI * 1.95); ctx.fill(); ctx.strokeStyle = '#555'; ctx.lineWidth = 1; ctx.beginPath(); ctx.arc(hx - r * 0.34, hy - r * 0.05, r * 0.3, 0, 7); ctx.arc(hx + r * 0.34, hy - r * 0.05, r * 0.3, 0, 7); ctx.stroke(); }
    } else if (type === 'patron') {
      if (layer === 'front') { ctx.fillStyle = '#2b2b2b'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.2, r * 1.0, Math.PI * 1.08, Math.PI * 1.92); ctx.fill(); }
    } else if (type === 'geveze') {
      if (layer === 'front') { ctx.fillStyle = '#e67e22'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.25, r * 1.02, Math.PI, 0); ctx.fill(); ctx.fillRect(hx - r * 0.2, hy - r * 0.35, r * 1.3, r * 0.2); }
    } else if (type === 'eski') {
      if (layer === 'back') { ctx.fillStyle = '#6b2f1a'; ctx.beginPath(); ctx.ellipse(hx, hy + r * 0.35, r * 1.2, r * 1.25, 0, 0, 7); ctx.fill(); }
      else { ctx.fillStyle = '#7d3820'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.2, r * 1.03, Math.PI * 1.02, Math.PI * 1.98); ctx.fill(); }
    } else if (type === 'genc') {
      if (layer === 'front') {
        ctx.strokeStyle = '#222'; ctx.lineWidth = Math.max(2, r * 0.2); ctx.beginPath(); ctx.arc(hx, hy, r * 1.08, Math.PI * 1.1, Math.PI * 1.9); ctx.stroke();
        ctx.fillStyle = '#e74c3c'; ctx.beginPath(); ctx.ellipse(hx - r * 1.02, hy + r * 0.05, r * 0.24, r * 0.34, 0, 0, 7); ctx.ellipse(hx + r * 1.02, hy + r * 0.05, r * 0.24, r * 0.34, 0, 0, 7); ctx.fill();
      }
    }
  }

  Renderer.prototype.drawPlayer = function (st, view) {
    var ctx = this.ctx, u = this.L.u, pl = st.player, s = this.toScreen(pl.x, pl.y);
    var r = 0.5 * u, hx = s.x, hy = s.y - 1.05 * u;
    var shake = pl.tension > 0.3 ? Math.sin(view.time * 60) * pl.tension * 1.5 : 0;
    hx += shake;
    ctx.fillStyle = 'rgba(0,0,0,0.3)'; ctx.beginPath(); ctx.ellipse(s.x, s.y, 0.7 * u, 0.3 * u, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#2f7fc1'; rr(ctx, s.x - 0.65 * u, s.y - 0.85 * u, 1.3 * u, 0.95 * u, 0.4 * u); ctx.fill();
    ctx.fillStyle = '#25679e'; rr(ctx, s.x - 0.65 * u, s.y - 0.85 * u, 1.3 * u, 0.25 * u, 0.12 * u); ctx.fill(); // kapüşon
    // telefon
    if (pl.phone || view.phoneLockedFlash > 0) {
      ctx.fillStyle = '#111'; rr(ctx, s.x - 0.18 * u, s.y - 0.62 * u, 0.36 * u, 0.26 * u, 0.05 * u); ctx.fill();
      ctx.fillStyle = pl.phone ? '#8fd3ff' : '#222'; ctx.fillRect(s.x - 0.14 * u, s.y - 0.59 * u, 0.28 * u, 0.2 * u);
    }
    ctx.fillStyle = '#3d2b22'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.1, r * 1.04, Math.PI * 0.95, Math.PI * 2.05); ctx.fill(); // saç arkası
    face(ctx, hx, hy, r, pl.phone ? Math.PI / 2 : pl.dir, {
      skin: '#f3cba8', phoneGlow: pl.phone, down: pl.phone,
      wide: pl.tension > 0.05, blush: pl.tension * 0.6, mouth: pl.tension > 0.05 ? 'wobble' : 'line'
    });
    ctx.fillStyle = '#4a3328'; ctx.beginPath(); ctx.arc(hx, hy - r * 0.2, r * 1.02, Math.PI * 1.1, Math.PI * 1.9); ctx.fill(); // perçem
    // ter damlaları
    var tens = Math.max(pl.tension, view.sweatPulse || 0);
    if (tens > 0.05) {
      for (var i = 0; i < 3; i++) {
        var ph = (view.time * (1.2 + i * 0.3) + i * 0.37) % 1;
        var dx = (i - 1) * r * 0.75, dy = -r * 0.6 + ph * r * 1.6;
        ctx.globalAlpha = (1 - ph) * Math.min(1, tens * 1.6);
        drop(ctx, hx + dx + (i === 1 ? r * 0.9 : 0), hy + dy, r * 0.17);
      }
      ctx.globalAlpha = 1;
    }
    if (st.phoneLocked && view.phoneLockedFlash > 0) {
      ctx.font = Math.round(r * 0.8) + 'px system-ui, "Segoe UI Emoji", sans-serif'; ctx.textAlign = 'center';
      ctx.fillText('🪫', s.x, s.y - 0.3 * u);
    }
  };

  function drop(ctx, x, y, r) {
    ctx.fillStyle = '#7fd3ff'; ctx.strokeStyle = '#2a8ccc'; ctx.lineWidth = 1;
    ctx.beginPath(); ctx.moveTo(x, y - r * 1.8); ctx.quadraticCurveTo(x + r * 1.1, y - r * 0.2, x, y + r); ctx.quadraticCurveTo(x - r * 1.1, y - r * 0.2, x, y - r * 1.8); ctx.fill(); ctx.stroke();
  }

  // ------------------------------------------------------------------ göz teması lazeri
  Renderer.prototype.drawLasers = function (st, view) {
    var ctx = this.ctx, u = this.L.u, ph = this.headScreen(st.player.x, st.player.y, true);
    for (var i = 0; i < st.passengers.length; i++) {
      var p = st.passengers[i];
      if (!(p.contact > 0)) continue;
      var h = this.headScreen(p.x, p.y), f = p.contact / C.CONTACT_LIMIT;
      ctx.save();
      ctx.setLineDash([0.35 * u, 0.22 * u]); ctx.lineDashOffset = -view.time * 40;
      ctx.strokeStyle = 'rgba(255,40,70,' + (0.55 + f * 0.45) + ')'; ctx.lineWidth = 2 + f * 0.18 * u;
      ctx.shadowColor = '#ff2d55'; ctx.shadowBlur = 6 + f * 14;
      ctx.beginPath();
      if (p.via === 'mirror' && this.mirrorRect) {
        var hit = E.mirrorHitX(st.player, E.mirrorPoint(p)) || 0;
        var mx = this.L.cx + hit * u, my = this.mirrorRect.y + this.mirrorRect.h * 0.7;
        ctx.moveTo(ph.x, ph.y); ctx.lineTo(mx, my); ctx.lineTo(h.x, h.y); ctx.stroke();
        ctx.setLineDash([]); ctx.shadowBlur = 0; star(ctx, mx, my, u * (0.3 + 0.25 * Math.sin(view.time * 20)));
      } else { ctx.moveTo(ph.x, ph.y); ctx.lineTo(h.x, h.y); ctx.stroke(); }
      ctx.restore();
    }
  };

  // ------------------------------------------------------------------ yüzen yazılar
  Renderer.prototype.drawFx = function (view) {
    var ctx = this.ctx, u = this.L.u;
    view.fx.forEach(function (f) {
      var k = f.t / f.dur;
      ctx.globalAlpha = Math.max(0, 1 - k * k);
      ctx.font = '900 ' + Math.round(u * (f.size || 0.55)) + 'px system-ui, "Segoe UI", sans-serif';
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.lineWidth = Math.max(3, u * 0.12); ctx.strokeStyle = '#1b1b1b';
      var y = f.y - k * u * 1.2;
      ctx.strokeText(f.text, f.x, y); ctx.fillStyle = f.color || '#fff'; ctx.fillText(f.text, f.x, y);
    });
    ctx.globalAlpha = 1;
  };

  // ------------------------------------------------------------------ yardımcılar
  function rr(ctx, x, y, w, h, r) {
    ctx.beginPath(); ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
    ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h); ctx.lineTo(x + r, y + h);
    ctx.quadraticCurveTo(x, y + h, x, y + h - r); ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
  }
  function star(ctx, x, y, r) {
    if (r <= 0) return;
    ctx.fillStyle = '#fff'; ctx.shadowColor = '#bfe6ff'; ctx.shadowBlur = r * 2;
    ctx.beginPath();
    for (var i = 0; i < 8; i++) { var a = i * Math.PI / 4, rad = i % 2 ? r * 0.25 : r; ctx.lineTo(x + Math.cos(a) * rad, y + Math.sin(a) * rad); }
    ctx.closePath(); ctx.fill(); ctx.shadowBlur = 0;
  }
  function hexRgb(h) { var n = parseInt(h.slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }

  root.AsansorRenderer = Renderer;
})(window);
