// Sound, all synthesised with WebAudio: no audio files, nothing to download. A referee
// whistle, the thump of a kick scaled by power, a metallic post ping, a save thud, and the
// crowd — a low murmur under play that swells into a cheer when the ball crosses the line.
// The context starts on the first user gesture, as browsers require; M mutes everything.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crowdGain = null;
  let muted = false;
  let crowdLevel = 0.25;

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.85;
    master.connect(ctx.destination);
    startCrowdBed();
    return true;
  }

  function noiseBuffer(seconds) {
    const len = Math.floor(ctx.sampleRate * seconds);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    return buffer;
  }

  /** The crowd bed: looped filtered noise whose gain follows the match excitement. */
  function startCrowdBed() {
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(2.5);
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 900;
    filter.Q.value = 0.45;
    crowdGain = ctx.createGain();
    crowdGain.gain.value = 0.02;
    src.connect(filter);
    filter.connect(crowdGain);
    crowdGain.connect(master);
    src.start();
  }

  function tone(freq, type, seconds, gain, slideTo) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    osc.connect(g);
    g.connect(master);
    osc.start(t);
    osc.stop(t + seconds + 0.02);
  }

  function noiseBurst(seconds, gain, filterFreq, type) {
    if (!ctx) return;
    const t = ctx.currentTime;
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(seconds);
    const filter = ctx.createBiquadFilter();
    filter.type = type || 'lowpass';
    filter.frequency.value = filterFreq;
    const g = ctx.createGain();
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
    src.connect(filter);
    filter.connect(g);
    g.connect(master);
    src.start(t);
  }

  return {
    /** Call from any user gesture (click, key) so the browser lets sound start. */
    unlock() {
      ensureContext();
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.85;
    },
    isMuted() {
      return muted;
    },
    /** Referee whistle: short for kickoffs and restarts, long triple blast at full time. */
    whistle(long) {
      if (!ensureContext()) return;
      const blast = (delay, seconds) => {
        if (!ctx) return;
        const t = ctx.currentTime + delay;
        const osc = ctx.createOscillator();
        const g = ctx.createGain();
        osc.type = 'square';
        osc.frequency.value = 2350;
        const warble = ctx.createOscillator();
        const warbleGain = ctx.createGain();
        warble.frequency.value = 38;
        warbleGain.gain.value = 260;
        warble.connect(warbleGain);
        warbleGain.connect(osc.frequency);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(0.11, t + 0.02);
        g.gain.setValueAtTime(0.11, t + seconds - 0.03);
        g.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
        osc.connect(g);
        g.connect(master);
        osc.start(t);
        warble.start(t);
        osc.stop(t + seconds + 0.02);
        warble.stop(t + seconds + 0.02);
      };
      if (long) {
        blast(0, 0.22);
        blast(0.3, 0.22);
        blast(0.6, 0.55);
      } else {
        blast(0, 0.28);
      }
    },
    /** Boot on ball: a low thump plus a click, louder and deeper with shot power. */
    kick(power) {
      if (!ensureContext()) return;
      tone(150 - power * 55, 'sine', 0.14, 0.25 + power * 0.3, 55);
      noiseBurst(0.05, 0.1 + power * 0.14, 2600, 'highpass');
    },
    tackle() {
      if (!ensureContext()) return;
      noiseBurst(0.09, 0.16, 700, 'lowpass');
      tone(95, 'sine', 0.1, 0.14, 60);
    },
    /** The post sings: two inharmonic partials with a fast decay. */
    post() {
      if (!ensureContext()) return;
      tone(1244, 'triangle', 0.5, 0.14);
      tone(1865, 'triangle', 0.32, 0.08);
    },
    save() {
      if (!ensureContext()) return;
      tone(120, 'sine', 0.12, 0.2, 70);
      noiseBurst(0.07, 0.1, 1200, 'bandpass');
    },
    /** Goal: crowd roar swell plus a two-note horn the kampung brass section would envy. */
    goal() {
      if (!ensureContext()) return;
      if (crowdGain && ctx) {
        const t = ctx.currentTime;
        crowdGain.gain.cancelScheduledValues(t);
        crowdGain.gain.setValueAtTime(Math.max(crowdGain.gain.value, 0.16), t);
        crowdGain.gain.exponentialRampToValueAtTime(0.3, t + 0.25);
        crowdGain.gain.exponentialRampToValueAtTime(0.05, t + 2.4);
      }
      tone(392, 'sawtooth', 0.5, 0.07);
      setTimeout(() => tone(523, 'sawtooth', 0.7, 0.07), 160);
      noiseBurst(1.4, 0.2, 1400, 'bandpass');
    },
    click() {
      if (!ensureContext()) return;
      tone(660, 'triangle', 0.06, 0.08);
    },
    /** Feeds the crowd bed: call every frame with the world's excitement level 0..1. */
    setCrowd(level) {
      crowdLevel = level;
      if (crowdGain && ctx) {
        const target = 0.015 + crowdLevel * 0.05;
        crowdGain.gain.setTargetAtTime(target, ctx.currentTime, 0.4);
      }
    },
  };
}
