// Synthesised sound only: whistle, kicks, posts and a crowd that swells
// when a goal goes in. No audio files, so the game stays fully offline.

let ctx = null;
let muted = false;
let crowdGain = null;

export function setMuted(value) { muted = value; }
export function isMuted() { return muted; }

export function ensureAudio() {
  if (ctx || muted) return;
  try {
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    startCrowdBed();
  } catch (err) {
    ctx = null;
  }
}

function startCrowdBed() {
  const len = ctx.sampleRate * 2;
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < len; i++) {
    const white = Math.random() * 2 - 1;
    last = last * 0.96 + white * 0.04;
    data[i] = last * 2.4;
  }
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  src.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 700;
  crowdGain = ctx.createGain();
  crowdGain.gain.value = 0.035;
  src.connect(filter).connect(crowdGain).connect(ctx.destination);
  src.start();
}

function tone(freq, dur, type, gain, slideTo) {
  if (!ctx || muted) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
  g.gain.setValueAtTime(gain, t);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  osc.connect(g).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + dur + 0.02);
}

export function whistle(times) {
  for (let i = 0; i < times; i++) {
    setTimeout(() => tone(2350, 0.16, "square", 0.028, 2250), i * 220);
  }
}

export function kickSound(power) {
  tone(120 + power * 60, 0.12, "sine", 0.16, 55);
}

export function postSound() {
  tone(1180, 0.35, "triangle", 0.09, 1120);
  tone(1770, 0.22, "triangle", 0.05, 1700);
}

export function saveSound() {
  tone(300, 0.14, "sine", 0.12, 140);
}

export function crowdRoar(big) {
  if (!ctx || muted || !crowdGain) return;
  const t = ctx.currentTime;
  crowdGain.gain.cancelScheduledValues(t);
  crowdGain.gain.setValueAtTime(big ? 0.30 : 0.16, t);
  crowdGain.gain.exponentialRampToValueAtTime(0.035, t + 2.6);
  if (big) {
    [523, 659, 784].forEach((f, i) =>
      setTimeout(() => tone(f, 0.28, "triangle", 0.06), i * 110));
  }
}
