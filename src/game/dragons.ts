import type { Rock, WorldState } from './types';

export const nestWidth = 398;
export const dragonWidth = 188;
export const maxDragonScale = 1.75;
export const nestFootprint = 196;

// Diminishing growth leaves landing room on even the narrowest nest.
export function dragonScale(milestone:number) {
  const tiers=Math.floor(milestone/100);
  return 1+(maxDragonScale-1)*tiers/(tiers+4);
}

export function dragonTraits(code: number) {
  return {
    palette: (code >>> 16) & 7,
    crown: (code >>> 19) & 3,
    crest: (code >>> 21) & 3,
    length: 0.82 + ((code >>> 23) & 15) * 0.026,
  };
}

export const fireRange = 370;
export const maxFireRange = fireRange * maxDragonScale;
export const fireHeight = 160;
export function smoothStep(value: number) {
  const t = Math.max(0, Math.min(value, 1));
  return t * t * (3 - 2 * t);
}
export const wakeDelay = 0.85;
const burstDuration = 1.65;

export const burstEnd = wakeDelay + burstDuration;
const recovery = 0.52;

// Atlas coordinates measured from each pose's planted feet and jaw hinge.
// Rendering and hit detection use the same anchors, including when mirrored.
export const poses = [
  { x: 0,   y: 54,  bottom: 263, foot: 241, jawX: 574, jawY: 222 },
  { x: 625, y: 54,  bottom: 263, foot: 241, jawX: 1206, jawY: 187 },
  { x: 0,   y: 274, bottom: 612, foot: 596, jawX: 581, jawY: 416 },
  { x: 625, y: 274, bottom: 612, foot: 596, jawX: 1191, jawY: 382 },
  { x: 0,   y: 616, bottom: 942, foot: 925, jawX: 561, jawY: 807 },
  { x: 625, y: 616, bottom: 942, foot: 925, jawX: 1199, jawY: 815 },
  { x: 0,   y: 944, bottom: 1244, foot: 1224, jawX: 565, jawY: 1123 },
  { x: 625, y: 944, bottom: 1244, foot: 1224, jawX: 1200, jawY: 1105 },
];
export const poseScale = dragonWidth / 590;

// A shorter inhale, a brief hold and a longer release. Each nest keeps
// its own rhythm without advancing timers while the game is paused.
export function sleepBreath(time: number, seed: number) {
  const cycle = 3.35 + 0.25 * Math.sin(seed);
  const phase = (time / cycle + Math.abs(seed * 0.073)) % 1;
  const ease = (n: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, n)));
  const expansion = ease(phase / 0.36) * (1 - ease((phase - 0.41) / 0.50));
  return { cycle, phase, expansion, exhale: (phase - 0.41) * cycle };
}

function poseIndex(age: number) {
  if (age < 0) return 0;
  if (age < 0.22) return 1;
  if (age < 0.49) return 2;
  if (age < wakeDelay - 0.07) return 3;
  if (age < wakeDelay) return 4;
  if (age >= burstEnd) return age < burstEnd + 0.24 ? 2 : 1;
  // Fast downstroke followed by a slower wing recovery.
  const phase = ((age - wakeDelay) / burstDuration * 3) % 1;
  if (phase < 0.14) return 4;
  if (phase < 0.33) return 5;
  if (phase < 0.59) return 6;
  if (phase < 0.77) return 5;
  return 7;
}

// Keep the mouth moving continuously between the atlas landmarks. The
// renderer and the collision ray both sample this same animation clock.
const waking = [[0,0],[.14,1],[.39,2],[.56,3],[wakeDelay,4]];
const beating = [[0,4],[.21,5],[.41,6],[.68,5],[.88,7],[1,4]];
const settling = [[0,4],[.13,2],[.38,1],[recovery,0]];

function mouthPosition(clock:number) {
  const cycle = Math.max(0,clock-wakeDelay)*3/burstDuration;
  const phase = cycle % 1;
  const keys = clock<wakeDelay ? waking : clock<burstEnd ? beating : settling;
  const time = clock<wakeDelay ? clock : clock<burstEnd ? phase : clock-burstEnd;
  let i=1;
  while (i<keys.length-1 && time>keys[i][0]) i++;
  const [start,a]=keys[i-1], [end,b]=keys[i];
  const blend=smoothStep((time-start)/(end-start));
  const from=poses[a], to=poses[b];
  const x=(from.jawX-from.x)*(1-blend)+(to.jawX-to.x)*blend;
  const y=(from.foot-from.jawY)*(1-blend)+(to.foot-to.jawY)*blend;
  // A quick downstroke followed by a longer recovery.
  const beat=clock<wakeDelay || clock>=burstEnd ? 1 :
    phase<.41 ? 1-2*smoothStep(phase/.41) : 2*smoothStep((phase-.41)/.59)-1;
  return {x:x*poseScale,y:y*poseScale,beat};
}

