// Sound made on the fly with Web Audio, no files: an engine note that follows the RPM, wind noise
// that rises with airspeed, a temple-bell chime for each ring, a tyre chirp on touchdown, a stall
// buzzer and a crash thud. Starts on the first key or click, as browsers require.

export function createAudio() {
  let ctx = null;
  let muted = false;
  let engine = null;
  let engineGain = null;
  let harmonic = null;
  let windGain = null;
  let windFilter = null;
  let master = null;

  function start() {
    if (ctx) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ctx = new Ctx();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.5;
    master.connect(ctx.destination);
    engine = ctx.createOscillator();
    engine.type = 'sawtooth';
    harmonic = ctx.createOscillator();
    harmonic.type = 'square';
    const lowpass = ctx.createBiquadFilter();
    lowpass.type = 'lowpass';
    lowpass.frequency.value = 520;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engine.connect(lowpass);
    harmonic.connect(lowpass);
    lowpass.connect(engineGain);
    engineGain.connect(master);
    engine.start();
    harmonic.start();
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    src.loop = true;
    windFilter = ctx.createBiquadFilter();
    windFilter.type = 'bandpass';
    windFilter.Q.value = 0.6;
    windGain = ctx.createGain();
    windGain.gain.value = 0;
    src.connect(windFilter);
    windFilter.connect(windGain);
    windGain.connect(master);
    src.start();
  }

  function tone(freq, duration, type = 'sine', gain = 0.3, decay = duration) {
    if (!ctx) return;
    const o = ctx.createOscillator();
    const v = ctx.createGain();
    o.type = type;
    o.frequency.value = freq;
    v.gain.setValueAtTime(gain, ctx.currentTime);
    v.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + decay);
    o.connect(v);
    v.connect(master);
    o.start();
    o.stop(ctx.currentTime + duration);
  }

  return {
    start,
    toggleMute() {
      muted = !muted;
      if (master) master.gain.value = muted ? 0 : 0.5;
      return muted;
    },
    /** Follow the engine and the airflow each frame. */
    update(rpm, airspeed, running) {
      if (!ctx) return;
      const t = ctx.currentTime;
      engine.frequency.setTargetAtTime(38 + rpm * 70, t, 0.08);
      harmonic.frequency.setTargetAtTime(76 + rpm * 141, t, 0.08);
      engineGain.gain.setTargetAtTime(running ? 0.05 + rpm * 0.12 : 0, t, 0.1);
      windGain.gain.setTargetAtTime(running ? Math.min(0.35, airspeed / 300) : 0, t, 0.2);
      windFilter.frequency.setTargetAtTime(300 + airspeed * 12, t, 0.2);
    },
    ring() {
      // A small temple bell: a fundamental and two inharmonic partials.
      tone(660, 2.2, 'sine', 0.25, 2.2);
      tone(1650, 1.4, 'sine', 0.1, 1.2);
      tone(2310, 0.9, 'sine', 0.06, 0.8);
    },
    touchdown(sink) {
      tone(180 + sink * 20, 0.25, 'triangle', 0.25, 0.2);
    },
    stall() {
      tone(420, 0.35, 'square', 0.12, 0.3);
    },
    crash() {
      tone(55, 1.2, 'sawtooth', 0.5, 1.1);
      tone(90, 0.8, 'square', 0.3, 0.7);
    },
    complete() {
      [523, 659, 784, 1047].forEach((f, i) => setTimeout(() => tone(f, 1.2, 'sine', 0.18, 1.1), i * 160));
    },
  };
}
