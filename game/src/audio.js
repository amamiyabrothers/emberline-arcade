// Tiny WebAudio synth: every sound is an oscillator or filtered noise burst,
// made up on the spot. No audio files, no network, and nothing breaks when
// the browser refuses audio (private windows, no gesture yet): every call is
// guarded and the context is built lazily on the first real sound.
export function createAudio() {
  let context = null;
  let master = null;
  let muted = false;

  function ensure() {
    if (context) return true;
    try {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (!Ctor) return false;
      context = new Ctor();
      master = context.createGain();
      master.gain.value = 0.16;
      master.connect(context.destination);
      return true;
    } catch {
      return false;
    }
  }

  function resume() {
    if (context && context.state === 'suspended') {
      context.resume().catch(() => {});
    }
  }

  function tone({ type = 'sine', from = 440, to = null, seconds = 0.12, gain = 0.5, delay = 0 }) {
    if (muted || !ensure()) return;
    resume();
    try {
      const start = context.currentTime + delay;
      const osc = context.createOscillator();
      const amp = context.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(from, start);
      if (to !== null) osc.frequency.exponentialRampToValueAtTime(Math.max(1, to), start + seconds);
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      osc.connect(amp);
      amp.connect(master);
      osc.start(start);
      osc.stop(start + seconds + 0.02);
    } catch {
      // Sound is garnish; a failed blip never stops the game.
    }
  }

  function noise({ seconds = 0.12, gain = 0.5, from = 2400, to = 300, delay = 0 }) {
    if (muted || !ensure()) return;
    resume();
    try {
      const start = context.currentTime + delay;
      const length = Math.max(1, Math.floor(context.sampleRate * seconds));
      const buffer = context.createBuffer(1, length, context.sampleRate);
      const data = buffer.getChannelData(0);
      for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
      const source = context.createBufferSource();
      source.buffer = buffer;
      const filter = context.createBiquadFilter();
      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(from, start);
      filter.frequency.exponentialRampToValueAtTime(Math.max(20, to), start + seconds);
      const amp = context.createGain();
      amp.gain.setValueAtTime(gain, start);
      amp.gain.exponentialRampToValueAtTime(0.001, start + seconds);
      source.connect(filter);
      filter.connect(amp);
      amp.connect(master);
      source.start(start);
    } catch {
      // See tone(): garnish only.
    }
  }

  return {
    /** A wisp burns: a short bright crackle, pitched up as the combo climbs. */
    burn(combo) {
      const lift = Math.min(combo, 9) * 28;
      noise({ seconds: 0.1, gain: 0.55, from: 2600 + lift, to: 420 });
      tone({ type: 'triangle', from: 620 + lift, to: 1180 + lift, seconds: 0.09, gain: 0.28 });
    },
    /** A wisp reaches the light: a low thud under a dull boom. */
    hit() {
      tone({ type: 'sine', from: 150, to: 42, seconds: 0.34, gain: 0.8 });
      noise({ seconds: 0.22, gain: 0.4, from: 700, to: 90 });
    },
    /** Overcharge kicks in: a rising tone that says "this is your window". */
    overcharge() {
      tone({ type: 'sawtooth', from: 220, to: 880, seconds: 0.3, gain: 0.22 });
    },
    /** The beam overheats: a falling, spent sigh. */
    overheat() {
      tone({ type: 'sawtooth', from: 520, to: 110, seconds: 0.5, gain: 0.22 });
    },
    /** A wave clears: a small two-note chime, higher each wave. */
    waveClear(wave) {
      const base = 520 + Math.min(wave, 12) * 18;
      tone({ type: 'sine', from: base, seconds: 0.14, gain: 0.35 });
      tone({ type: 'sine', from: base * 1.5, seconds: 0.22, gain: 0.35, delay: 0.11 });
    },
    /** A titan burns: a deep, long crackle. */
    titan() {
      noise({ seconds: 0.5, gain: 0.6, from: 1800, to: 120 });
      tone({ type: 'sine', from: 110, to: 34, seconds: 0.55, gain: 0.7 });
    },
    click() {
      tone({ type: 'triangle', from: 880, to: 660, seconds: 0.06, gain: 0.25 });
    },
    /** Call from a real user gesture so the context is allowed to start. */
    unlock() {
      if (ensure()) resume();
    },
    toggleMute() {
      muted = !muted;
      return muted;
    },
    isMuted() {
      return muted;
    },
  };
}
