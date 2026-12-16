import { textureUrl } from './assets';
import { smoothStep } from './dragons';
import { lightExplorer, explorerLayer, drawScarf } from './explorerLight';
import type { Actors } from './threeActors';
import type { WorldState } from './types';

const explorer = new Image();
explorer.src = textureUrl('explorer');

// Each pose uses a hip center and boot baseline in atlas coordinates.
// Keep one scale across poses so the crouch and stride retain their proportions.
const poses = [
  { x: 100, y: 0, w: 190, h: 500, hip: 176, foot: 481 },
  { x: 390, y: 0, w: 360, h: 490, hip: 551, foot: 473 },
  { x: 790, y: 0, w: 330, h: 490, hip: 937, foot: 466 },
  { x: 1165, y: 170, w: 335, h: 325, hip: 1278, foot: 476 },
  { x: 0, y: 526, w: 425, h: 480, hip: 198, foot: 979 },
  { x: 464, y: 526, w: 245, h: 490, hip: 554, foot: 995 },
  { x: 759, y: 526, w: 418, h: 480, hip: 964, foot: 978 },
  { x: 1238, y: 526, w: 224, h: 490, hip: 1320, foot: 1000 },
];

// Collar height within each pose, including the raised arms in freefall.
const collarY = [77, 100, 143, 86, 91, 85, 94, 84];
const builds: HTMLCanvasElement[] = [];
function broadExplorer(index: number) {
  if (builds[index]) return builds[index];
  const pose = poses[index];
  const canvas = document.createElement('canvas');
  canvas.width = pose.w + 200;
  canvas.height = pose.h;
  const layer = canvas.getContext('2d')!;
  const hip = pose.hip - pose.x;
  // Bake the taper once. Keep the face close to its original proportions
  // and put most of the extra mass across the shoulders and upper chest.
  for (let y = 0; y < pose.h; y++) {
    const belowNeck = y - collarY[index];
    const shoulders = smoothStep((belowNeck + 12) / 48);
    const waist = smoothStep((belowNeck - 65) / 105);
    const width = 1.06 + shoulders * (0.39 - 0.18 * waist);
    layer.drawImage(explorer, pose.x, pose.y + y, pose.w, 1,
      100 + hip * (1 - width), y, pose.w * width, 1);
  }
  builds[index] = canvas;
  return canvas;
}

export function drawExplorer(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camX: number,
  camY: number,
  w: number,
  h: number,
  dusk: number,
  actors?: Actors
): void {
  const p = world.player;
  const sx = w / 2 + (p.x - camX);
  const sy = h / 2 + (p.y - camY);

  if (p.grounded) {
    ctx.save();
    ctx.translate(sx + 2, sy + p.h / 2 + 0.6);
    ctx.rotate(Math.atan(p.slope ?? 0));
    ctx.scale(19, 3);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, 'rgba(10,12,21,.8)');
    shadow.addColorStop(1, 'rgba(10,12,21,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sx,sy);
  if(p.grip) ctx.rotate(-p.grip.lean);
  ctx.translate(0,p.h/2);
  if (explorer.complete && explorer.naturalWidth) {
    if (actors?.climber(ctx,world,explorer,dusk)) {
      ctx.restore();
      return;
    }
    let index = 0;
    if (!p.grounded) index = p.vy < 0 ? 1 : 2;
    else if (p.landingTime > 0) index = 3;
    else if (Math.abs(p.vx) > 20) index = 4 + Math.floor(p.walkPhase * 2 / Math.PI) % 4;

    const pose = poses[index];
    const scale = 52 / 466;
    const frame = broadExplorer(index);
    const left = (pose.x - pose.hip - 100) * scale;
    const body = explorerLayer();
    body.save();
    body.scale(p.facing, 1);
    const time = world.elapsed + world.deathTime;
    const inhale = Math.sin(time * 2.35) + 0.18 * Math.sin(time * 4.7);
    const lift = index === 0 ? inhale * 0.86 :
      index >= 4 ? -0.9 * Math.cos(4 * p.walkPhase) : 0;
    const lean = index === 0 ? 0.55 * Math.sin(time * 2.35 - 0.8) :
      index >= 4 ? Math.sin(p.walkPhase * 2) : Math.min(2, Math.max(-2, p.vy / 500));
    drawScarf(body, index, time, p.vx, p.vy, lift, lean);
    // Rotate around the belt while the boots stay planted.
    if (index === 0) {
      const belt = 252;
      body.drawImage(frame, 0, belt, frame.width, pose.h - belt,
        left, (belt - pose.foot) * scale, frame.width * scale, (pose.h - belt) * scale);
      body.translate(0, (belt - pose.foot) * scale);
      body.rotate(lean / 26);
      body.scale(1, 1 + lift / 26);
      body.drawImage(frame, 0, 0, frame.width, belt + 1,
        left, -belt * scale, frame.width * scale, (belt + 1) * scale);
    } else {
      body.translate(0, -lift);
      body.rotate(lean * 0.021);
      body.drawImage(frame, left, (pose.y - pose.foot) * scale,
        frame.width * scale, pose.h * scale);
    }
    body.restore();
    lightExplorer(ctx, world, dusk);
    ctx.restore();
    return;
  }

  // Keep the player visible while the atlas loads.
  ctx.scale(p.scaleX, p.scaleY);
  ctx.translate(0, -p.h / 2);

  // Flowing adventurer scarf reacting dynamically to velocity & wind
  const windLift = Math.max(-20, Math.min(24, -p.vy * 0.025));
  const trailPull = -p.facing * (14 + Math.min(14, Math.abs(p.vx) * 0.025));
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-p.facing * 3, -5);
  ctx.quadraticCurveTo(
    trailPull * 0.65,
    -7 + windLift * 0.55 + Math.sin(p.scarfWave) * 4,
    trailPull * 1.15,
    -2 + windLift + Math.cos(p.scarfWave * 1.3) * 5
  );
  ctx.stroke();

  ctx.scale(p.facing, 1);

  // Explorer leather backpack
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-14, -7, 9, 18, 3);
  ctx.fill();
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(-13, -6, 6, 8, 2);
  ctx.fill();

  // Legs (animated walk cycle synced to movement, spread when freefalling)
  const stride = p.grounded ? Math.sin(p.walkPhase) * 5 : 0;
  const airSpread = !p.grounded && p.vy > 280 ? 4.5 : 0;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 9);
  ctx.lineTo(-4 - stride - airSpread, 20);
  ctx.moveTo(4, 9);
  ctx.lineTo(5 + stride + airSpread, 20);
  ctx.stroke();

  // Boots
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(-4 - stride - airSpread, 20, 2.8, 0, Math.PI * 2);
  ctx.arc(5 + stride + airSpread, 20, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Expedition jacket
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.roundRect(-8, -8, 17, 20, 4);
  ctx.fill();

  // Jacket highlight
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(-5, -7, 11, 16, 3);
  ctx.fill();

  // Head
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(1, -14, 7.2, 0, Math.PI * 2);
  ctx.fill();

  // Eye dot for directional clarity
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(4.5, -14.2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Wide-brim explorer hat
  ctx.fillStyle = '#5c2d0c';
  ctx.beginPath();
  ctx.ellipse(1, -18.5, 13, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-5.5, -25.5, 13, 8, 3);
  ctx.fill();

  // Hat band
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-5.5, -20.5, 13, 2);

  ctx.restore();
}
