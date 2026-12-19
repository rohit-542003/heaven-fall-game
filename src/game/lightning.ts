import { lightningStrength, type Strike, type Weather } from './weather';

export interface Lightning {
  image: HTMLCanvasElement;
  strike: Strike;
  strength: number;
  width: number;
}

// Bake a single pattern per strike. The bolt stays fixed as its light fades.
function paintBolt(canvas: HTMLCanvasElement, strike: Strike) {
  const ctx = canvas.getContext('2d')!;
  let seed = strike.seed;
  function random() {
    seed = (Math.imul(seed,1664525)+1013904223) >>> 0;
    return seed / 4294967296;
  }

  const trunk = new Path2D(), forks = new Path2D(), tips = new Path2D();
  function branch(path: Path2D, x: number, y: number, dx: number, dy: number, depth: number) {
    // Subdivide the channel with smaller lateral deviations at each scale.
    if (depth === 0) {
      path.lineTo(x+dx,y+dy);
      return;
    }
    const bend = (random()-.5)*.48;
    const mx = dx*.5 + dy*bend, my = dy*.5 - dx*bend;
    branch(path,x,y,mx,my,depth-1);
    if (path !== tips && depth === 4 && random() < .53) {
      const fork = path === trunk ? forks : tips;
      const spread = (random() < .5 ? -1 : 1) * (path === trunk ? 1 : .45);
      fork.moveTo(x+mx,y+my);
      branch(fork,x+mx,y+my,spread*(50+random()*115),45+random()*158,path===trunk ? 5 : 3);
    }
    branch(path,x+mx,y+my,dx-mx,dy-my,depth-1);
  }
  trunk.moveTo(512,-4);
  branch(trunk,512,-4,(random()-.5)*270,730+random()*230,8);

  ctx.globalCompositeOperation = 'source-over';
  ctx.fillStyle = '#000';
  ctx.fillRect(0,0,1024,1024);
  const glow = ctx.createRadialGradient(512,165,0,512,165,510);
  glow.addColorStop(0,'#879cde');
  glow.addColorStop(.42,'#364d86');
  glow.addColorStop(1,'#000');
  ctx.fillStyle = glow;
  ctx.fillRect(0,0,1024,1024);
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = ctx.lineJoin = 'round';
  function trace(path: Path2D, width: number, color: string) {
    ctx.lineWidth = width;
    ctx.strokeStyle = color;
    ctx.stroke(path);
  }
  trace(tips,1.3,'#4a6496');
  trace(forks,7,'#0d1938');
  trace(forks,1.9,'#97bafb');
  trace(trunk,35,'#0a1229');
  trace(trunk,15,'#203568');
  trace(trunk,7,'#7398ea');
  trace(trunk,3.8,'#ffffff');
  // Let the channel dissolve into the lower cloud deck.
  ctx.globalCompositeOperation = 'source-over';
  const fade = ctx.createLinearGradient(0,525,0,1024);
  fade.addColorStop(0,'transparent');
  fade.addColorStop(1,'black');
  ctx.fillStyle = fade;
  ctx.fillRect(0,525,1024,499);
}

let cached: Lightning | undefined;

export function lightningFrame(weather: Weather, reduced: boolean, w: number, h: number) {
  const strength = lightningStrength(weather,reduced);
  const strike = weather.strike;
  if (!strength || !strike) return;
  if (cached?.strike !== strike) {
    const image = cached?.image ?? document.createElement('canvas');
    if (!cached) image.width = image.height = 1024;
    paintBolt(image,strike);
    cached = { image, strike, strength, width: 0 };
  }
  cached.width = Math.min(w*.92,h);
  cached.strength = strength;
  return cached;
}

export function drawLightning(ctx: CanvasRenderingContext2D, bolt: Lightning, w: number, h: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  ctx.globalAlpha = bolt.strength;
  ctx.drawImage(bolt.image,w*bolt.strike.x-bolt.width/2,0,bolt.width,h);
  ctx.restore();
}
