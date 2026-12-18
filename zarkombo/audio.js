/* ZARKOMBO — procedural WebAudio ses motoru (harici dosya yok) */
(function () {
  'use strict';
  var ctx = null, master = null, comp = null, noiseBuf = null;
  var muted = false;
  try { muted = localStorage.getItem('zk.muted') === '1'; } catch (e) { /* yok say */ }

  // C majör pentatonik (C D E G A) — zincir halkası başına bir basamak tizleşir
  var PENTA = [0, 2, 4, 7, 9];
  function pentaFreq(step) {
    var oct = Math.floor(step / 5), deg = PENTA[step % 5];
    return 261.63 * Math.pow(2, (oct * 12 + deg) / 12);
  }

  function ensure() {
    if (!ctx) {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      try { ctx = new AC(); } catch (e) { return null; }
      comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -14; comp.ratio.value = 4;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.55;
      master.connect(comp); comp.connect(ctx.destination);
      var len = Math.floor(ctx.sampleRate * 0.6);
      noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
      var d = noiseBuf.getChannelData(0), seed = 1234567;
      for (var i = 0; i < len; i++) { seed = (seed * 16807) % 2147483647; d[i] = (seed / 2147483647) * 2 - 1; }
    }
    if (ctx.state === 'suspended') ctx.resume();
    return ctx;
  }
  function ok() { return !muted && ensure(); }

  function tone(freq, t0, dur, type, vol, opts) {
    opts = opts || {};
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(freq, t0);
    if (opts.to) o.frequency.exponentialRampToValueAtTime(opts.to, t0 + dur);
    var a = opts.attack || 0.004;
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(vol, t0 + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    var node = o;
    if (opts.lp) { var f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = opts.lp; o.connect(f); node = f; }
    node.connect(g); g.connect(master);
    o.start(t0); o.stop(t0 + dur + 0.05);
  }
  function noise(t0, dur, vol, type, freq) {
    var s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain();
    s.buffer = noiseBuf;
    f.type = type || 'highpass'; f.frequency.value = freq || 2000;
    g.gain.setValueAtTime(vol, t0);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t0); s.stop(t0 + dur + 0.02);
  }
  function marimba(freq, t0, vol) {
    tone(freq, t0, 0.45, 'sine', vol);
    tone(freq * 4, t0, 0.12, 'sine', vol * 0.35);
    tone(freq * 2, t0, 0.25, 'triangle', vol * 0.25);
  }

  window.ZKAudio = {
    unlock: function () { ensure(); },
    isMuted: function () { return muted; },
    setMuted: function (m) {
      muted = !!m;
      try { localStorage.setItem('zk.muted', muted ? '1' : '0'); } catch (e) { /* yok say */ }
      if (master && ctx) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
    },
    place: function () {
      if (!ok()) return; var t = ctx.currentTime;
      noise(t, 0.035, 0.25, 'highpass', 3500);
      tone(900, t, 0.06, 'square', 0.06, { to: 420, lp: 2400 });
    },
    select: function () { if (!ok()) return; tone(660, ctx.currentTime, 0.07, 'triangle', 0.12); },
    hover: function () { if (!ok()) return; tone(1320, ctx.currentTime, 0.03, 'sine', 0.025); },
    error: function () { if (!ok()) return; tone(140, ctx.currentTime, 0.14, 'sawtooth', 0.09, { lp: 600 }); },
    chain: function (k) {
      if (!ok()) return; var t = ctx.currentTime, f = pentaFreq(4 + k * 1);
      marimba(f, t, 0.28);
      if (k >= 2) marimba(f * 1.5, t + 0.04, 0.12);
      if (k >= 4) noise(t, 0.12, 0.08, 'bandpass', f * 2);
    },
    spread: function () { if (!ok()) return; var t = ctx.currentTime; tone(1800, t, 0.09, 'sine', 0.07, { to: 2600 }); },
    boom: function () {
      if (!ok()) return; var t = ctx.currentTime;
      tone(95, t, 0.9, 'sine', 0.9, { to: 28 });
      tone(48, t, 0.7, 'triangle', 0.5, { to: 24 });
      noise(t, 0.5, 0.5, 'lowpass', 500);
      noise(t, 0.15, 0.25, 'highpass', 4000);
    },
    gravity: function () { if (!ok()) return; tone(300, ctx.currentTime, 0.12, 'triangle', 0.08, { to: 150 }); },
    relic: function () {
      if (!ok()) return; var t = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone(f, t + i * 0.06, 0.9, 'triangle', 0.13, { attack: 0.02 }); });
    },
    win: function () {
      if (!ok()) return; var t = ctx.currentTime;
      [0, 2, 4, 5, 7, 10].forEach(function (s, i) { marimba(pentaFreq(5 + s), t + i * 0.08, 0.22); });
      tone(130.81, t, 1.0, 'sine', 0.3);
    },
    lose: function () {
      if (!ok()) return; var t = ctx.currentTime;
      [392, 349.23, 311.13, 261.63].forEach(function (f, i) { tone(f, t + i * 0.16, 0.4, 'sawtooth', 0.09, { lp: 900 }); });
      tone(65, t + 0.5, 0.9, 'sine', 0.35, { to: 40 });
    }
  };
})();
