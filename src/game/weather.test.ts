import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld, stepAmbientTitle, stepWorld } from './engine';
import { RainAudio } from './rainAudio';
import { CONFIG } from './config';
import { Thunder } from './thunder';
import { createWeather, lightningStrength, stepWeather } from './weather';
import { drawRain } from './drawRain';
import { drawRainSurface } from './rainSurface';
import { surfaceOffset } from './surface';

test('a dry gale fades in and out between showers, reversing each cycle', () => {
  const weather = createWeather(42);
  let previous = 0;
  for (let i = 0; i < 4; i++) {
    const calm = (-weather.age - CONFIG.dryWindSeconds) / 2;
    stepWeather(weather, calm - .1);
    assert.equal(weather.wind, 0);
    stepWeather(weather, .6);
    assert.ok(weather.dryWind > 0 && weather.dryWind < 1);
    stepWeather(weather, CONFIG.dryWindSeconds / 2 - .5);
    assert.equal(weather.dryWind, 1);
    assert.equal(weather.intensity, 0);
    assert.equal(weather.strike, undefined);
    assert.equal(weather.wetness, 0);
    assert.ok(Math.abs(weather.wind) > .9);
    if (i) assert.ok(previous * weather.wind < 0);
    previous = weather.wind;
    stepWeather(weather, CONFIG.dryWindSeconds / 2 + .1);
    assert.equal(weather.wind, 0);
    assert.equal(weather.dryWind, 0);
    stepWeather(weather, 4 - weather.age);
    assert.equal(weather.intensity, 1);
    assert.equal(weather.dryWind, 0);
    stepWeather(weather, CONFIG.rainSeconds - weather.age);
  }
});

test('dry wind nudges runs and jumps, leaving idle footing and rainy jumps unchanged', () => {
  const idle = {left:false,right:false,jumpHeld:false,jumpJustPressed:false};
  const make = () => createInitialWorld(800,460,0,()=>.5);
  const windy = make(), rainy = make(), calm = make();
  stepWeather(windy.weather, -windy.weather.age / 2);
  stepWeather(rainy.weather, 4 - rainy.weather.age);
  const dir = Math.sign(windy.weather.wind);
  stepWorld(windy,idle,1/60);
  assert.equal(windy.player.x,0);
  assert.ok(dir * windy.cloudDrift > 0);
  for (const withWind of [true,false]) {
    const run = make();
    stepWeather(run.weather, -run.weather.age / 2);
    const right = withWind === (dir > 0);
    for (let i=0; i<9; i++) stepWorld(run,{...idle,right,left:!right},1/60);
    const bias = run.player.vx - (right ? 1 : -1)*CONFIG.moveSpeed;
    assert.ok(dir * bias > 0 && Math.abs(bias) < .07*CONFIG.moveSpeed);
  }
  for (let i=0; i<30; i++) {
    for (const world of [windy,rainy,calm]) {
      stepWorld(world,{...idle,jumpJustPressed:i===0,jumpHeld:true},1/60);
    }
    assert.equal(windy.player.y,calm.player.y);
    assert.equal(rainy.player.x,calm.player.x);
  }
  assert.ok(dir * windy.player.x > 8 && Math.abs(windy.player.x) < 20);
});

test('storm wind follows the rain envelope and reverses between showers', () => {
  const weather = createWeather(42);
  assert.equal(weather.wind,0);
  stepWeather(weather,-weather.age+4.5);
  const first = weather.wind;
  assert.ok(Math.abs(first)>.75);
  const travel = weather.windTravel;
  stepWeather(weather,.001);
  assert.ok(Math.abs((weather.windTravel-travel)/.001-first)<.001);
  stepWeather(weather,CONFIG.rainSeconds-weather.age);
  assert.equal(weather.wind,0);
  stepWeather(weather,-weather.age+4.5);
  assert.ok(Math.abs(weather.wind+first)<1e-8);
});

test('rain soaks the ledges gradually and runoff subsides after the storm', () => {
  const weather = createWeather(20);
  const split = createWeather(20);
  const wait = -weather.age;
  assert.equal(weather.wetness,0);
  stepWeather(weather,wait + CONFIG.rainSoakSeconds/2);
  assert.ok(Math.abs(weather.wetness-.5)<1e-8);
  stepWeather(weather,CONFIG.rainSeconds-CONFIG.rainSoakSeconds/2);
  assert.equal(weather.intensity,0);
  assert.equal(weather.wetness,1);
  stepWeather(weather,CONFIG.rainDrySeconds/2);
  stepWeather(split,wait + CONFIG.rainSeconds + CONFIG.rainDrySeconds/2);
  assert.ok(Math.abs(weather.wetness-.5)<1e-8);
  assert.ok(Math.abs(split.wetness-weather.wetness)<1e-8);
  stepWeather(weather,CONFIG.rainDrySeconds);
  assert.equal(weather.wetness,0);
});

