/* Procedural WebAudio ses motoru — hiçbir ses dosyası yok. */
(function (root) {
  'use strict';
  var A = { ctx: null, master: null, music: null, sfx: null, musicOn: true, muted: false, _tension: null, _beatT: 0, _chord: 0, _timer: null, _noise: null };

  function now() { return A.ctx.currentTime; }

  A.init = function () {
    if (A.ctx) { if (A.ctx.state === 'suspended') A.ctx.resume(); return; }
    var AC = root.AudioContext || root.webkitAudioContext;
    if (!AC) return;
    try { A.ctx = new AC(); } catch (e) { return; }
    var c = A.ctx;
    A.master = c.createGain(); A.master.gain.value = A.muted ? 0 : 0.8; A.master.connect(c.destination);
    var comp = c.createDynamicsCompressor(); comp.connect(A.master);
    A.out = comp;
    A.music = c.createGain(); A.music.gain.value = A.musicOn ? 0.5 : 0; A.music.connect(comp);
    A.sfx = c.createGain(); A.sfx.gain.value = 0.9; A.sfx.connect(comp);
    // gürültü tamponu
    var len = c.sampleRate * 1.5, buf = c.createBuffer(1, len, c.sampleRate), d = buf.getChannelData(0);
    for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    A._noise = buf;
    buildTension();
    A._timer = setInterval(scheduleMusic, 200);
    A._nextChordT = now() + 0.1;
  };

  // ------------------------------------------------------------- asansör müziği (lo-fi synth akor)
  var CHORDS = [
    [174.61, 220.0, 261.63, 329.63], // Fmaj7
    [164.81, 196.0, 246.94, 293.66], // Em7
    [146.83, 174.61, 220.0, 261.63], // Dm7
    [130.81, 164.81, 196.0, 246.94]  // Cmaj7
  ];
  var MELODY = [659.25, 587.33, 523.25, 493.88, 523.25, 587.33, 440.0, 392.0];
  function scheduleMusic() {
    if (!A.ctx || !A.musicOn) return;
    var c = A.ctx;
    while (A._nextChordT < now() + 0.6) {
      var t = A._nextChordT, ch = CHORDS[A._chord % CHORDS.length], dur = 2.4;
      var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 900; lp.Q.value = 0.5; lp.connect(A.music);
      ch.forEach(function (f, i) {
        var o = c.createOscillator(), g = c.createGain();
        o.type = 'triangle'; o.frequency.value = f; o.detune.value = (i - 1.5) * 4;
        g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.05, t + 0.25); g.gain.linearRampToValueAtTime(0.035, t + dur - 0.3); g.gain.linearRampToValueAtTime(0, t + dur);
        o.connect(g); g.connect(lp); o.start(t); o.stop(t + dur + 0.05);
      });
      // bas
      var b = c.createOscillator(), bg = c.createGain();
      b.type = 'sine'; b.frequency.value = ch[0] / 2;
      bg.gain.setValueAtTime(0.0001, t); bg.gain.exponentialRampToValueAtTime(0.12, t + 0.05); bg.gain.exponentialRampToValueAtTime(0.0001, t + 1.1);
      b.connect(bg); bg.connect(A.music); b.start(t); b.stop(t + 1.2);
      // vibrafon melodisi (iki nota)
      for (var k = 0; k < 2; k++) {
        var mt = t + 0.6 + k * 0.9, mf = MELODY[(A._chord * 2 + k) % MELODY.length];
        var m = c.createOscillator(), mg = c.createGain();
        m.type = 'sine'; m.frequency.value = mf;
        mg.gain.setValueAtTime(0.0001, mt); mg.gain.exponentialRampToValueAtTime(0.04, mt + 0.02); mg.gain.exponentialRampToValueAtTime(0.0001, mt + 0.8);
        m.connect(mg); mg.connect(A.music); m.start(mt); m.stop(mt + 0.85);
      }
      A._chord++; A._nextChordT += dur;
    }
  }

  // ------------------------------------------------------------- yardımcı ses üreticileri
  function tone(type, f0, f1, t, dur, vol, dest) {
    var c = A.ctx, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t);
    if (f1 && f1 !== f0) o.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(dest || A.sfx); o.start(t); o.stop(t + dur + 0.05);
    return o;
  }
  function noise(t, dur, vol, ftype, f0, f1, q) {
    var c = A.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = A._noise; f.type = ftype || 'bandpass'; f.Q.value = q || 1;
    f.frequency.setValueAtTime(f0, t); if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.3); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(A.sfx); s.start(t); s.stop(t + dur + 0.05);
  }
  function ok() { return !!A.ctx && A.ctx.state !== 'closed'; }

  A.ding = function () {
    if (!ok()) return; var t = now();
    tone('sine', 1318.5, 0, t, 1.2, 0.22); tone('sine', 2637, 0, t, 0.5, 0.04);
    tone('sine', 1046.5, 0, t + 0.32, 1.5, 0.22); tone('sine', 2093, 0, t + 0.32, 0.6, 0.04);
  };
  A.door = function () { if (!ok()) return; var t = now(); noise(t, 0.7, 0.12, 'bandpass', 300, 1100, 2); tone('sine', 70, 55, t, 0.5, 0.08); };
  A.click = function () { if (!ok()) return; tone('square', 2400, 1800, now(), 0.04, 0.05); };
  A.beep = function () { if (!ok()) return; var t = now(); tone('square', 1760, 0, t, 0.08, 0.08); tone('square', 1760, 0, t + 0.12, 0.08, 0.06); };
  A.dead = function () { if (!ok()) return; var t = now(); [880, 660, 440].forEach(function (f, i) { tone('square', f, 0, t + i * 0.13, 0.11, 0.07); }); };
  A.relief = function () { // "Soğuk Ter!" rahatlama nefesi + parıltı
    if (!ok()) return; var t = now();
    noise(t, 0.9, 0.2, 'lowpass', 2400, 250, 0.7);
    tone('sine', 880, 0, t + 0.05, 0.25, 0.08); tone('sine', 1318.5, 0, t + 0.15, 0.35, 0.07);
  };
  A.alert = function () { if (!ok()) return; var t = now(); tone('triangle', 520, 780, t, 0.15, 0.08); tone('triangle', 520, 780, t + 0.18, 0.15, 0.08); };
  A.stuck = function () { if (!ok()) return; var t = now(); tone('sawtooth', 90, 40, t, 0.6, 0.15); noise(t, 0.5, 0.2, 'lowpass', 400, 80, 1); };
  A.fanfare = function () { if (!ok()) return; var t = now(); [523.25, 659.25, 783.99, 1046.5].forEach(function (f, i) { tone('triangle', f, 0, t + i * 0.12, 0.5, 0.12); }); };
  A.caught = function () { // balon pop + trombon "wah wah wah waaah"
    if (!ok()) return; var c = A.ctx, t = now();
    noise(t, 0.12, 0.5, 'highpass', 1200, 0, 0.7); tone('sine', 700, 90, t, 0.18, 0.35);
    var notes = [392, 369.99, 349.23, 329.63], durs = [0.38, 0.38, 0.38, 1.1];
    var lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 6; lp.connect(A.sfx);
    var st = t + 0.25;
    notes.forEach(function (f, i) {
      var o = c.createOscillator(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
      o.type = 'sawtooth'; o.frequency.setValueAtTime(f, st);
      if (i === 3) { lfo.frequency.value = 6; lg.gain.value = 7; lfo.connect(lg); lg.connect(o.frequency); lfo.start(st); lfo.stop(st + durs[i]); o.frequency.linearRampToValueAtTime(f * 0.94, st + durs[i]); }
      g.gain.setValueAtTime(0.0001, st); g.gain.exponentialRampToValueAtTime(0.16, st + 0.05); g.gain.setValueAtTime(0.16, st + durs[i] - 0.1); g.gain.exponentialRampToValueAtTime(0.0001, st + durs[i]);
      lp.frequency.setValueAtTime(300, st); lp.frequency.linearRampToValueAtTime(1500, st + 0.12); lp.frequency.linearRampToValueAtTime(500, st + durs[i]);
      o.connect(g); g.connect(lp); o.start(st); o.stop(st + durs[i] + 0.05);
      st += durs[i] + 0.04;
    });
  };

  // ------------------------------------------------------------- gerilim kemanı + kalp atışı
  function buildTension() {
    var c = A.ctx;
    var o = c.createOscillator(), o2 = c.createOscillator(), bp = c.createBiquadFilter(), g = c.createGain(), lfo = c.createOscillator(), lg = c.createGain();
    o.type = 'sawtooth'; o2.type = 'sawtooth'; o.frequency.value = 440; o2.frequency.value = 443;
    lfo.frequency.value = 6.5; lg.gain.value = 9; lfo.connect(lg); lg.connect(o.frequency); lg.connect(o2.frequency);
    bp.type = 'bandpass'; bp.frequency.value = 1400; bp.Q.value = 1.2;
    g.gain.value = 0;
    o.connect(bp); o2.connect(bp); bp.connect(g); g.connect(A.sfx);
    o.start(); o2.start(); lfo.start();
    A._tension = { o: o, o2: o2, g: g, bp: bp, level: 0 };
  }
  A.setTension = function (level, dt) {
    if (!ok() || !A._tension) return;
    var T = A._tension, t = now();
    level = Math.max(0, Math.min(1, level));
    T.level = level;
    var f = 440 + level * 520;
    T.o.frequency.setTargetAtTime(f, t, 0.05); T.o2.frequency.setTargetAtTime(f * 1.007, t, 0.05);
    T.bp.frequency.setTargetAtTime(1200 + level * 1800, t, 0.05);
    T.g.gain.setTargetAtTime(level > 0.02 ? 0.03 + level * 0.11 : 0, t, 0.04);
    // kalp atışı
    if (level > 0.02) {
      A._beatT -= dt || 0;
      if (A._beatT <= 0) {
        A._beatT = 0.62 - level * 0.34;
        tone('sine', 62, 42, t, 0.16, 0.35); tone('sine', 58, 40, t + 0.15, 0.14, 0.22);
      }
    } else A._beatT = 0;
  };

  A.setMusic = function (on) { A.musicOn = on; if (A.music) A.music.gain.setTargetAtTime(on ? 0.5 : 0, now(), 0.1); if (on && A.ctx) A._nextChordT = Math.max(A._nextChordT, now() + 0.05); };
  A.setMuted = function (m) { A.muted = m; if (A.master) A.master.gain.setTargetAtTime(m ? 0 : 0.8, now(), 0.05); };

  root.AsansorAudio = A;
})(window);
