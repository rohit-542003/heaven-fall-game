import type { CSSProperties } from 'react';
import {
  CrestMark,
  CrownIcon,
  HomeIcon,
  PeakIcon,
  PlayIcon,
  RestartIcon,
  SpeakerIcon,
} from './icons';
import { KeyCap } from './KeyCap';

type PauseScreenProps = {
  dead: boolean;
  currentMeters: number;
  peakMeters: number;
  bestMeters: number;
  musicVolume: number;
  onMusicVolumeChange: (value: number) => void;
  onResumeToggle: () => void;
  onRestart: () => void;
  onTitle: () => void;
};

export function PauseScreen({
  dead,
  currentMeters,
  peakMeters,
  bestMeters,
  musicVolume,
  onMusicVolumeChange,
  onResumeToggle,
  onRestart,
  onTitle,
}: PauseScreenProps) {
  const shownHeight = dead ? peakMeters : currentMeters;

  return (
    <div className={`pause-screen${dead ? ' pause-screen--dead' : ''}`}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="pause-heading"
        aria-describedby="pause-description"
        className="relative mx-auto flex min-h-full w-full max-w-[82rem] flex-col px-6 py-6 sm:px-10 lg:px-16 lg:py-8"
      >
        <header className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="accent-bg flex h-8 w-8 items-center justify-center [clip-path:polygon(0_0,100%_0,100%_72%,72%_100%,0_100%)]">
              <CrestMark className="h-4 w-7 text-[#081120]" />
            </div>
            <span className="font-display text-xl font-extrabold uppercase italic leading-none tracking-[0.04em] text-white">
              HeavenFall
            </span>
            <span className="hidden h-4 w-px bg-white/20 sm:block" />
            <span className="game-label hidden text-white/40 sm:block">Ascent Log</span>
          </div>
          <div className="game-label flex items-center gap-2 text-white/50">
            <span className="accent-bg h-1.5 w-1.5" />
            {dead ? 'Run Ended' : 'Climb Paused'}
          </div>
        </header>

        <div className="grid flex-1 items-center gap-10 py-9 lg:grid-cols-[minmax(0,1fr)_21rem] lg:gap-14 lg:py-4">
          <section className="title-rise">
            <div className="flex items-center gap-3">
              <span className="accent-bg h-[3px] w-10" />
              <span className="game-label accent-text">
                {dead ? 'Signal Lost // Run Terminated' : 'System Hold // Ascent Paused'}
              </span>
            </div>
            <h2 id="pause-heading" className="game-hero-title mt-3">
              {dead ? 'Game Over' : 'Paused'}
            </h2>
            <p
              id="pause-description"
              className="mt-5 max-w-lg text-[15px] font-medium leading-relaxed text-slate-300/80 sm:text-lg"
            >
              {dead
                ? 'Caught in dragon fire. Jump when the dragon wakes to clear the flames.'
                : 'The winds hold their breath. Step back into the climb whenever you are ready.'}
            </p>

            <div className="mt-8 flex flex-col gap-3">
              <div className="flex">
                <button
                  type="button"
                  onClick={dead ? onRestart : onResumeToggle}
                  className="game-action-primary w-full sm:w-auto"
                >
                  {dead ? (
                    <RestartIcon className="h-4 w-4" />
                  ) : (
                    <PlayIcon className="h-4 w-4" />
                  )}
                  <span>{dead ? 'Try Again' : 'Resume Climb'}</span>
                  <KeyCap>{dead ? 'R' : 'P'}</KeyCap>
                </button>
              </div>

              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                {!dead && (
                  <button
                    type="button"
                    onClick={onRestart}
                    className="game-action-ghost"
                  >
                    <RestartIcon className="h-3.5 w-3.5" />
                    <span>Restart Run</span>
                    <KeyCap light>R</KeyCap>
                  </button>
                )}
                <button
                  type="button"
                  onClick={onTitle}
                  className="game-action-ghost"
                >
                  <HomeIcon className="h-3.5 w-3.5" />
                  <span>Title Screen</span>
                </button>
              </div>
            </div>
          </section>

          <aside className="title-rise border-t border-white/10 pt-6 lg:border-l lg:border-t-0 lg:pl-9 lg:pt-2">
            <div className="flex items-center justify-between">
              <span className="game-label text-white/45">Run Telemetry</span>
              <span className="font-mono-num text-[10px] tracking-[0.12em] text-white/30">
                // {dead ? 'END' : 'HOLD'}
              </span>
            </div>

            <div className="mt-5 grid grid-cols-2 gap-6 lg:grid-cols-1 lg:gap-7">
              <div>
                <div className="game-label flex items-center gap-2 text-slate-300/60">
                  <PeakIcon className="h-3.5 w-3.5" />
                  {dead ? 'Run Peak' : 'Current Height'}
                </div>
                <div className="game-stat-value mt-2 text-white">
                  {shownHeight}
                  <span className="ml-2 font-sans text-sm font-bold uppercase tracking-[0.16em] text-white/40">
                    m
                  </span>
                </div>
              </div>
              <div className="border-l border-white/10 pl-5 lg:border-l-0 lg:border-t lg:border-white/10 lg:pl-0 lg:pt-5">
                <div className="game-label accent-text flex items-center gap-2">
                  <CrownIcon className="h-3.5 w-3.5" />
                  Best Height
                </div>
                <div className="game-stat-value accent-text mt-2">
                  {bestMeters}
                  <span className="ml-2 font-sans text-sm font-bold uppercase tracking-[0.16em] text-white/40">
                    m
                  </span>
                </div>
              </div>
            </div>

            <div className="mt-7 border-t border-white/10 pt-5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="music-volume"
                  className="game-label flex items-center gap-2 text-slate-300/65"
                >
                  <SpeakerIcon className="h-3.5 w-3.5" />
                  Music Volume
                </label>
                <output
                  htmlFor="music-volume"
                  className="font-mono-num text-xs font-bold accent-text"
                >
                  {musicVolume}%
                </output>
              </div>
              <input
                id="music-volume"
                type="range"
                min={0}
                max={100}
                step={1}
                value={musicVolume}
                onChange={(e) => onMusicVolumeChange(e.currentTarget.valueAsNumber)}
                aria-valuetext={`${musicVolume}%`}
                style={{ '--music': `${musicVolume}%` } as CSSProperties}
                className="game-range mt-3 w-full"
              />
            </div>
          </aside>
        </div>

        <footer className="hidden items-center justify-between border-t border-white/10 pt-4 text-[10px] font-bold uppercase tracking-[0.2em] text-white/30 sm:flex">
          <span>HeavenFall // Endless Ascent</span>
          <span className="font-mono-num tracking-[0.14em]">
            {dead ? 'Press R to retry' : 'Esc / P to resume'}
          </span>
        </footer>
      </div>
    </div>
  );
}
