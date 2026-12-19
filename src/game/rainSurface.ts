import { surfaceOffset, surfaceProfile } from './surface';
import type { Rock } from './types';
import type { Weather } from './weather';

// Simulate the last part of each drop's flight relative to its impact point.
// The downhill spray travels farther than the uphill spray on a sloped lip.
function impacts(ctx: CanvasRenderingContext2D, rock: Rock, time: number, weather: Weather) {
  const count = Math.ceil(rock.w/10);
  const gust = -weather.wind;
  ctx.beginPath();
  for (let i=0; i<count; i++) {
    const seed = rock.mossHue*13.7 + i*71.13;
    const speed = 2.15 + .5*Math.sin(seed);
    const cycle = time*speed + seed;
    const hit = Math.floor(cycle+.42);
    const age = (cycle-hit)/speed;
    const roll = Math.sin(hit*38.79 + seed)*4731.31;
    const x = rock.w*((i+roll-Math.floor(roll))/count-.5);
    const y = surfaceOffset(rock,x);
    const size = .8 + .34*Math.cos(hit*7.1+seed);
    if (age < 0) {
      const height = -age*440*size;
      if (height > 62) continue;
      const tail = height + Math.min(62-height,10*size);
      ctx.moveTo(x+gust*tail,y-tail);
      ctx.lineTo(x+gust*height,y-height);
      continue;
    }
    const t = age/(.19*size);
    if (t >= 1) continue;
    const slope = (surfaceOffset(rock,x+2)-surfaceOffset(rock,x-2))*.25;
    // The first glint spreads flat against the surface.
    const ring = size*(.6 + 3*t)*(1-t*t);
    ctx.moveTo(x-ring,y-slope*ring);
    ctx.lineTo(x+ring,y+slope*ring);
    for (let k=-1; k<=1; k++) {
      const vx = 7*k + 6*slope - gust*7;
      const lift = (k ? 13 : 23)*size;
      const dx = vx*t*size, dy = -lift*t*(1-t) + dx*slope;
      ctx.moveTo(x+dx,y+dy);
      ctx.lineTo(x+dx-vx*.075,y+dy+lift*(1-2*t)*.065);
    }
  }
  ctx.lineWidth = .82;
  ctx.globalAlpha = weather.intensity*.75;
  ctx.stroke();
}

// Water collects in shallow hollows and beads along the exposed front rim.
// Each bead swells before detaching and accelerating downwards.
export function drawRainSurface(ctx: CanvasRenderingContext2D, rock: Rock,
  x: number, y: number, time: number, weather: Weather, reduced: boolean, flash: number) {
  const { wetness, intensity } = weather;
  const profile = surfaceProfile(rock);
  const step = rock.w/(profile.length-1);
  ctx.save();
  ctx.translate(x,y);
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#d4f4ff';
  ctx.fillStyle = '#d4f4ff';
  ctx.beginPath();
  for (let i=0; i<profile.length-1; i++) {
    const left = i*step - rock.w/2;
    const slope = (profile[i+1]-profile[i])/step;
    if (Math.abs(slope) > .24) continue;
    const shimmer = .46 + .29*Math.sin((reduced ? 0 : time*3)+i*9+rock.mossHue);
    ctx.moveTo(left,profile[i]-.4);
    ctx.lineTo(left+step*shimmer,profile[i]+slope*step*shimmer-.4);
  }
  ctx.globalAlpha = wetness*(.42+.4*flash);
  ctx.lineWidth = 1.15;
  ctx.stroke();
  if (!reduced) {
    if (intensity > 0) impacts(ctx,rock,time,weather);
    for (let i=0; i<profile.length; i++) {
      if (i && i<profile.length-1 &&
        (profile[i] <= profile[i-1] || profile[i] < profile[i+1])) continue;
      const seed = i*17.67 + rock.mossHue;
      const phase = (time*(.85+.25*Math.sin(seed)) + seed)%1;
      const fall = Math.max(0,phase-.54);
      const px = i*step - rock.w/2 + weather.wind*84*fall*fall;
      const py = profile[i] + 1 + 380*fall*fall;
      const radius = .4 + Math.min(phase,.54)*1.35;
      ctx.globalAlpha = wetness*wetness * (.68+.28*flash) * Math.min(1,(1-phase)*5);
      ctx.beginPath();
      ctx.ellipse(px,py,radius,radius+fall*7,.04,0,Math.PI*2);
      ctx.fill();
    }
  }
  ctx.restore();
}
