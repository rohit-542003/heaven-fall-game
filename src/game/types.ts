export type GamePhase = 'title' | 'playing' | 'paused';

export type ExplorerStatus = 'Climbing' | 'Ascending' | 'Falling' | 'Freefall';

export interface RockPoint {
  x: number;
  y: number;
}

export interface Rock {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
  isStarter: boolean;
  dipOffset: number;
  dipVel: number;
  mossHue: number;
  shadeColor: string;
  midColor: string;
  highlightColor: string;
  bottomPoints: RockPoint[];
  pebbles: { x: number; y: number; r: number }[];
}

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  r: number;
  g: number;
  b: number;
  gravity: number;
}

export interface Cloud {
  x: number;
  y: number;
  w: number;
  h: number;
  speed: number;
  parallax: number;
  alpha: number;
}

export interface Player {
  x: number;
  y: number;
  vx: number;
  vy: number;
  w: number;
  h: number;
  facing: 1 | -1;
  grounded: boolean;
  coyoteTimer: number;
  jumpBufferTimer: number;
  scaleX: number;
  scaleY: number;
  walkPhase: number;
  scarfWave: number;
  peakFallSpeed: number;
  landedRockId: number | null;
}

export interface Camera {
  x: number;
  y: number;
  trauma: number;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
}

export interface StepEvents {
  jumped: boolean;
  landedImpact: number; // 0 if no landing, 0..1 normalized impact weight otherwise
  newBestReached: boolean;
  milestoneMeters: number | null;
}

export interface WorldState {
  player: Player;
  camera: Camera;
  rocks: Rock[];
  clouds: Cloud[];
  particles: Particle[];
  particleCursor: number;
  nextRockId: number;
  highestRockY: number;
  lowestRockY: number;
  startY: number;
  currentMeters: number;
  bestMeters: number;
  highestMilestone: number;
  viewportWidth: number;
  viewportHeight: number;
  elapsed: number;
}

export interface HudSnapshot {
  currentMeters: number;
  bestMeters: number;
  status: ExplorerStatus;
  fallSpeedRatio: number;
}
