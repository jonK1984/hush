/** Distinct, fully synthesized alarm voices. No audio files. */

export const SOUNDS = [
  { id: "airhorn", name: "Airhorn Blast", hint: "Stadium blast" },
  { id: "buzzer", name: "Show Buzzer", hint: "Wrong answer" },
  { id: "klaxon", name: "Car Alarm", hint: "Klaxon siren" },
  { id: "screech", name: "Chalkboard", hint: "Nails on board" },
  { id: "mosquito", name: "Mosquito Tone", hint: "High-pitch beep" },
  { id: "chirp", name: "Smoke Alarm", hint: "Rapid chirps" },
  { id: "drill", name: "Dentist Drill", hint: "High whine" },
  { id: "foghorn", name: "Foghorn", hint: "Low blast" },
  { id: "zombie", name: "Zombie Groan", hint: "Undead groan" },
];

export const SOUND_IDS = new Set(SOUNDS.map((s) => s.id));

function makeNoiseBuffer(ctx, seconds = 2) {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i += 1) {
    data[i] = Math.random() * 2 - 1;
  }
  return buffer;
}

function createMaster(ctx) {
  const master = ctx.createGain();
  master.gain.value = 0.0001;

  const compressor = ctx.createDynamicsCompressor();
  compressor.threshold.value = -10;
  compressor.knee.value = 8;
  compressor.ratio.value = 10;
  compressor.attack.value = 0.003;
  compressor.release.value = 0.12;

  master.connect(compressor);
  compressor.connect(ctx.destination);
  return { master, compressor };
}

function stopNodes(nodes) {
  for (const node of nodes) {
    try {
      if (typeof node.stop === "function") node.stop();
    } catch {
      /* already stopped */
    }
    try {
      node.disconnect();
    } catch {
      /* already disconnected */
    }
  }
}

function startOsc(ctx, type, freq, dest, nodes) {
  const osc = ctx.createOscillator();
  osc.type = type;
  osc.frequency.value = freq;
  osc.connect(dest);
  osc.start();
  nodes.push(osc);
  return osc;
}

function startNoise(ctx, dest, nodes, filter) {
  const src = ctx.createBufferSource();
  src.buffer = makeNoiseBuffer(ctx, 2.5);
  src.loop = true;
  if (filter) {
    src.connect(filter);
    filter.connect(dest);
    nodes.push(filter);
  } else {
    src.connect(dest);
  }
  src.start();
  nodes.push(src);
  return src;
}

