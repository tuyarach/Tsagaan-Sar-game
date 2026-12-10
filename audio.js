// Original synthesized music and household sounds. No external audio downloads.
(() => {
  "use strict";
  const Context = window.AudioContext || window.webkitAudioContext;
  const STEP_SECONDS = 60 / 72 / 2;
  // D-major pentatonic melody, with space between phrases.
  const MELODY = [
    62, null, 66, null, 69, 71, 69, null, 66, null, 64, null, 62, null, null, null,
    64, null, 66, 69, 71, null, 69, null, 66, 64, 62, null, 64, null, null, null,
    69, null, 71, 74, 71, null, 69, null, 66, null, 64, 66, 62, null, null, null,
    66, null, 69, null, 71, 69, 66, null, 64, null, 62, null, 64, 66, 62, null,
  ];
  const ROOTS = [38, 35, 38, 33];
  let muted = false;
  try { muted = window.localStorage?.getItem("tsagaan-sar-muted") === "true"; } catch (_) {}
  let context = null, master = null, musicBus = null, effectsBus = null, noise = null;
  let paused = false, hidden = false, musicWanted = false, musicPlaying = false;
  let interval = null, step = 0, nextStep = 0, mood = 0, footClock = 0;
  const voices = new Set();
  const lastEffects = new Map();

  function gainTo(parameter, value, seconds = 0.04) {
    parameter.cancelScheduledValues(context.currentTime);
    parameter.setValueAtTime(parameter.value, context.currentTime);
    parameter.linearRampToValueAtTime(value, context.currentTime + seconds);
  }

  function register(source, music) {
    source.music = music;
    voices.add(source);
    source.onended = () => voices.delete(source);
    return source;
  }

  function tone(midi, when, duration, level, { music = false, type = "sine", pan = 0, attack = 0.008, detune = 0 } = {}) {
    const source = register(context.createOscillator(), music);
    source.type = type;
    source.frequency.setValueAtTime(440 * 2 ** ((midi - 69) / 12), when);
    source.detune.setValueAtTime(detune, when);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(Math.max(level, 0.0001), when + attack);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.connect(envelope);
    const bus = music ? musicBus : effectsBus;
    if (context.createStereoPanner) {
      const position = context.createStereoPanner();
      position.pan.setValueAtTime(pan, when);
      envelope.connect(position);
      position.connect(bus);
    } else envelope.connect(bus);
    source.start(when);
    source.stop(when + duration + 0.04);
  }

  function noiseHit(when, duration, level, frequency, type = "bandpass") {
    const source = register(context.createBufferSource(), false);
    source.buffer = noise;
    const filter = context.createBiquadFilter();
    filter.type = type;
    filter.frequency.setValueAtTime(frequency, when);
    filter.Q.setValueAtTime(0.7, when);
    const envelope = context.createGain();
    envelope.gain.setValueAtTime(0.0001, when);
    envelope.gain.exponentialRampToValueAtTime(level, when + 0.008);
    envelope.gain.exponentialRampToValueAtTime(0.0001, when + duration);
    source.connect(filter);
    filter.connect(envelope);
    envelope.connect(effectsBus);
    source.start(when);
    source.stop(when + duration + 0.04);
  }

  function clink(when, level = 0.13) {
    tone(86, when, 0.22, level);
    tone(98, when + 0.002, 0.12, level * 0.3);
  }

  function scheduleMusic() {
    if (!context || !musicPlaying || paused || hidden || context.state !== "running") return;
    while (nextStep < context.currentTime + 0.25) {
      const note = MELODY[step % MELODY.length];
      if (note !== null) {
        const pan = step % 4 < 2 ? -0.12 : 0.12;
        tone(note, nextStep, 1.5, 0.22, { music: true, type: "triangle", pan });
        tone(note + 12, nextStep + 0.002, 0.65, 0.035, { music: true, pan: -pan });
      }
      if (step % 16 === 0) {
        const root = ROOTS[Math.floor(step / 16) % ROOTS.length];
        for (const [offset, detune] of [[0, -3], [7, 3]]) {
          tone(root + offset, nextStep, STEP_SECONDS * 16 + 0.25, 0.07,
            { music: true, type: "triangle", attack: 0.65, detune, pan: offset ? 0.2 : -0.2 });
        }
      }
      step++;
      nextStep += STEP_SECONDS;
    }
  }

  function startMusic() {
    musicWanted = true;
    if (!context || musicPlaying) return;
    musicPlaying = true;
    step = 0;
    nextStep = context.currentTime + 0.06;
    gainTo(musicBus.gain, 0.3 - mood * 0.08, 0.4);
    interval = setInterval(scheduleMusic, 40);
    scheduleMusic();
  }

  function stopMusic() {
    musicWanted = false;
    musicPlaying = false;
    if (interval !== null) clearInterval(interval);
    interval = null;
    if (!context) return;
    gainTo(musicBus.gain, 0, 0.35);
    for (const source of voices) {
      if (source.music) {
        try { source.stop(context.currentTime + 0.4); } catch (_) {}
      }
    }
  }

  function syncPlayback() {
    if (!context) return Promise.resolve(false);
    let operation;
    try { operation = paused || hidden ? context.suspend() : context.resume(); }
    catch (_) { return Promise.resolve(false); }
    return Promise.resolve(operation).then(() => {
      scheduleMusic();
      return true;
    }).catch(() => false);
  }

  function unlock() {
    if (!Context) return Promise.resolve(false);
    try {
      if (!context) {
        context = new Context();
        master = context.createGain();
        master.gain.value = muted ? 0 : 0.6;
        musicBus = context.createGain();
        musicBus.gain.value = 0;
        effectsBus = context.createGain();
        effectsBus.gain.value = 0.5;
        const compressor = context.createDynamicsCompressor();
        compressor.threshold.value = -18;
        compressor.ratio.value = 3;
        compressor.attack.value = 0.01;
        compressor.release.value = 0.2;
        musicBus.connect(compressor);
        effectsBus.connect(compressor);
        compressor.connect(master);
        master.connect(context.destination);
        noise = context.createBuffer(1, context.sampleRate * 2, context.sampleRate);
        const samples = noise.getChannelData(0);
        let seed = 535;
        for (let index = 0; index < samples.length; index++) {
          seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5;
          samples[index] = (seed >>> 0) / 2147483648 - 1;
        }
        if (musicWanted) startMusic();
      }
      return syncPlayback();
    } catch (_) {
      try { context?.close?.()?.catch?.(() => {}); } catch (_) {}
      context = null;
      master = musicBus = effectsBus = noise = null;
      musicPlaying = false;
      if (interval !== null) clearInterval(interval);
      interval = null;
      voices.clear();
      return Promise.resolve(false);
    }
  }

  function play(effect) {
    if (!context || muted || paused || hidden || context.state === "closed") return;
    const now = context.currentTime + 0.015;
    const cooldown = effect === "step" ? 0.08 : 0.14;
    if (now - (lastEffects.get(effect) ?? -Infinity) < cooldown) return;
    lastEffects.set(effect, now);
    switch (effect) {
      case "arrival":
        for (const offset of [0, 0.14, 0.28]) {
          noiseHit(now + offset, 0.075, 0.15, 420, "lowpass");
          tone(47, now + offset, 0.09, 0.12);
        }
        break;
      case "welcome":
        [62, 66, 69].forEach((note, index) => tone(note, now + index * 0.16, 0.65, 0.16, { type: "triangle" }));
        break;
      case "pickup": clink(now, 0.11); break;
      case "serve":
        clink(now);
        tone(74, now + 0.08, 0.35, 0.09, { type: "triangle" });
        break;
      case "tea":
        noiseHit(now, 0.38, 0.075, 1800);
        clink(now + 0.12, 0.1);
        break;
      case "wash":
        noiseHit(now, 0.7, 0.12, 1800);
        clink(now + 0.42, 0.11);
        tone(69, now + 0.55, 0.4, 0.12, { type: "triangle" });
        break;
      case "refill-tea":
        noiseHit(now, 0.3, 0.065, 1300);
        tone(74, now + 0.1, 0.5, 0.11);
        break;
      case "refill-buuz":
        noiseHit(now, 0.45, 0.08, 2400);
        tone(69, now + 0.15, 0.5, 0.11);
        break;
      case "miss":
        tone(50, now, 0.3, 0.11, { type: "triangle" });
        tone(45, now + 0.18, 0.45, 0.09, { type: "triangle" });
        break;
      case "win":
        [62, 66, 69, 74].forEach((note, index) => tone(note, now + index * 0.2, 1.3, 0.2, { type: "triangle" }));
        tone(38, now, 2.3, 0.1, { attack: 0.08 });
        break;
      case "lose":
        [62, 59, 57, 50].forEach((note, index) => tone(note, now + index * 0.28, 1.1, 0.15, { type: "triangle" }));
        break;
      case "step":
        noiseHit(now, 0.05, 0.045, 180, "lowpass");
        tone(35, now, 0.06, 0.035);
        break;
    }
  }

  const audio = {
    supported: Boolean(Context),
    get muted() { return muted; },
    unlock, startMusic, stopMusic, play,
    stop() {
      stopMusic();
      for (const source of voices) { try { source.stop(); } catch (_) {} }
      voices.clear();
      lastEffects.clear();
      footClock = 0;
    },
    setMuted(value) {
      muted = Boolean(value);
      try { window.localStorage?.setItem("tsagaan-sar-muted", String(muted)); } catch (_) {}
      if (context) gainTo(master.gain, muted ? 0 : 0.6);
    },
    setPaused(value) {
      if (paused === Boolean(value)) return;
      paused = Boolean(value);
      syncPlayback();
    },
    setMood(progress) {
      const next = Math.max(0, Math.min(1, progress));
      if (Math.abs(next - mood) < 0.01) return;
      mood = next;
      if (context && musicPlaying) gainTo(musicBus.gain, 0.3 - mood * 0.08, 0.8);
    },
    footsteps(delta, moving) {
      if (!moving) { footClock = 0; return; }
      footClock += delta;
      if (footClock >= 0.3) { footClock %= 0.3; play("step"); }
    },
  };
  document.addEventListener?.("visibilitychange", () => {
    hidden = Boolean(document.hidden);
    syncPlayback();
  });
  window.TSAGAAN_SAR_AUDIO = audio;
})();
