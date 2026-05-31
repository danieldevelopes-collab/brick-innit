/* brick-innit — Synth: all sound is generated live with the Web Audio API.
 *
 * No audio files ship with the game; every blip, bounce and musical note is
 * synthesised on the fly. Pulse leans on note()/chord() to turn brick-breaking
 * into music; the other modes use blip()/hit() for feel. Degrades to silence
 * if Web Audio is unavailable, and stays muted until the first user gesture
 * (browser autoplay policy).
 */
(function (B) {
  "use strict";

  function Synth() {
    this.ctx = null;
    this.master = null;
    this.enabled = true;
    this.volume = 0.5;
  }
  Synth.prototype._ensure = function () {
    if (this.ctx) return true;
    var AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    try {
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.volume;
      this.master.connect(this.ctx.destination);
      return true;
    } catch (e) { return false; }
  };
  Synth.prototype.resume = function () {
    if (this._ensure() && this.ctx.state === "suspended") this.ctx.resume();
  };
  Synth.prototype.setEnabled = function (on) {
    this.enabled = on;
    if (this.master) this.master.gain.value = on ? this.volume : 0;
  };
  Synth.prototype.midi = function (m) { return 440 * Math.pow(2, (m - 69) / 12); };

  // Core voice: an oscillator with a quick attack/decay envelope.
  Synth.prototype.tone = function (freq, dur, opts) {
    if (!this.enabled || !this._ensure()) return;
    opts = opts || {};
    var t = this.ctx.currentTime + (opts.when || 0);
    var o = this.ctx.createOscillator();
    var g = this.ctx.createGain();
    o.type = opts.type || "triangle";
    o.frequency.setValueAtTime(freq, t);
    if (opts.glide) o.frequency.exponentialRampToValueAtTime(Math.max(1, opts.glide), t + dur);
    var peak = (opts.gain == null ? 0.5 : opts.gain);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g); g.connect(this.master);
    o.start(t); o.stop(t + dur + 0.02);
  };
  Synth.prototype.blip = function (freq, dur) {
    this.tone(freq || 660, dur || 0.06, { type: "square", gain: 0.25 });
  };
  Synth.prototype.hit = function (intensity) {
    var f = 320 + (intensity || 0) * 260;
    this.tone(f, 0.08, { type: "triangle", gain: 0.3, glide: f * 0.5 });
  };
  Synth.prototype.note = function (midi, dur, opts) {
    opts = opts || {};
    this.tone(this.midi(midi), dur || 0.3, {
      type: opts.type || "sine", gain: opts.gain == null ? 0.35 : opts.gain, when: opts.when || 0
    });
  };
  Synth.prototype.chord = function (midis, dur, opts) {
    for (var i = 0; i < midis.length; i++) this.note(midis[i], dur, opts);
  };
  Synth.prototype.lose = function () {
    this.tone(220, 0.5, { type: "sawtooth", gain: 0.3, glide: 70 });
  };
  Synth.prototype.win = function () {
    var self = this, scale = [60, 64, 67, 72, 76];
    scale.forEach(function (m, i) { self.note(m, 0.5, { when: i * 0.09, type: "triangle", gain: 0.3 }); });
  };
  B.Synth = Synth;
})(window.Brick || (window.Brick = {}));
