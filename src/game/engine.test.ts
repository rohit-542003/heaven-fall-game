import { advanceDeath, deathDuration } from './death';
import { dragonTraits, dragonScale, nestFootprint, nestWidth } from './dragons';
import { mountainCode, mountainShape } from './mountains';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG,
  createInitialWorld,
  createRock,
  spawnFallTrail,
  stepWorld,
} from './engine';
import type { InputSnapshot } from './types';
import { createWeather, stepWeather } from './weather';

test('fast falls stop emitting dots while slower falls retain their pale trail',()=>{
  const world=createInitialWorld(800,460,0,()=>.5);
  spawnFallTrail(world,0,0,CONFIG.maxFallSpeed,()=>0);
  assert.ok(!world.particles.some(p=>p.active));
  spawnFallTrail(world,0,0,700,()=>0);
  const dot=world.particles.find(p=>p.active)!;
  assert.deepEqual([dot.r,dot.g,dot.b],[230,238,248]);
});

const idleInput: InputSnapshot = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpJustPressed: false,
};

test('player spawns grounded on starter plateau and survives without input', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  assert.equal(world.player.grounded, true);
  assert.equal(world.currentMeters, 0);

  for (let i = 0; i < 60; i++) {
    stepWorld(world, idleInput, 1 / 60, () => 0.5);
  }
  assert.equal(world.player.grounded, true);
  assert.equal(world.player.vy, 0);
});

test('jumping launches upward, applies heavier fall gravity, and preserves best height after falling', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);

  const jumpEvents = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    1 / 60,
    () => 0.5
  );
  assert.equal(jumpEvents.jumped, true);
  assert.equal(world.player.grounded, false);
  assert.ok(world.player.vy < -500);

  // Ascend to apex while holding jump
  let maxMetersReached = 0;
  for (let i = 0; i < 45; i++) {
    stepWorld(
      world,
      { left: false, right: false, jumpHeld: true, jumpJustPressed: false },
      1 / 60,
      () => 0.5
    );
    if (world.currentMeters > maxMetersReached) {
      maxMetersReached = world.currentMeters;
    }
  }
  assert.ok(maxMetersReached >= 5, `expected height >= 5m, got ${maxMetersReached}`);
  assert.equal(world.bestMeters, maxMetersReached);

  // Walk off starter rock afterward by placing player off-ledge and falling
  world.player.x = 500;
  world.player.grounded = false;
  world.player.vy = 100;
  const vyBeforeFallStep = world.player.vy;
  stepWorld(world, idleInput, 0.05, () => 0.5);
  const fallAccel = (world.player.vy - vyBeforeFallStep) / 0.05;
  assert.ok(
    Math.abs(fallAccel - CONFIG.gravityFall) < 1,
    `expected fall gravity ${CONFIG.gravityFall}, got ${fallAccel}`
  );
});

test('short falls stay clear and the cloud delay resets on landing',()=>{
  const world=createInitialWorld(960,540,0,()=>.5);
  const p=world.player;
  p.y=-165;
  p.grounded=false;
  p.vy=800;
  for(let i=0;i<5;i++) stepWorld(world,idleInput,1/60);
  assert.ok(Math.abs(world.descent.distance-(p.y+165))<1e-6);
  assert.equal(world.descent.mist,0);
  for(let i=0;i<12 && !p.grounded;i++) stepWorld(world,idleInput,1/60);
  assert.ok(p.grounded);
  assert.deepEqual(world.descent,{elapsed:0,distance:0,cloudDistance:0,mist:0});
});

test('passing clouds fade in after 1.5 seconds of continuous descent and clear on jumping',()=>{
  const world=createInitialWorld(960,540,0,()=>.5);
  const p=world.player;
  p.grounded=false;
  p.vy=CONFIG.maxFallSpeed;
  // Keep the test fall in a clear stretch above the starter platform.
  function fall(dt:number) {
    p.y=-150;
    stepWorld(world,idleInput,dt);
  }
  for(let i=0;i<74;i++) fall(.02);
  assert.equal(world.descent.mist,0);
  assert.equal(world.descent.cloudDistance,0);
  fall(.04);
  assert.ok(Math.abs(world.descent.cloudDistance-.02*p.vy)<1e-6);
  assert.ok(world.descent.mist>0 && world.descent.mist<1);
  fall(.05);
  fall(.05);
  assert.equal(world.descent.mist,1);
  stepWorld(world,{...idleInput,jumpJustPressed:true,jumpHeld:true},.02);
  assert.equal(world.descent.elapsed,0);
  for(let i=0;i<10;i++) stepWorld(world,{...idleInput,jumpHeld:true},.02);
  assert.equal(world.descent.mist,0);
  assert.equal(world.descent.cloudDistance,0);
});

