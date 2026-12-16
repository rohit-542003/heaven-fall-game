import type { ReactNode } from 'react';

type KeyCapProps = {
  children: ReactNode;
  light?: boolean;
};

export function KeyCap({ children, light = false }: KeyCapProps) {
  return (
    <kbd className={light ? 'game-key game-key--light' : 'game-key'}>
      {children}
    </kbd>
  );
}
