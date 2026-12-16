import { dragonTrack, sleepPeriod, soundRate } from './dragonTrack';
import { sleepBreath } from './dragons';
import type { Rock, WorldState } from './types';

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  buffer: AudioBuffer;
  started: number;
  rate: number;
}

export class DragonMixer {
  private tracks = new Map<boolean, AudioBuffer>();
  private voices = new Map<Rock, Voice>();
  private audible = new Set<Rock>();

  prepare(ctx: AudioContext) {
    this.track(ctx, false);
    this.track(ctx, true);
  }

  private track(ctx: AudioContext, attack: boolean) {
    let buffer = this.tracks.get(attack);
    if (!buffer) {
      const samples = dragonTrack(attack);
      buffer = ctx.createBuffer(1, samples.length, soundRate);
      buffer.getChannelData(0).set(samples);
      this.tracks.set(attack, buffer);
    }
    return buffer;
  }

  private release(rock: Rock) {
    const voice = this.voices.get(rock);
    if (!voice) return;
    const now = voice.source.context.currentTime;
    voice.gain.gain.setTargetAtTime(0, now, 0.009);
    voice.source.stop(now + 0.05);
    this.voices.delete(rock);
  }

  stop() {
    for (const rock of this.voices.keys()) this.release(rock);
    this.audible.clear();
  }

  sync(ctx: AudioContext, world: WorldState) {
    const now = ctx.currentTime;
    const audible = this.audible;
    audible.clear();
    for (const rock of world.rocks) {
      if (!rock.dragon) continue;
      const { age, facing, scale } = rock.dragon;
      const attack = age >= 0;
      const dx = rock.x - facing * (rock.w / 2 - 115*scale) - world.player.x;
      const dy = rock.y - world.player.y - 24*scale;
      const distance = Math.hypot(dx, dy);
      const fade = Math.max(0, 1 - distance / (attack ? 890 : 590));
      if (!fade || (world.dead && (!attack || world.deathTime > 0.5))) continue;

      const sleep = attack ? undefined : sleepBreath(world.elapsed, rock.mossHue);
      const rate = sleep ? sleepPeriod / sleep.cycle : 1;
      const offset = sleep ? sleep.phase * sleepPeriod : age + world.deathTime;
      const buffer = this.track(ctx, attack);
      if (offset >= buffer.duration) continue;
      audible.add(rock);
      let voice = this.voices.get(rock);
      // Seek after lag or a suspended tab instead of replaying a wake-up.
      const drift = voice ? Math.abs(((now - voice.started) * voice.rate) % buffer.duration - offset) : 0;
      if (!voice || voice.buffer !== buffer || Math.min(drift, buffer.duration - drift) > 0.14) {
        this.release(rock);
        const source = ctx.createBufferSource();
        const gain = ctx.createGain();
        const pan = ctx.createStereoPanner();
        gain.gain.value = 0;
        source.buffer = buffer;
        source.playbackRate.value = rate;
        source.loop = !attack;
        source.connect(gain).connect(pan).connect(ctx.destination);
        source.start(now, offset);
        voice = { source, gain, pan, buffer, started: now - offset / rate, rate };
        this.voices.set(rock, voice);
      }
      const level = (attack ? 0.32 : 0.18) * fade * (1 - world.deathTime * 2);
      voice.gain.gain.setTargetAtTime(level, now, 0.035);
      voice.pan.pan.setTargetAtTime(Math.tanh(dx / 330) * 0.77, now, 0.045);
    }
    for (const rock of this.voices.keys()) {
      if (!audible.has(rock)) this.release(rock);
    }
  }
}
