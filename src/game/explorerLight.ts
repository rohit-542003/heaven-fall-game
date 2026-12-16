import { breath } from './dragons';
import type { WorldState } from './types';

// Keep the silhouette at close-up resolution and reuse both surfaces.
function surface() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 288;
  return canvas.getContext('2d')!;
}
const body = surface();
const rim = surface();

export function explorerLayer() {
  body.setTransform(4, 0, 0, 4, 144, 248);
  body.clearRect(-36, -62, 72, 72);
  body.imageSmoothingQuality = 'high';
  return body;
}

// Neck attachment in boot-relative coordinates for each atlas pose.
const collars = [[2,45], [2,42], [-3,35], [6,27], [3,41], [6,43], [3,40], [6,43]];
export function drawScarf(ctx: CanvasRenderingContext2D, index: number, t: number,
  vx: number, vy: number, lift: number, lean: number) {
  const [x, height] = collars[index];
  const speed = Math.min(1, Math.abs(vx) / 395);
  const fall = Math.max(-1, Math.min(1, vy / 680));
  ctx.save();
  ctx.translate(x + lean, -height - lift);
  const cloth = ctx.createLinearGradient(0, -2, -14, 4);
  cloth.addColorStop(0, '#501d12');
  cloth.addColorStop(0.44, '#b64320');
  cloth.addColorStop(0.72, '#752715');
  cloth.addColorStop(1, '#ce5832');
  ctx.beginPath();
  for (let i = 0; i <= 32; i++) {
    const u = i <= 16 ? i / 16 : (32 - i) / 16;
    const wave = Math.sin(t * 6 - u * 7) + (0.38 + speed * 0.6) * Math.sin(t * 13 - u * 11);
    const drop = (9 - speed * 9 - fall * 13) * u * u;
    ctx.lineTo(-(12 + speed * 9) * u + u * Math.sin(t * 4 - u * 3),
      drop + wave * u * 1.8 + (i <= 16 ? -1 : 1) * (1.65 - u * 1.4));
  }
  ctx.fillStyle = cloth;
  ctx.fill();
  ctx.restore();
}

export function lightExplorer(ctx: CanvasRenderingContext2D, world: WorldState, dusk: number) {
  const p = world.player;
  body.save();
  body.globalCompositeOperation = 'source-atop';
  const sky = body.createLinearGradient(-12, -54, 12, 0);
  sky.addColorStop(0, dusk > 0.7 ? 'rgba(158,204,255,.19)' : 'rgba(255,201,128,.2)');
  sky.addColorStop(0.5, 'rgba(78,129,174,.06)');
  sky.addColorStop(1, 'rgba(14,32,57,.38)');
  body.fillStyle = sky;
  body.fillRect(-36, -62, 72, 72);

  // Find the nearest point along each live flame, including turned shots.
  for (const rock of world.rocks) {
    if (!rock.dragon || rock.dragon.age < 0) continue;
    const jet = breath(rock, world.deathTime);
    if (!jet.length) continue;
    const dx = Math.cos(jet.angle) * jet.facing, dy = Math.sin(jet.angle);
    const along = Math.max(0, Math.min(jet.length, (p.x - jet.x) * dx + (p.y - jet.y) * dy));
    const x = jet.x + dx * along - p.x, y = jet.y + dy * along - p.y;
    const distance = Math.hypot(x, y);
    if (distance >= 145) continue;
    const k = 25 / Math.max(25, distance);
    const flame = body.createRadialGradient(x*k, y*k - 22, 0, x*k, y*k - 22, 55);
    flame.addColorStop(0, '#ffca62');
    flame.addColorStop(0.55, '#ff651a');
    flame.addColorStop(1, 'rgba(255,65,8,0)');
    body.globalAlpha = (1 - distance / 145) * (0.65 + 0.08 * Math.sin(world.elapsed * 39));
    body.fillStyle = flame;
    body.fillRect(-36, -62, 72, 72);
  }
  body.restore();

  rim.clearRect(0, 0, 288, 288);
  rim.drawImage(body.canvas, 0, 0);
  rim.globalCompositeOperation = 'destination-out';
  rim.drawImage(body.canvas, 2, 3);
  rim.globalCompositeOperation = 'source-in';
  rim.fillStyle = dusk > 0.7 ? '#badfff' : '#ffda94';
  rim.fillRect(0, 0, 288, 288);
  rim.globalCompositeOperation = 'source-over';
  ctx.drawImage(body.canvas, -36, -62, 72, 72);
  ctx.globalAlpha *= 0.58;
  ctx.drawImage(rim.canvas, -36, -62, 72, 72);
}