export function breath(rock: Rock, extraTime = 0) {
  const { facing, scale } = rock.dragon!;
  const age = rock.dragon!.age;
  const clock = age < 0 ? -1 : age + extraTime;
  const pose = poses[poseIndex(clock)];
  const pivot = 72;
  const mouth = mouthPosition(clock);
  const dx = mouth.x - pivot;
  const dy = mouth.y;
  // Rock back about the hind feet at ignition, then brace on each wingbeat.
  const t = Math.max(0, clock - wakeDelay);
  const recoil = 0.046 * Math.sin(t * 22) * Math.exp(-t * 7);
  const tilt = clock < 0 || clock >= burstEnd ? 0 :
    -recoil + 0.016 * Math.sin(t * 6 * Math.PI / burstDuration) * Math.min(1, t * 9);
  const baseJaw = pivot + dx * Math.cos(tilt) + dy * Math.sin(tilt);
  const baseHeight = dy * Math.cos(tilt) - dx * Math.sin(tilt);
  const relax = 1-smoothStep((clock-burstEnd)/recovery);
  const turn = smoothStep(rock.dragon!.turn ?? 0)*relax;
  const side = turn < 0.5 ? 1 : -1;
  const angle = rock.dragon!.aim*relax;
  // The neck lifts as the head swings over the shoulder. The flame and
  // collision ray originate at the same rotated mouth in either direction.
  const pitch = angle * 0.56;
  const yaw = Math.cos(Math.PI * turn);
  // Pull the muzzle back on steep shots so the ray reaches the ground
  // directly under the neck instead of starting beyond the explorer.
  const tuck = smoothStep((Math.abs(angle) - 0.68) / 0.59);
  const jaw = baseJaw - 22 + (22 - 19 * tuck) * yaw * Math.cos(pitch);
  const height = baseHeight + 21 * Math.sin(Math.PI * turn) + turn * 10 - 22 * Math.sin(pitch);
  const duration = clock - wakeDelay;
  // Scale the leading edge and retreat together, preserving the warning and burst timing.
  const range = fireRange * scale;
  const reach = scale * Math.max(0, Math.min(fireRange, duration * 740, (burstDuration - duration) * 900));
  const length = reach * smoothStep((Math.abs(yaw) - 0.72) / 0.28);
  return {
    clock, pose, jaw, height, tilt, angle, baseJaw, baseHeight, pitch, side, turn, beat:mouth.beat,
    // Pose landmarks stay in model units. Scale once about the nest edge
    // to place the muzzle, lighting and collision ray in world space.
    scale,
    x: rock.x - facing * (rock.w / 2 - jaw*scale),
    y: rock.y + rock.dipOffset - height*scale,
    length, range,
    facing: facing * side,
  };
}

export function updateDragons(world: WorldState, dt: number) {
  const p = world.player;
  const targetScale=dragonScale(world.highestMilestone);
  for (const rock of world.rocks) {
    const dragon = rock.dragon;
    if (!dragon) continue;
    dragon.scale=Math.min(targetScale,dragon.scale+dt*.3);
    const landed = p.grounded && p.landedRockId === rock.id;
    if (dragon.age < 0) {
      if (landed) dragon.age = 0;
      continue;
    }
    dragon.age += dt;
    if (dragon.age >= burstEnd + recovery) {
      dragon.age = landed ? 0 : -1;
      dragon.aim = 0;
      dragon.turn = 0;
      continue;
    }
    const previous = breath(rock);
    const localX = (p.x - rock.x) * dragon.facing + rock.w / 2;
    const offset = localX - (previous.baseJaw - 22)*dragon.scale;
    // A small dead zone prevents jitter as the player crosses the neck.
    const current = dragon.turn ?? 0;
    const reverse = dragon.age < burstEnd && (offset < -5 || (offset <= 5 && current >= 0.5));
    if (dragon.age > 0.24) {
      dragon.turn = Math.max(0, Math.min(1, current + (reverse ? 1 : -1) * dt / 0.34));
    }
    const direction = (dragon.turn ?? 0) < 0.5 ? 1 : -1;
    const target = Math.atan2(p.y - (rock.y + rock.dipOffset - previous.baseHeight*dragon.scale),
      Math.max(1, offset * direction));
    const desired = dragon.age < burstEnd ? Math.max(-1.32, Math.min(1.32, target)) : 0;
    const speed = dt * 2.15;
    if (dragon.age > 0.4) dragon.aim += Math.max(-speed, Math.min(speed, desired - dragon.aim));
    const fire = breath(rock);
    const ahead = (p.x - fire.x) * fire.facing;
    const dy = p.y - fire.y;
    const c = Math.cos(dragon.aim), s = Math.sin(dragon.aim);
    const along = ahead * c + dy * s;
    const across = dy * c - ahead * s;
    const radius = 6 + Math.max(0, along) * 0.055;
    const halfWidth = p.w * 0.35;
    if (fire.length > 0 && ahead >= -halfWidth && along >= -halfWidth &&
        along <= fire.length + halfWidth * c + p.h / 2 * Math.abs(s) &&
        Math.abs(across) < radius + p.h / 2 * c + halfWidth * Math.abs(s)) {
      world.dead = true;
      return;
    }
  }
}
