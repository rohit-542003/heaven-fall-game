import { CONFIG } from './config';
import type { WorldState } from './types';

// Low, shared turbulence with a separate airy rustle at each ear.
function windBuffer(ctx:AudioContext) {
  const rate=24000;
  const buffer=ctx.createBuffer(2,rate*6,rate);
  const left=buffer.getChannelData(0), right=buffer.getChannelData(1);
  let seed=71623;
  function noise() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/2147483648-1;
  }
  for(let i=0;i<left.length;i++) left[i]=noise();
  // Warm the low-pass filter from the tail so it wraps without a step.
  let low=0;
  for(let i=-256;i<left.length;i++) {
    low+=.065*(left[i<0 ? left.length+i : i]-low);
    if(i<0) continue;
    const phase=2*Math.PI*i/left.length;
    const gust=.86+.12*Math.sin(phase*5)+.08*Math.sin(phase*13);
    left[i]=gust*(low+.18*noise());
    right[i]=gust*(low+.18*noise());
  }
  return buffer;
}

export class FallWind {
  private buffer?:AudioBuffer;
  private voice?:{source:AudioBufferSourceNode; filter:BiquadFilterNode; gain:GainNode; speed:number};

  sync(ctx:AudioContext,world:WorldState) {
    const p=world.player;
    // A single wind voice blends the horizontal storm and the vertical rush.
    const fall = p.grounded || p.grip ? 0 : Math.max(0,(p.vy-110)/(CONFIG.maxFallSpeed-110));
    const speed = Math.min(1,Math.hypot(fall,world.weather.wind*.85));
    if(world.dead || speed<=0) {
      this.stop(.035);
      return;
    }
    if(!this.voice) {
      const source=ctx.createBufferSource();
      source.buffer=this.buffer ??= windBuffer(ctx);
      source.loop=true;
      const rumble=ctx.createBiquadFilter(), filter=ctx.createBiquadFilter();
      rumble.type='highpass';
      rumble.frequency.value=65;
      filter.type='lowpass';
      filter.frequency.value=350;
      const gain=ctx.createGain();
      gain.gain.value=0;
      source.connect(rumble).connect(filter).connect(gain).connect(ctx.destination);
      source.start(ctx.currentTime,world.elapsed%source.buffer.duration);
      this.voice={source,filter,gain,speed:0};
    }
    if(this.voice.speed===speed) return;
    this.voice.speed=speed;
    const {source,filter,gain}=this.voice;
    const now=ctx.currentTime;
    // Open the high frequencies as air speed builds. Smooth physics steps
    // on the audio clock so slow frames don't make the rush crackle.
    source.playbackRate.setTargetAtTime(.72+.56*speed,now,.045);
    filter.frequency.setTargetAtTime(350+2650*speed*speed,now,.045);
    gain.gain.setTargetAtTime(.44*speed**1.35,now,.04);
  }

  stop(fade=.008) {
    if(!this.voice) return;
    const {source,gain}=this.voice;
    const now=source.context.currentTime;
    gain.gain.setTargetAtTime(0,now,fade);
    source.stop(now+fade*6);
    this.voice=undefined;
  }
}
