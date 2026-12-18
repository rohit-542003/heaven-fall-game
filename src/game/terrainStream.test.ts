import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld, stepWorld } from './engine';
import { streamRocks } from './terrainStream';
import { CONFIG } from './config';
import { extraGapChance } from './mountains';

test('each band after the first milestone opens a larger fraction of safe gaps', () => {
  assert.equal(extraGapChance(-1), 0);
  assert.equal(extraGapChance(0), 0);
  assert.equal(extraGapChance(1), 0);
  for (let band = 2; band <= 1000; band++) {
    assert.ok(extraGapChance(band) > extraGapChance(band - 1));
    assert.ok(extraGapChance(band) < 1);
  }
});

test('density tapers with altitude while every ledge keeps a reachable non-dragon route', () => {
  const world = createInitialWorld(21600, 16000, 0, () => 0.4);
  const starter = world.rocks[0];
  let previousRate = 0;
  for (const meters of [100, 1000, 10000]) {
    world.player.y = world.startY - meters * CONFIG.pixelsPerMeter;
    streamRocks(world);
    let eligible = 0;
    let gaps = 0;
    // Leave a one-cell border so both diagonal routes are loaded.
    const heights = new Map<number, number>();
    for (const [key, rock] of world.cells) heights.set(Number(key.split(',')[1]), rock.y);
    for (const [row, y] of heights) {
      if (!heights.has(row - 1) || !heights.has(row + 1)) continue;
      const at = (col: number, y = row) => col === 0 && y === 0 ? starter : world.cells.get(col + ',' + y);
      const above = y <= -100 * CONFIG.pixelsPerMeter;
      const count = above && (meters !== 100 || y > -200 * CONFIG.pixelsPerMeter);
      for (let col = -20; col <= 20; col++) {
        const rock = at(col);
        if (!above) assert.ok(rock);
        if (count) eligible++;
        if (!rock) {
          if (count) gaps++;
          for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
            if (!dx && !dy) continue;
            const neighbor = at(col + dx, row + dy);
            assert.ok(neighbor && !neighbor.dragon);
          }
        } else if (above) {
          const other = col + ((row & 1) ? 1 : -1);
          const routes = [at(col, row - 1), at(other, row - 1)];
          assert.ok(routes.some(next => next && !next.dragon &&
            Math.abs(next.x - rock.x) <= 500 && rock.y - next.y <= 444));
        }
      }
    }
    const rate = gaps / eligible;
    if (meters === 100) assert.ok(rate > 0.03 && rate < 0.06);
    assert.ok(rate > previousRate && rate < 0.14);
    previousRate = rate;
  }
});

for (const mode of ['built-in', 'Rapier']) {
  test(mode + ' crosses high-altitude gaps in three jumps from rest', async t => {
    const physics = mode === 'Rapier' ? await (await import('./landingPhysics')).createLandingPhysics() : undefined;
    t.after(() => physics?.dispose());
    // Seeded crossings with a missing diagonal and a rise greater than two jumps.
    for (const [meters, col, row, targetCol, missingCol] of [
      [200, -17, -22, -18, -17],
      [1000, -21, -83, -21, -20],
      [10000, -17, -817, -16, -17],
    ]) {
      const world = createInitialWorld(1280, 800, 0, () => 0.4);
      const p = world.player;
      world.highestMilestone = meters;
      p.x = col * 540;
      p.y = world.startY - (meters + 50) * CONFIG.pixelsPerMeter;
      streamRocks(world);
      const start = world.cells.get(col + ',' + row)!;
      const target = world.cells.get(targetCol + ',' + (row - 1))!;
      assert.equal(world.cells.has(missingCol + ',' + (row - 1)), false);
      assert.ok(start.y - target.y > CONFIG.jumpForce ** 2 / CONFIG.gravityUp);
      Object.assign(p, { x: start.x, y: start.y - p.h / 2, landedRockId: start.id });
      let jumps = 0;
      for (let frame = 0; frame < 150; frame++) {
        const dx = target.x - p.x - p.vx * Math.abs(p.vx) / (2 * CONFIG.airAccel);
        const press = jumps < 3 && (frame === 0 || p.vy >= 0);
        const events = stepWorld(world, {
          left: dx < -4, right: dx > 4, jumpHeld: press || p.vy < -50, jumpJustPressed: press,
        }, 1 / 60, () => 0.4, physics);
        if (events.jumped) jumps++;
        if (p.grounded) break;
      }
      assert.equal(jumps, 3);
      assert.equal(p.landedRockId, target.id, mode + ' at ' + meters + ' m');
    }
  });
}

test('crossing 100 m and revisiting the same area preserves gaps and landing surfaces', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.4);
  world.player.x = 6400;
  world.player.y = world.startY - 99 * CONFIG.pixelsPerMeter;
  streamRocks(world);
  const landing = world.cells.get('11,-8')!;
  assert.ok(landing);
  assert.equal(world.cells.has('12,-8'), false);
  world.highestMilestone = 100;
  world.player.y -= 2 * CONFIG.pixelsPerMeter;
  streamRocks(world);
  assert.equal(world.cells.get('11,-8'), landing);
  assert.equal(world.cells.has('12,-8'), false);
  world.player.x = 0;
  streamRocks(world);
  world.player.x = 6400;
  streamRocks(world);
  assert.equal(world.cells.has('12,-8'), false);
  assert.deepEqual({ ...world.cells.get('11,-8'), id: landing.id }, landing);
});

test('streaming reuses the current window and preserves active rocks across a resize', () => {
  const world = createInitialWorld(1080, 800, 0, () => 0.5);
  const { rocks, cells, nextRockId } = world;
  const nest = cells.get('0,-1')!;
  nest.dragon!.age = 1.25;

  world.player.y += 1;
  streamRocks(world);
  assert.equal(world.cells, cells);
  assert.equal(world.rocks, rocks);
  assert.equal(world.nextRockId, nextRockId);

  world.viewportWidth += 2;
  streamRocks(world);
  assert.ok(world.cells.has('3,0') && world.cells.has('-3,0'));
  world.viewportHeight = 4200;
  streamRocks(world);
  assert.ok(world.cells.has('0,-9') && world.cells.has('0,9'));
  world.viewportWidth = 1080;
  world.viewportHeight = 800;
  streamRocks(world);
  assert.deepEqual([...world.cells.keys()], [...cells.keys()]);
  assert.equal(world.rocks[0], rocks[0]);
  assert.equal(world.cells.get('0,-1'), nest);
  assert.equal(nest.dragon!.age, 1.25);
});

test('both edges stream at the exact row boundary in either direction', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  // At this viewport height the streaming margin is 1500 on either side.
  // Row zero starts at y=0 and the bottom edge includes one extra row.
  for (const [edge, key] of [[1500, '1,-1'], [-1500, '1,1']] as const) {
    for (const delta of [-0.01, 0, 0.01, 0, -0.01]) {
      world.player.y = edge + delta;
      streamRocks(world);
      assert.equal(world.cells.has(key), edge > 0 ? delta < 0 : delta >= 0);
      const heights = Array.from(world.cells.values(), rock => rock.y);
      assert.equal(world.highestRockY, Math.min(...heights));
      assert.equal(world.lowestRockY, Math.max(...heights));
    }
  }
});
