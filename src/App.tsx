import { advanceDeath } from './game/death';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio';
import {
  createInitialWorld,
  getHudSnapshot,
  stepAmbientTitle,
  stepWorld,
} from './game/engine';
import { renderWorld } from './game/renderer';
import { renderRatio } from './game/resolution';
import type { LandingPhysics } from './game/landingPhysics';
import type { ThreeLandscape } from './game/threeLandscape';
import type { GamePhase, HudSnapshot, WorldState } from './game/types';

const BEST_STORAGE_KEY = 'skybound_best_height_v1';
const MUSIC_KEY = 'skybound_music_volume';

function readMusicVolume() {
  try {
    const level=Number(window.localStorage.getItem(MUSIC_KEY) ?? 50);
    return Number.isFinite(level) ? Math.max(0,Math.min(100,level)) : 50;
  } catch {
    return 50;
  }
}

function readStoredBest(): number {
  try {
    const raw = window.localStorage.getItem(BEST_STORAGE_KEY);
    const parsed = Number(raw || 0);
    return Number.isFinite(parsed) && parsed > 0 ? Math.round(parsed) : 0;
  } catch {
    return 0;
  }
}

function saveStoredBest(value: number): void {
  try {
    window.localStorage.setItem(BEST_STORAGE_KEY, String(Math.round(value)));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export default function App() {
  const [initialBest] = useState(readStoredBest);
  const [phase, setPhase] = useState<GamePhase>(() =>
    typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('autostart') === '1'
      ? 'playing' : 'title'
  );
  const [muted, setMuted] = useState<boolean>(false);
  const [musicVolume,setMusicVolume]=useState(readMusicVolume);
  useEffect(()=>{
    soundEngine.setMusicVolume(musicVolume/100);
    try {
      window.localStorage.setItem(MUSIC_KEY,String(musicVolume));
    } catch {
      // Keep the session setting when storage is unavailable.
    }
  },[musicVolume]);
  const [milestoneBanner, setMilestoneBanner] = useState<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    currentMeters: 0,
    bestMeters: initialBest,
    status: 'Climbing',
    fallSpeedRatio: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const landscapeRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  // HUD changes re-render App frequently. Only generate terrain for a new run.
  const worldRef = useRef<WorldState>(null!);
  if (!worldRef.current) {
    worldRef.current = createInitialWorld(
      typeof window !== 'undefined' ? window.innerWidth : 1280,
      typeof window !== 'undefined' ? window.innerHeight : 800,
      initialBest
    );
  }
  const wakeRenderer = useRef<() => void>(()=>{});

  const keysHeldRef = useRef<Set<string>>(new Set());
  const grabQueuedRef=useRef(false);
  const touchInputRef = useRef({
    grab:false, climb:false, descend:false,
    left: false,
    right: false,
    jump: false,
  });
  const jumpQueuedRef = useRef<boolean>(false);
  const lastHudRef = useRef<HudSnapshot>(hud);
  const milestoneTimerRef = useRef<number | null>(null);

  const syncBodyState = useCallback((nextPhase: GamePhase) => {
    if (nextPhase !== 'dying') soundEngine.stop();
    if (nextPhase === 'playing') soundEngine.unlock();
    phaseRef.current = nextPhase;
    wakeRenderer.current();
    setPhase(nextPhase);
    document.body.dataset.state = nextPhase;
  }, []);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  const clearInputs = useCallback(() => {
    keysHeldRef.current.clear();
    touchInputRef.current.left = false;
    touchInputRef.current.right = false;
    touchInputRef.current.jump = false;
    grabQueuedRef.current=false;
    touchInputRef.current.grab=false;
    touchInputRef.current.climb=false;
    touchInputRef.current.descend=false;
    jumpQueuedRef.current = false;
  }, []);

  const syncHudNow = useCallback((world: WorldState) => {
    const next = getHudSnapshot(world);
    lastHudRef.current = next;
    setHud(next);
  }, []);

  const startGame = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    if (phaseRef.current === 'title') {
      const w = canvasRef.current?.clientWidth || window.innerWidth;
      const h = canvasRef.current?.clientHeight || window.innerHeight;
      const best = Math.max(readStoredBest(), worldRef.current.bestMeters);
      worldRef.current = createInitialWorld(w, h, best);
      syncHudNow(worldRef.current);
    }
    syncBodyState('playing');
    canvasRef.current?.focus();
  }, [clearInputs, syncBodyState, syncHudNow]);

  const restartRun = useCallback(() => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    clearInputs();
    const w = canvasRef.current?.clientWidth || window.innerWidth;
    const h = canvasRef.current?.clientHeight || window.innerHeight;
    const best = Math.max(readStoredBest(), worldRef.current.bestMeters);
    worldRef.current = createInitialWorld(w, h, best);
    setMilestoneBanner(null);
    syncHudNow(worldRef.current);
    syncBodyState('playing');
    canvasRef.current?.focus();
  }, [clearInputs, syncBodyState, syncHudNow]);

  const togglePause = useCallback(() => {
    if (phaseRef.current === 'playing') {
      clearInputs();
      syncBodyState('paused');
    } else if (phaseRef.current === 'paused') {
      clearInputs();
      syncBodyState('playing');
      canvasRef.current?.focus();
    }
  }, [clearInputs, syncBodyState]);

  const returnToTitle = useCallback(() => {
    clearInputs();
    const w = canvasRef.current?.clientWidth || window.innerWidth;
    const h = canvasRef.current?.clientHeight || window.innerHeight;
    const best = Math.max(readStoredBest(), worldRef.current.bestMeters);
    worldRef.current = createInitialWorld(w, h, best);
    setMilestoneBanner(null);
    syncHudNow(worldRef.current);
    syncBodyState('title');
  }, [clearInputs, syncBodyState, syncHudNow]);

  const handleToggleMute = useCallback(() => {
    const nextMuted = soundEngine.toggleMuted();
    setMuted(nextMuted);
  }, []);

  // Keyboard bindings
  useEffect(() => {
    const unlockAudio = () => {
      if (phaseRef.current === 'playing') soundEngine.unlockOnInput();
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement && e.code.startsWith('Arrow')) return;
      unlockAudio();
      if (
        e.code === 'ArrowUp' ||
        e.code === 'ArrowDown' ||
        e.code === 'ArrowLeft' ||
        e.code === 'ArrowRight' ||
        e.code === 'Space'
      ) {
        e.preventDefault();
      }

      if (phaseRef.current === 'title') {
        if (e.code === 'Enter' || e.code === 'Space') {
          startGame();
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (!e.repeat) togglePause();
        return;
      }

      if (e.code === 'KeyM' && !e.repeat) {
        handleToggleMute();
        return;
      }

      if (e.code === 'KeyR' && !e.repeat) {
        restartRun();
        return;
      }

      if (phaseRef.current !== 'playing') return;

      if (
        (e.code === 'Space' || (!worldRef.current.player.grip && (e.code === 'ArrowUp' || e.code === 'KeyW'))) &&
        !e.repeat && !keysHeldRef.current.has(e.code)
      ) {
        jumpQueuedRef.current = true;
      }
      if(e.code==='KeyE' && !e.repeat) grabQueuedRef.current=true;
      keysHeldRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onBlur = () => {
      clearInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) {
        clearInputs();
        soundEngine.stop();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('pointerdown', unlockAudio);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('pointerdown', unlockAudio);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, [clearInputs, handleToggleMute, restartRun, startGame, togglePause]);

  // Canvas resize + 60fps simulation & render loop (mounted once)
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const background = landscapeRef.current!;
    // null while loading, undefined when Canvas is the selected renderer.
    let landscape: ThreeLandscape | undefined | null = null;
    let disposed = false;
    let physics: LandingPhysics | undefined;
    import('./game/landingPhysics').then(module => module.createLandingPhysics()).then(engine => {
      if (disposed) engine.dispose();
      else physics = engine;
    }).catch(error => console.warn('Using built-in landing physics', error));
    // Let the game start immediately, including on devices without WebGL 2.
    import('./game/threeLandscape').then(({ createLandscape }) => {
      if (!disposed) landscape = createLandscape(background);
    }).catch(error => {
      landscape = undefined;
      console.warn('Using Canvas scenery', error);
    });

    let rafId: number | undefined;
    let lastTime = performance.now();
    const scheduleFrame = () => {
      if (!disposed && rafId === undefined && !document.hidden) {
        rafId = window.requestAnimationFrame(frame);
      }
    };
    const wake = () => {
      lastTime = performance.now();
      scheduleFrame();
    };
    wakeRenderer.current = wake;
    let width = window.innerWidth;
    let height = window.innerHeight;

    const viewport = window.visualViewport;
    const applySize = () => {
      const rect = canvas.getBoundingClientRect();
      width = Math.max(320, Math.round(rect.width || window.innerWidth));
      height = Math.max(320, Math.round(rect.height || window.innerHeight));
      const dpr = renderRatio(width,height,window.devicePixelRatio || 1,viewport?.scale ?? 1);
      const pixelsX = Math.floor(width*dpr), pixelsY = Math.floor(height*dpr);
      if (canvas.width !== pixelsX) canvas.width = pixelsX;
      if (canvas.height !== pixelsY) canvas.height = pixelsY;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.imageSmoothingQuality = 'high';
      worldRef.current.viewportWidth = width;
      worldRef.current.viewportHeight = height;
      scheduleFrame();
    };

    const observer = new ResizeObserver(applySize);
    observer.observe(canvas);
    window.addEventListener('resize',applySize);
    viewport?.addEventListener('resize',applySize);

    const frame = (now: number) => {
      rafId = undefined;
      if (disposed || document.hidden) return;
      const rawDt = Math.max(0,now - lastTime) / 1000;
      lastTime = now;
      const world = worldRef.current;

      if (phaseRef.current === 'title') {
        stepAmbientTitle(world, rawDt);
      } else if (phaseRef.current === 'playing') {
        const keys = keysHeldRef.current;
        const touch = touchInputRef.current;
        const input = {
          left: keys.has('ArrowLeft') || keys.has('KeyA') || touch.left,
          right: keys.has('ArrowRight') || keys.has('KeyD') || touch.right,
          jumpHeld:
            keys.has('Space') ||
            keys.has('ArrowUp') ||
            keys.has('KeyW') ||
            touch.jump,
          jumpJustPressed: jumpQueuedRef.current,
          grabPressed:grabQueuedRef.current,
          grabHeld:keys.has('KeyE') || touch.grab,
          climb:keys.has('ArrowUp') || keys.has('KeyW') || touch.climb,
          descend:keys.has('ArrowDown') || keys.has('KeyS') || touch.descend,
        };
        jumpQueuedRef.current = false;
        grabQueuedRef.current=false;

        const events = stepWorld(world, input, rawDt, Math.random, physics);
        soundEngine.sync(world);

        if (events.jumped) {
          soundEngine.playJump();
        }
        if (events.landedImpact > 0) {
          soundEngine.playLand(events.landedImpact);
        }
        if (events.newBestReached) {
          saveStoredBest(world.bestMeters);
        }
        if (events.milestoneMeters !== null) {
          soundEngine.playMilestone();
          setMilestoneBanner(events.milestoneMeters);
          if (milestoneTimerRef.current !== null) {
            window.clearTimeout(milestoneTimerRef.current);
          }
          milestoneTimerRef.current = window.setTimeout(() => {
            setMilestoneBanner(null);
          }, 2200);
        }

        if (world.dead) {
          clearInputs();
          syncBodyState('dying');
        }
        const nextHud = getHudSnapshot(world);
        const prevHud = lastHudRef.current;
        if (
          nextHud.currentMeters !== prevHud.currentMeters ||
          nextHud.bestMeters !== prevHud.bestMeters ||
          nextHud.status !== prevHud.status
        ) {
          lastHudRef.current = nextHud;
          setHud(nextHud);
        }
      } else if (phaseRef.current === 'dying') {
        if (advanceDeath(world, rawDt)) syncBodyState('dead');
        else soundEngine.sync(world);
      }
      renderWorld(ctx, world, width, height, landscape);

      if (phaseRef.current !== 'paused' && phaseRef.current !== 'dead') {
        scheduleFrame();
      }
    };

    applySize();
    document.addEventListener('visibilitychange',wake);

    return () => {
      disposed = true;
      landscape?.dispose();
      physics?.dispose();
      document.removeEventListener('visibilitychange',wake);
      if (rafId !== undefined) window.cancelAnimationFrame(rafId);
      soundEngine.stop();
      observer.disconnect();
      window.removeEventListener('resize',applySize);
      viewport?.removeEventListener('resize',applySize);
      if (milestoneTimerRef.current !== null) {
        window.clearTimeout(milestoneTimerRef.current);
      }
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e1e36]">
      <canvas ref={landscapeRef} aria-hidden="true" className="pointer-events-none absolute inset-0 h-full w-full" />
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="relative block h-full w-full outline-none"
      />

      {/* Active Gameplay HUD */}
      {(phase === 'playing' || phase === 'paused') && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 min-[380px]:p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            {/* Top-left height & best telemetry */}
            <div className="flex min-w-0 items-baseline gap-3 min-[380px]:gap-5 sm:gap-9 hud-text-shadow">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] text-sky-100/80 uppercase">
                  Height
                </div>
                <div
                  data-testid="current-height"
                  className="font-mono-num whitespace-nowrap text-lg font-bold leading-none text-white min-[380px]:text-2xl sm:text-4xl"
                >
                  {hud.currentMeters} m
                </div>
              </div>

              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] text-amber-200/80 uppercase">
                  Best
                </div>
                <div
                  data-testid="best-height"
                  className="font-mono-num whitespace-nowrap text-base font-bold leading-none text-amber-300 min-[380px]:text-xl sm:text-3xl"
                >
                  {hud.bestMeters} m
                </div>
              </div>

              <div className="hidden sm:block">
                <div className="text-[11px] font-semibold tracking-[0.14em] text-sky-100/75 uppercase">
                  State
                </div>
                <div
                  data-testid="explorer-status"
                  className={`text-sm font-semibold tracking-wide ${
                    hud.status === 'Freefall'
                      ? 'text-amber-300'
                      : 'text-sky-50'
                  }`}
                >
                  {hud.status}
                </div>
              </div>
            </div>

            {/* Top-right compact square utility icon buttons */}
            <div className="pointer-events-auto flex items-center gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-900/75 text-white transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
                title="Mute [M]"
              >
                {muted ? (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <line x1="23" y1="9" x2="17" y2="15" />
                    <line x1="17" y1="9" x2="23" y2="15" />
                  </svg>
                ) : (
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M11 5L6 9H2v6h4l5 4V5z" />
                    <path d="M15.54 8.46a5 5 0 0 1 0 7.07" />
                    <path d="M19.07 4.93a10 10 0 0 1 0 14.14" />
                  </svg>
                )}
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart climb (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  restartRun();
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-900/75 text-white transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
                title="Restart [R]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
                  <path d="M3 3v5h5" />
                </svg>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game (P)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                className="flex h-10 w-10 items-center justify-center rounded-lg border border-white/20 bg-slate-900/75 text-white transition-colors hover:bg-slate-800/90 focus-visible:outline-2 focus-visible:outline-amber-400"
                title="Pause [P]"
              >
                <svg viewBox="0 0 24 24" className="h-5 w-5" fill="currentColor">
                  <rect x="6" y="5" width="4" height="14" rx="1" />
                  <rect x="14" y="5" width="4" height="14" rx="1" />
                </svg>
              </button>
            </div>
          </div>

          {/* Altitude milestone banner */}
          {milestoneBanner !== null && phase === 'playing' && (
            <div className="pointer-events-none absolute top-1/4 self-center hud-text-shadow text-center">
              <div className="font-display text-2xl font-bold tracking-tight text-amber-200 sm:text-3xl">
                {milestoneBanner} m Altitude Reached
              </div>
            </div>
          )}

          {phase==='playing' && ['Hanging','Swinging','Scaling'].includes(hud.status) && (
            <div className="hidden self-center rounded-full bg-slate-950/75 px-5 py-2 text-sm font-medium text-white md:block [@media(any-pointer:coarse)]:hidden">
              ← → Swing · ↑ ↓ Climb · Space Jump · E Drop
            </div>
          )}
          {/* Keep controls available on rotated phones and tablets. */}
          {phase === 'playing' && (
            <div className="pointer-events-auto absolute inset-x-3 bottom-3 flex items-end justify-between min-[380px]:inset-x-5 min-[380px]:bottom-5 md:hidden [@media(any-pointer:coarse)]:flex">
              <div className="flex gap-2 sm:gap-3">
                <button
                  type="button"
                  aria-label="Move left"
                  onPointerDown={() => {
                    touchInputRef.current.left = true;
                  }}
                  onPointerUp={() => {
                    touchInputRef.current.left = false;
                  }}
                  onPointerLeave={() => {
                    touchInputRef.current.left = false;
                  }}
                  onPointerCancel={() => {
                    touchInputRef.current.left = false;
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/25 bg-slate-900/65 text-white active:scale-95"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M15 18l-6-6 6-6" />
                  </svg>
                </button>
                <button
                  type="button"
                  aria-label="Move right"
                  onPointerDown={() => {
                    touchInputRef.current.right = true;
                  }}
                  onPointerUp={() => {
                    touchInputRef.current.right = false;
                  }}
                  onPointerLeave={() => {
                    touchInputRef.current.right = false;
                  }}
                  onPointerCancel={() => {
                    touchInputRef.current.right = false;
                  }}
                  className="flex h-14 w-14 items-center justify-center rounded-xl border border-white/25 bg-slate-900/65 text-white active:scale-95"
                >
                  <svg viewBox="0 0 24 24" className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                    <path d="M9 18l6-6-6-6" />
                  </svg>
                </button>
              </div>

              <div className="flex items-end gap-1 sm:gap-2">
                <div className="flex flex-col gap-2">
                  {(['climb','descend','grab'] as const).map(action=>(
                    <button key={action} type="button"
                      className="h-11 w-16 touch-none rounded-xl border border-white/30 bg-slate-900/75 text-xs font-bold text-white active:bg-teal-700"
                      onPointerDown={e=>{
                        e.currentTarget.setPointerCapture(e.pointerId);
                        touchInputRef.current[action]=true;
                        if(action==='grab') grabQueuedRef.current=true;
                      }}
                      onLostPointerCapture={()=>{touchInputRef.current[action]=false;}}
                    >
                      {action==='climb'?'Climb ↑':action==='descend'?'Slide ↓':
                        ['Hanging','Swinging','Scaling'].includes(hud.status)?'Drop':'Grab'}
                    </button>
                  ))}
                </div>
              <button
                type="button"
                aria-label="Jump"
                onPointerDown={() => {
                  touchInputRef.current.jump = true;
                  jumpQueuedRef.current = true;
                }}
                onPointerUp={() => {
                  touchInputRef.current.jump = false;
                }}
                onPointerLeave={() => {
                  touchInputRef.current.jump = false;
                }}
                onPointerCancel={() => {
                  touchInputRef.current.jump = false;
                }}
                className="flex h-16 w-16 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-500/90 text-sm font-bold text-slate-950 active:scale-95 sm:w-20"
              >
                Jump
              </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Diegetic Title Screen Overlay */}
      {phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-10 sm:py-14 [@media(max-height:480px)]:py-3">
          <div className="flex flex-col items-center text-center mt-2 sm:mt-4">
            {/* Bespoke SVG Explorer Crest Emblem */}
            <svg
              viewBox="0 0 120 56"
              className="mb-3 h-12 w-28 drop-shadow-[0_3px_10px_rgba(12,24,44,0.45)] [@media(max-height:480px)]:hidden"
              aria-hidden="true"
            >
              <path
                d="M12 44 L38 14 L56 32 L74 10 L108 44 Z"
                fill="rgba(255,255,255,0.18)"
                stroke="#f8fafc"
                strokeWidth="2.2"
                strokeLinejoin="round"
              />
              <path
                d="M38 14 L46 24 L38 22 L31 25 Z"
                fill="#fbbf24"
              />
              <path
                d="M74 10 L83 22 L74 19 L66 23 Z"
                fill="#fbbf24"
              />
              <circle cx="60" cy="44" r="3" fill="#f8fafc" />
            </svg>

            <h1 className="font-display text-5xl font-extrabold tracking-tight text-white hud-text-shadow sm:text-6xl [@media(max-height:480px)]:text-4xl">
              HeavenFall
            </h1>
            <p className="mt-2 max-w-md text-base font-medium text-sky-50/90 hud-text-shadow">
              Climb the floating islands. Landing near a sleeping dragon wakes it. Jump over its fire to survive.
            </p>

            {hud.bestMeters > 0 && (
              <div className="mt-3 text-sm font-semibold text-amber-200 hud-text-shadow">
                Personal Best <span aria-hidden="true">·</span>{' '}
                <span className="font-mono-num">{hud.bestMeters} m</span>
              </div>
            )}

            <div className="pointer-events-auto mt-7 [@media(max-height:480px)]:mt-3">
              <button
                type="button"
                data-start="true"
                onClick={startGame}
                className="rounded-lg bg-amber-400 px-8 py-3.5 text-base font-bold text-slate-950 shadow-lg transition-transform duration-150 hover:bg-amber-300 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white"
              >
                Start Climb
              </button>
            </div>
          </div>

          <div className="text-center text-xs font-semibold tracking-wide text-slate-900/90 sm:text-sm [@media(any-pointer:coarse)]:hidden">
            ← → Move · ↑ or Space Jump up to 3 times · P Pause
            <div className="mt-1">E Grab or drop a root · ← → Swing · ↑ ↓ Climb · Space Jump off</div>
          </div>
        </div>
      )}

      {/* Paused Modal */}
      {(phase === 'paused' || phase === 'dead') && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-heading"
            className="max-h-full w-full max-w-sm overflow-y-auto rounded-xl border border-slate-700/80 bg-[#10213a] p-7 text-slate-100 shadow-2xl"
          >
            <h2
              id="pause-heading"
              className="font-display text-3xl font-bold text-white"
            >
              {phase === 'dead' ? 'Game Over' : 'Climb Paused'}
            </h2>

            {phase === 'dead' && (
              <p className="mt-2 text-sm text-orange-200">Caught in dragon fire. Jump when the dragon wakes to clear the flames.</p>
            )}
            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-700/70 py-4">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                  {phase === 'dead' ? 'Run peak' : 'Current Height'}
                </div>
                <div className="font-mono-num mt-1 text-2xl font-bold text-white">
                  {phase === 'dead' ? worldRef.current.peakMeters : hud.currentMeters} m
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                  Best Height
                </div>
                <div className="font-mono-num mt-1 text-2xl font-bold text-amber-300">
                  {hud.bestMeters} m
                </div>
              </div>
            </div>

            <div className="mt-5 flex items-center gap-3 text-sm">
              <label htmlFor="music-volume" className="font-medium text-sky-100">Music</label>
              <input id="music-volume" type="range" min={0} max={100} step={1}
                value={musicVolume} onChange={e=>setMusicVolume(e.currentTarget.valueAsNumber)}
                className="h-6 min-w-0 flex-1 cursor-pointer accent-amber-400" />
              <output htmlFor="music-volume" className="w-11 text-right tabular-nums text-amber-200">
                {musicVolume}%
              </output>
            </div>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={phase === 'dead' ? restartRun : togglePause}
                className="w-full rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white"
              >
                {phase === 'dead' ? 'Try Again [R]' : 'Resume Climb'}
              </button>
              {phase === 'paused' && <button
                type="button"
                onClick={restartRun}
                className="w-full rounded-lg border border-slate-600 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-white"
              >
                Restart From 0 m
              </button>}
              <button
                type="button"
                onClick={returnToTitle}
                className="w-full rounded-lg px-5 py-2 text-sm font-medium text-slate-300 transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-white"
              >
                Title Screen
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
