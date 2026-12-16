import { burstEnd, wakeDelay } from './dragons';

export const soundRate = 24000;
export const sleepPeriod = 3.35;
const tau = Math.PI * 2;
const clamp = (x: number) => Math.min(1, Math.max(0, x));

// Damped vocal tract resonance. The excitation mixes irregular vocal-fold
// pulses with turbulent air instead of playing a pitched oscillator.
function throat(hz: number, bandwidth: number) {
  const r = Math.exp(-Math.PI * bandwidth / soundRate);
  const a = 2 * r * Math.cos(tau * hz / soundRate);
  let u = 0, v = 0;
  return (input: number) => {
    const sample = input * (1 - r) + a * u - r * r * v;
    v = u;
    u = sample;
    return sample;
  };
}

export function dragonTrack(attack: boolean) {
  const duration = attack ? burstEnd + 0.37 : sleepPeriod;
  const samples = new Float32Array(Math.round(soundRate * duration));
  const chest = throat(110, 88), grunt = throat(272, 131);
  const rasp = throat(690, 290), hiss = throat(1580, 670);
  const snarl = throat(460, 146), cry = throat(1050, 245);
  const rush = throat(177, 180), crackle = throat(3200, 1400);
  let seed = 87291, phase = 0, jitter = 0, wind = 0, spark = 0;
  function noise() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2147483648 - 1;
  }
  for (let i = 0; i < samples.length; i++) {
    const t = i / soundRate;
    const air = noise();
    jitter += (air - jitter) * 0.006;
    wind += (noise() - wind) * 0.002;
    const fireTime = t - wakeDelay;
    const inhale = Math.sin(Math.PI * clamp(t / (sleepPeriod * 0.36)));
    const exhale = Math.sin(Math.PI * clamp((t / sleepPeriod - 0.41) / 0.50));
    const open = clamp((t - 0.18) / 0.58) * clamp((2.1 - t) / 1.3);
    const pitch = attack ? 48 + open * 82 + 8 * Math.sin(t * 13) : 41 + 12 * inhale - 6 * exhale;
    phase += tau * pitch * (1 + jitter * 2.8 + wind * 1.6) / soundRate;
    const vibration = Math.tanh(3 * Math.sin(phase) + 1.4 * Math.sin(phase * 0.49))
      + 0.38 * Math.sin(phase * 0.51);
    const voice = air * (1 + 0.44 * vibration) + vibration * (attack ? 0.17 : 0.065 * exhale);
    const bass = chest(voice) * 0.09 + grunt(voice) * 0.22;
    const grit = rasp(voice) * 0.37 + hiss(air) * 0.46;
    let value: number;
    if (attack) {
      const growl = clamp(t / 0.09) * clamp((2.35 - t) / 1.12);
      const snarlSource = air * (1 + vibration * 0.58) + 0.35 * Math.sin(phase * 2.87 + 12 * jitter);
      const howl = snarl(snarlSource) * 0.65 + cry(snarlSource) * 0.53;
      const roar = (bass * 0.75 + grit * (0.29 + open) + howl * open) * growl * (0.54 + open);
      const flame = clamp(fireTime / 0.05) * clamp((burstEnd - wakeDelay - fireTime) / 0.27);
      spark = noise() > 0.998 ? 1 : spark * 0.979;
      const jet = rush(noise()) * 0.29 + crackle(air) * (0.26 + spark * 0.79);
      value = roar + flame * jet * (1 + 1.1 * Math.exp(-Math.max(0, fireTime) * 7));
    } else {
      value = inhale * (0.24 * bass + 0.64 * grit) + exhale * (0.92 * bass + 0.52 * grit);
    }
    // Short canyon reflections, with a soft limiter on peaks.
    const echo = (samples[i - 1691] || 0) * 0.22 + (samples[i - 3499] || 0) * 0.12;
    samples[i] = Math.tanh(value * (attack ? 0.85 : 1.5) + echo) * clamp((duration - t) * 10);
  }
  return samples;
}
