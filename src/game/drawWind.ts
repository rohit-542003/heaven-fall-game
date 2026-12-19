import type { WorldState } from './types';

const foliage = ['#66713a', '#bd8333', '#517759', '#9f6324'];

// Use the integrated gust speed so leaves keep moving forward as the wind eases.
// Wrap outside the viewport, including the full length of each trailing wisp.
export function drawWind(ctx: CanvasRenderingContext2D, world: WorldState, w: number, h: number) {
  const { dryWind, wind, windTravel, seed } = world.weather;
  const direction = Math.sign(wind);
  const count = Math.min(72, Math.ceil(16 + w*h / 33000));
  const span = w + 480;
  const offset = seed / 4294967296;
  ctx.save();
  for (let i = 0; i < count; i++) {
    const depth = .46 + .17*(i % 5);
    const turn = world.elapsed * (3 + depth) + i*13.1;
    const dx = span * (i*.618034 + offset) + depth*(910*windTravel - world.camera.x);
    const dy = (h+96)*(i*.414214 + offset) - world.camera.y*depth;
    const x = dx - Math.floor(dx/span)*span - 240;
    const y = dy - Math.floor(dy/(h+96))*(h+96) - 48 + 18*Math.sin(turn);
    if (i % 3) {
      const tail = x - direction * depth * (100 + 65*Math.abs(wind));
      const bend = y + 14*Math.cos(turn);
      ctx.fillStyle = '#f3ffff';
      ctx.globalAlpha = dryWind * depth * (.19 + .09*Math.sin(turn));
      ctx.beginPath();
      ctx.moveTo(x,y);
      ctx.quadraticCurveTo((x+tail)*.5,bend-1.2*depth,tail,y+6);
      ctx.quadraticCurveTo((x+tail)*.5,bend+1.2*depth,x,y);
      ctx.fill();
    } else {
      ctx.save();
      ctx.translate(x,y);
      ctx.rotate(turn*.67 + Math.sin(turn));
      ctx.scale(depth,depth*(.2 + .8*Math.abs(Math.cos(turn*1.6))));
      ctx.globalAlpha = dryWind * .85;
      ctx.fillStyle = foliage[i % foliage.length];
      ctx.beginPath();
      ctx.moveTo(-8,0);
      ctx.quadraticCurveTo(-1,-6,8,0);
      ctx.quadraticCurveTo(1,6,-8,0);
      ctx.fill();
      ctx.globalAlpha *= .55;
      ctx.fillStyle = '#ffe591';
      ctx.beginPath();
      ctx.moveTo(-8,0);
      ctx.quadraticCurveTo(-1,-6,8,0);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.restore();
}
