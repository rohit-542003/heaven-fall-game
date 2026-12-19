# HeavenFall

An endless vertical climbing and falling platformer. A lone explorer leaps between floating sky rocks, swings from ancient roots, and wakes sleeping dragons that track him with fire. Height is the only score.

Built with React, Canvas 2D, Three.js, Rapier, and the Web Audio API.

## Features

- **Endless seeded terrain** — floating islands, ledges, and cliffs generated deterministically from a per-run seed and streamed around the player.
- **Three-jump movement** — coyote time, jump buffering, variable jump height, and heavier fall gravity.
- **Root traversal** — grab a hanging root, swing, climb, slide, and pull yourself over the lip.
- **Dragon encounters** — landing on a nest wakes a dragon that aims and breathes a tracking jet of fire. Jump the flames or start over.
- **Milestone progression** — every 100 m changes the sky, grows the dragons, and triggers audio and HUD feedback.
- **Layered rendering** — Canvas scenery with an optional Three.js landscape, bloom, depth of field, water, and lit actors.
- **Procedural audio** — synthesized effects, dragon voices, and fall wind alongside a looping score.

## Controls

| Action | Keyboard |
| --- | --- |
| Move | `←` / `→` or `A` / `D` |
| Jump (up to 3) | `Space`, `↑`, or `W` |
| Grab / drop a root | `E` |
| Climb while hanging | `↑` or `W` |
| Slide down while hanging | `↓` or `S` |
| Pause / resume | `Esc` or `P` |
| Restart run | `R` |
| Mute | `M` |
| Start / leave title | `Enter` or `Space` |

Touch controls appear automatically on coarse-pointer devices. While gripping a root, `↑` / `W` climbs instead of jumping.

Append `?autostart=1` to the URL to skip the title screen.

## Getting started

Requires Node.js `^20.19.0` or `>=22.12.0` (the Vite 8 requirement).

```bash
npm install
npm run dev
```

The dev server listens on `http://localhost:3000` and is exposed on the network (`--host=0.0.0.0`).

```bash
npm run build     # production build
npm run preview   # serve the production build
```

No API keys or environment variables are needed. `.env.example` is a leftover from the original AI Studio scaffold; the Gemini dependency is not used by the game.

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite on port 3000 |
| `npm run build` | Type-check and bundle for production |
| `npm run preview` | Preview the production build |
| `npm run lint` | `tsc --noEmit` |
| `npm test` | Run the `node:test` suite through `tsx` |
| `npm run models` | Rebuild `public/models/*.glb` from the procedural rig builders |
| `npm run clean` | Remove `dist` and `server.js` |

## Project structure

```text
src/
  App.tsx                 React UI, input, phase machine, and the rAF loop
  main.tsx                React entry point
  index.css               Tailwind entry and HUD fonts
  game/
    config.ts             Shared tuning values
    types.ts              World, player, rock, dragon, and event types

    engine.ts             World creation, simulation step, camera, scoring
    terrainStream.ts      Seeded infinite terrain and streaming window
    mountains.ts          Mountain shape/code generation
    surface.ts            Shared walkable-surface profile
    landingPhysics.ts     Rapier landing, rock dip, and stone chips
    roots.ts              Deterministic root growth and Canvas drawing
    rootPhysics.ts        Grab, swing, climb, slide, and pull-up
    dragons.ts            Nest wake, fire timing, aiming, hit detection

    renderer.ts           Canvas renderer and scene composition
    drawExplorer.ts       Explorer sprite, scarf, and lighting
    drawDragon.ts         Dragon poses, turning, flame, and sparks
    drawDeath.ts          Burn/crumble death sequence
    skyProgress.ts        Sky stages, planet layout, and crop framing
    waterfall.ts          Canvas waterfall droplets and mist
    explorerLight.ts      Rim and flame lighting for the explorer
    dragonLight.ts        Contact shadows and dragon lighting
    dragonVariants.ts     Palette tinting and crown drawing
    sleepingDragon.ts     Sleeping breath and mist

    threeLandscape.ts     Optional WebGL2 scenery and composite
    threeTerrain.ts       Cliff, root, and water mesh manager
    cliffMesh.ts          Cliff geometry from atlas crops
    cascade.ts            Water and spray shaders
    rootMesh.ts           Root and leaf geometry
    threeActors.ts        Offscreen actor stage (GLB or procedural)
    gpuActors.ts          Optional WebGPU actor pipeline
    actorMesh.ts          Procedural skinned mesh and pose DSL
    modelRig.ts           Pose DSL mapped onto GLB joints
    climberModel.ts       Procedural explorer rig
    dragonModel.ts        Procedural dragon rig
    flameShader.ts        WebGL flame
    cinema.ts             Bloom and depth-of-field composite
    orbit.ts              Planet, moon, and rings
    atmosphere.ts         Volumetric haze and sun rays
    flowNoise.ts          Shared shader noise

    audio.ts              Audio facade, effects, mute, and unlock
    music.ts              Looping score and encounter drums
    dragonMixer.ts        Spatialized dragon voices
    dragonTrack.ts        Synthesized sleep/roar tracks
    fallWind.ts           Synthesized fall wind

scripts/
  buildModels.ts          Exports the climber and dragon GLBs
  gameAssets.ts           Lossless WebP and gzip asset pipeline
  gameBundles.ts          Three shader and Rapier WASM bundling
  score.mjs               Offline render of the unused Cloudborne score

public/                   Atlases, audio, and GLB models
```

