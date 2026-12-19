import { CONFIG } from './config';
import type { Strike, Weather } from './weather';

// A short crack followed by overlapping low rumbles and distant reflections.
// Generate the sample once and vary its pitch, brightness and pan per strike.
function thunderBuffer(ctx: AudioContext) {
  const rate = 24000;
  const buffer = ctx.createBuffer(1, Math.round(rate * CONFIG.thunderSeconds), rate);
  const samples = buffer.getChannelData(0);
  let seed = 8172, low = 0, mid = 0, high = 0, peak = 0;
  for (let i = 0; i < samples.length; i++) {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    const noise = seed/2147483648 - 1;
    const t = i/rate;
    low += .009 * (noise-low);
    mid += .036 * (noise-mid);
    high += .26 * (noise-high);
    const crack = Math.exp(-26*t) + .45*Math.exp(-42*Math.abs(t-.105));
    const roll = .95*Math.exp(-1.3*t) + .62*Math.exp(-4*Math.abs(t-.48))
      + .46*Math.exp(-3*Math.abs(t-1.22)) + .23*Math.exp(-3*Math.abs(t-2.03));
    const attack = Math.min(1,t*330);
    const release = Math.min(1,(samples.length-1-i)/(rate*.45));
    samples[i] = attack * release * ((high-mid)*crack +
      ((mid-low)*2.8 + (high-mid)*.19)*roll);
    peak = Math.max(peak,Math.abs(samples[i]));
  }
  for (let i=0; i<samples.length; i++) samples[i] /= peak;
  return buffer;
}

export class Thunder {
  private buffer?: AudioBuffer;
  private voice?: { strike: Strike; source: AudioBufferSourceNode; gain: GainNode };

  sync(ctx: AudioContext, weather: Weather) {
    const { strike, age } = weather;
    if (!strike || age < strike.thunderAt) return this.stop();
    const offset = (age - strike.thunderAt) * strike.rate;
    if (offset >= CONFIG.thunderSeconds) return this.stop();
    if (this.voice?.strike === strike) return;
    this.stop();
    const source = ctx.createBufferSource();
    source.buffer = this.buffer ??= thunderBuffer(ctx);
    source.playbackRate.value = strike.rate;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 4900 - 4200*strike.distance;
    const gain = ctx.createGain();
    gain.gain.value = .52 - .24*strike.distance;
    const pan = ctx.createStereoPanner();
    pan.pan.value = (strike.x-.5)*1.6;
    source.connect(filter).connect(gain).connect(pan).connect(ctx.destination);
    // Resume at the current point in the roll instead of repeating the crack.
    source.start(ctx.currentTime, offset);
    this.voice = { strike, source, gain };
  }

  stop() {
    if (!this.voice) return;
    const { source, gain } = this.voice;
    const now = source.context.currentTime;
    gain.gain.setTargetAtTime(0,now,.008);
    source.stop(now+.05);
    this.voice = undefined;
  }
}
