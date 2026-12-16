import test from 'node:test';
import assert from 'node:assert/strict';
import { createLandingPhysics } from './landingPhysics';
import { createInitialWorld, createRock, stepWorld } from './engine';
import { surfaceOffset, surfaceY } from './surface';

const idle = {left:false, right:false, jumpHeld:false, jumpJustPressed:false};
const fixed = () => .5;

test('Rapier catches a fast fall, carries the rider and bounces fragments', async t => {
  const physics = await createLandingPhysics();
  t.after(() => physics.dispose());
  const world = createInitialWorld(1280,800,0,fixed);
  const player = world.player;
  Object.assign(player,{y:-80,vy:1550,grounded:false,landedRockId:null});
  const hit = stepWorld(world,idle,.05,fixed,physics);
  assert.equal(hit.landedImpact,1);
  assert.equal(player.landedRockId,1);
  assert.ok(world.rocks[0].dipOffset>0 && world.chips.length>0);
  const chip = world.chips[0];
  let falling=false, bounced=false;
  for(let i=0;i<180;i++) {
    const y=chip.y;
    const events=stepWorld(world,idle,1/120,fixed,physics);
    assert.equal(events.landedImpact,0);
    assert.equal(player.grounded,true);
    assert.ok(Math.abs(player.y+player.h/2-world.rocks[0].dipOffset)<.001);
    if(chip.y>y) falling=true;
    if(falling && chip.y<y-.05) bounced=true;
  }
  assert.ok(bounced);
  assert.equal(world.chips.length,0);
  assert.equal(world.rocks[0].dipOffset,0);
});

test('Rapier respects one-way tops and returns the first contact after rebasing or restarting',async t=>{
  const physics=await createLandingPhysics();
  t.after(()=>physics.dispose());
  const world=createInitialWorld();
  physics.sync(world);
  const p=world.player;
  assert.equal(physics.landing(p,10,-10),undefined);
  assert.equal(physics.landing(p,3,10),undefined);
  for(const offset of [1e8,-1e8]) {
    p.x=offset;
    p.y=offset;
    const upper=createRock(900,offset,offset+10,60,35);
    world.rocks=[createRock(901,offset,offset+40,100,80),upper];
    physics.sync(world);
    assert.equal(physics.landing(p,offset,offset+60),upper);
  }
  const fresh=createInitialWorld();
  physics.sync(fresh);
  assert.equal(physics.landing(fresh.player,-1,1),fresh.rocks[0]);
});

test('a heavier mountain deflects less under the same landing',async t=>{
  const physics=await createLandingPhysics();
  t.after(()=>physics.dispose());
  function dip(width:number) {
    const world=createInitialWorld();
    const ledge=world.rocks[0];
    ledge.w=width;
    physics.sync(world);
    physics.impact(world,ledge,.6,fixed);
    physics.advance(world,.05);
    return ledge.dipOffset;
  }
  assert.ok(dip(80)>dip(420));
});

test('both landing paths follow the changing rim without repeated impacts',async t=>{
  const physics=await createLandingPhysics();
  t.after(()=>physics.dispose());
  for(const sim of [undefined,physics]) {
    const world=createInitialWorld(1280,800,0,fixed);
    const p=world.player, rock=world.rocks[0];
    assert.equal(stepWorld(world,idle,-.025,fixed,sim).jumped,false);
    assert.ok(p.grounded);
    p.x=rock.x-rock.w*.41;
    p.y=surfaceY(rock,p.x)-p.h/2-3;
    p.grounded=false;
    p.landedRockId=null;
    p.vy=600;
    assert.ok(stepWorld(world,idle,1/60,fixed,sim).landedImpact>0);
    let low=0, high=0;
    for(let frame=0;frame<80 && p.x<rock.x+rock.w*.41;frame++) {
      const events=stepWorld(world,{...idle,right:true},1/60,fixed,sim);
      assert.equal(events.landedImpact,0);
      assert.equal(p.landedRockId,rock.id);
      assert.ok(p.grounded && Math.abs(p.y+p.h/2-surfaceY(rock,p.x))<.001);
      const offset=surfaceOffset(rock,p.x-rock.x);
      low=Math.min(low,offset);
      high=Math.max(high,offset);
    }
    assert.ok(p.x>=rock.x+rock.w*.41 && high-low>10);
  }
});

test('Rapier catches the local ridge or hollow, including off-center fast falls',async t=>{
  const physics=await createLandingPhysics();
  t.after(()=>physics.dispose());
  const world=createInitialWorld(1280,800,0,fixed);
  physics.sync(world);
  for(const r of world.rocks) {
    if(Math.abs(r.x)>700 || Math.abs(r.y)>700) continue;
    for(const fraction of [-.49,-.32,-.14,0,.17,.34,.49]) {
      world.player.x=r.x+fraction*r.w;
      const y=surfaceY(r,world.player.x);
      assert.equal(physics.landing(world.player,y-35,y-.1),undefined);
      assert.equal(physics.landing(world.player,y-35,y+.1)?.id,r.id);
    }
  }
});
