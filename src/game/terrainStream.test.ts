import assert from 'node:assert/strict';
import test from 'node:test';
import { createInitialWorld } from './engine';
import { streamRocks } from './terrainStream';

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
