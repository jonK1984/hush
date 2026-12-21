import { SOUNDS, SOUND_IDS, playSynth } from "./sounds.js";

const STORAGE_THRESHOLD = "hush.threshold";
const STORAGE_SOUND = "hush.sound";
const DEFAULT_THRESHOLD = 58;
const DEFAULT_SOUND = "airhorn";
const ALARM_MS = 5000;
const PREVIEW_MS = 1500;
const COOLDOWN_MS = 1000;
const ARM_MS = 500;
const MIN_DB = -62;
const MAX_DB = -12;

const els = {
  statusPill: document.getElementById("statusPill"),
  statusText: document.getElementById("statusText"),
  levelNumber: document.getElementById("levelNumber"),
  gaugeTrack: document.getElementById("gaugeTrack"),
  gaugeFill: document.getElementById("gaugeFill"),
  thresholdTick: document.getElementById("thresholdTick"),
  thresholdDot: document.getElementById("thresholdDot"),
  meterFill: document.getElementById("meterFill"),
  meterThreshold: document.getElementById("meterThreshold"),
  thresholdSlider: document.getElementById("thresholdSlider"),
  thresholdValue: document.getElementById("thresholdValue"),
  soundGrid: document.getElementById("soundGrid"),
  testBtn: document.getElementById("testBtn"),
  startBtn: document.getElementById("startBtn"),
  micHelp: document.getElementById("micHelp"),
  micHelpText: document.getElementById("micHelpText"),
  alarmOverlay: document.getElementById("alarmOverlay"),
  countdown: document.getElementById("countdown"),
  silenceBtn: document.getElementById("silenceBtn"),
};

const state = {
  threshold: DEFAULT_THRESHOLD,
  soundId: DEFAULT_SOUND,
  listening: false,
  armingUntil: 0,
  alarmActive: false,
  ignoreUntil: 0,
  smoothed: 0,
  displayLevel: 0,
  audioCtx: null,
  analyser: null,
  micStream: null,
  source: null,
  timeData: null,
  byteData: null,
  raf: 0,
  alarmHandle: null,
  previewHandle: null,
  alarmTimer: 0,
  countdownTimer: 0,
  wakeLock: null,
};

function clamp(n, min, max) {
  return Math.min(max, Math.max(min, n));
}

function loadPrefs() {
  const rawThreshold = localStorage.getItem(STORAGE_THRESHOLD);
  if (rawThreshold !== null && rawThreshold !== "") {
    const storedThreshold = Number(rawThreshold);
    if (Number.isFinite(storedThreshold)) {
      state.threshold = clamp(Math.round(storedThreshold), 8, 96);
    }
  }
  const storedSound = localStorage.getItem(STORAGE_SOUND);
  if (storedSound && SOUND_IDS.has(storedSound)) {
    state.soundId = storedSound;
  }
}

function savePrefs() {
  localStorage.setItem(STORAGE_THRESHOLD, String(state.threshold));
  localStorage.setItem(STORAGE_SOUND, state.soundId);
}

function setStatus(kind, text) {
  els.statusPill.dataset.state = kind;
  els.statusText.textContent = text;
}

function polar(cx, cy, r, angleDeg) {
  const a = ((angleDeg - 90) * Math.PI) / 180;
  return [cx + r * Math.cos(a), cy + r * Math.sin(a)];
}

function arcPath(cx, cy, r, startAngle, endAngle) {
  const start = polar(cx, cy, r, startAngle);
  const end = polar(cx, cy, r, endAngle);
  const large = endAngle - startAngle <= 180 ? "0" : "1";
  // Start at the quiet end so the fill grows toward the alarm line.
  return `M ${start[0]} ${start[1]} A ${r} ${r} 0 ${large} 1 ${end[0]} ${end[1]}`;
}

const GAUGE = { cx: 120, cy: 118, r: 86, start: -135, sweep: 270 };

