import type { WorldState } from './types';

// Canvas equivalent of the far-field haze in the WebGL composite.
export function drawStormSky(ctx: CanvasRenderingContext2D, w: number, h: number, rain: number) {
  const sky = ctx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#10283e');
  sky.addColorStop(.48, '#567488');
  sky.addColorStop(1, '#abbdc5');
  ctx.save();
  ctx.globalAlpha = .78 * rain;
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

// Screen-space mist passes in front of the cliffs, behind the climber.
export function drawMist(ctx: CanvasRenderingContext2D, world: WorldState, clouds: HTMLImageElement,
  w: number, h: number, reduced: boolean) {
  const rain = world.weather.intensity;
  ctx.save();
  const shade = ctx.createRadialGradient(w*.5,h*.46,0,w*.5,h*.46,Math.hypot(w,h)*.54);
  shade.addColorStop(0,'rgba(29,62,79,.04)');
  shade.addColorStop(.6,'rgba(20,45,65,.16)');
  shade.addColorStop(1,'rgba(4,18,36,.58)');
  ctx.fillStyle = shade;
  ctx.globalAlpha = rain;
  ctx.fillRect(0,0,w,h);
  if (clouds.complete && clouds.naturalWidth) {
    const time = reduced ? 0 : world.elapsed;
    // Wide, partially overlapping banks fade outside the viewport.
    for (let i = 0; i < 3; i++) {
      const width = Math.max(w*1.28,h*1.65);
      const height = h*(i === 1 ? .56 : .44);
      const travel = reduced ? 0 : world.weather.windTravel*(.16 + .04*i);
      const x = wrap(w*(.5+i*.68+travel)+width/2,w+width)-width/2;
      const y = h*(.18 + i*.33 + .09*Math.cos(time*.29 + i));
      const sourceY = i === 1 ? 0 : 495;
      ctx.globalAlpha = rain * (i === 1 ? .22 : .36);
      ctx.drawImage(clouds,0,sourceY,clouds.naturalWidth,sourceY ? clouds.naturalHeight-495 : 480,
        x-width/2,y-height/2,width,height);
    }
  }
  ctx.restore();
}

// The three depths share a wind field. Each drop has a fixed position,
// terminal speed and exposure so the streaks remain stable across frames.
const layers = [
  { speed: 525, depth: .33, width: .72, alpha: .28, density: 680 },
  { speed: 845, depth: .58, width: .98, alpha: .37, density: 270 },
  { speed: 1340, depth: .96, width: 1.65, alpha: .27, density: 54 },
];

const maxArea = 2.5;
const drops = new Float32Array(Math.ceil(layers[0].density*maxArea)*5);
// Larger drops have a second, shorter stroke. Save only visible heads for
// that pass, preserving stroke order and double precision at high zoom.
const heads = new Float64Array(Math.ceil(layers[1].density*maxArea)*4);
let seed = 81529;
for (let i=0; i<drops.length; i++) {
  seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
  drops[i] = seed/4294967296;
}

function wrap(x: number, span: number) {
  return x - Math.floor(x/span)*span;
}

export function drawRain(ctx: CanvasRenderingContext2D, world: WorldState,
  w: number, h: number, reduced: boolean, flash: number) {
  const t = world.elapsed;
  const { wind, windTravel } = world.weather;
  const area = Math.min(maxArea,w*h/1e6)*(reduced ? .4 : 1);
  const camera = world.camera;
  ctx.save();
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#dcf5ff';
  for (let layer = 0; layer < layers.length; layer++) {
    const { speed, depth, density, width, alpha } = layers[layer];
    const count = Math.ceil(area*density);
    const motion = reduced ? .55 : 1;
    const shine = world.weather.intensity * alpha * (1 + .78*flash);
    let used = 0;
    const shiftX=camera.x*depth, shiftY=camera.y*depth;
    const cameraVX=camera.vx*depth, cameraVY=camera.vy*depth;
    // One path for fine rain, two for larger droplets with a bright head.
    for (let pass = 0; pass <= (layer ? 1 : 0); pass++) {
      ctx.globalAlpha = shine*(pass ? .93 : 1);
      ctx.lineWidth = width*(pass ? 1.35 : .78);
      ctx.beginPath();
      if (pass) {
        for (let j=0; j<used; j+=4) {
          ctx.moveTo(heads[j],heads[j+1]);
          ctx.lineTo(heads[j+2],heads[j+3]);
        }
      } else for (let i=0; i<count; i++) {
        const j = i*5;
        const speedY = speed*(.72+.55*drops[j+2]);
        const side = (drops[j+3]-.5)*.16;
        const x = wrap((drops[j]+.37*layer)*(w+96) + speedY*(side*t+windTravel)*motion - shiftX,w+96)-48;
        const y = wrap((drops[j+1]+.23*layer)*(h+160) + speedY*t*motion - shiftY,h+160)-80;
        // The trail follows motion relative to the camera. During freefall
        // the climber can overtake slower drops and see them travel upward.
        const exposure = .011+.014*drops[j+4];
        const vx = speedY*(side+wind)*motion - cameraVX;
        const vy = speedY*motion - cameraVY;
        const tx=x-vx*exposure, ty=y-vy*exposure;
        // Allow for the widest halo and antialiasing, even in freefall.
        if (Math.max(x,tx)<-6 || Math.min(x,tx)>w+6 ||
            Math.max(y,ty)<-6 || Math.min(y,ty)>h+6) continue;
        if (layer) {
          heads[used++]=x-vx*(exposure*.23);
          heads[used++]=y-vy*(exposure*.23);
          heads[used++]=x;
          heads[used++]=y;
        }
        ctx.moveTo(tx,ty);
        ctx.lineTo(x,y);
      }
      ctx.stroke();
      // Reuse the nearest trails for a soft halo outside the focal plane.
      if (layer === layers.length-1) {
        ctx.lineWidth = width*(pass ? 3.6 : 2.7);
        ctx.globalAlpha = shine*.27;
        ctx.stroke();
      }
    }
  }
  ctx.restore();
}
