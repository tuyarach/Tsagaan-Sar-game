const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const source = fs.readFileSync(path.join(__dirname, "..", "audio.js"), "utf8");

class Parameter {
  constructor(value = 0) { this.value = value; this.events = []; }
  setValueAtTime(value, time) { this.value = value; this.events.push({ value, time, kind: "set" }); }
  linearRampToValueAtTime(value, time) { this.value = value; this.events.push({ value, time, kind: "linear" }); }
  exponentialRampToValueAtTime(value, time) { this.value = value; this.events.push({ value, time, kind: "exponential" }); }
  cancelScheduledValues() {}
}

function environment({ supported = true, broken = false } = {}) {
  const intervals = new Map(), contexts = [], events = {}, storage = new Map();
  let nextInterval = 1;
  class AudioContext {
    constructor() {
      this.state = "suspended";
      this.currentTime = 0;
      this.sampleRate = 8000;
      this.nodes = [];
      this.destination = {};
      contexts.push(this);
    }
    node(kind) {
      const node = {
        kind, connections: [],
        connect(target) { this.connections.push(target); },
        start(time) { this.startTime = time; },
        stop(time = 0) { this.stopTime = time; },
      };
      for (const name of ["gain", "frequency", "detune", "Q", "pan", "threshold", "ratio", "attack", "release"]) node[name] = new Parameter();
      this.nodes.push(node);
      return node;
    }
    createGain() { return this.node("gain"); }
    createOscillator() { return this.node("oscillator"); }
    createBufferSource() { return this.node("buffer-source"); }
    createBiquadFilter() { return this.node("filter"); }
    createStereoPanner() { return this.node("panner"); }
    createDynamicsCompressor() { if (broken) throw new Error("Audio unavailable"); return this.node("compressor"); }
    createBuffer(channels, length) { const samples = new Float32Array(length); return { getChannelData() { return samples; } }; }
    resume() { this.state = "running"; return Promise.resolve(); }
    suspend() { this.state = "suspended"; return Promise.resolve(); }
    advance(seconds) {
      if (this.state !== "running") return;
      this.currentTime += seconds;
      for (const callback of intervals.values()) callback();
      for (const node of this.nodes) {
        if (!node.ended && node.stopTime !== undefined && node.stopTime <= this.currentTime) {
          node.ended = true;
          node.onended?.();
        }
      }
    }
  }
  const document = { hidden: false, addEventListener(name, listener) { events[name] = listener; } };
  const sandbox = {
    window: {
      AudioContext: supported ? AudioContext : undefined,
      localStorage: { getItem(key) { return storage.get(key); }, setItem(key, value) { storage.set(key, value); } },
    },
    document,
    setInterval(callback) { const id = nextInterval++; intervals.set(id, callback); return id; },
    clearInterval(id) { intervals.delete(id); },
    Math, Promise, Set, Map,
  };
  vm.runInNewContext(source, sandbox);
  return { audio: sandbox.window.TSAGAAN_SAR_AUDIO, contexts, intervals, events, document, storage };
}

(async () => {
  const e = environment();
  assert.equal(e.audio.supported, true);
  assert.equal(e.contexts.length, 0, "Loading the page must not start browser audio");
  e.audio.startMusic();
  assert.equal(e.contexts.length, 0, "Music waits for an explicit user gesture");
  assert.equal(await e.audio.unlock(), true);
  const context = e.contexts[0];
  assert.equal(context.state, "running");
  assert.equal(e.intervals.size, 1);
  e.audio.startMusic();
  e.audio.startMusic();
  assert.equal(e.intervals.size, 1, "New visits must not create overlapping music loops");
  context.advance(3);
  const music = context.nodes.filter(node => node.music);
  assert.ok(music.length > 4);
  for (const node of music) {
    const midi = Math.round(69 + 12 * Math.log2(node.frequency.value / 440));
    assert.ok([2, 4, 6, 9, 11].includes(midi % 12), "The original melody and accompaniment stay pentatonic");
    assert.ok(node.stopTime > node.startTime);
  }
  e.audio.setMood(1);
  assert.ok(Math.abs(context.nodes[1].gain.value - 0.22) < 0.001, "Music softens as the day ends");

  for (const effect of ["arrival", "welcome", "pickup", "serve", "tea", "wash", "refill-tea", "refill-buuz", "miss", "win", "lose"]) {
    const before = context.nodes.length;
    e.audio.play(effect);
    assert.ok(context.nodes.length > before, `${effect} must produce sound`);
  }
  const beforeDuplicate = context.nodes.length;
  e.audio.play("miss");
  assert.equal(context.nodes.length, beforeDuplicate, "Simultaneous misses should not stack identical cues");

  e.audio.setMuted(true);
  assert.equal(context.nodes[0].gain.value, 0);
  assert.equal(e.storage.get("tsagaan-sar-muted"), "true");
  const mutedCount = context.nodes.length;
  e.audio.play("wash");
  assert.equal(context.nodes.length, mutedCount);
  e.audio.setMuted(false);
  assert.equal(context.nodes[0].gain.value, 0.6);

  e.audio.setPaused(true);
  const pausedTime = context.currentTime, pausedCount = context.nodes.length;
  context.advance(10);
  e.audio.play("pickup");
  assert.equal(context.currentTime, pausedTime);
  assert.equal(context.nodes.length, pausedCount);
  e.audio.setPaused(false);
  await Promise.resolve();
  assert.equal(context.state, "running");
  context.advance(0.5);
  assert.ok(context.currentTime > pausedTime);

  e.document.hidden = true;
  e.events.visibilitychange();
  assert.equal(context.state, "suspended");
  e.document.hidden = false;
  e.events.visibilitychange();
  await Promise.resolve();
  assert.equal(context.state, "running");
  e.audio.stopMusic();
  assert.equal(e.intervals.size, 0);
  const stoppedCount = context.nodes.length;
  context.advance(5);
  assert.equal(context.nodes.length, stoppedCount);
  e.audio.play("win");
  assert.ok(context.nodes.length > stoppedCount, "Result cues remain audible after music stops");
  e.audio.stop();
  assert.equal(e.intervals.size, 0);
  assert.ok(context.nodes.filter(node => node.startTime !== undefined).every(node => node.stopTime !== undefined));
  e.audio.startMusic();
  assert.equal(e.intervals.size, 1, "Restart starts exactly one new music loop");
  e.audio.stop();

  const unavailable = environment({ supported: false });
  assert.equal(await unavailable.audio.unlock(), false);
  unavailable.audio.startMusic();
  unavailable.audio.play("arrival");
  unavailable.audio.stop();
  assert.equal(unavailable.intervals.size, 0);
  const broken = environment({ broken: true });
  assert.equal(await broken.audio.unlock(), false);
  assert.doesNotThrow(() => broken.audio.play("arrival"));
  console.log("Audio unlocking, music scheduling, effects, mute, pause, hidden tabs, restart, and unsupported-browser fallback passed.");
})().catch(error => { console.error(error); process.exitCode = 1; });
