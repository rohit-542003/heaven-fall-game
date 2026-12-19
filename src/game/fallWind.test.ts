import test from 'node:test';
import assert from 'node:assert/strict';
import { CONFIG, createInitialWorld } from './engine';
import { FallWind } from './fallWind';

test('wind builds during descent, holds at terminal speed and releases on interruption',()=>{
  const world=createInitialWorld(), p=world.player;
  const wind=new FallWind();
  const levels:number[]=[];
  let buffers=0,starts=0,stops=0;
  const connect=(next:unknown)=>next;
  const param={value:0,setTargetAtTime(){}};
  const ctx={
    currentTime:0,destination:{},
    createBuffer(_channels:number,length:number,rate:number){
      buffers++;
      const data=[new Float32Array(length),new Float32Array(length)];
      return {duration:length/rate,getChannelData:(i:number)=>data[i]};
    },
    createBufferSource:()=>({context:ctx,connect,playbackRate:param,loop:false,
      start(){assert.ok(this.loop);starts++;},stop(){stops++;}}),
    createBiquadFilter:()=>({connect,frequency:param}),
    createGain:()=>({connect,gain:{value:0,setTargetAtTime(v:number){levels.push(v);}}}),
  };
  const sync=()=>wind.sync(ctx as unknown as AudioContext,world);
  sync();
  p.grounded=false;
  p.vy=-400;
  sync();
  assert.equal(starts,0);
  for(const speed of [300,800,CONFIG.maxFallSpeed,CONFIG.maxFallSpeed+50]) {
    p.vy=speed;
    sync();
  }
  assert.equal(levels.length,3);
  assert.ok(levels[0]>0 && levels[0]<levels[1] && levels[1]<levels[2]);
  p.grounded=true;
  sync();
  sync();
  assert.equal(levels.at(-1),0);
  p.grounded=false;
  sync();
  p.grip={rock:world.rocks[0],index:0,distance:0,lean:0,pull:0,stride:0,climbing:false};
  sync();
  p.grip=undefined;
  sync();
  p.vy=-400;
  sync();
  p.vy=850;
  sync();
  world.dead=true;
  sync();
  assert.deepEqual({buffers,starts,stops},{buffers:1,starts:4,stops:4});
  world.dead=false;
  p.vy=0;
  p.grounded=true;
  world.weather.wind=-.8;
  sync();
  assert.ok(levels.at(-1)!>0);
  world.weather.wind=0;
  sync();
  assert.equal(levels.at(-1),0);
  assert.deepEqual({buffers,starts,stops},{buffers:1,starts:5,stops:5});
});