test('a second drop starts fresh even while the previous mist is fading',()=>{
  const world=createInitialWorld(960,540,0,()=>.5);
  Object.assign(world.descent,{elapsed:2,cloudDistance:790,mist:1});
  stepWorld(world,idleInput,.02);
  assert.ok(world.descent.mist>0 && world.descent.mist<1);
  Object.assign(world.player,{grounded:false,y:-120,vy:700});
  stepWorld(world,idleInput,.02);
  assert.equal(world.descent.elapsed,.02);
  assert.equal(world.descent.cloudDistance,0);
  assert.equal(world.descent.mist,0);
});

test('endless fall never kills player and generates recovery rocks below', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  world.player.x = 900;
  world.player.y = 2200;
  world.player.vy = 1200;
  world.player.grounded = false;

  stepWorld(world, idleInput, 0.016, () => 0.5);
  assert.ok(
    world.lowestRockY > world.player.y + 1000,
    'downward procedural rocks must generate ahead of falling player'
  );
});

test('landing on a rock stops falling, triggers soft landing impact, and allows jumping again', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  const catchRock = createRock(999, 0, 500, 180, 32, false, () => 0.5);
  world.rocks.push(catchRock);

  world.player.x = 0;
  world.player.y = catchRock.y - world.player.h / 2 - 4;
  world.player.vy = 950;
  world.player.peakFallSpeed = 950;
  world.player.grounded = false;

  const landEvents = stepWorld(world, idleInput, 0.02, () => 0.5);
  assert.equal(world.player.grounded, true);
  assert.equal(world.player.vy, 0);
  assert.ok(landEvents.landedImpact > 0.3, 'should trigger noticeable soft landing impact');
  assert.ok(world.player.scaleX > 1.1 && world.player.scaleY < 0.9, 'should squash on landing');

  // Can jump again right after landing
  const secondJump = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    0.016,
    () => 0.5
  );
  assert.equal(secondJump.jumped, true);
  assert.ok(world.player.vy < 0);
});

test('coyote time lets player jump briefly after stepping off a ledge', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  // Step just past starter rock edge
  world.player.x = 260;
  world.player.grounded = false;
  world.player.coyoteTimer = 0.08;

  const events = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    0.016,
    () => 0.5
  );
  assert.equal(events.jumped, true);
});

test('travel in either direction keeps the camera and platforms nearby without wrapping', () => {
  for (const direction of [-1, 1]) {
    const world = createInitialWorld(390, 800, 0, () => 0.5);
    const input = { ...idleInput, left: direction < 0, right: direction > 0 };
    for (let frame = 0; frame < 1200; frame++) {
      const before = world.player.x;
      stepWorld(world, input, 1 / 60);
      assert.ok((world.player.x - before) * direction > 0);
      assert.ok(Math.abs(world.camera.x - world.player.x) < 90);
      assert.ok(world.rocks.length < 200);
    }
    const {x, y} = world.player;
    assert.ok(x * direction > 7500);
    assert.ok(world.rocks.some(r => Math.abs(r.x - x) < 280 && r.y > y && r.y < y + 550));
  }
});

test('nests are rare and never occupy neighboring cells, including the first encounter', () => {
  const world=createInitialWorld(64000,800,0,()=>.5);
  let count=0, eligible=0;
  for(const [key,rock] of world.cells) {
    const [x,y]=key.split(',').map(Number);
    if(Math.abs(y)>=2) eligible++;
    if(!rock.dragon) continue;
    if(Math.abs(y)>=2) count++;
    for(let dx=-1;dx<=1;dx++) for(let dy=-1;dy<=1;dy++) {
      if(dx || dy) assert.equal(world.cells.get((x+dx)+','+(y+dy))?.dragon,undefined);
    }
  }
  assert.ok(count/eligible>.025 && count/eligible<.06);
});

