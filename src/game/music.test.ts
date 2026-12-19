import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld } from './engine';
import { Music } from './music';
import { burstEnd, wakeDelay } from './dragons';
import { CONFIG } from './config';

function rig(duration=96) {
  const score=new Music();
  const world=createInitialWorld(1280,800,0,()=>.5);
  const dragon=world.cells.get('0,-1')!.dragon!;
  const starts:number[]=[], levels:number[]=[];
  let stops=0, strikes=0, decodes=0;
  const param={
    value:0, setValueAtTime(){}, linearRampToValueAtTime(){}, exponentialRampToValueAtTime(){},
    setTargetAtTime(level:number){levels.push(level);},
  };
  const connect=(target:unknown)=>target;
  const ctx={
    currentTime:0,destination:{},
    async decodeAudioData(){decodes++;return {duration};},
    createBufferSource:()=>({
      context:ctx,connect,loop:false,loopEnd:0,
      start(_time:number,offset:number){
        assert.ok(this.loop);
        assert.equal(this.loopEnd,Math.min(duration,CONFIG.score.loopEnd));
        starts.push(offset);
      },
      stop(){stops++;},
    }),
    createOscillator:()=>({frequency:param,connect,start(){strikes++;},stop(){}}),
    createGain:()=>({context:ctx,gain:param,connect,disconnect(){}}),
  };
  const audio=ctx as unknown as AudioContext;
  const load=()=>score.prepare(audio,'data:audio/mpeg;base64,AA==');
  const sync=()=>score.sync(audio,world);
  return {ctx,score,world,dragon,starts,levels,sync,load,counts:()=>({stops,strikes,decodes})};
}

test('the score loads once, waits for active play and resumes at the loop position',async()=>{
  const {ctx,score,load,sync,starts,counts}=rig();
  const pending=Promise.all([load(),load()]);
  sync();
  score.stop();
  await pending;
  assert.deepEqual(starts,[]);
  sync();
  sync();
  ctx.currentTime=98.5;
  score.stop();
  score.stop();
  ctx.currentTime=130;
  sync();
  score.setVolume(0);
  sync();
  assert.deepEqual(starts,[0,2.5]);
  assert.deepEqual(counts(),{decodes:1,stops:2,strikes:0});
});

test('pausing after a loop resumes relative to the musical ending, skipping the quiet tail',async()=>{
  const {ctx,score,load,sync,starts}=rig(184.92);
  await load();
  sync();
  ctx.currentTime=CONFIG.score.loopEnd+1.25;
  score.stop();
  ctx.currentTime+=5;
  sync();
  assert.deepEqual(starts,[0,1.25]);
});

test('the score dips once per encounter, recovers and fades when the player dies',async()=>{
  const {score,world,dragon,levels,sync,load,counts}=rig();
  await load();
  sync();
  dragon.age=0;
  sync();
  sync();
  assert.deepEqual(levels,[.24,CONFIG.score.gain*.65]);
  assert.equal(counts().strikes,2);
  dragon.age=.3;
  score.stop();
  sync();
  assert.equal(counts().strikes,2);
  dragon.age=-1;
  sync();
  assert.equal(levels.at(-1),CONFIG.score.gain);
  world.dead=true;
  sync();
  sync();
  assert.deepEqual(levels.slice(-2),[CONFIG.score.gain,0]);
});

test('wake drums accelerate into three fire pulses and release without restarting the song',async()=>{
  const {ctx,dragon,levels,sync,load,counts,starts}=rig();
  await load();
  for(let frame=0;frame<=Math.round(burstEnd*60);frame++){
    ctx.currentTime=dragon.age=frame/60;
    sync();
    sync();
    if(dragon.age===wakeDelay) assert.equal(counts().strikes,10);
  }
  assert.equal(counts().strikes,32);
  const gain=CONFIG.score.gain;
  assert.deepEqual(levels,[.24,gain*.65,gain*.83,gain]);
  assert.deepEqual(starts,[0]);
});
