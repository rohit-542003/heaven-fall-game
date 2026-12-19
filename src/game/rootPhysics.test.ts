import test from 'node:test';
import assert from 'node:assert/strict';
import { createInitialWorld, stepWorld, CONFIG } from './engine';
import { createLandingPhysics } from './landingPhysics';
import { drawRoots, rootsFor, rootSideReach } from './roots';
import { stepWeather } from './weather';
import { surfaceY } from './surface';
import { stepRoots } from './rootPhysics';

const fixed=()=>.5;
const idle={left:false,right:false,jumpHeld:false,jumpJustPressed:false};

test('the long root stays grabbable at its drawn tip and climbable in either wind direction',async t=>{
  const rapier=await createLandingPhysics();
  t.after(()=>rapier.dispose());
  for(const physics of [undefined,rapier]) for(const secondShower of [false,true]) {
    const world=createInitialWorld(360,640,0,fixed);
    const {weather,player}=world;
    if(secondShower) stepWeather(weather,CONFIG.rainSeconds-weather.age);
    stepWeather(weather,4.5-weather.age);
    const rock=world.cells.get('-1,-1')!;
    const root=rootsFor(rock)[0];
    const points: number[][]=[];
    const ctx={
      save(){},restore(){},translate(){},beginPath(){},stroke(){},moveTo(){},
      lineTo(x:number,y:number){points.push([x,y]);},
    } as unknown as CanvasRenderingContext2D;
    drawRoots(ctx,rock,rock.mossHue,weather.wind);
    const [x,y]=points[root.knots.length-2];
    const tip=root.knots.at(-1)!;
    assert.ok((x-tip.x)*Math.sign(weather.wind)>root.length*.35);
    assert.ok(y<tip.y-50);
    assert.ok(Math.abs(x)<rock.w*.6+rootSideReach(rock,weather.wind)+15);
    Object.assign(player,{x:rock.x+x-9,y:rock.y+root.offset+y+32,
      grounded:false,landedRockId:null,jumpsRemaining:0});
    stepWorld(world,{...idle,grabPressed:true},1/60,fixed,physics);
    assert.equal(player.grip?.rock,rock);
    assert.ok(player.grip!.distance>root.length-12);
    for(let i=0;i<500 && player.grip;i++) {
      stepWorld(world,{...idle,climb:true},1/60,fixed,physics);
    }
    assert.equal(player.landedRockId,rock.id);
    assert.equal(player.jumpsRemaining,CONFIG.maxJumps);
  }
});

test('a long root can be caught near its tip, swung offscreen and climbed to the ledge', async t => {
  const rapier = await createLandingPhysics();
  t.after(() => rapier.dispose());
  for (const physics of [undefined, rapier]) {
    const w = createInitialWorld(360, 640, 0, fixed);
    const rock = w.cells.get('-1,-1')!;
    const root = rootsFor(rock)[0];
    const p = w.player;
    const tip = root.knots.at(-2)!;
    w.elapsed = 4;
    Object.assign(p, { x: rock.x + tip.x - 9, y: rock.y + root.offset + tip.y + 32,
      grounded: false, landedRockId: null, jumpsRemaining: 0 });
    stepWorld(w, { ...idle, grabPressed: true }, 1/60, fixed, physics);
    assert.equal(p.grip?.rock, rock);
    assert.ok(p.grip!.distance > root.length - 10);
    for (let i=0; i<82; i++) stepWorld(w, { ...idle, left: true }, 1/60, fixed, physics);
    assert.ok(Math.abs(p.x - rock.x) > w.viewportWidth);
    assert.ok(Math.abs(p.x - rock.x) < rock.w*.6 + rootSideReach(rock) + 15);
    // Release and catch the rotating stem well outside the old cliff bounds.
    stepWorld(w, { ...idle, grabPressed: true }, 1/60, fixed, physics);
    assert.equal(Boolean(p.grip), false);
    stepWorld(w, { ...idle, grabPressed: true }, 1/60, fixed, physics);
    assert.equal(p.grip?.rock, rock);
    for (let i=0; i<500 && p.grip; i++) stepWorld(w, { ...idle, climb: true }, 1/60, fixed, physics);
    assert.equal(p.landedRockId, rock.id);
    assert.equal(p.jumpsRemaining, CONFIG.maxJumps);
  }
});

function underRoot(nest=false) {
  const w=createInitialWorld(820,640,0,fixed);
  const r=nest ? w.cells.get('0,-1')! : w.rocks[0];
  const main=rootsFor(r)[0];
  const knot=main.knots[Math.floor(main.knots.length*.55)];
  Object.assign(w.player,{x:r.x+knot.x-9,y:r.y+main.offset+knot.y+32,grounded:false,
    landedRockId:null,jumpsRemaining:0,peakFallSpeed:1300});
  return {w,r,p:w.player};
}

