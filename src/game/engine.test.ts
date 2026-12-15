import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CONFIG,
  createInitialWorld,
  createRock,
  stepWorld,
} from './engine';
import type { InputSnapshot } from './types';

const idleInput: InputSnapshot = {
  left: false,
  right: false,
  jumpHeld: false,
  jumpJustPressed: false,
};

test('player spawns grounded on starter plateau and survives without input', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  assert.equal(world.player.grounded, true);
  assert.equal(world.currentMeters, 0);

  for (let i = 0; i < 60; i++) {
    stepWorld(world, idleInput, 1 / 60, () => 0.5);
  }
  assert.equal(world.player.grounded, true);
  assert.equal(world.player.vy, 0);
});

test('jumping launches upward, applies heavier fall gravity, and preserves best height after falling', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);

  const jumpEvents = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    1 / 60,
    () => 0.5
  );
  assert.equal(jumpEvents.jumped, true);
  assert.equal(world.player.grounded, false);
  assert.ok(world.player.vy < -500);

  // Ascend to apex while holding jump
  let maxMetersReached = 0;
  for (let i = 0; i < 45; i++) {
    stepWorld(
      world,
      { left: false, right: false, jumpHeld: true, jumpJustPressed: false },
      1 / 60,
      () => 0.5
    );
    if (world.currentMeters > maxMetersReached) {
      maxMetersReached = world.currentMeters;
    }
  }
  assert.ok(maxMetersReached >= 5, `expected height >= 5m, got ${maxMetersReached}`);
  assert.equal(world.bestMeters, maxMetersReached);

  // Walk off starter rock afterward by placing player off-ledge and falling
  world.player.x = 500;
  world.player.grounded = false;
  world.player.vy = 100;
  const vyBeforeFallStep = world.player.vy;
  stepWorld(world, idleInput, 0.05, () => 0.5);
  const fallAccel = (world.player.vy - vyBeforeFallStep) / 0.05;
  assert.ok(
    Math.abs(fallAccel - CONFIG.gravityFall) < 1,
    `expected fall gravity ${CONFIG.gravityFall}, got ${fallAccel}`
  );
});

test('endless fall never kills player and generates recovery rocks below', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  world.player.x = 900;
  world.player.y = 2200;
  world.player.vy = 1200;
  world.player.grounded = false;

  stepWorld(world, idleInput, 0.016, () => 0.5);
  assert.ok(
    world.lowestRockY > world.player.y + 1000,
    'downward procedural rocks must generate ahead of falling player'
  );
});

test('landing on a rock stops falling, triggers soft landing impact, and allows jumping again', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  const catchRock = createRock(999, 0, 500, 180, 32, false, () => 0.5);
  world.rocks.push(catchRock);

  world.player.x = 0;
  world.player.y = catchRock.y - world.player.h / 2 - 4;
  world.player.vy = 950;
  world.player.peakFallSpeed = 950;
  world.player.grounded = false;

  const landEvents = stepWorld(world, idleInput, 0.02, () => 0.5);
  assert.equal(world.player.grounded, true);
  assert.equal(world.player.vy, 0);
  assert.ok(landEvents.landedImpact > 0.3, 'should trigger noticeable soft landing impact');
  assert.ok(world.player.scaleX > 1.1 && world.player.scaleY < 0.9, 'should squash on landing');

  // Can jump again right after landing
  const secondJump = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    0.016,
    () => 0.5
  );
  assert.equal(secondJump.jumped, true);
  assert.ok(world.player.vy < 0);
});

test('coyote time lets player jump briefly after stepping off a ledge', () => {
  const world = createInitialWorld(1280, 800, 0, () => 0.5);
  // Step just past starter rock edge
  world.player.x = 260;
  world.player.grounded = false;
  world.player.coyoteTimer = 0.08;

  const events = stepWorld(
    world,
    { left: false, right: false, jumpHeld: true, jumpJustPressed: true },
    0.016,
    () => 0.5
  );
  assert.equal(events.jumped, true);
});