test('nests mix dragon colors and horns and restore them on return', () => {
  const world = createInitialWorld(64000, 800, 0, () => 0.5);
  const nests = [...world.cells].flatMap(([key, rock]) =>
    rock.dragon ? [{key, ...dragonTraits(rock.dragon.variant)}] : []);
  assert.equal(new Set(nests.map(n => n.palette)).size, 8);
  assert.equal(new Set(nests.map(n => n.crown)).size, 4);
  assert.equal(new Set(nests.map(n => n.crest)).size, 4);
  world.player.x = 100000;
  stepWorld(world, idleInput, 1 / 60);
  assert.ok(!world.cells.has('0,-1'));
  world.player.x = 0;
  stepWorld(world, idleInput, 1 / 60);
  for (const {key, ...traits} of nests) {
    assert.deepEqual(dragonTraits(world.cells.get(key)!.dragon!.variant), traits);
  }
});

test('revisiting distant platforms restores their shape and position', () => {
  const world = createInitialWorld();
  const original = world.cells.get('1,-1');
  world.player.x = 100000;
  stepWorld(world, idleInput, 1 / 60);
  assert.ok(original && !world.cells.has('1,-1'));
  world.player.x = 0;
  stepWorld(world, idleInput, 1 / 60);
  assert.deepEqual(world.cells.get('1,-1'), {...original, id: world.cells.get('1,-1')?.id});
});

test('three separate presses launch jumps, holding does not repeat, and landing refills them', () => {
  const world = createInitialWorld();
  const press = { ...idleInput, jumpHeld: true, jumpJustPressed: true };
  const step = (input: InputSnapshot) => stepWorld(world, input, 1 / 60);
  for (let remaining = 2; remaining >= 0; remaining--) {
    assert.ok(step(press).jumped);
    assert.ok(world.player.vy < -700);
    for (let frame = 0; frame < 8; frame++) {
      assert.equal(step({ ...idleInput, jumpHeld: true }).jumped, false);
    }
    step(idleInput);
    assert.equal(world.player.jumpsRemaining, remaining);
  }
  assert.equal(step(press).jumped, false);
  for (let frame = 0; frame < 150 && !world.player.grounded; frame++) step(idleInput);
  assert.ok(world.player.grounded);
  assert.equal(world.player.jumpsRemaining, 3);
  assert.ok(step(press).jumped);
});

test('horizontal spacing mixes close and distant neighbors without overlapping nests', () => {
  const world = createInitialWorld(24000, 800, 0, () => 0.5);
  const distances: number[] = [];
  for (const [key, rock] of world.cells) {
    const [col, row] = key.split(',').map(Number);
    const next = world.cells.get((col + 1) + ',' + row);
    if (!next) continue;
    const distance = next.x - rock.x;
    assert.ok(distance >= (rock.w + next.w) / 2 + 32 && distance <= 770);
    distances.push(distance);
  }
  assert.ok(Math.min(...distances) < 380 && Math.max(...distances) > 700);
});

test('three held jumps reach comparable heights on slow and fast displays',()=>{
  const peaks=[20,30,60,90,144].map(fps=>{
    const world=createInitialWorld(1280,800,0,()=>.5);
    const p=world.player;
    let peak=0;
    for(let frame=0;frame<fps*3;frame++) {
      const jumpJustPressed=frame===0 || (p.vy>=0 && p.jumpsRemaining>0);
      stepWorld(world,{...idleInput,jumpHeld:true,jumpJustPressed},1/fps);
      peak=Math.max(peak,world.startY-p.y);
      if(p.grounded) break;
    }
    return peak;
  });
  assert.ok(Math.min(...peaks)>550);
  assert.ok(Math.max(...peaks)-Math.min(...peaks)<3);
});

