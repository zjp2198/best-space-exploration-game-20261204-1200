// Tiny synthesized sound effects: no audio files, just the Web Audio oscillator.
// Created lazily on the first user gesture, so a quiet page stays quiet until played.

let context = null;

function ctx() {
  if (context) return context;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    context = new AC();
  } catch {
    return null;
  }
  return context;
}

function beep(freq, seconds, type, gain) {
  const ac = ctx();
  if (!ac || ac.state === 'suspended') return;
  try {
    const osc = ac.createOscillator();
    const amp = ac.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, ac.currentTime);
    amp.gain.exponentialRampToValueAtTime(0.001, ac.currentTime + seconds);
    osc.connect(amp);
    amp.connect(ac.destination);
    osc.start();
    osc.stop(ac.currentTime + seconds);
  } catch {
    // Sound is garnish: a failure here must never break the game.
  }
}

export const sfx = {
  scan() { beep(880, 0.18, 'sine', 0.08); setTimeout(() => beep(1318, 0.22, 'sine', 0.08), 90); },
  harvest() { beep(520, 0.08, 'triangle', 0.06); },
  sold() { beep(660, 0.1, 'sine', 0.08); setTimeout(() => beep(990, 0.16, 'sine', 0.08), 80); },
  hit() { beep(140, 0.25, 'sawtooth', 0.1); },
  droneDown() { beep(220, 0.2, 'square', 0.07); setTimeout(() => beep(110, 0.3, 'square', 0.07), 120); },
  upgrade() { beep(740, 0.12, 'sine', 0.08); setTimeout(() => beep(1108, 0.2, 'sine', 0.08), 100); },
  win() { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => beep(f, 0.3, 'sine', 0.09), i * 130)); },
  thrust() { /* continuous thrust hum is skipped: short beeps only, no loops */ },
};

/** Unlock audio on the first gesture (browsers block sound before one). */
export function unlockAudio() {
  const ac = ctx();
  if (ac && ac.state === 'suspended') ac.resume().catch(() => {});
}
