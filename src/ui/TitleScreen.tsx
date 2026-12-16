import { CrestMark, CrownIcon, PlayIcon } from './icons';
import { KeyCap } from './KeyCap';

type TitleScreenProps = {
  bestMeters: number;
  onStart: () => void;
};

const HINTS: Array<{ keys: string[]; label: string }> = [
  { keys: ['←', '→'], label: 'Move' },
  { keys: ['↑', 'Space'], label: 'Jump' },
  { keys: ['E'], label: 'Grab' },
  { keys: ['P'], label: 'Pause' },
];

export function TitleScreen({ bestMeters, onStart }: TitleScreenProps) {
  return (
    <div className="title-screen fixed inset-0 z-20 flex items-center justify-center px-5 py-8">
      <div className="title-rise flex flex-col items-center text-center">
        <div className="accent-bg flex h-10 w-10 items-center justify-center [clip-path:polygon(0_0,100%_0,100%_72%,72%_100%,0_100%)]">
          <CrestMark className="h-5 w-8 text-[#081120]" />
        </div>

        <h1 className="title-logo mt-5">
          <span className="block text-white">Heaven</span>
          <span className="title-logo__accent block">Fall</span>
        </h1>

        <p className="title-tagline mt-4 max-w-lg text-sm font-medium leading-relaxed text-sky-50/90 sm:text-base">
          Climb the islands. Wake the dragon. Outrun its fire.
        </p>

        <button
          type="button"
          data-start="true"
          onClick={onStart}
          className="game-action-primary game-action-primary--hero mt-7"
        >
          <PlayIcon className="h-4 w-4" />
          <span>Start Climb</span>
          <KeyCap>Enter</KeyCap>
        </button>

        {bestMeters > 0 && (
          <div className="mt-4 flex items-center gap-2 [text-shadow:0_1px_4px_rgba(7,16,31,0.7)]">
            <CrownIcon className="h-3.5 w-3.5 text-amber-300/80" />
            <span className="game-label text-white/55">Personal Best</span>
            <span className="font-mono-num text-xs font-bold text-amber-300">
              {bestMeters} M
            </span>
          </div>
        )}
      </div>

      <div className="title-hints absolute inset-x-6 bottom-6 items-center justify-center gap-x-5 gap-y-2 text-[10px] font-bold uppercase tracking-[0.16em] text-white/60 [text-shadow:0_1px_4px_rgba(7,16,31,0.75)]">
        {HINTS.map(({ keys, label }) => (
          <span key={label} className="inline-flex items-center gap-1.5">
            {keys.map((key) => (
              <KeyCap key={key} light>
                {key}
              </KeyCap>
            ))}
            {label}
          </span>
        ))}
      </div>
    </div>
  );
}
