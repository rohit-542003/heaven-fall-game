// A diffuse stereo wash with short, independently scattered drop impacts.
// Synthesize once per session without sharing the terrain's random sequence.
function rainBuffer(ctx: AudioContext) {
  const rate = 22050;
  const buffer = ctx.createBuffer(2, rate*4, rate);
  let seed = 7253;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed/4294967296;
  }
  for (let channel=0; channel<2; channel++) {
    const data = buffer.getChannelData(channel);
    let low = 0, high = 0, impact = 0;
    for (let i=0; i<data.length; i++) {
      const noise = random()*2-1;
      low += .058*(noise-low);
      high += .54*(noise-high);
      if (random() < .003) impact = .15 + random()*.68;
      data[i] = (high-low)*(.24+impact) + low*.45;
      impact *= .984;
    }
  }
  return buffer;
}

export class RainAudio {
  private buffer?: AudioBuffer;
  private voice?: { source: AudioBufferSourceNode; gain: GainNode; intensity: number };

  sync(ctx: AudioContext, intensity: number) {
    if (!intensity) return this.stop();
    if (!this.voice) {
      const source = ctx.createBufferSource();
      source.buffer = this.buffer ??= rainBuffer(ctx);
      source.loop = true;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(gain).connect(ctx.destination);
      source.start(ctx.currentTime, ctx.currentTime % source.buffer.duration);
      this.voice = { source, gain, intensity: 0 };
    }
    if (this.voice.intensity === intensity) return;
    this.voice.intensity = intensity;
    this.voice.gain.gain.setTargetAtTime(.21*intensity,ctx.currentTime,.045);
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
