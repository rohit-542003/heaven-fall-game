import { advanceDeath } from './game/death';
import { useCallback, useEffect, useRef, useState } from 'react';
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
import { PauseScreen } from './ui/PauseScreen';
import { TitleScreen } from './ui/TitleScreen';
import {
  ChevronLeftIcon,
  ChevronRightIcon,
  CrownIcon,
  MutedIcon,
  PauseIcon,
  PeakIcon,
  RestartIcon,
  SpeakerIcon,
} from './ui/icons';
import { KeyCap } from './ui/KeyCap';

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
          <div className="flex items-start justify-between gap-2 sm:gap-4">
            {/* Top-left telemetry */}
            <div className="hud-panel flex min-w-0 items-stretch">
              <span className="w-1 shrink-0 bg-amber-400" />
              <div className="flex items-center gap-2 px-2.5 py-2 min-[380px]:gap-2.5 min-[380px]:px-3 sm:gap-3 sm:px-4 sm:py-2.5">
                <span className="hidden h-7 w-7 shrink-0 items-center justify-center bg-amber-400 text-[#081120] [clip-path:polygon(0_0,100%_0,100%_72%,72%_100%,0_100%)] min-[380px]:flex">
                  <PeakIcon className="h-4 w-4" />
                </span>
                <div>
                  <div className="hud-label text-sky-100/60">Height</div>
                  <div
                    data-testid="current-height"
                    className="font-mono-num whitespace-nowrap text-base font-bold leading-none text-white min-[380px]:text-xl sm:text-3xl"
                  >
                    {hud.currentMeters} m
                  </div>
                </div>
              </div>

              <div className="my-2 w-px bg-white/10" />

              <div className="flex items-center gap-2 px-2.5 py-2 min-[380px]:gap-2.5 min-[380px]:px-3 sm:gap-3 sm:px-4 sm:py-2.5">
                <span className="hidden h-7 w-7 shrink-0 items-center justify-center border border-amber-300/35 text-amber-300 [clip-path:polygon(0_0,100%_0,100%_72%,72%_100%,0_100%)] min-[380px]:flex">
                  <CrownIcon className="h-4 w-4" />
                </span>
                <div>
                  <div className="hud-label text-amber-200/65">Best</div>
                  <div
                    data-testid="best-height"
                    className="font-mono-num whitespace-nowrap text-sm font-bold leading-none text-amber-300 min-[380px]:text-lg sm:text-2xl"
                  >
                    {hud.bestMeters} m
                  </div>
                </div>
              </div>

              <div className="my-2 hidden w-px bg-white/10 sm:block" />

              <div className="hidden items-center px-4 py-2.5 sm:flex">
                <div>
                  <div className="hud-label text-sky-100/55">State</div>
                  <div
                    data-testid="explorer-status"
                    className={`flex items-center gap-1.5 font-display text-lg font-bold uppercase leading-none tracking-[0.04em] ${
                      hud.status === 'Freefall' ? 'text-amber-300' : 'text-sky-50'
                    }`}
                  >
                    <span
                      className={`h-1.5 w-1.5 rounded-full ${
                        hud.status === 'Freefall' ? 'bg-amber-300' : 'bg-sky-300'
                      }`}
                    />
                    {hud.status}
                  </div>
                </div>
              </div>
            </div>

            {/* Top-right utility actions */}
            <div className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                tabIndex={-1}
                aria-label={muted ? 'Unmute audio (M)' : 'Mute audio (M)'}
                onClick={(e) => {
                  e.currentTarget.blur();
                  handleToggleMute();
                }}
                className="hud-action h-9 w-9 sm:h-10 sm:w-10"
                title="Mute [M]"
              >
                {muted ? (
                  <MutedIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                ) : (
                  <SpeakerIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                )}
                <span className="hud-key" aria-hidden="true">M</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Restart climb (R)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  restartRun();
                }}
                className="hud-action h-9 w-9 sm:h-10 sm:w-10"
                title="Restart [R]"
              >
                <RestartIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="hud-key" aria-hidden="true">R</span>
              </button>

              <button
                type="button"
                tabIndex={-1}
                aria-label="Pause game (P)"
                onClick={(e) => {
                  e.currentTarget.blur();
                  togglePause();
                }}
                className="hud-action h-9 w-9 sm:h-10 sm:w-10"
                title="Pause [P]"
              >
                <PauseIcon className="h-4 w-4 sm:h-5 sm:w-5" />
                <span className="hud-key" aria-hidden="true">P</span>
              </button>
            </div>
          </div>

          {/* Altitude milestone toast */}
          {milestoneBanner !== null && phase === 'playing' && (
            <div className="pointer-events-none absolute left-1/2 top-[20%] -translate-x-1/2 text-center">
              <div className="hud-toast min-w-[15rem] px-5 py-3 sm:min-w-[19rem] sm:px-7 sm:py-3.5">
                <div className="hud-label text-amber-300">Milestone Reached</div>
                <div className="mt-1 flex items-baseline justify-center gap-1.5">
                  <span className="font-mono-num text-2xl font-bold leading-none text-white sm:text-4xl">
                    {milestoneBanner}
                  </span>
                  <span className="font-display text-lg font-bold uppercase tracking-[0.04em] text-amber-200 sm:text-2xl">
                    m Altitude
                  </span>
                </div>
              </div>
            </div>
          )}

          {phase==='playing' && ['Hanging','Swinging','Scaling'].includes(hud.status) && (
            <div className="hud-chip hidden self-center px-4 py-2 md:block [@media(any-pointer:coarse)]:hidden">
              <div className="flex items-center gap-3 text-[10.5px] font-bold uppercase tracking-[0.14em] text-sky-100/80">
                <span className="inline-flex items-center gap-1">
                  <KeyCap light>←</KeyCap>
                  <KeyCap light>→</KeyCap>
                  Swing
                </span>
                <span className="h-3 w-px bg-white/15" />
                <span className="inline-flex items-center gap-1">
                  <KeyCap light>↑</KeyCap>
                  <KeyCap light>↓</KeyCap>
                  Climb
                </span>
                <span className="h-3 w-px bg-white/15" />
                <span className="inline-flex items-center gap-1">
                  <KeyCap light>Space</KeyCap>
                  Jump
                </span>
                <span className="h-3 w-px bg-white/15" />
                <span className="inline-flex items-center gap-1">
                  <KeyCap light>E</KeyCap>
                  Drop
                </span>
              </div>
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
                  className="hud-touch h-14 w-14"
                >
                  <ChevronLeftIcon className="h-6 w-6" />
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
                  className="hud-touch h-14 w-14"
                >
                  <ChevronRightIcon className="h-6 w-6" />
                </button>
              </div>

              <div className="flex items-end gap-1 sm:gap-2">
                <div className="flex flex-col gap-2">
                  {(['climb','descend','grab'] as const).map(action=>(
                    <button key={action} type="button"
                      className="hud-touch h-11 w-16 font-display text-[11px] font-bold uppercase tracking-[0.08em]"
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
                className="hud-touch hud-touch--jump h-16 w-16 font-display text-base font-extrabold uppercase tracking-[0.08em] sm:w-20"
              >
                Jump
              </button>
              </div>
            </div>
          )}
        </div>
      )}


      {/* Title screen */}
      {phase === 'title' && (
        <TitleScreen bestMeters={hud.bestMeters} onStart={startGame} />
      )}

      {/* Pause / Game Over takeover */}
      {(phase === 'paused' || phase === 'dead') && (
        <PauseScreen
          dead={phase === 'dead'}
          currentMeters={hud.currentMeters}
          peakMeters={worldRef.current.peakMeters}
          bestMeters={hud.bestMeters}
          musicVolume={musicVolume}
          onMusicVolumeChange={setMusicVolume}
          onResumeToggle={togglePause}
          onRestart={restartRun}
          onTitle={returnToTitle}
        />
      )}
    </main>
  );
}
