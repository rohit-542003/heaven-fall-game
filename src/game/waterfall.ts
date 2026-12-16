// Coordinates follow the channels in the original mountain and island atlases.
// Each node describes the center of the water and its half-width.
type Node = readonly [number, number, number];
export const mountain: Node[] = [
  [347, 250, 10], [344, 296, 9], [355, 303, 12], [339, 341, 11],
  [302, 368, 19], [292, 440, 15], [286, 560, 18], [282, 740, 27],
  [280, 875, 47], [267, 1080, 85],
];
export const island: Node[] = [
  [1348, 123, 13], [1332, 145, 13], [1323, 226, 11], [1313, 243, 17],
  [1294, 278, 15], [1291, 348, 21], [1283, 415, 34], [1262, 535, 62],
];

// Stable per-droplet properties avoid flicker and frame-by-frame allocation.
const drops = Array.from({ length: 190 }, (_, i) => ({
  phase: (i * 0.618034) % 1,
  offset: Math.sin(i * 17.31) * (0.4 + 0.6 * ((i * 0.73) % 1)),
  speed: 0.85 + 0.3 * ((i * 0.37) % 1),
  width: 1.4 + (i * 0.47) % 4,
}));

export function drawWaterfall(
  ctx: CanvasRenderingContext2D, time: number, distant: boolean
) {
  const path = distant ? mountain : island;
  const start = path[0][1];
  const length = path[path.length - 1][1] - start;
  const clock = time * (distant ? 0.42 : 0.91);
  ctx.save();
  const opacity = ctx.globalAlpha;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#edfcff';
  const count = distant ? drops.length : 90;
  for (let i = 0; i < count; i++) {
    const drop = drops[i];
    const age = (clock * drop.speed + drop.phase) % 1;
    // Initial spill velocity plus constant downward acceleration.
    const progress = age * (0.26 + 0.74 * age);
    const y = start + progress * length;
    let k = 1;
    while (k < path.length - 1 && path[k][1] < y) k++;
    const a = path[k - 1], b = path[k];
    const fraction = (y - a[1]) / (b[1] - a[1]);
    const radius = a[2] + (b[2] - a[2]) * fraction;
    const spray = i % 5 === 0;
    const drift = drop.offset * (spray ? 1 + progress * 1.9 : 1);
    const x = a[0] + (b[0] - a[0]) * fraction + radius * drift
      + Math.sin(11 * age + i) * (1 + 4 * progress);
    const streak = Math.min(y - a[1], (spray ? 3 : 11 + age * 25) * drop.speed);
    const slope = (b[0] - a[0]) / (b[1] - a[1]);
    ctx.globalAlpha = opacity * Math.min(1, age * 18, (1 - age) * 3)
      * (spray ? 0.72 : 0.46 - 0.18 * progress);
    ctx.lineWidth = drop.width * (distant ? 1 : 1.35);
    ctx.beginPath();
    ctx.moveTo(x - slope * streak, y - streak);
    ctx.lineTo(x, y);
    ctx.stroke();
  }

  // Mist expands and drifts away from the cliff as each plume dissipates.
  const [, baseY] = path[path.length - 3];
  const baseX = path[path.length - 3][0];
  const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  mist.addColorStop(0, 'rgba(228,249,255,0.54)');
  mist.addColorStop(1, 'rgba(203,236,255,0)');
  ctx.fillStyle = mist;
  for (let i = 0; i < 12; i++) {
    const age = (clock * 0.7 + drops[i].phase) % 1;
    const radius = 22 + 62 * age;
    ctx.save();
    ctx.globalAlpha = opacity * Math.sin(Math.PI * age) * 0.62;
    ctx.translate(baseX + radius * drops[i].offset - 31 * age, baseY + length * 0.24 * age);
    ctx.scale(radius, radius * 0.72);
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }
  ctx.restore();
}
