// Silat Duel — original WebAudio sounds: gamelan-inspired tones, no audio files.
// Everything is synthesized: struck metal for hits, a low gong for round ends,
// a soft pentatonic loop for the arena ambience. Silent until the first key
// press or click creates the AudioContext (browsers require a user gesture).

import { SCALE_FREQUENCIES } from './config.js';

// A short pentatonic melody, played sparsely over a low drone, in 8th-note steps.
const MELODY = [0, 2, 4, 2, 5, 4, 2, 0, 3, 2, 4, 7, 5, 4, 2, 1];
const MELODY_STEP_SECONDS = 0.42;

export function createAudio() {
  let ctx = null;
  let master = null;
  let musicGain = null;
  let muted = false;
  let musicTimer = null;
  let melodyIndex = 0;
  let barCount = 0;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') void ctx.resume();
      return true;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return false;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.9;
      master.connect(ctx.destination);
      musicGain = ctx.createGain();
      musicGain.gain.value = 0.16;
      musicGain.connect(master);
    } catch {
      return false;
    }
    return true;
  }

  /** A struck tone: sine body plus a bright partial, exponential decay. */
  function tone(freq, seconds, volume, when = 0, type = 'sine') {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(volume, t0 + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t0);
    osc.stop(t0 + seconds + 0.05);
  }

  /** Filtered noise burst (whoosh / thud body). */
  function noise(seconds, volume, filterFreq, when = 0, sweepTo = null) {
    if (!ctx || !master) return;
    const t0 = ctx.currentTime + when;
    const length = Math.max(1, Math.floor(ctx.sampleRate * seconds));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq, t0);
    if (sweepTo !== null) filter.frequency.exponentialRampToValueAtTime(sweepTo, t0 + seconds);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, t0);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + seconds);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(t0);
    source.stop(t0 + seconds);
  }

  function playStep() {
    if (!ctx || muted) return;
    const note = MELODY[melodyIndex % MELODY.length];
    const freq = SCALE_FREQUENCIES[note % SCALE_FREQUENCIES.length] * (note >= SCALE_FREQUENCIES.length ? 2 : 1);
    // Kenong-like struck tone into the quiet music bus.
    const t0 = ctx.currentTime;
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = freq;
    const osc2 = ctx.createOscillator();
    osc2.type = 'sine';
    osc2.frequency.value = freq * 2.76; // inharmonic partial: a struck-metal colour
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0, t0);
    gain.gain.linearRampToValueAtTime(0.5, t0 + 0.006);
    gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 1.1);
    osc.connect(gain);
    osc2.connect(gain);
    gain.connect(musicGain);
    osc.start(t0);
    osc2.start(t0);
    osc.stop(t0 + 1.2);
    osc2.stop(t0 + 1.2);
    melodyIndex += 1;
    if (melodyIndex % MELODY.length === 0) {
      barCount += 1;
      if (barCount % 4 === 0) gong(0.25); // a soft gong every four phrases
    }
  }

  function startMusic() {
    if (!ensure() || musicTimer !== null) return;
    musicTimer = window.setInterval(playStep, MELODY_STEP_SECONDS * 1000);
  }

  function stopMusic() {
    if (musicTimer !== null) {
      window.clearInterval(musicTimer);
      musicTimer = null;
    }
  }

  function gong(volume = 0.5) {
    if (!ensure()) return;
    tone(98, 2.6, volume, 0, 'sine');
    tone(147, 2.0, volume * 0.55, 0, 'sine');
    tone(196, 1.4, volume * 0.3, 0, 'triangle');
    noise(0.4, volume * 0.25, 500);
  }

  return {
    unlock() {
      ensure();
    },
    startMusic,
    stopMusic,
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.9;
      if (muted) stopMusic();
      else startMusic();
    },
    isMuted() {
      return muted;
    },
    select() {
      if (!ensure()) return;
      tone(523.25, 0.12, 0.25, 0, 'triangle');
      tone(784, 0.18, 0.2, 0.07, 'triangle');
    },
    jump() {
      if (!ensure()) return;
      noise(0.22, 0.16, 900, 0, 2600);
    },
    swing() {
      if (!ensure()) return;
      noise(0.12, 0.1, 1400, 0, 500);
    },
    hit(power = 1) {
      if (!ensure()) return;
      // Struck-metal clang plus a low thud; heavier hits ring lower and longer.
      tone(220 + 180 * (1 - Math.min(1, power)), 0.22 + 0.1 * power, 0.5, 0, 'triangle');
      tone(440 * (1 + 0.1 * power), 0.12, 0.3, 0, 'square');
      noise(0.14, 0.45 * power, 700);
      tone(70, 0.18, 0.55 * power, 0, 'sine');
    },
    block() {
      if (!ensure()) return;
      tone(880, 0.09, 0.28, 0, 'triangle');
      tone(1318, 0.07, 0.18, 0, 'sine');
      noise(0.06, 0.2, 3200);
    },
    special() {
      if (!ensure()) return;
      // Rising pentatonic run, then a deep boom.
      [0, 2, 4, 5, 7].forEach((step, i) => tone(SCALE_FREQUENCIES[step % SCALE_FREQUENCIES.length] * 2, 0.22, 0.22, i * 0.05, 'triangle'));
      tone(65, 0.7, 0.6, 0.28, 'sine');
      noise(0.5, 0.3, 400, 0.28, 180);
    },
    ko() {
      if (!ensure()) return;
      gong(0.7);
      tone(55, 1.2, 0.5, 0.1, 'sine');
    },
    gong,
  };
}
