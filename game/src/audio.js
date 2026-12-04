// Starlight Survey — sound, synthesized with WebAudio. No audio files:
// every blip is an oscillator started on a user gesture, so the game stays
// silent (and legal) until the player touches it.

export function createAudio() {
  const audio = { ctx: null, master: null, thrustOsc: null, thrustGain: null };

  audio.unlock = function unlock() {
    if (audio.ctx) {
      if (audio.ctx.state === 'suspended') audio.ctx.resume();
      return;
    }
    try {
      const Ctx = window.AudioContext ?? window.webkitAudioContext;
      if (!Ctx) return;
      audio.ctx = new Ctx();
      audio.master = audio.ctx.createGain();
      audio.master.gain.value = 0.16;
      audio.master.connect(audio.ctx.destination);
    } catch {
      audio.ctx = null;
    }
  };

  function tone(freq, dur, type, vol, slideTo) {
    if (!audio.ctx) return;
    try {
      const t0 = audio.ctx.currentTime;
      const osc = audio.ctx.createOscillator();
      const gain = audio.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freq, t0);
      if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
      osc.connect(gain);
      gain.connect(audio.master);
      osc.start(t0);
      osc.stop(t0 + dur);
    } catch {
      // Sound is garnish; a failure never breaks the game.
    }
  }

  // One-shot effects, named for the moment they mark.
  audio.scanPing = function scanPing() { tone(880, 0.18, 'sine', 0.5, 1320); };
  audio.discovery = function discovery() {
    tone(523, 0.16, 'triangle', 0.5);
    setTimeout(() => tone(784, 0.22, 'triangle', 0.5), 110);
    setTimeout(() => tone(1046, 0.3, 'triangle', 0.45), 220);
  };
  audio.coin = function coin() { tone(1245, 0.1, 'square', 0.25, 1660); };
  audio.mineTick = function mineTick() { tone(220, 0.06, 'sawtooth', 0.18, 180); };
  audio.alarm = function alarm() { tone(196, 0.3, 'sawtooth', 0.3, 147); };
  audio.dock = function dock() { tone(392, 0.2, 'sine', 0.4, 523); };

  // A low hum while the engine burns, stopped when thrust ends.
  audio.setThrust = function setThrust(on) {
    if (!audio.ctx) return;
    try {
      if (on && !audio.thrustOsc) {
        const osc = audio.ctx.createOscillator();
        const gain = audio.ctx.createGain();
        osc.type = 'sawtooth';
        osc.frequency.value = 62;
        gain.gain.value = 0.05;
        osc.connect(gain);
        gain.connect(audio.master);
        osc.start();
        audio.thrustOsc = osc;
        audio.thrustGain = gain;
      } else if (!on && audio.thrustOsc) {
        audio.thrustOsc.stop();
        audio.thrustOsc = null;
        audio.thrustGain = null;
      }
    } catch {
      audio.thrustOsc = null;
    }
  };

  return audio;
}
