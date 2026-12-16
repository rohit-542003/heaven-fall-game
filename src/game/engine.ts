import { mountainCode, mountainShape } from './mountains';
import { dragonScale, updateDragons } from './dragons';
import { stepRoots } from './rootPhysics';
import { surfaceY } from './surface';
import type { LandingPhysics } from './landingPhysics';
import type {
  Cloud,
  ExplorerStatus,
  HudSnapshot,
  InputSnapshot,
  Particle,
  Rock,
  RockPoint,
  StepEvents,
  WorldState,
} from './types';

export const CONFIG = {
  gravityUp: 1460,
  gravityFall: 2380,
  maxFallSpeed: 1580,
  fallCloudDelay: 1.5,
  maxJumps: 3,
  jumpForce: 745,
  moveSpeed: 395,
  groundAccel: 3900,
  airAccel: 2650,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  pixelsPerMeter: 22,
  particlePoolSize: 240,
} as const;

export function createParticlePool(size = CONFIG.particlePoolSize): Particle[] {
  const pool: Particle[] = [];
  for (let i = 0; i < size; i++) {
    pool.push({
      active: false,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      life: 0,
      maxLife: 1,
      size: 2,
      r: 255,
      g: 255,
      b: 255,
      gravity: 0,
    });
  }
  return pool;
}

function spawnParticle(
  world: WorldState,
  x: number,
  y: number,
  vx: number,
  vy: number,
  life: number,
  size: number,
  r: number,
  g: number,
  b: number,
  gravity: number
): void {
  const pool = world.particles;
  const p = pool[world.particleCursor];
  world.particleCursor = (world.particleCursor + 1) % pool.length;
  p.active = true;
  p.x = x;
  p.y = y;
  p.vx = vx;
  p.vy = vy;
  p.life = life;
  p.maxLife = life;
  p.size = size;
  p.r = r;
  p.g = g;
  p.b = b;
  p.gravity = gravity;
}

export function spawnDustBurst(
  world: WorldState,
  x: number,
  y: number,
  count: number,
  speedScale: number,
  rng: () => number = Math.random
): void {
  for (let i = 0; i < count; i++) {
    const angle = -Math.PI + rng() * Math.PI;
    const speed = (45 + rng() * 155) * speedScale;
    spawnParticle(
      world,
      x + (rng() - 0.5) * 20,
      y,
      Math.cos(angle) * speed,
      Math.sin(angle) * speed * 0.55 - 24,
      0.34 + rng() * 0.34,
      2.5 + rng() * 4.2,
      244,
      247,
      250,
      280
    );
  }
}

export function spawnFallTrail(
  world: WorldState,
  x: number,
  y: number,
  fallSpeed: number,
  rng: () => number = Math.random
): void {
  const intensity = Math.min(1, Math.max(0, (fallSpeed - 420) / 920));
  if (rng() > 0.38 + intensity * 0.58) return;
  const isFast = intensity > 0.52;
  spawnParticle(
    world,
    x + (rng() - 0.5) * 22,
    y - 10,
    (rng() - 0.5) * 38,
    -130 - rng() * 170,
    0.24 + rng() * 0.2,
    1.6 + rng() * 2.5,
    isFast ? 253 : 230,
    isFast ? 224 : 238,
    isFast ? 71 : 248,
    -40
  );
}

