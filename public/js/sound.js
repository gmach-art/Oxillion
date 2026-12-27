// Square-wave blips. Nothing plays until the first tap, as browsers require.

let context;
let on = readPreference();

function readPreference() {
  try { return localStorage.getItem('oxillion-sound') !== 'off'; } catch { return true; }
}

export const soundOn = () => on;

export function toggleSound() {
  on = !on;
  try { localStorage.setItem('oxillion-sound', on ? 'on' : 'off'); } catch { /* private browsing */ }
  return on;
}

function notes(sequence, { type = 'square', volume = 0.04, step = 0.08 } = {}) {
  if (!on) return;
  context ??= new AudioContext();
  sequence.forEach((frequency, i) => {
    if (!frequency) return;
    const start = context.currentTime + i * step;
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    oscillator.type = type;
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(volume, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + step * 1.6);
    oscillator.connect(gain).connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + step * 1.7);
  });
}

const TUNES = {
  fresher: [262, 247], hack: [294, 277, 262], undergrad: [330, 392], dphil: [392, 494, 587],
  tenured: [440, 554, 659, 880], allsouls: [523, 659, 784, 1047, 784, 1047, 1319], miss: [196, 165, 131],
};

export const sound = {
  begin: () => notes([330, 440, 554, 659]),
  bell: () => notes([1568, 0, 1568], { type: 'triangle', volume: 0.08 }), // the scooter bell
  reject: () => notes([160, 120]),
  tick: () => notes([880], { volume: 0.025 }),
  whirr: () => notes([110, 139, 165, 208, 247, 294, 330], { type: 'sawtooth', volume: 0.018, step: 0.13 }),
  land: (tier) => notes(TUNES[tier]),
};