function setupGauge() {
  const d = arcPath(
    GAUGE.cx,
    GAUGE.cy,
    GAUGE.r,
    GAUGE.start,
    GAUGE.start + GAUGE.sweep
  );
  els.gaugeTrack.setAttribute("d", d);
  els.gaugeFill.setAttribute("d", d);
  const length = els.gaugeFill.getTotalLength();
  els.gaugeFill.style.strokeDasharray = `${length} ${length}`;
  els.gaugeFill.dataset.length = String(length);
  updateGauge(0);
  updateThresholdMarker();
}

function updateGauge(level) {
  const length = Number(els.gaugeFill.dataset.length || 0);
  const pct = clamp(level, 0, 100) / 100;
  els.gaugeFill.style.strokeDashoffset = String(length * (1 - pct));
  // Round caps still paint a dot when the dash is fully hidden.
  els.gaugeFill.style.opacity = pct < 0.008 ? "0" : "1";
}

function updateThresholdMarker() {
  const angle = GAUGE.start + (state.threshold / 100) * GAUGE.sweep;
  const inner = polar(GAUGE.cx, GAUGE.cy, GAUGE.r - 16, angle);
  const outer = polar(GAUGE.cx, GAUGE.cy, GAUGE.r + 16, angle);
  const dot = polar(GAUGE.cx, GAUGE.cy, GAUGE.r, angle);
  els.thresholdTick.setAttribute("x1", String(inner[0]));
  els.thresholdTick.setAttribute("y1", String(inner[1]));
  els.thresholdTick.setAttribute("x2", String(outer[0]));
  els.thresholdTick.setAttribute("y2", String(outer[1]));
  els.thresholdDot.setAttribute("cx", String(dot[0]));
  els.thresholdDot.setAttribute("cy", String(dot[1]));
  els.meterThreshold.style.left = `${state.threshold}%`;
}

function renderLevel(level) {
  const shown = Math.round(level);
  els.levelNumber.textContent = String(shown);
  els.meterFill.style.width = `${clamp(level, 0, 100)}%`;
  updateGauge(level);
  const hot = state.listening && level >= state.threshold;
  els.levelNumber.style.color = hot ? "#ff5a4d" : "";
}

function renderSounds() {
  els.soundGrid.innerHTML = "";
  for (const sound of SOUNDS) {
    const btn = document.createElement("button");
    btn.type = "button";
    btn.className = "sound-chip";
    btn.setAttribute("role", "option");
    btn.dataset.sound = sound.id;
    btn.setAttribute("aria-selected", sound.id === state.soundId ? "true" : "false");
    btn.innerHTML = `<span class="name">${sound.name}</span><span class="hint">${sound.hint}</span>`;
    btn.addEventListener("click", () => {
      state.soundId = sound.id;
      savePrefs();
      renderSounds();
    });
    els.soundGrid.appendChild(btn);
  }
}

function unlockAudio() {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) {
    throw new Error("Web Audio is not available in this browser.");
  }
  if (!state.audioCtx) {
    state.audioCtx = new Ctx();
  }
  if (state.audioCtx.state === "suspended") {
    state.audioCtx.resume();
  }
  // Tiny silent tick helps iOS Safari fully unlock playback.
  const buffer = state.audioCtx.createBuffer(1, 1, 22050);
  const src = state.audioCtx.createBufferSource();
  src.buffer = buffer;
  src.connect(state.audioCtx.destination);
  src.start(0);
  return state.audioCtx;
}

function rmsToLevel(rms) {
  const db = 20 * Math.log10(Math.max(rms, 1e-8));
  const norm = ((db - MIN_DB) / (MAX_DB - MIN_DB)) * 100;
  return clamp(norm, 0, 100);
}

function readInstantLevel() {
  const analyser = state.analyser;
  const data = state.timeData;
  let sum = 0;
  if (typeof analyser.getFloatTimeDomainData === "function") {
    analyser.getFloatTimeDomainData(data);
    for (let i = 0; i < data.length; i += 1) {
      const v = data[i];
      sum += v * v;
    }
  } else {
    const bytes = state.byteData;
    analyser.getByteTimeDomainData(bytes);
    for (let i = 0; i < bytes.length; i += 1) {
      const v = (bytes[i] - 128) / 128;
      sum += v * v;
    }
  }
  const rms = Math.sqrt(sum / data.length);
  return rmsToLevel(rms);
}

