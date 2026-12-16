import type { WorldState } from './types';

export const deathDuration = 2.75;

// Run the effect on a separate clock so the score, collisions and terrain stop.
export function advanceDeath(world: WorldState, dt: number) {
  if (!world.dead) return false;
  world.deathTime = Math.min(deathDuration, world.deathTime + Math.min(dt, 0.05));
  return world.deathTime >= deathDuration;
}
