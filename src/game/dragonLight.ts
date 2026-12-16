import type { Rock } from './types';

// Work in local coordinates measured from the outside edge of the nest.
// Reuse the same buffers for every visible dragon.
const scale = 2;
const left = -18, top = -140, width = 282, height = 154;
function layer() {
  const canvas = document.createElement('canvas');
  canvas.width = width * scale;
  canvas.height = height * scale;
  return canvas.getContext('2d')!;
}
const body = layer();
const rim = layer();

export function beginDragon(jaw: number, mouthHeight: number) {
  body.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
  body.clearRect(left, top, width, height);
  body.save();
  body.translate(jaw, -mouthHeight + 1.6);
  return body;
}

function contact(ctx: CanvasRenderingContext2D, x: number, radius: number, depth: number, opacity: number) {
  ctx.save();
  ctx.translate(x, 0.8);
  ctx.scale(radius, depth);
  const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  shadow.addColorStop(0, 'rgba(11,10,18,' + opacity + ')');
  shadow.addColorStop(1, 'rgba(11,10,18,0)');
  ctx.fillStyle = shadow;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const minerals = ['#87904c', '#869267', '#718478', '#858976',
  '#758745', '#5f9980', '#99a965', '#858d4b',
  '#da743c', '#ff5a19', '#b783dd', '#d3c795',
  '#b57770', '#8895a8', '#4dc9b6', '#ab885e'];

export function groundDragon(ctx: CanvasRenderingContext2D, rock: Rock, jaw: number,
  mouthHeight: number, dusk: number, heat: number) {
  body.restore();
  const facing = rock.dragon!.facing;
  const asleep = rock.dragon!.age < 0;
  ctx.save();
  ctx.translate(-jaw, mouthHeight);

  // Broad penumbra away from the sun, tight shadows at the actual load points.
  contact(ctx, 98 + facing * 12, 103, 8, 0.54);
  contact(ctx, 47, 42, 4, 0.87);
  contact(ctx, asleep ? 121 : 112, asleep ? 84 : 28, 4, 0.88);
  contact(ctx, 158, 25, 3.6, 0.8);

  // Use the moving silhouette for a narrow sun-facing edge. The light
  // stays at screen left even when the animal faces the other way.
  rim.clearRect(0, 0, rim.canvas.width, rim.canvas.height);
  rim.drawImage(body.canvas, 0, 0);
  rim.globalCompositeOperation = 'destination-out';
  rim.drawImage(body.canvas, 2 * facing, 2);
  rim.globalCompositeOperation = 'source-in';
  rim.fillStyle = dusk > 0.7 ? '#b7dcff' : '#ffcf87';
  rim.fillRect(0, 0, rim.canvas.width, rim.canvas.height);
  rim.globalCompositeOperation = 'source-over';

  body.save();
  body.globalCompositeOperation = 'source-atop';
  const sky = body.createLinearGradient(94 - 80 * facing, -85, 94 + 70 * facing, 0);
  sky.addColorStop(0, 'rgba(255,195,110,' + (0.22 * (1 - dusk)) + ')');
  sky.addColorStop(0.55, 'rgba(97,145,186,0.08)');
  sky.addColorStop(1, 'rgba(28,53,84,0.32)');
  body.fillStyle = sky;
  body.fillRect(left, top, width, height);
  body.fillStyle = 'rgba(13,35,84,' + dusk * 0.43 + ')';
  body.fillRect(left, top, width, height);
  const bounce = body.createLinearGradient(0, -28, 0, 2);
  bounce.addColorStop(0, 'rgba(0,0,0,0)');
  bounce.addColorStop(0.76, minerals[rock.appearance] + (rock.appearance === 9 ? '86' : '45'));
  bounce.addColorStop(1, '#140e13ac');
  body.fillStyle = bounce;
  body.fillRect(left, -28, width, 32);
  if (heat > 0) {
    const fire = body.createRadialGradient(jaw, -mouthHeight, 0, jaw, -mouthHeight, 92);
    fire.addColorStop(0, 'rgba(255,169,61,' + heat * 0.68 + ')');
    fire.addColorStop(1, 'rgba(255,71,8,0)');
    body.fillStyle = fire;
    body.fillRect(left, top, width, height);
  }
  body.restore();
  ctx.drawImage(body.canvas, left, top, width, height);
  ctx.globalAlpha = 0.44;
  ctx.drawImage(rim.canvas, left, top, width, height);
  ctx.restore();
}
