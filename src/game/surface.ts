import type { Rock } from './types';
import { maxDragonScale, nestFootprint } from './dragons';

// Signed offsets from the mountain's center, positive down. The same
// piecewise-linear profile drives the terrain mesh, soles and Rapier.
const profiles=new WeakMap<Rock,Float32Array>();

export function surfaceProfile(rock:Rock) {
  const saved=profiles.get(rock);
  if(saved) return saved;
  const half=Math.max(6,Math.ceil(rock.w/13));
  const profile=new Float32Array(2*half+1);
  const seed=rock.mossHue*41.37+rock.appearance*7;
  const mode=rock.isStarter ? 4 : Math.floor(seed)%6;
  const direction=Math.sin(seed)<0 ? -1 : 1;
  const amp=Math.min(19,rock.w*.076,rock.h*.42);
  const frequency=1.6+.47*Math.cos(seed);
  function shape(t:number) {
    const x=t*direction;
    switch(mode) {
      case 0: return 1.18*x+.19*Math.sin(x*5);
      case 1: return .95*x*x+.32*x;
      case 2: return -.94*x*x+.24*Math.sin(4*x);
      case 3: return .69*Math.tanh(5*(x+.36))+.53*Math.tanh(7*(x-.44));
      case 4: return .62*Math.sin(x*frequency*Math.PI)+.36*x;
      default: return .54*Math.cos(5*x+.75)+.42*x;
    }
  }
  const center=shape(0);
  const step=rock.w/(half*2);
  for(const side of [-1,1]) {
    for(let j=1;j<=half;j++) {
      const i=half+j*side, x=j*side*step;
      // Reserve the full footprint so growth never shifts the collision mesh.
      const free=rock.dragon ? x*rock.dragon.facing : Math.abs(x);
      const flat=rock.dragon ? nestFootprint*maxDragonScale-rock.w/2 : 0;
      const blend=Math.min(1,Math.max(0,(free-flat)/24));
      const ripple=1.65*Math.sin(x*.112+seed)+.95*Math.sin(x*.243-seed)+.52*Math.cos(x*.51+seed);
      const target=(amp*(shape(x*2/rock.w)-center)+ripple)*blend;
      const prev=profile[i-side];
      const limit=Math.min(19,rock.h*.39);
      profile[i]=Math.max(-limit,prev-step*.48,Math.min(limit,prev+step*.48,target));
    }
  }
  profiles.set(rock,profile);
  return profile;
}

export function surfaceOffset(rock:Rock,localX:number) {
  const heights=surfaceProfile(rock);
  const f=Math.max(0,Math.min(1,localX/rock.w+.5))*(heights.length-1);
  const i=Math.min(heights.length-2,Math.floor(f));
  return heights[i]+(heights[i+1]-heights[i])*(f-i);
}

export function surfaceY(rock:Rock,worldX:number) {
  return rock.y+rock.dipOffset+surfaceOffset(rock,worldX-rock.x);
}
