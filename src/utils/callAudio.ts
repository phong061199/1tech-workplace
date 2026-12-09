// Web Audio API utilities for 1Chat Voice & Video Calls (ringtones, chimes, and live mic level)

function getAudioContext(): AudioContext | null {
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return null;
    return new AudioCtx();
  } catch {
    return null;
  }
}

function playToneBurst(
  ctx: AudioContext,
  freq: number,
  durationSec: number,
  gainPeak = 0.045,
  delaySec = 0
) {
  try {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(freq, ctx.currentTime + delaySec);

    const start = ctx.currentTime + delaySec;
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(gainPeak, start + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + durationSec);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(start);
    osc.stop(start + durationSec + 0.02);
  } catch {
    // Ignore autoplay/audio restriction errors
  }
}

export function startDialToneLoop(): () => void {
  const ctx = getAudioContext();
  if (!ctx) return () => {};

  const triggerRingback = () => {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    playToneBurst(ctx, 440, 0.35, 0.03, 0);
    playToneBurst(ctx, 480, 0.35, 0.03, 0);
  };

  triggerRingback();
  const interval = window.setInterval(triggerRingback, 2800);

  return () => {
    window.clearInterval(interval);
    ctx.close().catch(() => {});
  };
}

export function startIncomingRingtoneLoop(): () => void {
  const ctx = getAudioContext();
  if (!ctx) return () => {};

  const triggerRing = () => {
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    playToneBurst(ctx, 587.33, 0.16, 0.05, 0);
    playToneBurst(ctx, 783.99, 0.22, 0.05, 0.18);
    playToneBurst(ctx, 987.77, 0.26, 0.045, 0.42);
  };

  triggerRing();
  const interval = window.setInterval(triggerRing, 2200);

  return () => {
    window.clearInterval(interval);
    ctx.close().catch(() => {});
  };
}

export function playCallChime(type: 'connected' | 'ended') {
  const ctx = getAudioContext();
  if (!ctx) return;
  if (ctx.state === 'suspended') {
    ctx.resume().catch(() => {});
  }
  if (type === 'connected') {
    playToneBurst(ctx, 523.25, 0.12, 0.04, 0);
    playToneBurst(ctx, 659.25, 0.18, 0.04, 0.11);
  } else {
    playToneBurst(ctx, 440, 0.12, 0.04, 0);
    playToneBurst(ctx, 329.63, 0.2, 0.04, 0.12);
  }
  window.setTimeout(() => {
    ctx.close().catch(() => {});
  }, 600);
}

export function createAudioLevelMonitor(
  stream: MediaStream,
  onLevel: (level: number) => void
): () => void {
  if (stream.getAudioTracks().length === 0) {
    onLevel(0);
    return () => {};
  }
  const ctx = getAudioContext();
  if (!ctx) return () => {};

  let rafId = 0;
  let stopped = false;

  try {
    const source = ctx.createMediaStreamSource(stream);
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    source.connect(analyser);
    const data = new Uint8Array(analyser.frequencyBinCount);

    const tick = () => {
      if (stopped) return;
      analyser.getByteFrequencyData(data);
      let sum = 0;
      for (let i = 0; i < data.length; i += 1) {
        sum += data[i];
      }
      const avg = sum / data.length;
      onLevel(Math.min(100, Math.round((avg / 90) * 100)));
      rafId = window.requestAnimationFrame(tick);
    };
    tick();
  } catch {
    onLevel(0);
  }

  return () => {
    stopped = true;
    if (rafId) window.cancelAnimationFrame(rafId);
    ctx.close().catch(() => {});
  };
}