function triggersIgnored() {
  return (
    state.alarmActive ||
    performance.now() < state.ignoreUntil ||
    performance.now() < state.armingUntil
  );
}

function tick() {
  if (!state.listening || !state.analyser) return;
  const instant = readInstantLevel();
  state.smoothed = state.smoothed * 0.72 + instant * 0.28;
  state.displayLevel = state.displayLevel * 0.55 + state.smoothed * 0.45;
  renderLevel(state.displayLevel);

  if (!triggersIgnored() && state.smoothed >= state.threshold) {
    startAlarm();
  }
  state.raf = requestAnimationFrame(tick);
}

async function requestWakeLock() {
  if (!("wakeLock" in navigator)) return;
  try {
    state.wakeLock = await navigator.wakeLock.request("screen");
    state.wakeLock.addEventListener("release", () => {
      state.wakeLock = null;
    });
  } catch {
    state.wakeLock = null;
  }
}

async function releaseWakeLock() {
  if (!state.wakeLock) return;
  try {
    await state.wakeLock.release();
  } catch {
    /* already released */
  }
  state.wakeLock = null;
}

function showMicHelp(message) {
  els.micHelp.classList.remove("hidden");
  els.micHelpText.textContent = message;
  els.micHelp.scrollIntoView({ block: "start" });
}

function hideMicHelp() {
  els.micHelp.classList.add("hidden");
}

function micErrorMessage(err) {
  const name = err && err.name;
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    return "This browser cannot open the microphone. On iPhone, open Hush in Safari over HTTPS or from the Home Screen.";
  }
  if (name === "NotAllowedError" || name === "PermissionDeniedError") {
    return "Microphone access was denied. Hush cannot hear the room until you allow it.";
  }
  if (name === "NotFoundError" || name === "DevicesNotFoundError") {
    return "No microphone was found on this device.";
  }
  if (name === "NotReadableError" || name === "TrackStartError") {
    return "The microphone is busy or unavailable. Close other apps that might be using it, then try again.";
  }
  if (name === "SecurityError") {
    return "Microphone access needs a secure page. Open Hush in Safari, not an insecure preview.";
  }
  return "Hush could not start the microphone. Check Safari permissions and try again.";
}

async function startListening() {
  hideMicHelp();
  const ctx = unlockAudio();
  if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
    showMicHelp(micErrorMessage());
    setStatus("idle", "Ready");
    return;
  }

  let stream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: false,
        noiseSuppression: false,
        autoGainControl: false,
      },
      video: false,
    });
  } catch (firstErr) {
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (err) {
      showMicHelp(micErrorMessage(err || firstErr));
      setStatus("idle", "Ready");
      return;
    }
  }

  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      /* still try to continue */
    }
  }

  state.micStream = stream;
  state.source = ctx.createMediaStreamSource(stream);
  state.analyser = ctx.createAnalyser();
  state.analyser.fftSize = 2048;
  state.analyser.smoothingTimeConstant = 0.2;
  state.source.connect(state.analyser);
  state.timeData = new Float32Array(state.analyser.fftSize);
  state.byteData = new Uint8Array(state.analyser.fftSize);

  state.listening = true;
  state.smoothed = 0;
  state.displayLevel = 0;
  state.armingUntil = performance.now() + ARM_MS;
  els.startBtn.dataset.listening = "true";
  els.startBtn.textContent = "Stop Listening";
  setStatus("arming", "Arming");
  requestWakeLock();
  cancelAnimationFrame(state.raf);
  state.raf = requestAnimationFrame(tick);
  window.setTimeout(() => {
    if (state.listening && !state.alarmActive) setStatus("listening", "Listening");
  }, ARM_MS);
}

function stopAlarmPlayback() {
  if (state.alarmHandle) {
    state.alarmHandle.stop();
    state.alarmHandle = null;
  }
  if (state.previewHandle) {
    state.previewHandle.stop();
    state.previewHandle = null;
  }
  window.clearTimeout(state.alarmTimer);
  window.clearInterval(state.countdownTimer);
}

