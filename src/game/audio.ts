import { DragonMixer } from './dragonMixer';
import { binaryUrl } from './assets';
import { FallWind } from './fallWind';
import { RainAudio } from './rainAudio';
import { Thunder } from './thunder';
import { Music } from './music';
import { CONFIG } from './config';
import type { WorldState } from './types';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private dragons = new DragonMixer();
  private wind = new FallWind();
  private rain = new RainAudio();
  private thunder = new Thunder();
  private music = new Music();
  private effects?: GainNode;

  public unlock() {
    const ctx = this.ensureContext();
    if (ctx) {
      this.dragons.prepare(ctx);
      void this.music.prepare(ctx,binaryUrl(CONFIG.score.path));
    }
  }

  public unlockOnInput() {
    if(this.ctx?.state!=='running') this.unlock();
  }

  public setMusicVolume(level:number) {
    this.music.setVolume(level);
  }

  public sync(world: WorldState) {
    if (!this.muted && this.ctx?.state === 'running' && !document.hidden) {
      this.dragons.sync(this.ctx, world);
      this.wind.sync(this.ctx,world);
      this.rain.sync(this.ctx,world.dead ? 0 : world.weather.intensity);
      if (world.dead) this.thunder.stop();
      else this.thunder.sync(this.ctx, world.weather);
      this.music.sync(this.ctx,world);
    } else {
      this.stop();
    }
  }

  public stop() {
    this.dragons.stop();
    this.wind.stop();
    this.rain.stop();
    this.thunder.stop();
    this.music.stop();
    // Include short effects and any queued milestone notes in pause/mute.
    if (this.effects) {
      this.effects.gain.setTargetAtTime(0,this.effects.context.currentTime,.005);
      this.effects=undefined;
    }
  }

  private effectOutput(ctx:AudioContext) {
    if (!this.effects) {
      this.effects=ctx.createGain();
      this.effects.connect(ctx.destination);
    }
    return this.effects;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(next: boolean): void {
    this.muted = next;
    if (next) this.stop();
  }

  public toggleMuted(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) this.unlock();
    return this.muted;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext })
          .webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pitchJitter = 0.94 + Math.random() * 0.12;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210 * pitchJitter, now);
    osc.frequency.exponentialRampToValueAtTime(440 * pitchJitter, now + 0.11);

    gain.gain.setValueAtTime(0.09, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);

    osc.connect(gain);
    gain.connect(this.effectOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.13);
  }

  public playLand(impactWeight: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const w = Math.max(0.15, Math.min(1, impactWeight));

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140 - w * 45, now);
    osc.frequency.exponentialRampToValueAtTime(48, now + 0.08 + w * 0.08);

    gain.gain.setValueAtTime(0.06 + w * 0.14, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09 + w * 0.09);

    osc.connect(gain);
    gain.connect(this.effectOutput(ctx));
    osc.start(now);
    osc.stop(now + 0.2);
  }

  public playMilestone(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 659.25, 783.99];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      const start = now + idx * 0.06;
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, start);
      gain.gain.setValueAtTime(0.06, start);
      gain.gain.exponentialRampToValueAtTime(0.001, start + 0.22);
      osc.connect(gain);
      gain.connect(this.effectOutput(ctx));
      osc.start(start);
      osc.stop(start + 0.24);
    });
  }
}

export const soundEngine = new SoundEngine();
