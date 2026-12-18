import { extraGapChance, mountainCode, mountainShape } from './mountains';
import { dragonScale } from './dragons';
import { CONFIG } from './config';
import type { Rock, RockPoint, WorldState } from './types';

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
    appearance: isStarter ? 5 : 0,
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

// Preserve the original dragon nests and first milestone's isolated gaps.
const nestRate = 0.05;
function baseCellKind(seed: number, col: number, row: number, sparse: boolean) {
  if (Math.abs(row) < 2) return row === -1 && col === 0 ? 'nest' : 'ledge';
  if (row === -2 && Math.abs(col) <= 1) return 'ledge';
  const rank = mountainCode(seed ^ 0x3f51, col, row);
  const cutoff = nestRate + (sparse ? CONFIG.terrainGapCandidateRate : 0);
  if (rank >= cutoff * 4294967296) return 'ledge';
  for (let y = row - 1; y <= row + 1; y++) for (let x = col - 1; x <= col + 1; x++) {
    if (Math.abs(y) < 2 || (x === col && y === row)) continue;
    if (mountainCode(seed ^ 0x3f51, x, y) <= rank) return 'ledge';
  }
  return rank < nestRate * 4294967296 ? 'nest' : 'gap';
}

function extraGap(seed: number, col: number, row: number, chance: number) {
  // Moving one cell in any of the eight directions changes col + 2*row
  // by 1, 2 or 3 in magnitude. Two candidates can never be neighbors.
  if ((col + 2 * row + seed) % 5 !== 0) return false;
  if (mountainCode(seed ^ 0x7b19, col, row) >= chance * 4294967296) return false;

  // Protect both approaches to nests and leave at least one ordinary
  // diagonal landing above every platform, even across band boundaries.
  for (let y = row - 1; y <= row + 1; y++) {
    for (let x = col - 1; x <= col + 1; x++) {
      if (x === col && y === row) continue;
      if (baseCellKind(seed, x, y, true) !== 'ledge') return false;
    }
  }
  return true;
}

function cellRandom(seed: number, col: number, row: number) {
  let state = seed ^ Math.imul(col, 0x9e3779b1) ^ Math.imul(row, 0x85ebca77);
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), state | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const columnWidth = 540;
// A held jump gains at most 190px. Shuffle one of each difficulty
// per block so even distant rows can be located without walking the map.
const rises = [120, 270, 420];
const blockHeight = rises.reduce((sum, rise) => sum + rise);
function rowY(seed: number, row: number) {
  const block = Math.floor(row / 3);
  const index = row - block * 3;
  const base = block * blockHeight;
  if (index === 0) return base;
  // Introduce single, double, then triple jumps above the starter.
  const random = cellRandom(seed ^ 0x7132, 0, block);
  const first = block === -1 ? 2 : Math.floor(random() * 3);
  const last = block === -1 ? 0 : (first + 1 + Math.floor(random() * 2)) % 3;
  return base + (index === 1 ? rises[first] : blockHeight - rises[last]);
}
const rowAt = (y: number, seed: number) => {
  let row = Math.floor(y / blockHeight) * 3;
  while (rowY(seed, row + 1) <= y) row++;
  return row;
};

// Shuffle once per run, reserving the waterfall for the starting island.
export function makeRockPalette(seed: number) {
  const random = cellRandom(seed, 0, 0);
  const palette = Array.from({ length: 16 }, (_, i) => i);
  [palette[0], palette[5]] = [palette[5], palette[0]];
  for (let i = palette.length - 1; i > 1; i--) {
    const j = 1 + Math.floor(random() * i);
    [palette[i], palette[j]] = [palette[j], palette[i]];
  }
  return palette;
}

