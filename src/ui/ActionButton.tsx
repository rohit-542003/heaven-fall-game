import type { ReactNode } from 'react';
import { KeyCap } from './KeyCap';
import { MossFringe, RockUnderside, VineSprig } from './IslandDecor';

type ActionButtonProps = {
  children: ReactNode;
  onClick: () => void;
  icon?: ReactNode;
  keyHint?: string;
  variant?: 'primary' | 'ghost';
  size?: 'md' | 'hero';
  wide?: boolean;
  start?: boolean;
  className?: string;
};

/**
 * Floating-island CTA styled after the game's mossy cliff islands and carved
 * ruins: a jade slab with a grass crown, crystal-veined rock underside,
 * trailing vines, and a rune-seal icon.
 */
export function ActionButton({
  children,
  onClick,
  icon,
  keyHint,
  variant = 'primary',
  size = 'md',
  wide = false,
  start = false,
  className,
}: ActionButtonProps) {
  const primary = variant === 'primary';
  const classes = [
    'cta',
    primary ? 'cta--primary' : 'cta--ghost',
    size === 'hero' ? 'cta--hero' : '',
    wide ? 'cta--wide' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');

  return (
    <button
      type="button"
      onClick={onClick}
      data-start={start ? 'true' : undefined}
      className={classes}
    >
      {primary && (
        <>
          <RockUnderside className="cta-rock" />
          <MossFringe className="cta-moss" />
          <VineSprig className="cta-vine cta-vine--right" />
          <VineSprig className="cta-vine cta-vine--left" />
        </>
      )}

      <span className="cta-face" aria-hidden="true">
        <span className="cta-inner" />
      </span>

      {primary ? (
        icon && (
          <span className="cta-sigil" aria-hidden="true">
            <svg viewBox="0 0 48 48" className="cta-sigil__ring" fill="none">
              <circle cx="24" cy="24" r="20.5" stroke="currentColor" strokeWidth="1.6" />
              <circle
                cx="24"
                cy="24"
                r="15.5"
                stroke="currentColor"
                strokeWidth="1"
                opacity="0.45"
              />
              <path
                d="M24 2v4.5M24 41.5V46M2 24h4.5M41.5 24H46M8.4 8.4l3.2 3.2M36.4 36.4l3.2 3.2M39.6 8.4l-3.2 3.2M11.6 36.4l-3.2 3.2"
                stroke="currentColor"
                strokeWidth="1.6"
                strokeLinecap="round"
              />
            </svg>
            {icon}
          </span>
        )
      ) : (
        icon && (
          <span className="cta-icon" aria-hidden="true">
            {icon}
          </span>
        )
      )}

      <span className="cta-label">{children}</span>
      {keyHint && <KeyCap light={!primary}>{keyHint}</KeyCap>}
    </button>
  );
}