function hideAlarmOverlay() {
  state.alarmActive = false;
  els.alarmOverlay.classList.add("hidden");
  document.body.classList.remove("is-alarm");
}

function finishAlarm() {
  stopAlarmPlayback();
  hideAlarmOverlay();
  state.ignoreUntil = performance.now() + COOLDOWN_MS;
  if (state.listening) setStatus("listening", "Listening");
}

function startAlarm() {
  if (state.alarmActive || !state.audioCtx) return;
  state.alarmActive = true;
  state.ignoreUntil = performance.now() + ALARM_MS + COOLDOWN_MS;
  setStatus("alarm", "Alarm");
  els.alarmOverlay.classList.remove("hidden");
  document.body.classList.add("is-alarm");

  const started = performance.now();
  els.countdown.textContent = "5";
  state.countdownTimer = window.setInterval(() => {
    const left = Math.max(0, ALARM_MS - (performance.now() - started));
    els.countdown.textContent = String(Math.max(1, Math.ceil(left / 1000)));
    if (left <= 0) window.clearInterval(state.countdownTimer);
  }, 100);

  try {
    if (state.audioCtx.state === "suspended") state.audioCtx.resume();
    state.alarmHandle = playSynth(state.audioCtx, state.soundId, ALARM_MS / 1000);
  } catch {
    /* visual alarm still runs */
  }

  state.alarmTimer = window.setTimeout(finishAlarm, ALARM_MS);
}

function silenceNow() {
  if (!state.alarmActive) return;
  finishAlarm();
}

async function stopListening() {
  stopAlarmPlayback();
  hideAlarmOverlay();
  state.listening = false;
  cancelAnimationFrame(state.raf);
  state.raf = 0;
  if (state.source) {
    try {
      state.source.disconnect();
    } catch {
      /* ignore */
    }
    state.source = null;
  }
  state.analyser = null;
  if (state.micStream) {
    state.micStream.getTracks().forEach((track) => track.stop());
    state.micStream = null;
  }
  await releaseWakeLock();
  els.startBtn.dataset.listening = "false";
  els.startBtn.textContent = "Start Listening";
  setStatus("idle", "Ready");
  state.smoothed = 0;
  state.displayLevel = 0;
  renderLevel(0);
}

function previewSound() {
  const ctx = unlockAudio();
  if (state.previewHandle) state.previewHandle.stop();
  if (state.alarmActive) return;
  state.ignoreUntil = performance.now() + PREVIEW_MS + COOLDOWN_MS;
  state.previewHandle = playSynth(ctx, state.soundId, PREVIEW_MS / 1000);
}

function onStartTap() {
  // Create/resume AudioContext inside this tap so iOS Safari unlocks playback.
  try {
    unlockAudio();
  } catch (err) {
    showMicHelp(err.message || "Web Audio is not available.");
    return;
  }
  if (state.listening) {
    stopListening();
    return;
  }
  startListening();
}

function bind() {
  els.thresholdSlider.value = String(state.threshold);
  els.thresholdValue.textContent = String(state.threshold);
  els.thresholdSlider.addEventListener("input", () => {
    state.threshold = Number(els.thresholdSlider.value);
    els.thresholdValue.textContent = String(state.threshold);
    updateThresholdMarker();
    savePrefs();
  });

  els.startBtn.addEventListener("click", onStartTap);
  els.testBtn.addEventListener("click", previewSound);
  els.silenceBtn.addEventListener("click", silenceNow);

  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible" && state.listening) {
      requestWakeLock();
      if (state.audioCtx && state.audioCtx.state === "suspended") {
        state.audioCtx.resume();
      }
    }
  });
}

function registerWorker() {
  if (!("serviceWorker" in navigator)) return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("sw.js").catch(() => {
      /* offline cache is optional */
    });
  });
}

loadPrefs();
setupGauge();
renderSounds();
bind();
renderLevel(0);
registerWorker();