export function streamRocks(world: WorldState) {
  const {player, viewportWidth, viewportHeight} = world;
  const halfWidth = viewportWidth / 2 + 540;
  const halfHeight = Math.max(1500, viewportHeight / 2 + 650);
  const left = Math.floor((player.x - halfWidth) / columnWidth);
  const right = Math.ceil((player.x + halfWidth) / columnWidth);
  const topY = player.y - halfHeight;
  const bottomY = player.y + halfHeight;
  // A row owns [start, end). Reuse the existing window until either edge
  // crosses a row or column, including when the viewport is resized.
  const bounds = world.terrainBounds;
  if (bounds && left === bounds.left && right === bounds.right &&
      topY >= bounds.topStart && topY < bounds.topEnd &&
      bottomY >= bounds.bottomStart && bottomY < bounds.bottomEnd) return;

  const top = rowAt(topY, world.terrainSeed);
  const bottom = rowAt(bottomY, world.terrainSeed) + 1;
  world.terrainBounds = {
    left, right,
    topStart: rowY(world.terrainSeed, top),
    topEnd: rowY(world.terrainSeed, top + 1),
    bottomStart: rowY(world.terrainSeed, bottom - 1),
    bottomEnd: rowY(world.terrainSeed, bottom),
  };

  const cells = new Map<string, Rock>();
  const rocks: Rock[] = [];
  let highest = Infinity;
  let lowest = -Infinity;
  for (let row = top; row <= bottom; row++) {
    const centerY = rowY(world.terrainSeed, row);
    // Use the ledge altitude so preloaded platforms never disappear mid-jump.
    const band = Math.floor(-centerY / (CONFIG.terrainBandMeters * CONFIG.pixelsPerMeter));
    const chance = extraGapChance(band);
    for (let col = left; col <= right; col++) {
      if (row === 0 && col === 0) continue;
      const key = col + ',' + row;
      let rock = world.cells.get(key);
      if (!rock) {
        const kind = baseCellKind(world.terrainSeed, col, row, band >= 1);
        if (kind === 'gap') continue;
        if (kind === 'ledge' && chance > 0 && extraGap(world.terrainSeed, col, row, chance)) continue;
        const random = cellRandom(world.terrainSeed, col, row);
        const firstNest = row === -1 && col === 0;
        const hasNest = kind === 'nest';
        const code = mountainCode(world.terrainSeed, col, row);
        const shape = mountainShape(code, hasNest, row > 0);
        // Leave 16px clear on each side of a cell, even for wide nests.
        // ±115 caps adjacent centers at 770px across and 500px diagonally.
        const drift = Math.min(115, (columnWidth - shape.width) / 2 - 16);
        const centerX = (col + (row & 1) / 2) * columnWidth;
        const roll = random();
        // Keep the first safe ledge within one held jump from spawn.
        const firstLedge = row === -1 && col === -1;
        const x = firstLedge
          ? -230 + roll * 35
          : centerX + (2 * roll - 1) * drift;
        const y = centerY + (random() - 0.5) * 24;
        rock = createRock(world.nextRockId++, x, y, shape.width, shape.height, false, random);
        rock.spurs = shape.spurs;
        if (hasNest) {
          rock.dragon = { facing: firstNest || random() < 0.5 ? 1 : -1, age: -1, aim: 0,
            variant: code, scale: dragonScale(world.highestMilestone) };
        } else {
          // An independent roll keeps the placement and shape of every ledge intact.
          const roots = mountainCode(world.terrainSeed ^ 0x2a87, col, row);
          if (firstLedge || (roots >>> 16) < CONFIG.longRootRate * 65536) {
            const range = CONFIG.longRootMaxMeters - CONFIG.longRootMinMeters;
            rock.longRootLength = (CONFIG.longRootMinMeters + range * (roots & 65535) / 65535) * CONFIG.pixelsPerMeter;
          }
        }
        // Keep the same design for each cell even when nearby ledges are absent.
        rock.appearance = world.rockPalette[(col * 4 + row) & 15];
      }
      cells.set(key, rock);
      rocks.push(rock);
      highest = Math.min(highest, rock.y);
      lowest = Math.max(lowest, rock.y);
    }
  }
  // Preserve fixed platforms like the starter when streaming procedural ones.
  const previous = new Set(world.cells.values());
  const fixed = world.rocks.filter(rock => !previous.has(rock));
  world.cells = cells;
  world.rocks = [...fixed, ...rocks];
  world.highestRockY = highest;
  world.lowestRockY = lowest;
}
