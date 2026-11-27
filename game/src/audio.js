// Synthesised sound, no audio files: a wind-and-engine hum whose pitch follows the throttle,
// a chime for a ring, a low thud for a crash, a rising arpeggio for the delivery. Everything
// starts on the first user gesture, so a silent page load stays silent.

export function createAudio() {
  let ctx = null;
  let engine = null;
  let engineGain = null;
  let wind = null;
  let windGain = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AudioCtx = window.AudioContext ?? window.webkitAudioContext;
      if (!AudioCtx) return false;
      ctx = new AudioCtx();
      // Engine: two detuned saws through a low-pass, quiet enough to sit under the wind.
      engine = ctx.createOscillator();
      engine.type = 'sawtooth';
      engine.frequency.value = 52;
      const engine2 = ctx.createOscillator();
      engine2.type = 'sawtooth';
      engine2.frequency.value = 78;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.value = 420;
      engineGain = ctx.createGain();
      engineGain.gain.value = 0;
      engine.connect(filter);
      engine2.connect(filter);
      filter.connect(engineGain);
      engineGain.connect(ctx.destination);
      engine.start();
      engine2.start();
      // Wind: looped noise, shaped by a band-pass.
      const len = ctx.sampleRate * 2;
      const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
      wind = ctx.createBufferSource();
      wind.buffer = buffer;
      wind.loop = true;
      const windFilter = ctx.createBiquadFilter();
      windFilter.type = 'bandpass';
      windFilter.frequency.value = 900;
      windFilter.Q.value = 0.6;
      windGain = ctx.createGain();
      windGain.gain.value = 0;
      wind.connect(windFilter);
      windFilter.connect(windGain);
      windGain.connect(ctx.destination);
      wind.start();
      return true;
    } catch {
      return false;
    }
  }

  /** Call every frame while flying: the hum follows throttle and speed. */
  function setFlight(throttle, speed, active) {
    if (!ctx || muted) return;
    const t = ctx.currentTime;
    engineGain.gain.setTargetAtTime(active ? 0.028 + throttle * 0.05 : 0, t, 0.1);
    engine.frequency.setTargetAtTime(46 + throttle * 60 + speed * 0.12, t, 0.1);
    windGain.gain.setTargetAtTime(active ? 0.012 + speed * 0.00035 : 0, t, 0.15);
  }

  function tone(freq, dur, type, vol, when = 0) {
    if (!ctx || muted) return;
    const t = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(vol, t + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(t);
    osc.stop(t + dur + 0.05);
  }

  return {
    unlock() {
      ensure();
    },
    setFlight,
    ring() {
      tone(880, 0.28, 'sine', 0.16);
      tone(1318, 0.4, 'sine', 0.12, 0.07);
    },
    crash() {
      tone(70, 0.5, 'triangle', 0.25);
      tone(48, 0.7, 'sine', 0.2, 0.05);
    },
    land() {
      [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.5, 'sine', 0.14, i * 0.12));
    },
    toggleMute() {
      muted = !muted;
      if (ctx) {
        if (engineGain) engineGain.gain.value = 0;
        if (windGain) windGain.gain.value = 0;
      }
      return muted;
    },
  };
}
