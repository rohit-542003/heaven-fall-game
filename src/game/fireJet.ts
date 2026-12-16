import { fireHeight, fireRange, maxFireRange } from './dragons';
const size = 256;
const field = new Float32Array(size * size);
const smooth = (x: number) => x * x * (3 - 2 * x);

// Tileable turbulence, computed once instead of generating random pixels per frame.
function buildField() {
  let seed = 731;
  for (let pitch = 32, gain = 1; pitch >= 2; pitch /= 2, gain *= 0.56) {
    const count = size / pitch;
    const grid = Float32Array.from({ length: count * count }, () => {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      return seed / 2147483648 - 1;
    });
    const at = (x: number, y: number) => grid[(y % count) * count + x % count];
    for (let y = 0; y < size; y++) {
      const j = Math.floor(y / pitch), v = smooth(y / pitch - j);
      for (let x = 0; x < size; x++) {
        const i = Math.floor(x / pitch), u = smooth(x / pitch - i);
        const a = at(i, j) * (1 - u) + at(i + 1, j) * u;
        const b = at(i, j + 1) * (1 - u) + at(i + 1, j + 1) * u;
        field[y * size + x] += gain * (a + (b - a) * v);
      }
    }
  }
}
buildField();

function noise(x: number, y: number) {
  return field[((y & 255) << 8) | (x & 255)];
}

export const jetWidth = Math.ceil(maxFireRange * 1.5);
export const jetHeight = fireHeight * 1.5;

// Two currents moving downstream at different speeds shear the outer flame.
// The full stream stays anchored at the jaw as the visible reach changes.
export function paintJet(data: Uint8ClampedArray, time: number, length: number, range=fireRange) {
  data.fill(0);
  const end = Math.min(jetWidth, Math.ceil(length * 1.5));
  for (let x = 0; x < end; x++) {
    const d = x / 1.5;
    const spread = d / range;
    const radius = 1.5 * (6 + d * 0.055);
    const edge = Math.min(1, (end - x) / (radius * 1.7));
    const flow = x - time * 890;
    const center = jetHeight/2 + radius * (0.28 * noise(flow * 0.43, time * 48) - 0.22 * spread);
    const top = Math.max(0, Math.floor(center - radius * 4.5));
    const bottom = Math.min(jetHeight, Math.ceil(center + radius * 3));
    for (let y = top; y < bottom; y++) {
      const offset = (y - center) / radius;
      const swirl = noise(flow * 0.62, y * 1.9 + time * 85);
      const curl = noise(x * 0.95 - time * 550 + swirl * 13, y * 2.5 + time * 34);
      const turbulence = (0.36 * swirl + 0.22 * curl) * (0.58 + spread);
      const distance = Math.abs(offset + turbulence * 0.62);
      const heat = 1.19 - spread * 0.43 - distance * 0.79 + turbulence - (1 - edge) * 0.89;
      const i = (y * jetWidth + x) * 4;
      if (heat > 0) {
        data[i] = 204 + heat * 260;
        data[i + 1] = 19 + heat * 262;
        data[i + 2] = 8 + Math.max(0, heat - 0.51) * 355;
        data[i + 3] = Math.min(255, heat * 655) * Math.min(1, edge * 4);
      } else if (offset < 0) {
        // Cooler soot rises above the luminous outer edge.
        data[i] = 63;
        data[i + 1] = 47;
        data[i + 2] = 42;
        data[i + 3] = 95 * edge * spread * Math.max(0, 1 + heat + curl * 0.6);
      }
    }
  }
}
