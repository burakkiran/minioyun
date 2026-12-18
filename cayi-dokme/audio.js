/* ÇAYI DÖKME! — Procedural WebAudio ses motoru (harici dosya yok) */
(function (root) {
  'use strict';
  var ctx = null, master = null, noiseBuf = null, muted = false;
  var windNode = null, lastSlosh = 0;

  function init() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return; }
    if (root.navigator && navigator.userActivation && !navigator.userActivation.hasBeenActive) return; // kullanıcı hareketi bekle
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC(); } catch (e) { ctx = null; return; }
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    var comp = ctx.createDynamicsCompressor();
    master.connect(comp); comp.connect(ctx.destination);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);
    var d = noiseBuf.getChannelData(0);
    for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  function setMuted(m) {
    muted = !!m;
    if (master) master.gain.setTargetAtTime(muted ? 0 : 0.55, ctx.currentTime, 0.02);
  }
  function ready() { return ctx && !muted && ctx.state === 'running'; }
  function now() { return ctx.currentTime; }

  function env(g, t, a, peak, dec) {
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + a);
    g.gain.exponentialRampToValueAtTime(0.0001, t + a + dec);
  }
  function tone(type, f0, f1, dur, vol, when) {
    var t = now() + (when || 0);
    var o = ctx.createOscillator(), g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    env(g, t, 0.005, vol, dur);
    o.connect(g); g.connect(master);
    o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noise(dur, vol, ftype, freq, q, when, fEnd) {
    var t = now() + (when || 0);
    var s = ctx.createBufferSource(); s.buffer = noiseBuf;
    s.playbackRate.value = 0.7 + Math.random() * 0.6;
    var f = ctx.createBiquadFilter(); f.type = ftype; f.frequency.setValueAtTime(freq, t);
    if (fEnd) f.frequency.exponentialRampToValueAtTime(fEnd, t + dur);
    f.Q.value = q || 1;
    var g = ctx.createGain(); env(g, t, 0.004, vol, dur);
    s.connect(f); f.connect(g); g.connect(master);
    s.start(t, Math.random() * 0.5); s.stop(t + dur + 0.05);
  }

  var S = {
    step: function (slip) {
      if (!ready()) return;
      noise(0.07, slip ? 0.18 : 0.22, 'lowpass', slip ? 900 : 380, 1);
      tone('sine', 110, 60, 0.07, 0.15);
      if (slip) noise(0.12, 0.08, 'bandpass', 2200, 3);
    },
    jump: function () { if (!ready()) return; tone('square', 260, 520, 0.12, 0.06); tone('sine', 520, 900, 0.1, 0.06); },
    land: function (v) { if (!ready()) return; var k = Math.min(1.5, v / 8); noise(0.12, 0.3 * k, 'lowpass', 300, 1); tone('sine', 120, 50, 0.12, 0.25 * k); S.clink(0.5 * k); },
    clink: function (k) {
      if (!ready()) return; k = k == null ? 1 : Math.min(1.2, k);
      var b = 2400 + Math.random() * 900;
      tone('sine', b, b * 0.995, 0.25, 0.07 * k);
      tone('sine', b * 1.51, b * 1.5, 0.18, 0.04 * k);
      tone('triangle', b * 2.27, b * 2.27, 0.1, 0.02 * k);
    },
    slosh: function (amt) {
      if (!ready()) return;
      var t = now(); if (t - lastSlosh < 0.09) return; lastSlosh = t;
      noise(0.18, Math.min(0.25, 0.05 + amt * 6), 'bandpass', 700 + Math.random() * 900, 1.5, 0, 400);
    },
    hit: function () { if (!ready()) return; noise(0.2, 0.45, 'lowpass', 500, 1); tone('sine', 160, 45, 0.25, 0.4); tone('square', 300, 140, 0.18, 0.05); },
    meow: function () {
      if (!ready()) return;
      var t = now(), o = ctx.createOscillator(), f = ctx.createBiquadFilter(), g = ctx.createGain();
      var vib = ctx.createOscillator(), vg = ctx.createGain();
      o.type = 'sawtooth';
      var b = 480 + Math.random() * 120;
      o.frequency.setValueAtTime(b, t);
      o.frequency.linearRampToValueAtTime(b * 1.9, t + 0.13);
      o.frequency.linearRampToValueAtTime(b * 1.25, t + 0.45);
      vib.frequency.value = 7; vg.gain.value = 18; vib.connect(vg); vg.connect(o.frequency);
      f.type = 'bandpass'; f.Q.value = 4;
      f.frequency.setValueAtTime(900, t); f.frequency.linearRampToValueAtTime(1800, t + 0.15); f.frequency.linearRampToValueAtTime(1100, t + 0.45);
      g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.22, t + 0.05); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.5);
      o.connect(f); f.connect(g); g.connect(master);
      o.start(t); vib.start(t); o.stop(t + 0.55); vib.stop(t + 0.55);
    },
    door: function () { if (!ready()) return; tone('sawtooth', 90, 140, 0.35, 0.05); tone('sawtooth', 135, 95, 0.35, 0.04); noise(0.3, 0.05, 'bandpass', 1500, 8); },
    splash: function () { if (!ready()) return; noise(0.3, 0.3, 'highpass', 1200, 0.7, 0, 4000); noise(0.2, 0.2, 'lowpass', 600, 1); },
    milim: function () { if (!ready()) return; [1318.5, 1760, 2637].forEach(function (f, i) { tone('triangle', f, f, 0.22, 0.09, i * 0.07); }); tone('sine', 3520, 3520, 0.4, 0.04, 0.21); },
    addItem: function () { if (!ready()) return; S.clink(1); setTimeout(function () { S.clink(0.8); }, 90); [523, 659, 784].forEach(function (f, i) { tone('square', f, f, 0.1, 0.035, i * 0.06); }); },
    windWarn: function () { if (!ready()) return; tone('sine', 300, 600, 0.25, 0.05); tone('sine', 300, 600, 0.25, 0.05, 0.3); },
    breakGlass: function () {
      if (!ready()) return;
      noise(0.5, 0.5, 'highpass', 2500, 0.7, 0, 6000);
      for (var i = 0; i < 9; i++) { var f = 2500 + Math.random() * 4000; tone('sine', f, f * 0.98, 0.1 + Math.random() * 0.2, 0.05, Math.random() * 0.25); }
      noise(0.6, 0.35, 'lowpass', 800, 0.8, 0.05, 200);
      tone('sine', 220, 70, 0.5, 0.2);
    },
    newBest: function () { if (!ready()) return; [523, 659, 784, 1047].forEach(function (f, i) { tone('triangle', f, f, 0.18, 0.08, i * 0.09); }); },
    click: function () { if (!ready()) return; tone('triangle', 880, 660, 0.05, 0.05); },
    wind: function (strength) {
      if (!ctx) return;
      if (!windNode) {
        var s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true;
        var f = ctx.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 500; f.Q.value = 0.8;
        var g = ctx.createGain(); g.gain.value = 0;
        s.connect(f); f.connect(g); g.connect(master); s.start();
        windNode = { s: s, f: f, g: g };
      }
      var t = now();
      windNode.g.gain.setTargetAtTime(Math.min(0.35, strength * 0.06), t, 0.15);
      windNode.f.frequency.setTargetAtTime(350 + strength * 120 + Math.sin(t * 3) * 120, t, 0.2);
    }
  };

  root.DSAudio = {
    init: init, setMuted: setMuted, isMuted: function () { return muted; },
    play: function (name, a, b) { try { if (S[name]) S[name](a, b); } catch (e) { /* sessiz */ } }
  };
})(typeof self !== 'undefined' ? self : this);
