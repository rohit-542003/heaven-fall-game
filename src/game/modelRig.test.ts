import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { Box3, SkinnedMesh, Vector3 } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { createInitialWorld } from './engine';
import { buildClimber } from './climberModel';
import { buildDragon } from './dragonModel';
import { breath } from './dragons';
import { ModelRig } from './modelRig';

async function load(name:string) {
  const bytes=await readFile(new URL('../../public/models/'+name+'.glb',import.meta.url));
  const {scene}=await new GLTFLoader().parseAsync(Uint8Array.from(bytes).buffer,'');
  const actor=scene.getObjectByName(name);
  assert.ok(actor instanceof SkinnedMesh);
  const geo=actor.geometry;
  const count=geo.getAttribute('position').count;
  assert.ok(geo.index && count>4000);
  for(const attr of ['_layout','skinWeight','skinIndex','normal','color']) {
    assert.equal(geo.getAttribute(attr).count,count);
  }
  const rig=new ModelRig(actor.skeleton.bones.slice(1).map(b=>{
    b.matrixAutoUpdate=false;
    return b.matrix;
  }));
  return (pose:(rig:ModelRig)=>void)=>{
    rig.cursor=0;
    pose(rig);
    assert.equal(rig.cursor,actor.skeleton.bones.length-1);
    scene.updateMatrixWorld(true);
    const bounds=new Box3(), point=new Vector3();
    for(let i=0;i<count;i++) bounds.expandByPoint(actor.getVertexPosition(i,point));
    assert.ok(bounds.min.z < -2 && bounds.max.z > 2);
    return bounds;
  };
}

test('climber GLB keeps its boots and head on stage through running, climbing and flight',async()=>{
  const pose=await load('climber');
  const {player,rocks}=createInitialWorld();
  for(const state of [{},{vx:380,walkPhase:1.3},{grounded:false,vy:1100},
    {grounded:false,grip:{rock:rocks[0],index:0,distance:45,lean:.4,pull:0,stride:1,climbing:true}}]) {
    const p={...player,...state};
    const {min,max}=pose(rig=>buildClimber(rig,p,.4));
    assert.ok(min.x>=-32 && max.x<=32 && min.y>=-8 && max.y>45 && max.y<=72);
    if(p.grounded) assert.ok(Math.abs(min.y)<.5);
  }
});

test('dragon GLB retains joint order through sleep, wake, fire and turns across variants',async()=>{
  const pose=await load('dragon');
  const rock=createInitialWorld().cells.get('0,-1')!;
  for(const age of [-1,.45,1.2,2.7]) for(const turn of [0,.5,1]) for(let i=0;i<4;i++){
    Object.assign(rock.dragon!,{age,turn:age<0?0:turn,aim:age<0?0:(i%2?1:-1)*1.2,
      variant:(i<<19)|(i<<21)});
    const {min,max}=pose(rig=>buildDragon(rig,rock,breath(rock),1.6));
    assert.ok(min.x>=-32 && max.x<=224 && min.y>=-8 && max.y<=144 && max.x-min.x>120);
  }
});