test('rain trails follow camera-relative motion, including being overtaken in freefall', () => {
  const world = createInitialWorld(800,460,0,()=>.5);
  world.weather.intensity = 1;
  world.elapsed = 31;
  const trails: number[] = [];
  let tail = 0;
  const ctx = {
    save(){},restore(){},beginPath(){},stroke(){},
    moveTo(_x:number,y:number){tail=y;},
    lineTo(_x:number,y:number){trails.push(y-tail);},
  } as unknown as CanvasRenderingContext2D;
  drawRain(ctx,world,800,460,false,0);
  assert.ok(trails.length>0 && trails.every(length=>length>0));
  const count = trails.length;
  trails.length = 0;
  world.camera.vy = CONFIG.maxFallSpeed;
  drawRain(ctx,world,800,460,false,0);
  assert.ok(trails.some(length=>length<0) && trails.some(length=>length>0));
  trails.length = 0;
  drawRain(ctx,world,800,460,true,0);
  assert.ok(trails.length<count);
});

test('rain keeps bright heads aligned with visible trails at maximum density',()=>{
  const world=createInitialWorld(2400,1400,0,()=>.5);
  stepWeather(world.weather,5-world.weather.age);
  world.camera.vy=CONFIG.maxFallSpeed;
  const paths:number[][]=[];
  let path:number[]=[];
  const ctx={
    save(){},restore(){},stroke(){},
    beginPath(){path=[];paths.push(path);},
    moveTo(x:number,y:number){path.push(x,y);},
    lineTo(x:number,y:number){path.push(x,y);},
  } as unknown as CanvasRenderingContext2D;
  drawRain(ctx,world,2400,1400,false,0);
  for(const i of [1,3]){
    const trail=paths[i],head=paths[i+1];
    assert.ok(head.length>0);
    assert.equal(head.length,trail.length);
    for(let j=0;j<head.length;j+=4) for(const axis of [j,j+1]){
      assert.equal(head[axis+2],trail[axis+2]);
      const end=trail[axis+2];
      assert.ok(Math.abs(head[axis]-end-.23*(trail[axis]-end))<1e-9);
    }
  }
});

test('runoff is anchored to the uneven ledge, accelerates and respects reduced motion', () => {
  const world = createInitialWorld(800,460,0,()=>.5);
  const rock = world.rocks[0];
  world.weather.wetness = 1;
  const beads: number[] = [];
  const ctx = {
    save(){},restore(){},translate(){},beginPath(){},stroke(){},fill(){},moveTo(){},lineTo(){},
    ellipse(_x:number,y:number){beads.push(y);},
  } as unknown as CanvasRenderingContext2D;
  const draw = (time:number,reduced=false) => {
    beads.length = 0;
    drawRainSurface(ctx,rock,0,0,time,world.weather,reduced,0);
    return beads[0];
  };
  const start = draw(0);
  assert.equal(start,surfaceOffset(rock,-rock.w/2)+1);
  const mid = draw(.7);
  const end = draw(.8);
  assert.ok(end>mid && mid>start);
  draw(.8,true);
  assert.equal(beads.length,0);
});

test('30 second showers fade in and out with variable 20 to 25 second clear breaks', () => {
  const weather = createWeather(12345);
  const intervals = new Set<number>();
  for (let i = 0; i < 50; i++) {
    const wait = -weather.age;
    assert.ok(wait >= 20 && wait <= 25);
    intervals.add(wait);
    assert.equal(weather.intensity, 0);
    stepWeather(weather, wait);
    assert.equal(weather.intensity, 0);
    stepWeather(weather, .5);
    assert.ok(weather.intensity > 0 && weather.intensity < 1);
    stepWeather(weather, 14.5);
    assert.equal(weather.intensity, 1);
    stepWeather(weather, 14.5);
    assert.ok(weather.intensity > 0 && weather.intensity < 1);
    stepWeather(weather, .5);
  }
  assert.ok(intervals.size > 1);
});

