let audioCtx: AudioContext | null = null;

function getCtx(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const Ctx = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctx) return null;
  if (!audioCtx) {
    audioCtx = new Ctx();
  }
  if (audioCtx.state === 'suspended') {
    void audioCtx.resume();
  }
  return audioCtx;
}

function playTone(
  freq: number,
  durationSec: number,
  type: OscillatorType = 'sine',
  gainPeak = 0.08,
  delaySec = 0,
): void {
  const ctx = getCtx();
  if (!ctx) return;

  const now = ctx.currentTime + delaySec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + durationSec);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + durationSec + 0.02);
}

export const soundFx = {
  betConfirm(enabled: boolean) {
    if (!enabled) return;
    playTone(587.33, 0.09, 'triangle', 0.07, 0);
    playTone(880, 0.14, 'triangle', 0.07, 0.07);
  },
  win(enabled: boolean) {
    if (!enabled) return;
    playTone(523.25, 0.12, 'triangle', 0.09, 0);
    playTone(659.25, 0.12, 'triangle', 0.09, 0.09);
    playTone(783.99, 0.14, 'triangle', 0.09, 0.18);
    playTone(1046.5, 0.28, 'sine', 0.1, 0.27);
  },
  loss(enabled: boolean) {
    if (!enabled) return;
    playTone(311.13, 0.14, 'sine', 0.06, 0);
    playTone(233.08, 0.22, 'sine', 0.06, 0.12);
  },
  tap(enabled: boolean) {
    if (!enabled) return;
    playTone(720, 0.04, 'sine', 0.035, 0);
  },
};
