import { deathDuration } from './death';
import { textureUrl } from './assets';
import type { Actors } from './threeActors';

const clamp = (v: number) => Math.max(0, Math.min(1, v));
const atlas = new Image();
const surface = document.createElement('canvas');
const W = surface.width = 128;
const H = surface.height = 256;
const brush = surface.getContext('2d', { willReadFrequently: true })!;
const frame = brush.createImageData(W, H);
const burn = new Float32Array(W * H);
const crumble = new Float32Array(W * H);
const flakes: number[] = [];
let skin: Uint8ClampedArray | undefined;
let bones: Uint8ClampedArray | undefined;

atlas.onload = () => {
  function pose(left: number) {
    brush.clearRect(0, 0, W, H);
    brush.drawImage(atlas, left, 0, 627, 1254, 0, 0, W, H);
    return brush.getImageData(0, 0, W, H).data;
  }
  skin = pose(0);
  bones = pose(590);
  // Derive both the moving burn line and the ash origins from the silhouettes.
  for (let i = 0; i < W * H; i++) {
    const x = i % W, y = Math.floor(i / W);
    const noise = Math.sin(x * 0.21 + y * 0.12) * 0.04
      + Math.sin(y * 0.43 - x * 0.39) * 0.025 + Math.sin(i * 11.9) * 0.02;
    burn[i] = 0.4 + Math.hypot((x - 60) * 0.004, (y - 75) * 0.0048) + noise;
    crumble[i] = 1.46 + y * 0.0027 + noise;
    if (bones[i * 4 + 3] > 130 && i % 41 === 0) flakes.push(i);
  }
};
atlas.fetchPriority='low';
atlas.src = textureUrl('embers');

function reveal(ctx: CanvasRenderingContext2D, t: number) {
  if (!skin || !bones) return;
  const pixels = frame.data;
  for (let i = 0; i < burn.length; i++) {
    const j = i * 4;
    const heat = t - burn[i];
    const ash = t - crumble[i];
    const source = heat > 0 ? bones : skin;
    const glow = Math.max(0, 1 - Math.abs(heat) * 12, 1 - Math.abs(ash) * 20);
    const char = heat < 0 ? clamp(-heat * 5) : clamp(-ash * 6);
    pixels[j] = source[j] * char + 320 * glow;
    pixels[j + 1] = source[j + 1] * char + 137 * glow * glow;
    pixels[j + 2] = source[j + 2] * char + 26 * glow;
    pixels[j + 3] = source[j + 3] * clamp(-ash * 42);
  }
  brush.putImageData(frame, 0, 0);
  ctx.drawImage(surface, -13, -52, 26, 52);
}

export function drawDeath(ctx: CanvasRenderingContext2D, t: number, x: number, y: number,
  facing: number, drawPlayer: () => void, actors?: Actors) {
  ctx.save();
  const shade = ctx.createRadialGradient(x, y - 28, 5, x, y - 28, 115);
  shade.addColorStop(0, 'rgba(39,12,3,0.28)');
  shade.addColorStop(1, 'rgba(10,9,16,0.67)');
  ctx.globalAlpha = clamp(t * 4);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  const blend = skin ? clamp((t - 0.08) * 6) : 0;
  if (blend < 1) {
    ctx.globalAlpha = (1 - blend) * clamp(1.4 - t);
    drawPlayer();
  }
  ctx.translate(x, y);
  ctx.scale(facing, 1);

  const smoke = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  smoke.addColorStop(0, '#312724');
  smoke.addColorStop(1, 'rgba(47,43,43,0)');
  ctx.fillStyle = smoke;
  for (let i = 0; i < 30; i++) {
    const age = t - i * 0.045;
    if (age < 0 || age > 1.35) continue;
    ctx.save();
    ctx.globalAlpha = 0.48 * Math.sin(age * Math.PI / 1.35);
    ctx.translate(8 * Math.sin(i * 31 + age * 3) - age * 14, -30 - age * 58);
    ctx.scale(9 + age * 16, 11 + age * 14);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  ctx.globalAlpha = blend;
  if (t < 2.25 && blend > 0) reveal(ctx, t);

  // Accelerating tongues of flame follow the advancing edge of the burn.
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const rendered = actors?.flame(ctx,t);
  for (let i = 0; !rendered && i < 42; i++) {
    const phase = i * 2.399;
    const base = -36 + Math.sin(phase) * 12 + (i % 3) * 10;
    const age = (t * (1.8 + i % 4 * 0.31) + i * 0.618) % 1;
    const energy = clamp((0.98 + (base + 36) * 0.014 - t) * 3.4);
    if (!energy) continue;
    const dx = Math.sin(phase * 13) * 8 + Math.sin(phase + t * 13) * age * 5;
    const dy = base - 22 * age * age;
    const size = (3 + i % 4) * (1 - age * 0.7);
    const length = size * (2.5 + Math.sin(phase + t * 16));
    const flicker = Math.cos(t * 19 + phase) * 4;
    const fire = ctx.createLinearGradient(dx, dy, dx, dy - length);
    fire.addColorStop(0, '#ffac29');
    fire.addColorStop(0.48, '#ff4808');
    fire.addColorStop(1, 'rgba(210,32,0,0)');
    ctx.globalAlpha = energy * (1 - age) * 0.85;
    ctx.fillStyle = fire;
    ctx.beginPath();
    ctx.moveTo(dx - size, dy);
    ctx.quadraticCurveTo(dx - size + flicker, dy - length * 0.5, dx - flicker, dy - length);
    ctx.quadraticCurveTo(dx + size + flicker, dy - length * 0.4, dx + size, dy);
    ctx.quadraticCurveTo(dx, dy + size, dx - size, dy);
    ctx.fill();
  }
  ctx.restore();

  for (const i of flakes) {
    const age = t - crumble[i];
    if (age < 0 || age > 0.72) continue;
    const size = 0.38 + i % 6 * 0.17;
    const dx = (i % W - W / 2) * 26 / W + Math.sin(i) * age * 24 - 38 * age * age;
    const dy = Math.floor(i / W) * 52 / H - 52 - (12 + i % 61) * age + 49 * age * age;
    ctx.globalAlpha = clamp((0.72 - age) * 4) * clamp((deathDuration - t) * 6);
    ctx.fillStyle = age < 0.11 ? '#ff9b36' : ['#292127','#81756b','#ddd1bb'][i % 3];
    ctx.fillRect(dx, dy, size, size * 0.75);
  }
  ctx.restore();
}
