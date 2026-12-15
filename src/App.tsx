import React, { useCallback, useEffect, useRef, useState } from 'react';
import { soundEngine } from './game/audio';
import {
  createInitialWorld,
  getHudSnapshot,
  stepAmbientTitle,
  stepWorld,
} from './game/engine';
import { renderWorld } from './game/renderer';
import type { GamePhase, HudSnapshot, WorldState } from './game/types';

const BEST_STORAGE_KEY = 'skybound_best_height_v1';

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
  const initialBest = readStoredBest();
  const initialAutostart =
    typeof window !== 'undefined' &&
    new URLSearchParams(window.location.search).get('autostart') === '1';

  const [phase, setPhase] = useState<GamePhase>(
    initialAutostart ? 'playing' : 'title'
  );
  const [muted, setMuted] = useState<boolean>(false);
  const [milestoneBanner, setMilestoneBanner] = useState<number | null>(null);
  const [hud, setHud] = useState<HudSnapshot>({
    currentMeters: 0,
    bestMeters: initialBest,
    status: 'Climbing',
    fallSpeedRatio: 0,
  });

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const phaseRef = useRef<GamePhase>(phase);
  const worldRef = useRef<WorldState>(
    createInitialWorld(
      typeof window !== 'undefined' ? window.innerWidth : 1280,
      typeof window !== 'undefined' ? window.innerHeight : 800,
      initialBest
    )
  );

  const keysHeldRef = useRef<Set<string>>(new Set());
  const touchInputRef = useRef<{ left: boolean; right: boolean; jump: boolean }>({
    left: false,
    right: false,
    jump: false,
  });
  const jumpQueuedRef = useRef<boolean>(false);
  const lastHudRef = useRef<HudSnapshot>(hud);
  const milestoneTimerRef = useRef<number | null>(null);

  const syncBodyState = useCallback((nextPhase: GamePhase) => {
    phaseRef.current = nextPhase;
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
    const onKeyDown = (e: KeyboardEvent) => {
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
        (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') &&
        !keysHeldRef.current.has(e.code)
      ) {
        jumpQueuedRef.current = true;
      }
      keysHeldRef.current.add(e.code);
    };

    const onKeyUp = (e: KeyboardEvent) => {
      keysHeldRef.current.delete(e.code);
    };

    const onBlur = () => {
      clearInputs();
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearInputs();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    document.addEventListener('visibilitychange', onVisibilityChange);

    return () => {
      window.removeEventListener('keydown', onKeyDown);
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

    let width = window.innerWidth;
    let height = window.innerHeight;

    const applySize = () => {
      const rect = canvas.getBoundingClientRect();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = Math.max(320, Math.round(rect.width || window.innerWidth));
      height = Math.max(320, Math.round(rect.height || window.innerHeight));
      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      worldRef.current.viewportWidth = width;
      worldRef.current.viewportHeight = height;
    };

    applySize();
    const observer = new ResizeObserver(applySize);
    observer.observe(canvas);

    let rafId = 0;
    let lastTime = performance.now();

    const frame = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const world = worldRef.current;

      if (phaseRef.current === 'title') {
        stepAmbientTitle(world, rawDt);
        renderWorld(ctx, world, width, height);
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
        };
        jumpQueuedRef.current = false;

        const events = stepWorld(world, input, rawDt);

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
        renderWorld(ctx, world, width, height);
      } else {
        // Render frozen frame once when paused and wait at a light interval for resume
        renderWorld(ctx, world, width, height);
      }

      if (phaseRef.current !== 'paused') {
        rafId = window.requestAnimationFrame(frame);
      } else {
        rafId = window.setTimeout(() => {
          rafId = window.requestAnimationFrame(frame);
        }, 180);
      }
    };

    rafId = window.requestAnimationFrame(frame);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.clearTimeout(rafId);
      observer.disconnect();
      if (milestoneTimerRef.current !== null) {
        window.clearTimeout(milestoneTimerRef.current);
      }
    };
  }, []);

  return (
    <main className="relative h-screen w-screen overflow-hidden bg-[#0e1e36]">
      <canvas
        ref={canvasRef}
        data-testid="game-canvas"
        tabIndex={0}
        className="block h-full w-full outline-none"
      />

      {/* Active Gameplay HUD */}
      {phase !== 'title' && (
        <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            {/* Top-left height & best telemetry */}
            <div className="flex items-baseline gap-7 sm:gap-9 hud-text-shadow">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.14em] text-sky-100/80 uppercase">
                  Height
                </div>
                <div
                  data-testid="current-height"
                  className="font-mono-num text-3xl font-bold leading-none text-white sm:text-4xl"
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
                  className="font-mono-num text-2xl font-bold leading-none text-amber-300 sm:text-3xl"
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
            <div className="pointer-events-none self-center hud-text-shadow text-center">
              <div className="font-display text-2xl font-bold tracking-tight text-amber-200 sm:text-3xl">
                {milestoneBanner} m Altitude Reached
              </div>
            </div>
          )}

          {/* Mobile / touch controls shown only on small touch screens */}
          {phase === 'playing' && (
            <div className="pointer-events-auto flex items-end justify-between md:hidden">
              <div className="flex gap-3">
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
                className="flex h-16 w-20 items-center justify-center rounded-xl border border-amber-300/50 bg-amber-500/90 text-sm font-bold text-slate-950 active:scale-95"
              >
                Jump
              </button>
            </div>
          )}
        </div>
      )}

      {/* Diegetic Title Screen Overlay */}
      {phase === 'title' && (
        <div className="pointer-events-none fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-10 sm:py-14">
          <div className="flex flex-col items-center text-center mt-2 sm:mt-4">
            {/* Bespoke SVG Explorer Crest Emblem */}
            <svg
              viewBox="0 0 120 56"
              className="mb-3 h-12 w-28 drop-shadow-[0_3px_10px_rgba(12,24,44,0.45)]"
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

            <h1 className="font-display text-5xl font-extrabold tracking-tight text-white hud-text-shadow sm:text-6xl">
              Skybound
            </h1>
            <p className="mt-2 max-w-md text-base font-medium text-sky-50/90 hud-text-shadow">
              Climb endlessly across drifting sky stones. Fall without limit and catch yourself on any ledge below.
            </p>

            {hud.bestMeters > 0 && (
              <div className="mt-3 text-sm font-semibold text-amber-200 hud-text-shadow">
                Personal Best <span aria-hidden="true">·</span>{' '}
                <span className="font-mono-num">{hud.bestMeters} m</span>
              </div>
            )}

            <div className="pointer-events-auto mt-7">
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

          <div className="text-center text-xs font-semibold tracking-wide text-slate-900/90 sm:text-sm">
            A / D or Left / Right to Move <span aria-hidden="true">·</span> Space or Up Arrow to Jump <span aria-hidden="true">·</span> P to Pause
          </div>
        </div>
      )}

      {/* Paused Modal */}
      {phase === 'paused' && (
        <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/60 p-6">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="pause-heading"
            className="w-full max-w-sm rounded-xl border border-slate-700/80 bg-[#10213a] p-7 text-slate-100 shadow-2xl"
          >
            <h2
              id="pause-heading"
              className="font-display text-3xl font-bold text-white"
            >
              Climb Paused
            </h2>

            <div className="mt-5 grid grid-cols-2 gap-4 border-y border-slate-700/70 py-4">
              <div>
                <div className="text-[11px] font-semibold tracking-[0.12em] text-slate-400 uppercase">
                  Current Height
                </div>
                <div className="font-mono-num mt-1 text-2xl font-bold text-white">
                  {hud.currentMeters} m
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

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="w-full rounded-lg bg-amber-400 px-5 py-3 text-sm font-bold text-slate-950 transition-colors hover:bg-amber-300 focus-visible:outline-2 focus-visible:outline-white"
              >
                Resume Climb
              </button>
              <button
                type="button"
                onClick={restartRun}
                className="w-full rounded-lg border border-slate-600 bg-slate-800/80 px-5 py-2.5 text-sm font-semibold text-slate-100 transition-colors hover:bg-slate-700 focus-visible:outline-2 focus-visible:outline-white"
              >
                Restart From 0 m
              </button>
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
