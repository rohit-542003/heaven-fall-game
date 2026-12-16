import test from 'node:test';
import assert from 'node:assert/strict';
import { Box3, SkinnedMesh, Vector3 } from 'three';
import { ActorMesh } from './actorMesh';
import { buildClimber } from './climberModel';
import { buildDragon } from './dragonModel';
import { breath } from './dragons';
import { createInitialWorld } from './engine';

function bounds(mesh: ActorMesh) {
  mesh.finish();
  const p = mesh.getAttribute('position');
  let left=Infinity, right=-Infinity, top=-Infinity, bottom=Infinity, near=-Infinity, far=Infinity;
  for(let i=0;i<mesh.cursor;i++) {
    left=Math.min(left,p.getX(i));
    right=Math.max(right,p.getX(i));
    top=Math.max(top,p.getY(i));
    bottom=Math.min(bottom,p.getY(i));
    near=Math.max(near,p.getZ(i));
    far=Math.min(far,p.getZ(i));
  }
  assert.ok(mesh.drawRange.count>0 && near-far>10);
  return {left,right,top,bottom};
}

test('dragon poses have depth and stay on the stage during steep turns',()=>{
  const mesh=new ActorMesh();
  const rock=createInitialWorld().cells.get('0,-1')!;
  for (const age of [-1,.5,.93,1.23,2.7]) {
    for(const turn of [0,.5,1]) {
      for(const aim of [-1.32,0,1.32]) {
        if(age<0 && (turn || aim)) continue;
        Object.assign(rock.dragon!, {age,turn,aim,variant:0xffefffff});
        mesh.reset();
        buildDragon(mesh,rock,breath(rock),2);
        const {left,right,top,bottom}=bounds(mesh);
        assert.ok(left>=-32 && right<=224 && bottom>=-8 && top<=144);
      }
    }
  }
  mesh.dispose();
});

test('the animated head stays seated on the collar through jumps, landings and root swings',()=>{
  const geometry=new ActorMesh();
  const actor=new SkinnedMesh(geometry);
  actor.add(geometry.skeleton.bones[0]);
  actor.bind(geometry.skeleton);
  const {player,rocks}=createInitialWorld();
  const headIndex=geometry.skeleton.bones.findIndex(b=>b.name==='head');
  const point=new Vector3();
  for(const pose of [
    {}, {vx:395}, {grounded:false,vy:-745}, {grounded:false,vy:1580},
    {landingTime:.105},
    ...[0,.5,1].map(pull=>({grounded:false,grip:{rock:rocks[0],index:0,
      distance:45,lean:.6,pull,stride:1,climbing:true}})),
  ]) {
    geometry.reset();
    buildClimber(geometry,{...player,walkPhase:1.5,...pose},1.2);
    actor.updateMatrixWorld(true);
    const head=new Box3(), collar=new Box3();
    const bones=geometry.getAttribute('skinIndex'), colors=geometry.getAttribute('pigment');
    for(let i=0;i<geometry.cursor;i++) {
      if(bones.getX(i)===headIndex) head.expandByPoint(actor.getVertexPosition(i,point));
      else if(Math.round(colors.getX(i)*255)===0x97 && Math.round(colors.getY(i)*255)===0x29)
        collar.expandByPoint(actor.getVertexPosition(i,point));
    }
    const offset=head.getCenter(new Vector3()).sub(collar.getCenter(new Vector3()));
    assert.ok(offset.y>3 && offset.y<7 && Math.hypot(offset.x,offset.z)<4);
    assert.ok(head.min.y<=collar.max.y+1);
  }
  geometry.skeleton.dispose();
  geometry.dispose();
});

test('climber plants a boot throughout the stride and has room to reach in flight',()=>{
  const mesh=new ActorMesh();
  const {player}=createInitialWorld();
  for(const vy of [0,-745,200,1580]) {
    for(let i=0;i<24;i++) {
      Object.assign(player,{vy,grounded:vy===0,vx:395,walkPhase:Math.PI*i/12});
      mesh.reset();
      buildClimber(mesh,player,i*.12);
      const {left,right,top,bottom}=bounds(mesh);
      assert.ok(left>=-32 && right<=32 && top<72 && bottom>=-8);
      if(player.grounded) assert.ok(Math.abs(bottom)<.5);
    }
  }
  mesh.dispose();
});