test('the rain clock carries partial frames and only advances during gameplay', () => {
  const world = createInitialWorld(800,460,0,()=>.5);
  const initial = { ...world.weather };
  for (let i=0; i<500; i++) stepAmbientTitle(world,.05);
  assert.deepEqual(world.weather,initial);
  const idle = {left:false,right:false,jumpHeld:false,jumpJustPressed:false};
  for (let i=0; i<32*60; i++) stepWorld(world,idle,1/60);
  assert.equal(world.weather.intensity,1);
  assert.equal(world.player.landedRockId,1);
  const reference = { ...initial };
  stepWeather(reference,32);
  assert.ok(Math.abs(reference.age-world.weather.age)<1e-8);
  world.dead = true;
  const age = world.weather.age;
  stepWorld(world,idle,.05);
  assert.equal(world.weather.age,age);
  assert.deepEqual(createInitialWorld(800,460,0,()=>.5).weather,initial);
  stepWeather(reference,110);
  const split = { ...initial };
  for (let i=0; i<142*30; i++) stepWeather(split,1/30);
  assert.ok(Math.abs(split.age-reference.age)<1e-8);
  assert.ok(Math.abs(split.windTravel-reference.windTravel)<1e-8);
  assert.ok(Math.abs(split.wind-reference.wind)<1e-8);
  assert.equal(split.seed,reference.seed);
  assert.deepEqual(split.strike,reference.strike);
});

test('every storm has separated forks and delayed thunder, all contained in the rain', () => {
  const weather = createWeather(2873);
  for (let n = 0; n < 100; n++) {
    assert.equal(weather.strike,undefined);
    assert.equal(lightningStrength(weather,false),0);
    assert.ok(weather.strikes.length >= 3 && weather.strikes.length <= 5);
    let end = 0;
    for (const strike of weather.strikes) {
      assert.ok(strike.at > end);
      assert.ok(strike.thunderAt > strike.at);
      end = strike.thunderAt + CONFIG.thunderSeconds / strike.rate;
      assert.ok(end < CONFIG.rainSeconds);
      stepWeather(weather, strike.at + .08 - weather.age);
      assert.equal(weather.strike,strike);
      assert.equal(weather.intensity,1);
      assert.ok(lightningStrength(weather,false) > 0);
      assert.equal(lightningStrength(weather,true),0);
      stepWeather(weather,1);
      assert.equal(lightningStrength(weather,false),0);
    }
    stepWeather(weather,CONFIG.rainSeconds-weather.age);
  }
});

test('thunder starts once per strike, resumes mid-roll and releases on stop', () => {
  const weather = createWeather(42);
  const thunder = new Thunder();
  const offsets: number[] = [];
  let stops = 0, buffers = 0;
  const connect = (node: unknown) => node;
  const ctx = {
    currentTime: 0, destination: {},
    createBuffer(_channels:number, length:number) {
      buffers++;
      const data = new Float32Array(length);
      return {getChannelData:()=>data};
    },
    createBufferSource:()=>({connect,context:ctx,playbackRate:{value:0},
      start(_now:number,offset:number){offsets.push(offset);},stop(){stops++;}}),
    createGain:()=>({connect,gain:{value:0,setTargetAtTime(){}}}),
    createStereoPanner:()=>({connect,pan:{value:0}}),
    createBiquadFilter:()=>({connect,frequency:{value:0}}),
  };
  const sync = () => thunder.sync(ctx as unknown as AudioContext,weather);
  const first = weather.strikes[0];
  stepWeather(weather,first.at + .1 - weather.age);
  sync();
  assert.equal(offsets.length,0);
  stepWeather(weather,first.thunderAt + .01 - weather.age);
  sync();
  sync();
  assert.equal(offsets.length,1);
  thunder.stop();
  stepWeather(weather,.5);
  sync();
  assert.ok(Math.abs(offsets[1] - .51*first.rate)<1e-6);
  stepWeather(weather,weather.strikes[1].thunderAt + .01 - weather.age);
  sync();
  stepWeather(weather,CONFIG.rainSeconds-weather.age);
  sync();
  assert.deepEqual([offsets.length,stops,buffers],[3,3,1]);
});

test('rain audio reuses the stereo buffer and stops on clear skies or interruption', () => {
  const audio = new RainAudio();
  let buffers=0, starts=0, stops=0;
  const levels: number[] = [];
  const connect = (next: unknown) => next;
  const ctx = {
    currentTime: 0, destination: {},
    createBuffer(channels:number, length:number, rate:number) {
      assert.equal(channels,2);
      buffers++;
      return { duration:length/rate, getChannelData:()=>new Float32Array(length) };
    },
    createGain:()=>({connect,gain:{value:0,setTargetAtTime(v:number){ levels.push(v); }}}),
    createBufferSource:()=>({connect,context:ctx,loop:false,
      start(){ assert.ok(this.loop); starts++; },stop(){ stops++; }}),
  };
  const sync = (v:number) => audio.sync(ctx as unknown as AudioContext,v);
  sync(0);
  assert.equal(buffers,0);
  sync(.5);
  sync(1);
  sync(1);
  sync(0);
  assert.ok(levels[0]>0 && levels[1]>levels[0] && levels[2]===0);
  sync(1);
  audio.stop();
  audio.stop();
  assert.deepEqual({buffers,starts,stops},{buffers:1,starts:2,stops:2});
});
