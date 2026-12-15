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
  jumpForce: 745,
  moveSpeed: 395,
  groundAccel: 3900,
  airAccel: 2650,
  coyoteTime: 0.1,
  jumpBuffer: 0.12,
  pixelsPerMeter: 22,
  upGenGapMin: 82,
  upGenGapMax: 152,
  downGenGapMin: 175,
  downGenGapMax: 295,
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

export function generateUpwardRocks(
  world: WorldState,
  targetY: number,
  rng: () => number = Math.random
): void {
  let prevRock = world.rocks[0];
  for (const r of world.rocks) {
    if (r.y < prevRock.y) prevRock = r;
  }

  const halfSpan = Math.min(Math.max(world.viewportWidth * 0.42, 300), 500);

  while (world.highestRockY > targetY) {
    const gapY =
      CONFIG.upGenGapMin + rng() * (CONFIG.upGenGapMax - CONFIG.upGenGapMin);
    const nextY = world.highestRockY - gapY;
    const altitudeMeters = Math.max(
      0,
      (world.startY - nextY) / CONFIG.pixelsPerMeter
    );
    const sizeScale = Math.max(0.66, 1 - altitudeMeters * 0.0011);
    const w = (76 + rng() * 76) * sizeScale;
    const h = 26 + rng() * 18;

    const maxReachX = 225;
    let nextX = prevRock.x + (rng() * 2 - 1) * maxReachX;
    // Keep the immediate title-overlay corridor (-420..-150) framed to the left/right flanks
    if (nextY < -150 && nextY > -420 && Math.abs(nextX) < 150) {
      nextX = nextX >= 0 ? 155 + rng() * 65 : -155 - rng() * 65;
    }
    if (nextX < -halfSpan) nextX = -halfSpan + rng() * 130;
    if (nextX > halfSpan) nextX = halfSpan - rng() * 130;

    const rock = createRock(world.nextRockId++, nextX, nextY, w, h, false, rng);
    world.rocks.push(rock);
    prevRock = rock;
    world.highestRockY = nextY;

    // Occasional alternate route rock
    if (rng() < 0.34) {
      const sideDir = nextX > 0 ? -1 : 1;
      const branchX = Math.max(
        -halfSpan,
        Math.min(halfSpan, nextX + sideDir * (155 + rng() * 145))
      );
      const branchY = nextY + (rng() - 0.5) * 38;
      world.rocks.push(
        createRock(
          world.nextRockId++,
          branchX,
          branchY,
          68 + rng() * 54,
          24 + rng() * 12,
          false,
          rng
        )
      );
    }
  }
}

export function generateDownwardRocks(
  world: WorldState,
  targetY: number,
  rng: () => number = Math.random
): void {
  const halfSpan = Math.min(Math.max(world.viewportWidth * 0.45, 320), 520);

  while (world.lowestRockY < targetY) {
    const gapY =
      CONFIG.downGenGapMin + rng() * (CONFIG.downGenGapMax - CONFIG.downGenGapMin);
    const nextY = world.lowestRockY + gapY;
    const nextX = (rng() * 2 - 1) * halfSpan;
    const w = 90 + rng() * 90;
    const h = 28 + rng() * 16;

    world.rocks.push(
      createRock(world.nextRockId++, nextX, nextY, w, h, false, rng)
    );
    world.lowestRockY = nextY;
  }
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

  const world: WorldState = {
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
      jumpBufferTimer: 0,
      scaleX: 1,
      scaleY: 1,
      walkPhase: 0,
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
    particles: createParticlePool(),
    particleCursor: 0,
    nextRockId: 2,
    highestRockY: 0,
    lowestRockY: 0,
    startY,
    currentMeters: 0,
    bestMeters,
    highestMilestone: 0,
    viewportWidth,
    viewportHeight,
    elapsed: 0,
  };

  generateUpwardRocks(world, -2400, rng);
  generateDownwardRocks(world, 1200, rng);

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
    if (c.x > 1150) c.x = -1150;
    if (c.x < -1150) c.x = 1150;
  }
}

