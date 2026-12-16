# HeavenFall

Keep the game modular and efficient while preserving visual quality and physics.

- Keep React UI and input handling in the app layer. Keep simulation, terrain generation, drawing, and audio in focused modules under `src/game`. Share tuning values through `config.ts`.
- Preserve seeded generation, update order, jump timing, collision surfaces, root motion, and dragon behavior. Keep Rapier and built-in physics covered by tests.
- Preserve rendering detail, resolution, effects, animation, and Canvas fallbacks. Avoid reducing quality to meet a performance target.
- Measure the affected path before and after optimizing. Prefer reusing stable data and skipping redundant work. Bound caches and release GPU resources when objects leave the scene.
- Run `npm run lint`, `npm test`, and `npm run build` after code changes. Add focused regression tests for changed behavior. For rendering changes, compare equivalent scenes with the same seed, camera, viewport, and animation time. Report any checks that could not be run.
