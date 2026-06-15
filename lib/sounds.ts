let _ctx: AudioContext | null = null;
let _ringId: ReturnType<typeof setInterval> | null = null;

function ctx(): AudioContext {
  if (typeof window === "undefined") throw new Error("no window");
  if (!_ctx) _ctx = new AudioContext();
  if (_ctx.state === "suspended") void _ctx.resume();
  return _ctx;
}

function beep(freq: number, dur: number, type: OscillatorType = "sine", vol = 0.22) {
  try {
    const c = ctx();
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.connect(gain);
    gain.connect(c.destination);
    osc.type = type;
    osc.frequency.value = freq;
    gain.gain.setValueAtTime(vol, c.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.0001, c.currentTime + dur);
    osc.start(c.currentTime);
    osc.stop(c.currentTime + dur);
  } catch { /* silently skip if AudioContext unavailable */ }
}

export function playRingTone() {
  if (_ringId) return;
  const ring = () => {
    beep(880, 0.32, "sine", 0.16);
    setTimeout(() => beep(660, 0.32, "sine", 0.16), 340);
  };
  ring();
  _ringId = setInterval(ring, 2500);
}

export function playIncomingRingTone() {
  if (_ringId) return;
  const ring = () => {
    beep(880, 0.18, "sine", 0.24);
    setTimeout(() => beep(880, 0.18, "sine", 0.24), 240);
    setTimeout(() => beep(1100, 0.36, "sine", 0.24), 480);
  };
  ring();
  _ringId = setInterval(ring, 2800);
}

export function stopRingTone() {
  if (_ringId) { clearInterval(_ringId); _ringId = null; }
}

export function playCallConnectedTone() {
  stopRingTone();
  beep(880, 0.1, "sine", 0.18);
  setTimeout(() => beep(1100, 0.22, "sine", 0.18), 110);
}

export function playCallEndTone() {
  stopRingTone();
  beep(560, 0.1, "sine", 0.2);
  setTimeout(() => beep(430, 0.1, "sine", 0.2), 130);
  setTimeout(() => beep(300, 0.28, "sine", 0.2), 260);
}

export function playDiceRollTone() {
  for (let i = 0; i < 7; i++) {
    setTimeout(() => beep(160 + Math.random() * 340, 0.055, "square", 0.07), i * 60);
  }
}

export function playDiceLandTone() {
  beep(270, 0.06, "square", 0.16);
  setTimeout(() => beep(210, 0.1, "square", 0.1), 65);
}

export function playWinSound() {
  const notes = [523, 659, 784, 1047, 1319];
  notes.forEach((f, i) => setTimeout(() => beep(f, i === notes.length - 1 ? 0.65 : 0.22, "sine", 0.22), i * 150));
}
