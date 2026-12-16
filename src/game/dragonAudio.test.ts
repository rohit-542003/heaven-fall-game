import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld } from './engine';
import { DragonMixer } from './dragonMixer';
import { dragonTrack, sleepPeriod, soundRate } from './dragonTrack';
import { sleepBreath, wakeDelay } from './dragons';

test('sleep, roar and fire have distinct envelopes without clipping', () => {
  const sleep = dragonTrack(false);
  const attack = dragonTrack(true);
  const rms = (data: Float32Array, t: number) => {
    const part = data.slice(Math.floor(t * soundRate), Math.floor((t + 0.08) * soundRate));
    return Math.sqrt(part.reduce((sum, x) => sum + x * x, 0) / part.length);
  };
  assert.ok(sleep.every(x => Math.abs(x) <= 1));
  assert.ok(attack.every(x => Math.abs(x) <= 1));
  assert.ok(rms(sleep, 0.6) > rms(sleep, 1.27) * 3);
  assert.ok(rms(sleep, 2.1) > rms(sleep, 0.6));
  assert.ok(rms(attack, wakeDelay) > rms(attack, 0));
  assert.ok(rms(attack, 2.1) > rms(attack, 2.8) * 5);
});

test('dragon audio follows animation, changes to roar once, stops and resumes in sync', () => {
  const world = createInitialWorld();
  const rock = world.cells.get('0,-1')!;
  world.rocks = [rock];
  world.elapsed = 1.25;
  const mixer = new DragonMixer();
  const starts: number[] = [];
  let stops = 0;
  const param = { value: 0, setTargetAtTime() {} };
  const ctx = {
    currentTime: 0, destination: {},
    createBuffer(_channels: number, n: number, rate: number) {
      return { duration: n / rate, getChannelData: () => new Float32Array(n) };
    },
    createGain: () => ({ gain: param, connect: (node: unknown) => node }),
    createStereoPanner: () => ({ pan: param, connect() {} }),
    createBufferSource: () => ({
      context: ctx, playbackRate: { value: 1 }, connect: (node: unknown) => node,
      start: (_time: number, offset: number) => starts.push(offset),
      stop: () => stops++,
    }),
  } as unknown as AudioContext;
  mixer.sync(ctx, world);
  assert.equal(starts[0], sleepBreath(world.elapsed, rock.mossHue).phase * sleepPeriod);
  rock.dragon!.age = 0;
  mixer.sync(ctx, world);
  mixer.sync(ctx, world);
  assert.equal(starts.length, 2);
  assert.equal(stops, 1);
  mixer.stop();
  assert.equal(stops, 2);
  rock.dragon!.age = 1.3;
  mixer.sync(ctx, world);
  assert.equal(starts[2], 1.3);
  world.rocks = [];
  mixer.sync(ctx, world);
  assert.equal(stops, 3);
});