export function stepWorld(
  world: WorldState,
  input: InputSnapshot,
  rawDt: number,
  rng: () => number = Math.random
): StepEvents {
  const dt = Math.min(rawDt, 0.05);
  world.elapsed += dt;

  const events: StepEvents = {
    jumped: false,
    landedImpact: 0,
    newBestReached: false,
    milestoneMeters: null,
  };

  const p = world.player;

  // Horizontal movement
  let moveDir = 0;
  if (input.left) moveDir -= 1;
  if (input.right) moveDir += 1;
  if (moveDir !== 0) p.facing = moveDir as 1 | -1;

  const targetVx = moveDir * CONFIG.moveSpeed;
  const accel = p.grounded ? CONFIG.groundAccel : CONFIG.airAccel;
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

  if (p.jumpBufferTimer > 0 && p.coyoteTimer > 0) {
    p.vy = -CONFIG.jumpForce;
    p.grounded = false;
    p.coyoteTimer = 0;
    p.jumpBufferTimer = 0;
    p.landedRockId = null;
    p.scaleX = 0.8;
    p.scaleY = 1.24;
    events.jumped = true;
    spawnDustBurst(world, p.x, p.y + p.h / 2, 7, 0.72, rng);
  }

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
  p.y += p.vy * dt;
  const newBottom = p.y + p.h / 2;

  // Generous horizontal sky corridor wrap
  const corridorHalf = Math.min(Math.max(world.viewportWidth * 0.52, 420), 640);
  if (p.x < -corridorHalf) p.x = corridorHalf;
  if (p.x > corridorHalf) p.x = -corridorHalf;

  // Walk cycle synced to distance traveled
  if (p.grounded && Math.abs(p.vx) > 20) {
    p.walkPhase += Math.abs(p.vx) * dt * 0.055;
  }

  // One-way top collision against floating rocks
  p.grounded = false;
  if (p.vy >= 0) {
    for (const rock of world.rocks) {
      const rockTop = rock.y + rock.dipOffset;
      const withinX =
        p.x + p.w * 0.38 >= rock.x - rock.w / 2 &&
        p.x - p.w * 0.38 <= rock.x + rock.w / 2;

      if (withinX && prevBottom <= rockTop + 12 && newBottom >= rockTop) {
        const impactSpeed = Math.max(p.vy, p.peakFallSpeed);
        p.y = rockTop - p.h / 2;
        p.vy = 0;
        p.grounded = true;

        if (p.landedRockId !== rock.id || impactSpeed > 180) {
          const weight = Math.min(1, impactSpeed / CONFIG.maxFallSpeed);
          p.scaleX = 1.16 + weight * 0.28;
          p.scaleY = 0.84 - weight * 0.26;
          rock.dipVel = 95 + weight * 270;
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
        break;
      }
    }
  }

  // Falling particle trail
  if (!p.grounded && p.vy > 420) {
    spawnFallTrail(world, p.x, p.y, p.vy, rng);
  }

  // Smooth squash-and-stretch recovery & scarf animation
  p.scaleX += (1 - p.scaleX) * Math.min(1, dt * 14);
  p.scaleY += (1 - p.scaleY) * Math.min(1, dt * 14);
  p.scarfWave += dt * (4.2 + Math.abs(p.vy) * 0.015 + Math.abs(p.vx) * 0.02);

  // Rock landing spring physics
  for (const rock of world.rocks) {
    if (rock.dipOffset !== 0 || rock.dipVel !== 0) {
      rock.dipVel += (-rock.dipOffset * 185 - rock.dipVel * 14) * dt;
      rock.dipOffset += rock.dipVel * dt;
      if (Math.abs(rock.dipOffset) < 0.05 && Math.abs(rock.dipVel) < 0.5) {
        rock.dipOffset = 0;
        rock.dipVel = 0;
      }
    }
  }

  // Bidirectional procedural generation (upward for climbing, downward for endless falls)
  if (p.y - 1800 < world.highestRockY) {
    generateUpwardRocks(world, p.y - 2400, rng);
  }
  if (p.y + 1400 > world.lowestRockY) {
    generateDownwardRocks(world, p.y + 1800, rng);
  }

  // Prune rocks far from player while keeping starter rock intact
  if (world.rocks.length > 260) {
    world.rocks = world.rocks.filter(
      (r) => Math.abs(r.y - p.y) < 3400 || r.isStarter
    );
  }

  // Smooth camera tracking both climbing and falling
  const leadY = p.vy > 520 ? 115 : -75;
  const targetCamX = p.x * 0.32;
  const targetCamY = p.y + leadY;
  const followRateY = p.vy > 600 ? 10 : 6.5;
  world.camera.x += (targetCamX - world.camera.x) * Math.min(1, dt * 5);
  world.camera.y += (targetCamY - world.camera.y) * Math.min(1, dt * followRateY);
  world.camera.trauma = Math.max(0, world.camera.trauma - dt * 1.9);

  // Clouds drift and recycle
  for (const c of world.clouds) {
    c.x += c.speed * dt;
    if (c.x > 1150) c.x = -1150;
    if (c.x < -1150) c.x = 1150;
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

  if (meters > world.bestMeters) {
    world.bestMeters = meters;
    events.newBestReached = true;
  }

  const milestone = Math.floor(meters / 100) * 100;
  if (milestone >= 100 && milestone > world.highestMilestone) {
    world.highestMilestone = milestone;
    events.milestoneMeters = milestone;
  }

  return events;
}

export function getExplorerStatus(world: WorldState): ExplorerStatus {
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
