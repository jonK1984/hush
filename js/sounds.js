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

  if (id !== "chirp") {
    master.gain.setValueAtTime(0.0001, now);
    master.gain.exponentialRampToValueAtTime(1, now + 0.03);
    master.gain.setValueAtTime(1, now + Math.max(0.05, duration - 0.06));
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  } else {
    master.gain.setValueAtTime(1, now);
    master.gain.setValueAtTime(1, now + duration);
    master.gain.exponentialRampToValueAtTime(0.0001, now + duration + 0.04);
  }

  let stopped = false;
  const stop = () => {
    if (stopped) return;
    stopped = true;
    const t = ctx.currentTime;
    try {
      master.gain.cancelScheduledValues(t);
      master.gain.setTargetAtTime(0.0001, t, 0.02);
    } catch {
      /* context closed */
    }
    window.setTimeout(() => stopNodes(nodes), 90);
  };

  const timer = window.setTimeout(stop, duration * 1000 + 40);
  return {
    stop() {
      window.clearTimeout(timer);
      stop();
    },
  };
}