export function createRock(
  id: number,
  x: number,
  y: number,
  w: number,
  h: number,
  isStarter = false,
  rng: () => number = Math.random
): Rock {
  const segments = 6;
  const bottomPoints: RockPoint[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const px = (t - 0.5) * w;
    const edgePinch = Math.sin(t * Math.PI);
    const py = h * (0.48 + 0.55 * edgePinch + (rng() - 0.5) * 0.22);
    bottomPoints.push({ x: px, y: py });
  }

  const pebbles: { x: number; y: number; r: number }[] = [];
  const pebbleCount = isStarter ? 5 : 2 + Math.floor(rng() * 3);
  for (let i = 0; i < pebbleCount; i++) {
    pebbles.push({
      x: (rng() - 0.5) * (w * 0.58),
      y: 12 + rng() * (h * 0.35),
      r: 2 + rng() * 3.5,
    });
  }

  const hueBase = 212 + rng() * 16;
  const lightBase = 29 + rng() * 10;

  return {
    id,
    x,
    y,
    w,
    h,
    isStarter,
    appearance: isStarter ? 5 : 0,
    dipOffset: 0,
    dipVel: 0,
    mossHue: 96 + rng() * 24,
    shadeColor: isStarter ? '#3b485b' : `hsl(${hueBase}, 20%, ${lightBase}%)`,
    midColor: isStarter ? '#4c5c73' : `hsl(${hueBase}, 18%, ${lightBase + 9}%)`,
    highlightColor: isStarter ? '#647690' : `hsl(${hueBase}, 18%, ${lightBase + 18}%)`,
    bottomPoints,
    pebbles,
  };
}

export function createCloud(
  y: number,
  rng: () => number = Math.random
): Cloud {
  return {
    x: (rng() - 0.5) * 1900,
    y,
    w: 120 + rng() * 190,
    h: 34 + rng() * 34,
    speed: (rng() > 0.5 ? 1 : -1) * (8 + rng() * 16),
    parallax: 0.22 + rng() * 0.38,
    alpha: 0.2 + rng() * 0.26,
  };
}

// Each cell has its own random sequence, so revisiting unloaded terrain
// restores the same ledges without storing the entire journey.
// Pick local minima so the same nests appear regardless of streaming order.
// A 5% candidate rate with eight neighbors leaves about 4.1% occupied.
function hasDragonNest(seed:number,col:number,row:number) {
  if(Math.abs(row)<2) return row===-1 && col===0;
  if(row===-2 && Math.abs(col)<=1) return false;
  const rank=mountainCode(seed^0x3f51,col,row);
  if(rank>=.05*4294967296) return false;
  for(let y=row-1;y<=row+1;y++) for(let x=col-1;x<=col+1;x++) {
    if(Math.abs(y)<2 || (x===col && y===row)) continue;
    if(mountainCode(seed^0x3f51,x,y)<=rank) return false;
  }
  return true;
}