test('a single hand can catch from either side, even when facing away',()=>{
  for(const side of [-1,1]) for(const facing of [-1,1] as const) {
    const w=createInitialWorld(820,640,0,fixed);
    const rock={...w.rocks[0],w:76,isStarter:false};
    w.rocks=[rock];
    const root=rootsFor(rock)[0];
    const knot=root.knots[Math.floor(root.knots.length*.6)];
    const p=w.player;
    Object.assign(p,{x:rock.x+knot.x-side*34,y:rock.y+root.offset+knot.y+18,
      facing,grounded:false,landedRockId:null});
    assert.ok(stepRoots(w,{...idle,grabPressed:true},1/60,0));
    assert.equal(p.grip?.rock,rock);
    assert.equal(p.facing,side);
    assert.equal(p.grip?.catchHand,side===facing?1:-1);
    for(let i=0;i<13;i++) stepRoots(w,idle,1/60,0);
    assert.equal(p.grip?.catchTime,.2);
  }
});

test('pressing grab beyond arm reach leaves the climber in free flight',()=>{
  const {w,r,p}=underRoot();
  w.rocks=[r];
  p.x=r.x-r.w/2-65;
  assert.equal(stepRoots(w,{...idle,grabPressed:true},1/60,0),false);
  assert.equal(p.grip,undefined);
});

test('grab is opt-in, works at freefall speed and releases with horizontal momentum',()=>{
  const {w,r,p}=underRoot();
  p.vy=CONFIG.maxFallSpeed;
  w.descent.elapsed=1.7;
  stepWorld(w,idle,.01);
  assert.equal(!!p.grip,false);
  assert.equal(w.descent.mist,1);
  stepWorld(w,{...idle,grabPressed:true},.05);
  assert.equal(p.grip?.rock,r);
  assert.equal(w.descent.elapsed,0);
  assert.equal(p.peakFallSpeed,0);
  const x=p.x;
  for(let i=0;i<15;i++) stepWorld(w,{...idle,right:true},1/60);
  assert.equal(w.descent.mist,0);
  assert.ok(p.x>x+10 && r.rootSwing!.angle>0);
  const v=p.vx;
  const jump=stepWorld(w,{...idle,jumpHeld:true,jumpJustPressed:true,grabHeld:true},1/60);
  assert.ok(jump.jumped && !p.grip && p.vy<0 && p.vx>v*.8);
  stepWorld(w,{...idle,grabHeld:true},1/60);
  assert.equal(p.grip,undefined);
  for(let i=0;i<300;i++) stepWorld(w,idle,1/60);
  assert.equal(r.rootSwing,undefined);
});

test('sliding off a root drops the climber even with grab held',()=>{
  for(const dt of [1/120,1/60,.05]) {
    const {w,p}=underRoot();
    stepWorld(w,{...idle,grabPressed:true,grabHeld:true},dt);
    const grip=p.grip!;
    const tip=rootsFor(grip.rock)[grip.index].length-2;
    const slide={...idle,grabHeld:true,descend:true};
    for(let i=0;i<300 && p.grip;i++) stepWorld(w,slide,dt);
    assert.equal(grip.distance,tip);
    assert.ok(!p.grip && !p.grounded && p.vy>0);
    const y=p.y;
    stepWorld(w,slide,dt);
    assert.ok(!p.grip && p.y>y && p.jumpsRemaining===0);
  }
});

test('stopping partway keeps the grip and tapping grab drops without spending a jump',()=>{
  const {w,p}=underRoot();
  stepWorld(w,{...idle,grabPressed:true},1/60);
  stepWorld(w,{...idle,descend:true},1/60);
  const d=p.grip!.distance;
  stepWorld(w,idle,1/60);
  assert.equal(p.grip!.distance,d);
  stepWorld(w,{...idle,grabPressed:true},1/60);
  assert.ok(!p.grip && !p.grounded && p.jumpsRemaining===0);
});

test('climbing over a lip restores jumps and wakes a nest only on landing',async t=>{
  const physics=await createLandingPhysics();
  t.after(()=>physics.dispose());
  for(const nest of [false,true]) {
    const {w,r,p}=underRoot(nest);
    stepWorld(w,{...idle,grabPressed:true},1/60,fixed,nest?physics:undefined);
    assert.equal(p.grip?.rock,r);
    for(let i=0;i<180 && p.grip;i++) {
      if(nest) assert.equal(r.dragon!.age,-1);
      stepWorld(w,{...idle,climb:true},1/60,fixed,nest?physics:undefined);
    }
    assert.equal(p.grip,undefined);
    assert.equal(p.landedRockId,r.id);
    assert.equal(p.jumpsRemaining,CONFIG.maxJumps);
    assert.ok(p.grounded && Math.abs(p.y+p.h/2-surfaceY(r,p.x))<.001);
    if(nest) assert.equal(r.dragon!.age,0);
  }
});
