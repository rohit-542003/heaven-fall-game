import type { WorldState } from './types';
import { burstEnd, wakeDelay } from './dragons';
import { loadBinary } from './assets';
import { CONFIG } from './config';

// Each fire pulse gets a heavy downbeat and three lighter subdivisions.
const fireStep=(burstEnd-wakeDelay)/12;
const wakeBeats=[0,.39,.60,.74];

// The music clock is independent of frame rate and the simulation's dt cap.
export class Music {
  private track?:AudioBuffer;
  private loading=false;
  private playing?:{source:AudioBufferSourceNode; mix:GainNode; bed:GainNode; start:number};
  private offset=0;
  private phase=0;
  private nextBeat=0;
  private ending=false;
  private volume=.5;

  async prepare(ctx:AudioContext,url:string) {
    if(this.track || this.loading) return;
    this.loading=true;
    try {
      this.track=await ctx.decodeAudioData(await loadBinary(url));
      // Only sync() starts playback. Loading may finish while paused or muted.
    } catch(error) {
      console.warn('Could not load the score',error);
    } finally {
      this.loading=false;
    }
  }

  setVolume(level:number) {
    this.volume=Math.max(0,Math.min(1,level));
    if(this.volume===0) this.stop();
    else if(this.playing && !this.ending) {
      const {mix}=this.playing;
      mix.gain.setTargetAtTime(.48*this.volume,mix.context.currentTime,.04);
    }
  }

  sync(ctx:AudioContext,world:WorldState) {
    if(!this.track || !this.volume) return;
    const now=ctx.currentTime;
    if(world.dead) {
      if(this.playing && !this.ending) {
        this.playing.mix.gain.setTargetAtTime(0,now,.42);
        this.ending=true;
      }
      return;
    }
    if(!this.playing) {
      const source=ctx.createBufferSource(), bed=ctx.createGain(), mix=ctx.createGain();
      source.buffer=this.track;
      source.loop=true;
      source.loopEnd=Math.min(CONFIG.score.loopEnd,this.track.duration);
      bed.gain.value=CONFIG.score.gain;
      source.connect(bed).connect(mix).connect(ctx.destination);
      mix.gain.value=0;
      mix.gain.setTargetAtTime(.48*this.volume,now,.12);
      source.start(now,this.offset);
      this.playing={source,bed,mix,start:now-this.offset};
      this.phase=0;
      this.ending=false;
    }
    let age=-1;
    for(const r of world.rocks) {
      const t=r.dragon?.age;
      if(t===undefined || t<0 || t>=burstEnd ||
        Math.abs(r.x-world.player.x)>=650 || Math.abs(r.y-world.player.y)>=450) continue;
      age=Math.max(age,t);
    }
    const phase=age<0 ? 0 : age<wakeDelay ? 1 : 2;
    const {bed,mix}=this.playing;
    if(phase!==this.phase) {
      this.phase=phase;
      this.nextBeat=0;
      bed.gain.setTargetAtTime(CONFIG.score.gain*[1,.65,.83][phase],now,phase ? .09 : .55);
    }
    if(!phase) return;
    // Schedule just ahead on the audio clock. Skip missed beats after pause.
    const firing=phase===2;
    while(this.nextBeat<(firing ? 12 : wakeBeats.length)) {
      const i=this.nextBeat;
      const delay=(firing ? wakeDelay+i*fireStep : wakeBeats[i])-age;
      if(delay>.045) break;
      this.nextBeat++;
      if(delay<-.06) continue;
      const accent=firing ? [1.35,.36,.82,.5][i%4] : [1,.54,.72,.9][i];
      this.drum(ctx,mix,now+Math.max(0,delay),accent,firing && i%4!==0);
    }
  }

  private drum(ctx:AudioContext,mix:GainNode,now:number,accent:number,short:boolean) {
    // Low D and its fifth, with a fast pitch drop like a stretched drumhead.
    const duration=short ? .24 : .88;
    for(const hz of [73.42,110]) {
      const osc=ctx.createOscillator(), env=ctx.createGain();
      if(short) osc.type='triangle';
      osc.frequency.setValueAtTime(hz*1.85,now);
      osc.frequency.exponentialRampToValueAtTime(short ? hz*2 : hz,now+(short ? .035 : .09));
      env.gain.setValueAtTime(0,now);
      env.gain.linearRampToValueAtTime(accent*(hz<100 ? .33 : .14),now+.008);
      env.gain.exponentialRampToValueAtTime(.0001,now+duration);
      osc.connect(env).connect(mix);
      osc.start(now);
      osc.stop(now+duration+.01);
    }
  }

  stop() {
    if(!this.playing || !this.track) return;
    const {source,mix,start}=this.playing;
    const now=source.context.currentTime;
    this.offset=(now-start)%source.loopEnd;
    mix.gain.setTargetAtTime(0,now,.008);
    source.onended=()=>mix.disconnect();
    source.stop(now+.05);
    this.playing=undefined;
  }
}