function cellRandom(seed: number, col: number, row: number) {
  let state = seed ^ Math.imul(col, 0x9e3779b1) ^ Math.imul(row, 0x85ebca77);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const columnWidth = 540;
// A held jump gains at most 190px. Shuffle one of each difficulty
// per block so even distant rows can be located without walking the map.
const rises = [120, 270, 420];
const blockHeight = rises.reduce((sum, rise) => sum + rise);
function rowY(seed: number, row: number) {
  const block = Math.floor(row / 3);
  const index = row - block * 3;
  const base = block * blockHeight;
  if (index === 0) return base;
  // Introduce single, double, then triple jumps above the starter.
  const random = cellRandom(seed ^ 0x7132, 0, block);
  const first = block === -1 ? 2 : Math.floor(random() * 3);
  const last = block === -1 ? 0 : (first + 1 + Math.floor(random() * 2)) % 3;
  return base + (index === 1 ? rises[first] : blockHeight - rises[last]);
}
const rowAt = (y: number, seed: number) => {
  let row = Math.floor(y / blockHeight) * 3;
  while (rowY(seed, row + 1) <= y) row++;
  return row;
};

// Shuffle once per run, reserving the waterfall for the starting island.
function makeRockPalette(seed: number) {
  const random = cellRandom(seed, 0, 0);
  const palette = Array.from({ length: 16 }, (_, i) => i);
  [palette[0], palette[5]] = [palette[5], palette[0]];
  for (let i = palette.length - 1; i > 1; i--) {
    const j = 1 + Math.floor(random() * i);
    [palette[i], palette[j]] = [palette[j], palette[i]];
  }
  return palette;
}

function streamRocks(world: WorldState) {
  const {player, viewportWidth, viewportHeight} = world;
  const halfWidth = viewportWidth / 2 + 540;
  const halfHeight = Math.max(1500, viewportHeight / 2 + 650);
  const left = Math.floor((player.x - halfWidth) / columnWidth);
  const right = Math.ceil((player.x + halfWidth) / columnWidth);
  const top = rowAt(player.y - halfHeight, world.terrainSeed);
  const bottom = rowAt(player.y + halfHeight, world.terrainSeed) + 1;
  const bounds = [left, right, top, bottom].join(',');
  if (bounds === world.terrainBounds) return;
  world.terrainBounds = bounds;

  const cells = new Map<string, Rock>();
  const rocks: Rock[] = [];
  for (let row = top; row <= bottom; row++) {
    const centerY = rowY(world.terrainSeed, row);
    for (let col = left; col <= right; col++) {
      if (row === 0 && col === 0) continue;
      const key = col + ',' + row;
      let rock = world.cells.get(key);
      if (!rock) {
        const random = cellRandom(world.terrainSeed, col, row);
        const firstNest = row === -1 && col === 0;
        const hasNest = hasDragonNest(world.terrainSeed,col,row);
        const code = mountainCode(world.terrainSeed, col, row);
        const shape = mountainShape(code, hasNest, row > 0);
        // Leave 16px clear on each side of a cell, even for wide nests.
        // ±115 caps adjacent centers at 770px across and 500px diagonally.
        const drift = Math.min(115, (columnWidth - shape.width) / 2 - 16);
        const centerX = (col + (row & 1) / 2) * columnWidth;
        const roll = random();
        // Keep the first safe ledge within one held jump from spawn.
        const x = row === -1 && col === -1
          ? -230 + roll * 35
          : centerX + (2 * roll - 1) * drift;
        const y = centerY + (random() - 0.5) * 24;
        rock = createRock(world.nextRockId++, x, y, shape.width, shape.height, false, random);
        rock.spurs = shape.spurs;
        if (hasNest) {
          rock.dragon = { facing: firstNest || random() < 0.5 ? 1 : -1, age: -1, aim: 0,
            variant: code, scale: dragonScale(world.highestMilestone) };
        }
        // Each four-column by four-row neighborhood contains all 16 designs.
        rock.appearance = world.rockPalette[(col * 4 + row) & 15];
      }
      cells.set(key, rock);
      rocks.push(rock);
    }
  }
  // Preserve fixed platforms like the starter when streaming procedural ones.
  const previous = new Set(world.cells.values());
  const fixed = world.rocks.filter(rock => !previous.has(rock));
  world.cells = cells;
  world.rocks = [...fixed, ...rocks];
  world.highestRockY = Math.min(...rocks.map(r => r.y));
  world.lowestRockY = Math.max(...rocks.map(r => r.y));
}

export function createInitialWorld(
  viewportWidth = 1280,
  viewportHeight = 800,
  bestMeters = 0,
  rng: () => number = Math.random
): WorldState {
  const starter = createRock(1, 0, 0, 240, 48, true, rng);
  const playerH = 44;
  const startY = -playerH / 2;

  const terrainSeed = Math.floor(rng() * 4294967296);
  const world: WorldState = {
    chips: [],
    player: {
      x: 0,
      y: startY,
      vx: 0,
      vy: 0,
      w: 26,
      h: playerH,
      facing: 1,
      grounded: true,
      coyoteTimer: CONFIG.coyoteTime,
      jumpsRemaining: CONFIG.maxJumps,
      jumpBufferTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkPhase: 0,
      landingTime: 0,
      scarfWave: 0,
      peakFallSpeed: 0,
      landedRockId: starter.id,
    },
    camera: {
      x: 0,
      y: -110,
      trauma: 0,
    },
    rocks: [starter],
    clouds: [],
    descent: { elapsed:0, distance:0, cloudDistance:0, mist:0 },
    particles: createParticlePool(),
    particleCursor: 0,
    nextRockId: 2,
    terrainSeed,
    rockPalette: makeRockPalette(terrainSeed),
    terrainBounds: '',
    cells: new Map(),
    highestRockY: 0,
    lowestRockY: 0,
    startY,
    dead: false,
    deathTime: 0,
    peakMeters: 0,
    currentMeters: 0,
    bestMeters,
    highestMilestone: 0,
    viewportWidth,
    viewportHeight,
    elapsed: 0,
  };

  streamRocks(world);

  for (let i = 0; i < 28; i++) {
    world.clouds.push(createCloud(startY - 1900 + rng() * 3400, rng));
  }

  return world;
}

export function stepAmbientTitle(world: WorldState, dt: number): void {
  const clampedDt = Math.min(dt, 0.05);
  world.elapsed += clampedDt;
  world.player.scarfWave += clampedDt * 4.2;

  for (const c of world.clouds) {
    c.x += c.speed * clampedDt;

  }
}

export function stepWorld(
  world: WorldState,
  input: InputSnapshot,
  rawDt: number,
  rng: () => number = Math.random,
  physics?: LandingPhysics
): StepEvents {
  // The first animation timestamp can predate initialization. A negative
  // delta would fill the jump buffer and lift the climber off the starter.
  const dt = Math.max(0,Math.min(rawDt, 0.05));
  const events: StepEvents = {
    jumped: false,
    landedImpact: 0,
    newBestReached: false,
    milestoneMeters: null,
  };

  if (world.dead) return events;
  world.elapsed += dt;
  const p = world.player;

  p.landingTime = Math.max(0, p.landingTime - dt);

  // Horizontal movement
  let moveDir = 0;
  if (input.left) moveDir -= 1;
  if (input.right) moveDir += 1;
  if (moveDir !== 0 && !p.grip) p.facing = moveDir as 1 | -1;

  const held=stepRoots(world,input,dt,moveDir);
  let support:Rock | undefined;
  if(held) {
    streamRocks(world);
    physics?.sync(world);
  } else {
    support=movePlayer(world,input,dt,moveDir,events,rng,physics);
  }

  // Continue updating the world during a swing, including active dragons.
  return finishStep(world,dt,events,support,physics);
}

function movePlayer(world:WorldState,input:InputSnapshot,dt:number,moveDir:number,
  events:StepEvents,rng:()=>number,physics?:LandingPhysics) {
  const p=world.player;

  const targetVx = moveDir * CONFIG.moveSpeed;
  p.launchTime=Math.max(0,(p.launchTime ?? 0)-dt);
  const accel = p.grounded ? CONFIG.groundAccel : p.launchTime && !moveDir ? 280 : CONFIG.airAccel;
  if (p.vx < targetVx) {
    p.vx = Math.min(targetVx, p.vx + accel * dt);
  } else if (p.vx > targetVx) {
    p.vx = Math.max(targetVx, p.vx - accel * dt);
  }

  // Coyote & Jump Buffering
  if (p.grounded) {
    p.coyoteTimer = CONFIG.coyoteTime;
  } else {
    p.coyoteTimer = Math.max(0, p.coyoteTimer - dt);
  }

  if (input.jumpJustPressed) {
    p.jumpBufferTimer = CONFIG.jumpBuffer;
  } else {
    p.jumpBufferTimer = Math.max(0, p.jumpBufferTimer - dt);
  }

  // Walking off a ledge leaves both air jumps after the grace period.
  if (!p.grounded && p.coyoteTimer === 0 && p.jumpsRemaining === CONFIG.maxJumps) {
    p.jumpsRemaining--;
  }
  if (p.jumpBufferTimer > 0 && p.jumpsRemaining > 0) {
    p.jumpsRemaining--;
    p.vy = -CONFIG.jumpForce;
    p.peakFallSpeed = 0;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.landedRockId = null;
    p.scaleX = 0.8;
    p.scaleY = 1.24;
    p.landingTime = 0;
    events.jumped = true;
    spawnDustBurst(world, p.x, p.y + p.h / 2, 7, 0.72, rng);
  }

  const initialVy=p.vy;
  // Variable jump height cut when jump key released early while ascending
  if (!input.jumpHeld && p.vy < -220) {
    p.vy += CONFIG.gravityFall * 1.15 * dt;
  }

  // Gravity (heavier when falling so falling feels fast and weighty)
  const g = p.vy > 0 ? CONFIG.gravityFall : CONFIG.gravityUp;
  p.vy = Math.min(CONFIG.maxFallSpeed, p.vy + g * dt);

  if (!p.grounded && p.vy > p.peakFallSpeed) {
    p.peakFallSpeed = p.vy;
  }

  const prevBottom = p.y + p.h / 2;
  p.x += p.vx * dt;
  // Integrate the ascent using average velocity. Using only the final
  // velocity loses a full frame of lift on every low-frame-rate jump.
  p.y += (initialVy<0 ? (initialVy+p.vy)*.5 : p.vy)*dt;
  const newBottom = p.y + p.h / 2;

  streamRocks(world);

  // Walk cycle synced to distance traveled
  if (p.grounded && Math.abs(p.vx) > 20) {
    p.walkPhase += Math.abs(p.vx) * dt * 0.055;
  }

  // Use the same landing response before and after WebAssembly loads.
  physics?.sync(world);
  // Follow the current slope uphill and downhill without treating every
  // change of elevation as a new impact. Jumping clears grounded above.
  const over=(rock:Rock)=>Math.abs(p.x-rock.x)<=rock.w*.5+p.w*.38;
  let support=p.grounded ? world.rocks.find(r=>r.id===p.landedRockId && over(r)) : undefined;
  p.grounded = false;
  if (p.vy >= 0) {
    support ??= physics ? physics.landing(p,prevBottom,newBottom) : world.rocks.find(rock => {
      if(!over(rock)) return false;
      const rockTop=surfaceY(rock,p.x);
      return prevBottom<=rockTop+.5 && newBottom+.01>=rockTop;
    });
    if (support) {
        const rock = support;
        const rockTop = surfaceY(rock,p.x);
        const impactSpeed = Math.max(p.vy, p.peakFallSpeed);
        p.y = rockTop - p.h / 2;
        p.vy = 0;
        p.grounded = true;
        p.launchTime=0;
        p.jumpsRemaining = CONFIG.maxJumps;

        if (p.landedRockId !== rock.id || impactSpeed > 180) {
          const weight = Math.min(1, impactSpeed / CONFIG.maxFallSpeed);
          p.scaleX = 1.16 + weight * 0.28;
          p.scaleY = 0.84 - weight * 0.26;
          p.landingTime = 0.065 + weight * 0.095;
          if (physics) physics.impact(world,rock,weight,rng);
          else rock.dipVel = 95 + weight * 270;
          world.camera.trauma = Math.min(1, Math.max(world.camera.trauma, weight * 0.65));
          events.landedImpact = Math.max(0.15, weight);
          spawnDustBurst(
            world,
            p.x,
            rockTop,
            Math.round(6 + weight * 16),
            0.7 + weight * 0.9,
            rng
          );
        }

        p.landedRockId = rock.id;
        p.peakFallSpeed = 0;
    }
  }

  // Falling particle trail
  if (!p.grounded && p.vy > 420) {
    spawnFallTrail(world, p.x, p.y, p.vy, rng);
  }

  return support;
}

function finishStep(world:WorldState,dt:number,events:StepEvents,support?:Rock,physics?:LandingPhysics) {
  const p=world.player;
  const gripHeight=p.grip?.rock.dipOffset ?? 0;
  // Smooth squash-and-stretch recovery & scarf animation
  p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
  p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);
  p.scarfWave += dt * (4.2 + Math.abs(p.vy) * 0.015 + Math.abs(p.vx) * 0.02);

  // Keep the original spring as a fallback on browsers without WASM.
  if (physics) physics.advance(world, dt);
  else for (const rock of world.rocks) {
    if (rock.dipOffset !== 0 || rock.dipVel !== 0) {
      rock.dipVel += (-rock.dipOffset * 185 - rock.dipVel * 14) * dt;
      rock.dipOffset += rock.dipVel * dt;
      if (Math.abs(rock.dipOffset) < 0.05 && Math.abs(rock.dipVel) < 0.5) {
        rock.dipOffset = 0;
        rock.dipVel = 0;
      }
    }
  }

  if (support) p.y = surfaceY(support,p.x) - p.h / 2;
  p.slope=support ? (surfaceY(support,p.x+6)-surfaceY(support,p.x-6))/12 : 0;
  if (p.grip) p.y+=p.grip.rock.dipOffset-gripHeight;

  // Speed lines start immediately. Start the first cloud below the player
  // only after an uninterrupted fall, even if a frame straddles the delay.
  const descent=world.descent;
  if (!p.grounded && !p.grip && p.vy>0) {
    if (descent.elapsed===0) descent.cloudDistance=0;
    descent.elapsed+=dt;
    descent.distance+=p.vy*dt;
    const throughClouds=Math.max(0,descent.elapsed-CONFIG.fallCloudDelay);
    descent.cloudDistance+=p.vy*Math.min(dt,throughClouds);
    descent.mist=Math.min(1,throughClouds/.1);
  } else {
    descent.elapsed=0;
    descent.distance=0;
    descent.mist=Math.max(0,descent.mist-dt*6);
    if (!descent.mist) descent.cloudDistance=0;
  }

  // Smooth camera tracking both climbing and falling
  const leadY = p.vy > 520 ? 115 : -75;
  const targetCamX = p.x;
  const targetCamY = p.y + leadY;
  const followRateY = p.vy > 600 ? 10 : 6.5;
  world.camera.x += (targetCamX - world.camera.x) * Math.min(1, dt * 5);
  world.camera.y += (targetCamY - world.camera.y) * Math.min(1, dt * followRateY);
  world.camera.trauma = Math.max(0, world.camera.trauma - dt * 1.9);

  // Clouds drift and recycle
  for (const c of world.clouds) {
    c.x += c.speed * dt;

    const parallaxCamY = world.camera.y * c.parallax;
    if (c.y - parallaxCamY > world.viewportHeight * 0.9) {
      c.y -= world.viewportHeight * 1.7;
    } else if (c.y - parallaxCamY < -world.viewportHeight * 0.9) {
      c.y += world.viewportHeight * 1.7;
    }
  }

  // Update pooled particles in-place
  for (const pt of world.particles) {
    if (!pt.active) continue;
    pt.x += pt.vx * dt;
    pt.y += pt.vy * dt;
    pt.vy += pt.gravity * dt;
    pt.life -= dt;
    if (pt.life <= 0) pt.active = false;
  }

  // Height & Best Height tracking
  const meters = Math.max(0, Math.round((world.startY - p.y) / CONFIG.pixelsPerMeter));
  world.currentMeters = meters;
  world.peakMeters = Math.max(world.peakMeters, meters);

  if (meters > world.bestMeters) {
    world.bestMeters = meters;
    events.newBestReached = true;
  }

  const milestone = Math.floor(meters / 100) * 100;
  if (milestone >= 100 && milestone > world.highestMilestone) {
    world.highestMilestone = milestone;
    events.milestoneMeters = milestone;
  }
  updateDragons(world, dt);

  return events;
}

export function getExplorerStatus(world: WorldState): ExplorerStatus {
  const grip=world.player.grip;
  if(grip) {
    if(grip.pull || grip.climbing) return 'Scaling';
    return Math.abs(world.player.vx)>20 ? 'Swinging' : 'Hanging';
  }
  if (world.player.grounded) return 'Climbing';
  if (world.player.vy > 680) return 'Freefall';
  if (world.player.vy > 110) return 'Falling';
  return 'Ascending';
}

export function getHudSnapshot(world: WorldState): HudSnapshot {
  return {
    currentMeters: world.currentMeters,
    bestMeters: world.bestMeters,
    status: getExplorerStatus(world),
    fallSpeedRatio: Math.max(0, Math.min(1, world.player.vy / CONFIG.maxFallSpeed)),
  };
}
