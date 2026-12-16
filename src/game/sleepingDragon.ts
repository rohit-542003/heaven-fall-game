import { poseScale, sleepBreath } from './dragons';

// Composite at native resolution so adjacent ribs meet at whole pixels
// even when the gameplay camera uses fractional zoom.
const body = document.createElement('canvas');
body.width = 625;
body.height = 263;
const layer = body.getContext('2d')!;

// The wing folds over the ribs. Rotate it around its shoulder while the
// talons, lower jaw and tip of the tail remain in contact with the stone.
export function drawSleepingDragon(ctx: CanvasRenderingContext2D, sprite: HTMLCanvasElement,
  time: number, seed: number) {
  const { expansion } = sleepBreath(time, seed);
  ctx.save();
  ctx.scale(poseScale, poseScale);
  ctx.translate(-574, -222);

  layer.clearRect(0, 0, body.width, body.height);
  // Lift the folded wing on the inhale, pivoting about the front shoulder.
  layer.save();
  layer.translate(376, 170);
  layer.rotate(0.085 * expansion);
  layer.translate(-376, -170);
  layer.beginPath();
  layer.moveTo(22, 202);
  layer.lineTo(22, 66);
  layer.lineTo(409, 66);
  layer.lineTo(392, 116);
  layer.bezierCurveTo(303, 117, 277, 206, 126, 224);
  layer.closePath();
  layer.clip();
  layer.drawImage(sprite, 0, 54, 625, 209, 0, 54, 625, 209);
  layer.restore();

  // The curved chest expands most beneath the shoulder blades. Project
  // each rib around its lower attachment rather than moving the whole animal.
  const lower = 200;
  layer.drawImage(sprite, 0, lower, 625, 263 - lower, 0, lower, 625, 263 - lower);
  for (let x = 0; x < 625; x += 5) {
    const rib = (x - 316) / 202;
    const lift = expansion * 21 * Math.max(0, 1 - rib * rib) ** 2;
    layer.drawImage(sprite, x, 54, 5, lower - 54, x, 54 - lift, 5, lower - 54 + lift);
  }
  ctx.drawImage(body, 0, 0);
  ctx.restore();

  drawMist(ctx,time,seed);
}

export function drawMist(ctx: CanvasRenderingContext2D, time: number, seed: number) {
  const { exhale } = sleepBreath(time, seed);
  if (exhale < 0 || exhale > 1.78) return;
  // Two warm, moist jets leave the nostrils and curl upward as they cool.
  ctx.save();
  const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  mist.addColorStop(0, 'rgba(255,250,232,0.88)');
  mist.addColorStop(0.52, 'rgba(219,231,242,0.48)');
  mist.addColorStop(1, 'rgba(180,204,218,0)');
  ctx.fillStyle = mist;
  for (let i = 0; i < 34; i++) {
    const age = exhale - i * 0.021;
    if (age <= 0 || age >= 1.07) continue;
    const side = i % 2 ? 1 : -1;
    const velocity = 1 - Math.exp(-2.25 * age);
    const x = 4 + (37 + 7 * Math.sin(i * 4)) * velocity;
    const y = -3 + side * (1 + 4 * age) - 25 * age * age + 4 * age * Math.sin(i + 6 * age);
    const size = 1.5 + 12 * age;
    ctx.save();
    ctx.globalAlpha = 0.58 * Math.sin(Math.PI * i / 34) * Math.min(1, age * 14) * (1 - age / 1.07);
    ctx.translate(x, y);
    ctx.rotate(-age);
    ctx.scale(size * 1.5, size);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.restore();
}