function voiceAirhorn(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.55;
  mix.connect(dest);
  nodes.push(mix);

  const freqs = [233, 311, 349, 466];
  freqs.forEach((freq, i) => {
    const osc = startOsc(ctx, "sawtooth", freq, mix, nodes);
    osc.detune.value = (i - 1.5) * 9;
    osc.frequency.setValueAtTime(freq, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(freq * 0.92, ctx.currentTime + 0.18);
  });

  const honk = ctx.createBiquadFilter();
  honk.type = "bandpass";
  honk.frequency.value = 420;
  honk.Q.value = 0.7;
  const noiseGain = ctx.createGain();
  noiseGain.gain.value = 0.18;
  noiseGain.connect(mix);
  nodes.push(noiseGain);
  startNoise(ctx, noiseGain, nodes, honk);
}

function voiceBuzzer(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.7;
  mix.connect(dest);
  nodes.push(mix);

  startOsc(ctx, "square", 98, mix, nodes);
  const buzz = startOsc(ctx, "sawtooth", 104, mix, nodes);
  buzz.detune.value = 18;

  const trem = ctx.createOscillator();
  const tremGain = ctx.createGain();
  trem.frequency.value = 18;
  tremGain.gain.value = 0.35;
  trem.connect(tremGain);
  tremGain.connect(mix.gain);
  trem.start();
  nodes.push(trem, tremGain);
}

function voiceKlaxon(ctx, dest, nodes, duration) {
  const mix = ctx.createGain();
  mix.gain.value = 0.62;
  mix.connect(dest);
  nodes.push(mix);

  const osc = startOsc(ctx, "sawtooth", 440, mix, nodes);
  const osc2 = startOsc(ctx, "square", 445, mix, nodes);
  const now = ctx.currentTime;
  const step = 0.38;
  for (let t = 0; t < duration + 0.4; t += step) {
    const high = Math.round(t / step) % 2 === 0;
    const f = high ? 510 : 380;
    osc.frequency.setValueAtTime(f, now + t);
    osc2.frequency.setValueAtTime(f * 1.01, now + t);
  }
}

function voiceScreech(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.5;
  mix.connect(dest);
  nodes.push(mix);

  const bp = ctx.createBiquadFilter();
  bp.type = "bandpass";
  bp.frequency.value = 2800;
  bp.Q.value = 4.5;
  startNoise(ctx, mix, nodes, bp);

  const lfo = ctx.createOscillator();
  const lfoGain = ctx.createGain();
  lfo.frequency.value = 7.5;
  lfoGain.gain.value = 900;
  lfo.connect(lfoGain);
  lfoGain.connect(bp.frequency);
  lfo.start();
  nodes.push(lfo, lfoGain);

  const squeal = startOsc(ctx, "sawtooth", 2450, mix, nodes);
  const squealGain = ctx.createGain();
  squeal.disconnect();
  squealGain.gain.value = 0.22;
  squeal.connect(squealGain);
  squealGain.connect(mix);
  nodes.push(squealGain);

  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  vib.frequency.value = 11;
  vibGain.gain.value = 180;
  vib.connect(vibGain);
  vibGain.connect(squeal.frequency);
  vib.start();
  nodes.push(vib, vibGain);
}

function voiceMosquito(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.42;
  mix.connect(dest);
  nodes.push(mix);

  startOsc(ctx, "sine", 4200, mix, nodes);
  const high = startOsc(ctx, "sine", 8400, mix, nodes);
  const highGain = ctx.createGain();
  high.disconnect();
  highGain.gain.value = 0.28;
  high.connect(highGain);
  highGain.connect(mix);
  nodes.push(highGain);

  const pulse = ctx.createOscillator();
  const pulseGain = ctx.createGain();
  pulse.type = "square";
  pulse.frequency.value = 14;
  pulseGain.gain.value = 0.28;
  pulse.connect(pulseGain);
  pulseGain.connect(mix.gain);
  pulse.start();
  nodes.push(pulse, pulseGain);
}

function voiceChirp(ctx, dest, nodes, duration) {
  const mix = ctx.createGain();
  mix.gain.value = 0.0001;
  mix.connect(dest);
  nodes.push(mix);

  startOsc(ctx, "square", 3250, mix, nodes);
  const now = ctx.currentTime;
  const on = 0.07;
  const off = 0.07;
  let t = 0;
  mix.gain.setValueAtTime(0.0001, now);
  while (t < duration) {
    mix.gain.setValueAtTime(0.0001, now + t);
    mix.gain.exponentialRampToValueAtTime(0.7, now + t + 0.008);
    mix.gain.setValueAtTime(0.7, now + t + on);
    mix.gain.exponentialRampToValueAtTime(0.0001, now + t + on + 0.012);
    t += on + off;
  }
}

function voiceDrill(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.38;
  mix.connect(dest);
  nodes.push(mix);

  const osc = startOsc(ctx, "sawtooth", 1850, mix, nodes);
  const osc2 = startOsc(ctx, "square", 1920, mix, nodes);
  osc2.disconnect();
  const g2 = ctx.createGain();
  g2.gain.value = 0.18;
  osc2.connect(g2);
  g2.connect(mix);
  nodes.push(g2);

  const vib = ctx.createOscillator();
  const vibGain = ctx.createGain();
  vib.frequency.value = 22;
  vibGain.gain.value = 240;
  vib.connect(vibGain);
  vibGain.connect(osc.frequency);
  vibGain.connect(osc2.frequency);
  vib.start();
  nodes.push(vib, vibGain);

  const grind = ctx.createBiquadFilter();
  grind.type = "highpass";
  grind.frequency.value = 900;
  startNoise(ctx, mix, nodes, grind);
}

function createCavern(ctx, dest, nodes) {
  const input = ctx.createGain();
  input.gain.value = 1;

  const dry = ctx.createGain();
  dry.gain.value = 0.82;
  input.connect(dry);
  dry.connect(dest);

  const delay = ctx.createDelay(0.6);
  delay.delayTime.value = 0.13;
  const feedback = ctx.createGain();
  feedback.gain.value = 0.34;
  const damp = ctx.createBiquadFilter();
  damp.type = "lowpass";
  damp.frequency.value = 1400;
  const wet = ctx.createGain();
  wet.gain.value = 0.38;

  input.connect(delay);
  delay.connect(damp);
  damp.connect(feedback);
  feedback.connect(delay);
  damp.connect(wet);
  wet.connect(dest);

  nodes.push(input, dry, delay, feedback, damp, wet);
  return input;
}

function scheduleGroan(ctx, dest, nodes, start, pitch, length, raspAmount) {
  const env = ctx.createGain();
  env.gain.setValueAtTime(0.0001, start);
  env.gain.exponentialRampToValueAtTime(1, start + 0.08);
  env.gain.setValueAtTime(0.92, start + length * 0.42);
  env.gain.exponentialRampToValueAtTime(0.7, start + length * 0.62);
  env.gain.exponentialRampToValueAtTime(1, start + length * 0.74);
  env.gain.exponentialRampToValueAtTime(0.0001, start + length);
  env.connect(dest);
  nodes.push(env);

  const throat = ctx.createGain();
  throat.gain.value = 0.72;
  throat.connect(env);
  nodes.push(throat);

  const gargle = ctx.createOscillator();
  gargle.type = "sine";
  gargle.frequency.value = 20 + (Math.round(pitch) % 13);
  const gargleDepth = ctx.createGain();
  gargleDepth.gain.value = 0.28;
  gargle.connect(gargleDepth);
  gargleDepth.connect(throat.gain);
  gargle.start();
  nodes.push(gargle, gargleDepth);

  const vibrato = ctx.createOscillator();
  vibrato.type = "sine";
  vibrato.frequency.value = 4.6 + (pitch % 3) * 0.3;
  const vibratoDepth = ctx.createGain();
  vibratoDepth.gain.value = 5.5;
  vibrato.connect(vibratoDepth);
  nodes.push(vibrato, vibratoDepth);
  vibrato.start();

  const makeVoice = (type, detune, level) => {
    const osc = ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = pitch;
    osc.frequency.setValueAtTime(pitch, start);
    osc.frequency.exponentialRampToValueAtTime(Math.max(70, pitch * 0.78), start + length);
    osc.detune.value = detune;
    vibratoDepth.connect(osc.frequency);
    const gain = ctx.createGain();
    gain.gain.value = level;
    osc.connect(gain);
    gain.connect(throat);
    osc.start();
    nodes.push(osc, gain);
    return osc;
  };

  makeVoice("sawtooth", -11, 0.55);
  makeVoice("sawtooth", 9, 0.42);
  makeVoice("square", 3, 0.22);

  const f1 = ctx.createBiquadFilter();
  f1.type = "bandpass";
  f1.Q.value = 5.2;
  f1.frequency.setValueAtTime(490, start);
  f1.frequency.exponentialRampToValueAtTime(360, start + length);
  const f1Gain = ctx.createGain();
  f1Gain.gain.value = 1.15;

  const f2 = ctx.createBiquadFilter();
  f2.type = "bandpass";
  f2.Q.value = 4.4;
  f2.frequency.setValueAtTime(1240, start);
  f2.frequency.exponentialRampToValueAtTime(920, start + length);
  const f2Gain = ctx.createGain();
  f2Gain.gain.value = 0.85;

  throat.disconnect();
  throat.connect(f1);
  throat.connect(f2);
  f1.connect(f1Gain);
  f2.connect(f2Gain);
  f1Gain.connect(env);
  f2Gain.connect(env);
  nodes.push(f1, f2, f1Gain, f2Gain);

  const noise = ctx.createBufferSource();
  noise.buffer = makeNoiseBuffer(ctx, 1.2);
  noise.loop = true;
  const raspFilter = ctx.createBiquadFilter();
  raspFilter.type = "bandpass";
  raspFilter.frequency.setValueAtTime(980, start);
  raspFilter.frequency.exponentialRampToValueAtTime(640, start + length);
  raspFilter.Q.value = 1.4;
  const raspGain = ctx.createGain();
  raspGain.gain.setValueAtTime(0.0001, start);
  raspGain.gain.exponentialRampToValueAtTime(raspAmount, start + 0.1);
  raspGain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  noise.connect(raspFilter);
  raspFilter.connect(raspGain);
  raspGain.connect(env);
  noise.start();
  nodes.push(noise, raspFilter, raspGain);
}

function voiceZombie(ctx, dest, nodes, duration) {
  const mix = ctx.createGain();
  mix.gain.value = 1.15;
  const cavern = createCavern(ctx, dest, nodes);
  mix.connect(cavern);
  nodes.push(mix);

  const now = ctx.currentTime;
  if (duration < 2.4) {
    scheduleGroan(ctx, mix, nodes, now + 0.02, 98, Math.min(1.38, duration - 0.08), 0.16);
    return;
  }

  const groans = [
    { at: 0.04, pitch: 104, length: 1.18, rasp: 0.15 },
    { at: 1.22, pitch: 86, length: 1.22, rasp: 0.18 },
    { at: 2.48, pitch: 112, length: 1.16, rasp: 0.14 },
    { at: 3.68, pitch: 93, length: 1.22, rasp: 0.17 },
  ];
  for (const groan of groans) {
    if (groan.at >= duration - 0.2) break;
    const length = Math.min(groan.length, duration - groan.at - 0.04);
    scheduleGroan(ctx, mix, nodes, now + groan.at, groan.pitch, length, groan.rasp);
  }
}

function voiceFoghorn(ctx, dest, nodes) {
  const mix = ctx.createGain();
  mix.gain.value = 0.85;
  mix.connect(dest);
  nodes.push(mix);

  startOsc(ctx, "sine", 78, mix, nodes);
  startOsc(ctx, "sine", 117, mix, nodes);
  const saw = startOsc(ctx, "sawtooth", 82, mix, nodes);
  saw.disconnect();
  const sawGain = ctx.createGain();
  sawGain.gain.value = 0.22;
  saw.connect(sawGain);
  sawGain.connect(mix);
  nodes.push(sawGain);

  const lp = ctx.createBiquadFilter();
  lp.type = "lowpass";
  lp.frequency.value = 420;
  // Re-route mix through the lowpass for a foggy blast.
  mix.disconnect();
  mix.connect(lp);
  lp.connect(dest);
  nodes.push(lp);
}

const VOICES = {
  airhorn: voiceAirhorn,
  buzzer: voiceBuzzer,
  klaxon: voiceKlaxon,
  screech: voiceScreech,
  mosquito: voiceMosquito,
  chirp: voiceChirp,
  drill: voiceDrill,
  foghorn: voiceFoghorn,
  zombie: voiceZombie,
};

/**
 * Play a synthesized sound. Returns a handle with stop().
 * Chirp voices manage their own gain envelope.
 */
export function playSynth(ctx, soundId, durationSec) {
  const id = SOUND_IDS.has(soundId) ? soundId : "airhorn";
  const { master, compressor } = createMaster(ctx);
  const nodes = [master, compressor];
  const now = ctx.currentTime;
  const duration = Math.max(0.2, durationSec);

  VOICES[id](ctx, master, nodes, duration);

  if (id === "chirp" || id === "zombie") {
    master.gain.setValueAtTime(1, now);
    master.gain.setValueAtTime(1, now + duration);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.05);
  } else {
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(1, now + 0.03);
    master.gain.setValueAtTime(1, now + Math.max(0.05, duration - 0.06));
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  }

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    const t = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(t);
      master.gain.setValueAtTime(0.0001, t);
    } catch {
      /* context closed */
    }
    stopNodes(nodes);
  };

  const timer = window.setTimeout(stop, duration * 1000 + 40);
  return {
    stop() {
      window.clearTimeout(timer);
      stop();
    },
  };
}