test('a midair jump cancels the old fall speed for the next landing',()=>{
  const world=createInitialWorld(960,540,0,()=>.5);
  Object.assign(world.player,{grounded:false,vy:1500,peakFallSpeed:1500,jumpsRemaining:1});
  const events=stepWorld(world,{...idleInput,jumpHeld:true,jumpJustPressed:true},1/60);
  assert.ok(events.jumped);
  assert.equal(world.player.peakFallSpeed,0);
});

for (const mode of ['calm', 'headwind', 'Rapier headwind']) {
test(mode + ' allows three held jumps across the widest horizontal and diagonal gaps', async t => {
  const physics = mode==='Rapier headwind' ? await (await import('./landingPhysics')).createLandingPhysics() : undefined;
  t.after(() => physics?.dispose());
  for (const [distance, rise] of [[770, 24], [500, 444]]) {
    const world = createInitialWorld(2400, 1800, 0, () => 0.5);
    if (mode !== 'calm') {
      world.weather = createWeather(1);
      stepWeather(world.weather, -world.weather.age / 2 - .5);
      assert.ok(world.weather.wind < 0);
    }
    const target = createRock(999, distance, -rise, 48, 48, false, () => .5);
    const endpoints = [world.rocks[0], target];
    // Isolate the endpoints from terrain streamed during the jump.
    Object.defineProperty(world, 'rocks', { get: () => endpoints, set: () => {} });
    const p = world.player;
    for (let frame = 0; frame < 160; frame++) {
      const press = frame === 0 || (p.vy >= 0 && p.jumpsRemaining > 0);
      stepWorld(world, {
        left: false, right: distance - p.x > p.vx ** 2 / (2 * CONFIG.airAccel),
        jumpHeld: press || p.vy < -50, jumpJustPressed: press,
      }, 1 / 60, () => .5, physics);
      if (p.grounded) break;
    }
    assert.equal(p.landedRockId, target.id);
  }
});
}

for (const mode of ['built-in', 'Rapier']) {
test(mode + ' opening climb takes one, two and three jumps on consecutive ledges', async t => {
  const physics = mode==='Rapier' ? await (await import('./landingPhysics')).createLandingPhysics() : undefined;
  t.after(() => physics?.dispose());
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  const p = world.player;
  for (const count of [1, 2, 3]) {
    const target = world.cells.get((count % 2 ? -1 : 0) + ',' + -count)!;
    const rise = p.y + p.h / 2 - target.y;
    assert.ok(rise > (count - 1) * CONFIG.jumpForce ** 2 / (2 * CONFIG.gravityUp));
    let jumps = 0;
    for (let frame = 0; frame < 150; frame++) {
      const dx = target.x - p.x - p.vx * Math.abs(p.vx) / (2 * CONFIG.airAccel);
      const press = jumps < count && (frame === 0 || p.vy >= 0);
      const events = stepWorld(world, {
        left: dx < -4, right: dx > 4, jumpHeld: press || p.vy < -50, jumpJustPressed: press,
      }, 1 / 60, Math.random, physics);
      if (events.jumped) jumps++;
      if (p.grounded) break;
    }
    assert.equal(jumps, count);
    assert.equal(p.landedRockId, target.id);
  }
});
}

test('terrain mixes footholds and broad ledges while preserving the starter', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  const rocks = [...world.cells.values()];
  const nests = rocks.filter(rock => rock.dragon);
  assert.ok(nests.length > 0 && nests.every(rock => rock.w >= 380));
  const widths = rocks.filter(rock => !rock.dragon).map(rock => rock.w);
  assert.ok(widths.every(w => w >= 48 && w <= 368));
  assert.ok(widths.some(w => w < 85));
  assert.ok(widths.some(w => w >= 100 && w <= 152));
  assert.ok(widths.some(w => w > 200));
  assert.equal(world.rocks[0].w, 240);
});

test('generated ledges apply normal ground braking and refill jumps', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  const ledge = world.cells.get('0,-1')!;
  const p = world.player;
  p.x = ledge.x;
  p.y = ledge.y - p.h / 2 - 1;
  p.grounded = false;
  p.vy = 120;
  p.vx = 210;
  p.jumpsRemaining = 0;
  stepWorld(world, idleInput, 1 / 60);
  assert.equal(p.landedRockId, ledge.id);
  assert.equal(p.jumpsRemaining, 3);
  const landed = p.vx;
  stepWorld(world, idleInput, 1 / 60);
  assert.equal(p.vx, landed - CONFIG.groundAccel / 60);
  assert.ok(stepWorld(world, { ...idleInput, jumpJustPressed: true }, 1 / 60).jumped);
});