## How it works

### Simulation

`App.tsx` owns one `requestAnimationFrame` loop and a phase machine: `title`, `playing`, `paused`, `dying`, `dead`. Each playing frame builds an `InputSnapshot` and calls `stepWorld`.

`stepWorld` clamps the frame delta to 50 ms, advances root or free-flight movement, resolves landings, updates camera and clouds, tracks height and milestones, and updates dragons. Height is `(startY - player.y) / 22` metres, rounded. The death animation runs on a separate `deathTime` clock so the score, collisions, and terrain freeze while the effect plays.

### Terrain

Terrain is a deterministic grid of cells keyed by column and row. Each cell has its own hash sequence, so revisiting a distant area restores the same island without storing the whole journey. The streaming window reuses existing rock objects and caches its bounds, and dragon nests are placed at local minima of a hashed field so they never neighbour each other.

### Physics

`surface.ts` defines one piecewise-linear walkable profile per rock. The same profile drives the Canvas art, the collision sweep, the GPU cliff mesh, and the Rapier trimesh strip, so all four agree on the landing line.

When Rapier loads, landing platforms are dynamic bodies that translate only on Y and are restored by a spring impulse. Stone chips are short-lived rigid bodies. If WebAssembly is unavailable, the game falls back to the built-in surface sweep and spring.

### Rendering fallbacks

The game degrades in layers rather than failing:

1. Three.js landscape → Canvas scenery
2. WebGPU actors → WebGL actors → procedural `ActorMesh` → Canvas sprites
3. Rapier physics → built-in landing sweep

The Canvas renderer is always the composition target. The WebGL landscape is drawn offscreen and composited, and the actor stage is a separate transparent canvas so actors can sit correctly between rocks, flames, mist, and death effects.

### Audio

The game loads `public/audio/echoes-in-the-rain.mp3` once and loops it in Web Audio. The score settings in `src/game/config.ts` control the track, playback gain and loop end. Jump, landing, and milestone effects are synthesized oscillators. Dragon sleep and attack voices are synthesized per nest, spatialized by distance and direction, and aligned to the same wake/fire clock used by the animation and hit detection. Fall wind opens up as fall speed increases. Everything stops on pause, mute, hidden tab, or death.

## Testing

```bash
npm test
```

The suite uses `node:test` and covers the deterministic parts of the game:

- movement, gravity, coyote time, jump buffering, and jump counts across frame rates
- terrain determinism, streaming boundaries, nest distribution, and mountain shape coverage
- Rapier and built-in landing paths, rock dip, debris, and rebasing
- root grabbing, swinging, climbing, sliding, and nest wake on pull-up
- dragon wake timing, fire reach, aiming, turning, growth, and sleep cycles
- cliff/root/water mesh geometry and GPU resource release
- actor pose bounds and GLB joint order
- score scheduling, dragon audio envelopes, wind levels, and gzip loading

Rendering modules are browser-only at import time, so tests target the simulation and mesh-building paths instead of the DOM renderers.

## Asset pipeline

- `gameAssets` converts PNG atlases to lossless WebP at build time and verifies pixel identity before emitting them. In development the game loads the original PNGs.
- GLBs and the score are gzipped at build time; `loadBinary` handles hosts that already sent `Content-Encoding: gzip`.
- `gameBundles` imports Three's modular entry, embeds only the shader chunks the game uses, and points Rapier at a hashed WASM asset instead of its duplicated inline copy.
- `npm run models` regenerates the two self-contained GLB skins from `climberModel.ts` and `dragonModel.ts`.
- `scripts/score.mjs` renders the unused Cloudborne track offline with FFmpeg.

## Conventions

See `AGENTS.md`. In short:

- Keep React UI and input in the app layer; keep simulation, terrain, drawing, and audio under `src/game`.
- Share tuning values through `config.ts`.
- Preserve seeded generation, update order, jump timing, collision surfaces, root motion, and dragon behavior.
- Preserve rendering detail and Canvas fallbacks; do not reduce quality to hit a performance target.
- Measure before and after optimizing, reuse stable data, bound caches, and release GPU resources.
- Run `npm run lint`, `npm test`, and `npm run build` after changes, and add focused regression tests.

## Credits

- "Echoes in the Rain" from [ElevenLabs Adventure](https://elevenlabs.io/music/adventure), track 11. The library FAQ permits commercial use of its pregenerated samples and describes them as royalty-free with no copyright claimed. See `public/audio/credits.txt` for the source and file hash.
- Former score "Exploration Theme" by Cleyton Kauffman — [SoundCloud](https://soundcloud.com/cleytonkauffman), [OpenGameArt](https://opengameart.org/content/exploration-theme), CC0 1.0. Excluded from production.
- Built with [React](https://react.dev), [Three.js](https://threejs.org), [Rapier](https://rapier.rs), [Vite](https://vite.dev), and [Tailwind CSS](https://tailwindcss.com).

Third-party license notices are emitted to `third-party-licenses.md` in the production build. This repository does not currently include a project license file.
