import type { Weather } from './weather';

export type GamePhase = 'title' | 'playing' | 'paused' | 'dying' | 'dead';

export type ExplorerStatus = 'Climbing' | 'Ascending' | 'Falling' | 'Freefall' | 'Swinging' | 'Hanging' | 'Scaling';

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
  appearance: number;
  spurs?: number[];
  longRootLength?: number;
  dragon?: { facing: 1 | -1; age: number; aim: number; turn?: number; variant: number; scale: number };
  rootSwing?: { phase:number; pivot:number; angle:number; speed:number };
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
  jumpsRemaining: number;
  jumpBufferTimer: number;
  scaleX: number;
  scaleY: number;
  walkPhase: number;
  landingTime: number;
  scarfWave: number;
  peakFallSpeed: number;
  landedRockId: number | null;
  slope?: number;
  grip?: {
    rock:Rock; index:number; distance:number; lean:number; pull:number; stride:number; climbing:boolean;
    catchHand?: 1 | -1; catchTime?:number;
  };
  grabLocked?: boolean;
  launchTime?: number;
}

export interface Camera {
  x: number;
  y: number;
  vx: number;
  vy: number;
  trauma: number;
}

export interface InputSnapshot {
  left: boolean;
  right: boolean;
  jumpHeld: boolean;
  jumpJustPressed: boolean;
  grabHeld?: boolean;
  grabPressed?: boolean;
  climb?: boolean;
  descend?: boolean;
}

export interface StepEvents {
  jumped: boolean;
  landedImpact: number; // 0 if no landing, 0..1 normalized impact weight otherwise
  newBestReached: boolean;
  milestoneMeters: number | null;
}

export interface StoneChip {
  x: number;
  y: number;
  angle: number;
  size: number;
  life: number;
}

export interface WorldState {
  chips: StoneChip[];
  player: Player;
  camera: Camera;
  rocks: Rock[];
  clouds: Cloud[];
  cloudDrift: number;
  weather: Weather;
  descent: { elapsed:number; distance:number; cloudDistance:number; mist:number };
  particles: Particle[];
  particleCursor: number;
  nextRockId: number;
  terrainSeed: number;
  rockPalette: number[];
  terrainBounds: {
    left: number;
    right: number;
    topStart: number;
    topEnd: number;
    bottomStart: number;
    bottomEnd: number;
  } | null;
  cells: Map<string, Rock>;
  highestRockY: number;
  lowestRockY: number;
  startY: number;
  dead: boolean;
  deathTime: number;
  peakMeters: number;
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