test('nearby ledges use all 16 designs and keep the waterfall starter', () => {
  const world = createInitialWorld(2400, 1200);
  const starter = world.rocks[0];
  assert.equal(starter.appearance, 5);
  const designs = new Set<number>();
  for (let col = -2; col <= 1; col++) {
    for (let row = -3; row <= 0; row++) {
      const rock = world.cells.get(col + ',' + row) ?? starter;
      designs.add(rock.appearance);
    }
  }
  assert.equal(designs.size, 16);
});

function landAtNest() {
  const world = createInitialWorld(1280, 800, 55, () => 0.5);
  const nest = world.cells.get('0,-1')!;
  assert.equal(nest.dragon?.age, -1);
  assert.equal(world.rocks[0].dragon, undefined);
  Object.assign(world.player, { x: nest.x, y: nest.y - 23, grounded: false, vy: 120 });
  stepWorld(world, idleInput, 1 / 60);
  assert.equal(nest.dragon?.age, 0);
  return world;
}

test('dragon gives warning, kills in front and freezes the run until restart', () => {
  const world = landAtNest();
  for (let i = 0; i < 45; i++) stepWorld(world, idleInput, 1 / 60);
  assert.equal(world.dead, false);
  for (let i = 0; i < 125; i++) stepWorld(world, idleInput, 1 / 60);
  assert.equal(world.dead, true);
  const time = world.elapsed;
  stepWorld(world, { ...idleInput, jumpJustPressed: true }, 1 / 60);
  assert.equal(world.elapsed, time);
  const peak = world.peakMeters;
  for (let i = 0; i < 120; i++) assert.equal(advanceDeath(world, 1 / 60), false);
  for (let i = 0; i < 50; i++) advanceDeath(world, 1 / 60);
  assert.equal(world.deathTime, deathDuration);
  assert.equal(world.peakMeters, peak);
  assert.equal(world.elapsed, time);
  const next = createInitialWorld(1280, 800, world.bestMeters);
  assert.equal(advanceDeath(next, 1 / 60), false);
  assert.equal(next.deathTime, 0);
  assert.equal(next.dead, false);
  assert.equal(next.peakMeters, 0);
  assert.equal(next.bestMeters, 55);
});

test('a well timed jump can dodge the tracking flame', () => {
  const world = landAtNest();
  for (let i = 0; i < 70; i++) {
    stepWorld(world, { ...idleInput, jumpHeld: true, jumpJustPressed: i === 39 }, 1 / 60);
  }
  assert.equal(world.dead, false);
});

test('all 32 shape bits contribute independent width, height and cliff choices', () => {
  const widths = new Set<number>();
  for (let w = 0; w < 256; w++) {
    const heights = new Set<number>();
    for (let h = 0; h < 64; h++) {
      const shape = mountainShape(w | (h << 8), false, false);
      widths.add(shape.width);
      heights.add(shape.height);
      assert.ok(shape.height >= 24 && shape.height <= 260);
    }
    assert.equal(heights.size, 64);
  }
  assert.equal(widths.size, 256);
  for (let i = 0; i < 6; i++) {
    for (let level = 0; level < 8; level++) {
      const shape = mountainShape(level << (14 + i * 3), false, false);
      assert.deepEqual(shape.spurs, Array.from({ length: 6 }, (_, j) => j === i ? level : 0));
    }
  }
  assert.equal(widths.size * 64 * 8 ** 6, 2 ** 32);
});

test('mountains stay distinct across a long row and nests fit the closest spacing', () => {
  const codes = new Set<number>();
  for (let col = -5000; col < 5000; col++) {
    const code = mountainCode(42, col, -6);
    codes.add(code);
    const nest = mountainShape(code, true, false);
    assert.ok(nest.width >= 398 && nest.width < 540 - 86);
  }
  assert.equal(codes.size, 10000);
});

