import { nestWidth } from './dragons';
import { CONFIG } from './config';

// Keep the first milestone's layout. Later bands open a gradually larger
// fraction of the remaining safe gaps, with diminishing changes at altitude.
export function extraGapChance(band: number) {
  const additional = Math.max(0, band - 1);
  return additional / (additional + CONFIG.extraGapHalfBands);
}

// Odd multipliers and reversible XOR shifts permute all 2^32 seeds.
// Adjacent columns also traverse the full code space for any fixed row.
export function mountainCode(seed: number, col: number, row: number) {
  let n = seed ^ Math.imul(col, 0x9e3779b1) ^ Math.imul(row, 0x85ebca77);
  n = Math.imul(n ^ (n >>> 16), 0x7feb352d);
  n = Math.imul(n ^ (n >>> 15), 0x846ca68b);
  return (n ^ (n >>> 16)) >>> 0;
}

// 8 width bits, 6 depth bits and 3 bits for each of six outcrops.
// Reserve the widest rolls for occasional large islands. Terrain streaming
// decides which cells contain a platform before choosing its shape.
export function mountainShape(code: number, nest: boolean, below: boolean) {
  const span = code & 255;
  const depth = (code >>> 8) & 63;
  const minimum = below ? 80 : 48;
  // 244 of 256 ordinary ledges are compact. Nests need room for the
  // dragon, the waking animation and a safe place to land.
  const width = nest ? nestWidth + 40 * span / 255
    : span < 244 ? minimum + (184-minimum) * (span/243) ** 1.4
    : 204 + 164 * (span-244)/11;
  // Narrow cliffs can still be tall, but most are shorter too.
  const shallow = nest ? 16 : 26;
  const tall = nest ? 48 : 61;
  const height = depth < shallow ? 24 + 30 * depth / (shallow-1)
    : depth < tall ? 62 + 82 * (depth-shallow) / (tall-shallow-1)
    : 170 + (below ? 170 : 90) * (depth-tall) / (63-tall);
  const spurs = Array.from({ length: 6 }, (_, i) => (code >>> (14 + 3 * i)) & 7);
  return { width, height, spurs };
}