test('dragons grow once per completed milestone and reset on a new run',()=>{
  const world=createInitialWorld(1280,800,900,()=>.5);
  const dragon=world.cells.get('0,-1')!.dragon!;
  function holdAt(meters:number) {
    world.startY=world.player.y+meters*CONFIG.pixelsPerMeter;
    for(let i=0;i<35;i++) stepWorld(world,idleInput,1/60);
  }
  holdAt(99);
  assert.equal(dragon.scale,1);
  holdAt(100);
  assert.equal(dragon.scale,1.15);
  holdAt(50);
  holdAt(100);
  assert.equal(dragon.scale,1.15);
  holdAt(200);
  assert.equal(dragon.scale,1.25);
  assert.ok(dragonScale(100000)*nestFootprint+world.player.w*2<nestWidth);
});

test('fire grows with the dragon and hits only within reach on either side',async()=>{
  const {breath,updateDragons,fireRange}=await import('./dragons');
  for(const milestone of [0,100,200,500,900]) for(const facing of [-1,1] as const) {
    const world=landAtNest();
    const nest=world.cells.get('0,-1')!;
    world.highestMilestone=milestone;
    const scale=dragonScale(world.highestMilestone);
    Object.assign(nest.dragon!,{facing,scale,age:1.4});
    const fire=breath(nest);
    assert.equal(fire.length,fireRange*scale);
    assert.equal(fire.x,nest.x-facing*(nest.w/2-fire.jaw*scale));
    assert.equal(fire.y,nest.y+nest.dipOffset-fire.height*scale);
    world.player.x=fire.x+facing*(fire.length+world.player.w);
    world.player.y=fire.y;
    updateDragons(world,1/60);
    assert.equal(world.dead,false);
    world.player.x=fire.x+facing*(fire.length-10);
    updateDragons(world,1/60);
    assert.ok(world.dead);
  }
});

test('dragon fire animates within its reach and disappears at zero length', async () => {
  const { paintJet, jetWidth, jetHeight } = await import('./fireJet');
  const data = new Uint8ClampedArray(jetWidth * jetHeight * 4);
  paintJet(data, 1, 100);
  const first = data.slice();
  assert.ok(data.some(value => value > 0));
  for (let row = 0; row < jetHeight; row++) {
    assert.ok(!data.subarray((row * jetWidth + 150) * 4, (row + 1) * jetWidth * 4).some(Boolean));
  }
  paintJet(data, 1.1, 100);
  assert.ok(data.some((value, i) => value !== first[i]));
  const {maxFireRange}=await import('./dragons');
  paintJet(data,1,maxFireRange,maxFireRange);
  assert.ok(data.some((value,i)=>i%4===3 && (i>>2)%jetWidth>jetWidth-30 && value>0));
  paintJet(data, 2, 0);
  assert.ok(!data.some(Boolean));
});

test('jaw moves continuously through waking, three wingbeats and settling', async () => {
  const { breath } = await import('./dragons');
  const nest = landAtNest().cells.get('0,-1')!;
  const start = breath(nest);
  let previous = start;
  for (let frame=1; frame<=363; frame++) {
    nest.dragon!.age=frame/120;
    const current=breath(nest);
    assert.ok(Math.hypot(current.x-previous.x,current.y-previous.y)<3);
    previous=current;
  }
  assert.ok(Math.hypot(previous.x-start.x,previous.y-start.y)<.01);
});

test('dragon breath follows the moving jaw in both directions and stops during recovery', async () => {
  const { breath, wakeDelay } = await import('./dragons');
  const world = landAtNest();
  const nest = world.cells.get('0,-1')!;
  const dragon = nest.dragon!;
  const frames = new Set();
  for (let i = 0; i < 95; i++) {
    dragon.age = wakeDelay + (i + 1) / 60;
    dragon.facing = 1;
    const right = breath(nest);
    dragon.facing = -1;
    const left = breath(nest);
    frames.add(right.pose);
    assert.ok(right.length > 0 && right.length <= 370);
    assert.ok(Math.abs(left.x + right.x - 2 * nest.x) < 1e-6);
    assert.equal(left.y, right.y);
    assert.ok(right.height > 26 && right.height < 44);
  }
  assert.equal(frames.size, 4);
  dragon.age = 2.6;
  assert.equal(breath(nest).length, 0);
});

test('sleeping dragons inhale, hold, exhale and rest on a stable independent cycle', async () => {
  const { sleepBreath } = await import('./dragons');
  const cycle = 3.35;
  assert.equal(sleepBreath(0, 0).expansion, 0);
  assert.equal(sleepBreath(cycle * 0.39, 0).expansion, 1);
  assert.ok(sleepBreath(cycle * 0.39, 0).exhale < 0);
  const release = sleepBreath(cycle * 0.65, 0);
  assert.ok(release.exhale > 0 && release.expansion < 1 && release.expansion > 0);
  assert.equal(sleepBreath(cycle * 0.95, 0).expansion, 0);
  assert.deepEqual(sleepBreath(cycle, 0), sleepBreath(0, 0));
  assert.notDeepEqual(sleepBreath(1, 100), sleepBreath(1, 110));
});

test('extended flame tracks above and below the mouth for either facing', async () => {
  const { breath, updateDragons } = await import('./dragons');
  for (const facing of [-1, 1] as const) {
    for (const vertical of [-1, 1]) {
      const world = landAtNest();
      const rock = world.cells.get('0,-1')!;
      rock.dragon!.facing = facing;
      rock.dragon!.age = 1.4;
      const mouth = breath(rock);
      assert.equal(mouth.length, 370);
      world.player.x = mouth.x + facing * 325;
      world.player.y = mouth.y + vertical * 120;
      updateDragons(world, 1 / 60);
      assert.equal(world.dead, false);
      assert.ok(rock.dragon!.aim * vertical > 0);
      for (let i = 0; i < 18 && !world.dead; i++) updateDragons(world, 1 / 60);
      assert.ok(world.dead);
    }
  }
});

test('dragon turns its head and fires behind itself without moving the player', async () => {
  const { breath, updateDragons } = await import('./dragons');
  for (const facing of [-1, 1] as const) {
    const world = landAtNest();
    const nest = world.cells.get('0,-1')!;
    nest.dragon!.facing = facing;
    world.player.x = nest.x - facing * (nest.w / 2 - 15);
    const before = { ...world.player };
    for (let i = 0; i < 26; i++) updateDragons(world, 1 / 60);
    assert.ok(breath(nest).turn > 0 && breath(nest).turn < 1);
    assert.equal(breath(nest).length, 0);
    for (let i = 0; i < 70 && !world.dead; i++) updateDragons(world, 1 / 60);
    assert.equal(breath(nest).facing, -facing);
    assert.equal(nest.dragon!.facing, facing);
    assert.deepEqual(world.player, before);
    assert.ok(world.dead);
  }
});

test('the player can jump at point blank range during the warning', () => {
  const world = landAtNest();
  for (let i = 0; i < 45; i++) stepWorld(world, idleInput, 1 / 60);
  const event = stepWorld(world, { ...idleInput, jumpJustPressed: true, jumpHeld: true }, 1 / 60);
  assert.ok(event.jumped);
  assert.ok(world.player.vy < 0);
});

test('most ordinary mountains are compact above and below the starter', () => {
  for (const below of [true,false]) {
    let compact=0;
    for(let code=0;code<16384;code++) {
      const {width,height}=mountainShape(code,false,below);
      if(width<200 && height<170) compact++;
    }
    assert.ok(compact/16384>.90 && compact/16384<.93);
  }
});

test('narrow and broad islands can each be shallow shelves or tall cliffs', () => {
  for (const below of [true, false]) {
    for (const nest of [true, false]) {
      for (const width of [0, 255]) {
        const shapes = Array.from({ length: 64 }, (_, i) => mountainShape(width | i << 8, nest, below));
        assert.equal(new Set(shapes.map(shape => shape.width)).size, 1);
        assert.equal(shapes.filter(shape => shape.height < 60).length, nest ? 16 : 26);
        assert.equal(shapes.filter(shape => shape.height >= 170).length, nest ? 16 : 3);
        assert.equal(shapes[0].height, 24);
        assert.equal(shapes[63].height, below ? 340 : 260);
      }
    }
  }
});
