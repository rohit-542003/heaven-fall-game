import { breath, nestFootprint, smoothStep, wakeDelay } from './dragons';
import { drawDeath } from './drawDeath';
import { textureUrl } from './assets';
import { drawDragon } from './drawDragon';
import { lightExplorer, explorerLayer, drawScarf } from './explorerLight';
import { drawWaterfall } from './waterfall';
import { drawRoots, rootExtent } from './roots';
import { surfaceOffset, surfaceProfile } from './surface';
import { CONFIG } from './engine';
import { planetLayout, skyFrame, skyStage, spaceDepth } from './skyProgress';
import type { Rock, WorldState } from './types';
import type { ThreeLandscape } from './threeLandscape';
import type { Actors } from './threeActors';

const sunrise = new Image();
sunrise.src = textureUrl('sunrise');
const clouds = new Image();
clouds.src = textureUrl('clouds');

const planets = new Image();

function twilight(world: WorldState) {
  const meters = (world.startY - world.camera.y) / CONFIG.pixelsPerMeter;
  return Math.max(0, Math.min(1, meters / 650));
}

function upperSky(world: WorldState) {
  const meters=(world.startY-world.player.y)/CONFIG.pixelsPerMeter;
  return skyStage(meters);
}

function drawSky(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  const t = twilight(world);
  if (sunrise.complete && sunrise.naturalWidth) {
    const iw=sunrise.naturalWidth, ih=sunrise.naturalHeight;
    const frame=skyFrame(w,h,iw,ih,world.camera.y);
    ctx.drawImage(sunrise,frame.left*iw,frame.top*ih,frame.width*iw,frame.height*ih,0,0,w,h);
  } else {
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, '#104081');
    sky.addColorStop(0.6, '#65bce3');
    sky.addColorStop(1, '#ffdab5');
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);
  }

  // Cool the upper sky first, retaining a band of gold near the horizon.
  const shade = ctx.createLinearGradient(0, 0, 0, h);
  shade.addColorStop(0, `rgba(5, 12, 47, ${0.12 + t * 0.81})`);
  shade.addColorStop(0.59, `rgba(22, 44, 103, ${t * 0.72})`);
  shade.addColorStop(1, `rgba(20, 34, 74, ${0.19 + t * 0.27})`);
  ctx.fillStyle = shade;
  ctx.fillRect(0, 0, w, h);

  const stage=upperSky(world);
  const space=spaceDepth(stage);
  const lift=Math.min(1,stage)*(1-space);
  if(lift>0) {
    const glow=ctx.createLinearGradient(0,0,0,h);
    glow.addColorStop(0,'rgba(19,10,77,.73)');
    glow.addColorStop(.40,'rgba(97,48,184,.45)');
    glow.addColorStop(.80,'rgba(232,92,143,.16)');
    glow.addColorStop(1,'rgba(232,92,143,.14)');
    ctx.save();
    ctx.globalAlpha=lift;
    ctx.fillStyle=glow;
    ctx.fillRect(0,0,w,h);
    ctx.restore();
  }
  if(space>0) {
    ctx.save();
    ctx.globalAlpha=space;
    const night=ctx.createLinearGradient(0,0,0,h);
    night.addColorStop(0,'#020311');
    night.addColorStop(.75,'#080d26');
    night.addColorStop(1,'#15234a');
    ctx.fillStyle=night;
    ctx.fillRect(0,0,w,h);
    const x=w*(.5+.32*Math.sin(stage*.71));
    const y=h*(.5+.28*Math.cos(stage*.95));
    const dust=ctx.createRadialGradient(x,y,0,x,y,.55*w);
    dust.addColorStop(0,`hsla(${210+64*Math.sin(stage*.9)},80%,60%,.31)`);
    dust.addColorStop(1,'transparent');
    ctx.fillStyle=dust;
    ctx.fillRect(0,0,w,h);
    ctx.restore();
  }
  const starAlpha = Math.min(.85,space+.64*lift);
  if (starAlpha>0) {
    ctx.fillStyle = `rgba(248, 250, 252, ${starAlpha})`;
    for (let i = 0; i < 28+space*250; i++) {
      const sx = (Math.sin(i*741.37)*7823.13%1+1)%1*w;
      const sy = ((i * 113 - world.camera.y * 0.016) % h + h) % h;
      const r = (i % 9 === 0 ? 1.4 : .68);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (!planets.complete || !planets.naturalWidth) return;
  // Keep the distant worlds in frame even during an endless fall.
  const pan = Math.tanh(world.camera.x / 8500);
  const rise = Math.tanh(-world.camera.y / 11000);
  const {span,x,y,moon,moonX,moonY}=planetLayout(w,h,pan,rise);
  const height = span * 887 / 1290;
  ctx.save();
  ctx.globalAlpha = 0.57 + t * 0.38;
  ctx.drawImage(planets, 0, 0, 1290, 887, x - span / 2, y - height / 2, span, height);
  ctx.globalAlpha = 0.46 + t * 0.44;
  ctx.drawImage(planets, 1304, 218, 452, 452,
    moonX - moon / 2, moonY - moon / 2, moon, moon);
  ctx.restore();
}

function drawAltitudeMarkers(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  const topWorldY = world.camera.y - h / 2;
  const bottomWorldY = world.camera.y + h / 2;
  const minMeters = Math.max(100, Math.floor((world.startY - bottomWorldY) / CONFIG.pixelsPerMeter / 100) * 100);
  const maxMeters = Math.ceil((world.startY - topWorldY) / CONFIG.pixelsPerMeter / 100) * 100;

  ctx.save();
  ctx.font = '600 11px "JetBrains Mono", monospace';
  ctx.textAlign = 'right';
  for (let m = minMeters; m <= maxMeters; m += 100) {
    if (m <= 0) continue;
    const worldY = world.startY - m * CONFIG.pixelsPerMeter;
    const sy = h / 2 + (worldY - world.camera.y);
    if (sy < 30 || sy > h - 30) continue;

    ctx.strokeStyle = 'rgba(255, 255, 255, 0.12)';
    ctx.setLineDash([6, 8]);
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(0, sy);
    ctx.lineTo(w, sy);
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.fillText(`${m} m`, w - 22, sy - 6);
  }
  ctx.restore();
}

const peaks = new Image();
peaks.src = textureUrl('peaks');
const peakCrops = [
  { x: 0, width: 600 },
  { x: 600, width: 370 },
  { x: 970, width: 566 },
];

// Positions are relative to the opening shot.
const mountains = [
  { kind: 1, x: 0.33, y: 0.60, size: 0.25, depth: 0.045, opacity: 0.27 },
  { kind: 0, x: 0.62, y: 0.68, size: 0.18, depth: 0.045, opacity: 0.24 },
  { kind: 2, x: 0.42, y: 0.16, size: 0.14, depth: 0.045, opacity: 0.19 },
  { kind: 1, x: 0.73, y: 0.42, size: 0.38, depth: 0.10, opacity: 0.45 },
  { kind: 2, x: 0.20, y: 0.31, size: 0.39, depth: 0.10, opacity: 0.54 },
  { kind: 1, x: 1.14, y: 0.73, size: 0.23, depth: 0.10, opacity: 0.48 },
  { kind: 0, x: 0.88, y: 0.48, size: 0.73, depth: 0.18, opacity: 0.85 },
  { kind: 1, x: 0.05, y: 0.77, size: 0.32, depth: 0.18, opacity: 0.78 },
  { kind: 2, x: 0.53, y: -0.42, size: 0.26, depth: 0.18, opacity: 0.70 },
];

function wrapCenter(center: number, extent: number, size: number) {
  const span = extent + size + 40;
  return center - Math.floor((center + size / 2 + 20) / span) * span;
}

function drawMountains(ctx: CanvasRenderingContext2D, world: WorldState, w: number, h: number, scene?: ThreeLandscape) {
  if (!peaks.complete || !peaks.naturalWidth) return;
  ctx.save();
  const light = (1 - twilight(world) * 0.42)*(1-spaceDepth(upperSky(world)));
  for (const [index,peak] of mountains.entries()) {
    const crop = peakCrops[peak.kind];
    const height = Math.min(h, w * 1.18) * peak.size;
    const width = height * crop.width / peaks.naturalHeight;
    const x = wrapCenter(w * peak.x - world.camera.x * peak.depth, w, width);
    const y = wrapCenter(h * peak.y - world.camera.y * peak.depth, h, height);
    if (x + width / 2 < 0 || x - width / 2 > w || y + height / 2 < 0 || y - height / 2 > h) continue;
    // Fade distant islands before their lower edges can suggest a floor.
    const opacity=peak.opacity*light*(1-smoothStep(((y+height/2)/h-.46)/.30));
    if (!opacity) continue;
    if (scene) {
      scene.terrain.place(peak,peaks,{...crop,y:0,surface:0,height:peaks.naturalHeight},
        x,y,width/crop.width,opacity,index+4,peak.depth*1000+index*3,peak.kind===0);
      continue;
    }
    ctx.globalAlpha = opacity;
    ctx.drawImage(peaks, crop.x, 0, crop.width, peaks.naturalHeight,
      x - width / 2, y - height / 2, width, height);
    if (peak.kind === 0) {
      ctx.save();
      ctx.translate(x - width / 2, y - height / 2);
      ctx.scale(width / crop.width, height / peaks.naturalHeight);
      drawWaterfall(ctx, world.elapsed + peak.x, true);
      ctx.restore();
    }
  }
  ctx.restore();
}

// Overlap the transparent ends of each bank. Keep the cloud tops near
// the bottom of the view even as the camera falls through the world.
const lowerBanks = [
  {width:1.05, height:.18, y:.828, spacing:.58, drift:3, depth:.025, opacity:.62, sourceY:495},
  {width:1.48, height:.31, y:.935, spacing:.73, drift:6, depth:.052, opacity:.88, sourceY:0},
  {width:1.94, height:.43, y:1.024, spacing:.78, drift:10, depth:.084, opacity:.98, sourceY:495},
];

function drawClouds(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number,
  scene?: ThreeLandscape
): void {
  if (!clouds.complete || !clouds.naturalWidth) return;
  const light=(1-twilight(world)*.7)*(1-spaceDepth(upperSky(world)));
  const span = w + 640;
  ctx.save();
  for(const bank of lowerBanks) {
    const width=h*bank.width, height=h*bank.height, step=h*bank.spacing;
    const shift=world.elapsed*bank.drift-world.camera.x*bank.depth;
    const sh=bank.sourceY ? clouds.naturalHeight-bank.sourceY : 480;
    const opacity=bank.opacity*light;
    if(opacity<.005) continue;
    ctx.globalAlpha=opacity;
    const first=Math.ceil((-width/2-shift)/step);
    for(let i=first; i*step+shift<w+width/2; i++) {
      const x=i*step+shift;
      const y=h*(bank.y+.022*Math.sin(i*2.37+bank.drift+world.elapsed*.09));
      if(scene) {
        scene.plane(clouds,0,bank.sourceY,clouds.naturalWidth,sh,x,y,width,height,opacity,bank.depth);
      } else {
        ctx.drawImage(clouds,0,bank.sourceY,clouds.naturalWidth,sh,x-width/2,y-height/2,width,height);
      }
    }
  }
  for (const c of world.clouds) {
    const x = c.x - world.camera.x * c.parallax;
    const sx = x - Math.floor(x / span + 0.5) * span + w / 2;
    const sy = h / 2 + c.y - world.camera.y * c.parallax;
    const width = Math.min(c.w * (1 + c.parallax * 1.5), w * 0.82, h * 2);
    const sourceY = c.h > 51 ? 0 : 495;
    const sourceHeight = sourceY === 0 ? 480 : clouds.naturalHeight - sourceY;
    const height = width * sourceHeight / clouds.naturalWidth;
    if (sy < -height / 2 || sy > h + height / 2 || sx < -width / 2 || sx > w + width / 2) continue;

    ctx.globalAlpha = c.alpha * (0.55 + c.parallax) * light;
    if (scene) {
      scene.plane(clouds, 0, sourceY, clouds.naturalWidth, sourceHeight, sx, sy, width, height, ctx.globalAlpha, c.parallax);
      continue;
    }
    ctx.drawImage(clouds, 0, sourceY, clouds.naturalWidth, sourceHeight,
      sx - width / 2, sy - height / 2, width, height);
  }
  ctx.restore();
}

// Dense banks pass behind the ledges. A thin veil passes in front of
// the stone but fades near the center so the next jump stays readable.
const closeBanks = [
  { x: 0.12, y: 0.69, scale: 0.78, depth: 0.76, wind: 24, opacity: 0.87, top: true },
  { x: 0.91, y: 0.29, scale: 0.88, depth: 0.86, wind: -32, opacity: 0.76, top: false },
  { x: 0.85, y: 0.76, scale: 1.18, depth: 1.16, wind: -43, opacity: 0.51, top: true },
  { x: 0.02, y: 0.20, scale: 1.04, depth: 1.09, wind: 38, opacity: 0.39, top: false },
];

function drawCloseClouds(
  ctx: CanvasRenderingContext2D, world: WorldState, w: number, h: number, foreground: boolean, scene?: ThreeLandscape
) {
  if (!clouds.complete || !clouds.naturalWidth) return;
  const light = (1 - twilight(world) * 0.64)*(1-spaceDepth(upperSky(world)));
  ctx.save();
  for (const bank of closeBanks) {
    if ((bank.depth > 1) !== foreground) continue;
    const width = Math.min(w * 1.35, h * 1.52) * bank.scale;
    const sourceY = bank.top ? 0 : 495;
    const sourceHeight = bank.top ? 480 : clouds.naturalHeight - sourceY;
    const height = width * sourceHeight / clouds.naturalWidth;
    const x = wrapCenter(w * bank.x + world.elapsed * bank.wind - world.camera.x * bank.depth, w, width);
    const y = wrapCenter(h * bank.y - (world.camera.y + 110) * bank.depth, h, height);
    const edge = Math.min(1, Math.abs(x / w - 0.5) * 2);
    ctx.globalAlpha = bank.opacity * light * (foreground ? 0.2 + 0.8 * edge * edge : 1);
    if (scene) {
      scene.plane(clouds, 0, sourceY, clouds.naturalWidth, sourceHeight, x, y, width, height, ctx.globalAlpha, bank.depth);
      continue;
    }
    ctx.drawImage(clouds, 0, sourceY, clouds.naturalWidth, sourceHeight,
      x - width / 2, y - height / 2, width, height);
  }
  ctx.restore();
}

// Each crop includes the grass tips above the physical landing surface.
const islands = new Image();
islands.src = textureUrl('islands');
const islandCrops = [
  { x: 0, y: 76, width: 762, height: 420, surface: 108 },
  { x: 774, y: 76, width: 762, height: 420, surface: 108 },
  { x: 0, y: 560, width: 762, height: 440, surface: 593 },
  { x: 774, y: 560, width: 762, height: 440, surface: 593 },
];
const ledges = new Image();
ledges.src = textureUrl('ledges');
const ledgeCrops = [
  { x: 4, y: 120, width: 756, height: 288, surface: 157 },
  { x: 780, y: 120, width: 750, height: 312, surface: 157 },
  { x: 4, y: 606, width: 756, height: 386, surface: 649 },
  { x: 770, y: 606, width: 760, height: 338, surface: 649 },
];

const formations = new Image();
formations.src = textureUrl('formations');
const formationCrops = [91, 78, 322, 318, 565, 567, 811, 808].map((surface, i) => ({
  x: (i % 2) * 768,
  y: Math.floor(i / 2) * 256,
  width: 768,
  height: 256,
  surface,
}));
const rockArt = [
  ...ledgeCrops.map(crop => ({ atlas: ledges, crop })),
  ...islandCrops.map(crop => ({ atlas: islands, crop })),
  ...formationCrops.map(crop => ({ atlas: formations, crop })),
];

// Preserve a readable cap on deep mountains; the stone below supplies
// the remaining height without stretching the grass or waterfall.
function cliffDepth(rock: Rock) {
  return Math.min(rock.h * 0.88, Math.max(46, rock.w * 0.62), 145);
}

// Reuse the actual turf or stone at the contact line to overlap the claws.
function drawNestLip(ctx: CanvasRenderingContext2D, rock: Rock, x: number, y: number) {
  const { atlas, crop } = rockArt[rock.appearance];
  if (!atlas.naturalWidth || !rock.dragon) return;
  const scaleX = rock.w / (crop.width - 28);
  const scaleY = cliffDepth(rock) / (crop.y + crop.height - crop.surface);
  ctx.save();
  ctx.translate(x, y);
  const span = nestFootprint*rock.dragon.scale;
  const start = rock.dragon.facing > 0 ? -rock.w / 2 : rock.w / 2 - span;
  ctx.beginPath();
  ctx.moveTo(start, 6);
  for (let i = 0; i <= span; i += 2) {
    ctx.lineTo(start + i, 1.35 + 0.55 * Math.sin(i * 0.12) + Math.sin(i * 1.77 + rock.mossHue) * 0.67);
  }
  ctx.lineTo(start + span, 6);
  ctx.closePath();
  ctx.clip();
  ctx.globalAlpha = 0.85;
  ctx.drawImage(atlas, crop.x, crop.y, crop.width, crop.height,
    -crop.width * scaleX / 2, (crop.y - crop.surface) * scaleY,
    crop.width * scaleX, crop.height * scaleY);
  ctx.restore();
}

function drawRock(
  ctx: CanvasRenderingContext2D,
  rock: Rock,
  time: number,
  camX: number,
  camY: number,
  w: number,
  h: number
): void {
  const sx = w / 2 + (rock.x - camX);
  const sy = h / 2 + (rock.y + rock.dipOffset - camY);
  if (sy < -Math.max(175, rock.h * 1.2, rootExtent(rock)) || sy > h + 140 || sx < -rock.w - 40 || sx > w + rock.w + 40) return;

  ctx.save();
  ctx.translate(sx, sy);
  drawRoots(ctx,rock,time+rock.mossHue);

  const { atlas, crop } = rockArt[rock.appearance];
  if (atlas.complete && atlas.naturalWidth) {
    const scale = rock.w / (crop.width - 28);
    const bodyDepth = crop.y + crop.height - crop.surface;
    const scaleY = rock.spurs ? cliffDepth(rock) / bodyDepth : scale;
    // Recessed stone columns behind the main cliff. Sample below the
    // turf line to avoid introducing extra apparent landing surfaces.
    if (rock.spurs) {
      const step = rock.w / rock.spurs.length;
      const deep = rock.h > 150;
      const peak = rock.spurs[2] > rock.spurs[3] ? 2 : 3;
      for (const [i, level] of rock.spurs.entries()) {
        if (!level && !deep) continue;
        const cx = -rock.w / 2 + (i + 0.5) * step;
        const top = cliffDepth(rock) * 0.1;
        const taper = 1 - Math.abs(cx / rock.w) * 1.5;
        const base = deep
          ? rock.h * (i === peak ? 1 : taper * (0.67 + level * 0.055))
          : rock.h * (0.34 + level * 0.09 - 0.12 * Math.abs(cx / rock.w));
        const half = step * (i === 0 || i === 5 ? 0.38 : 0.72);
        ctx.save();
        ctx.beginPath();
        ctx.moveTo(cx - half, top);
        ctx.lineTo(cx + half, top);
        ctx.lineTo(cx + half * 0.64, base * 0.76);
        ctx.lineTo(cx + half * 0.18, base);
        ctx.lineTo(cx - half * 0.55, base * 0.88);
        ctx.closePath();
        ctx.clip();
        if (deep && ledges.naturalWidth) {
          // Sample solid basalt columns so arches and thin crystal caps
          // cannot leave transparent gaps in a tall mountain.
          const stone = ledgeCrops[1];
          ctx.drawImage(ledges, stone.x + 180 + i * 56, stone.surface + 30,
            114, 110, cx - half, top, half * 2, base - top);
        } else {
          ctx.drawImage(atlas, crop.x + 60 + i * 95, crop.surface + 24,
            155, bodyDepth * 0.24, cx - half, top, half * 2, base - top);
        }
        const shade = ctx.createLinearGradient(0, top, 0, base);
        shade.addColorStop(0, 'rgba(10,15,26,0.62)');
        shade.addColorStop(1, 'rgba(20,35,51,0.14)');
        ctx.fillStyle = shade;
        ctx.fillRect(cx - half, top, half * 2, base - top);
        ctx.restore();
      }
    }
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    // Shear adjacent texture strips along the same slopes on Canvas.
    const heights=surfaceProfile(rock);
    const half=crop.width*scale/2;
    const step=rock.w/(heights.length-1);
    for(let i=-1;i<heights.length;i++) {
      const x=i<0 ? -half : i*step-rock.w/2;
      const end=i===heights.length-1 ? half : (i+1)*step-rock.w/2;
      const y=surfaceOffset(rock,x);
      const slope=(surfaceOffset(rock,end)-y)/(end-x);
      ctx.save();
      ctx.translate(x,y);
      ctx.transform(1,slope,0,1,0,0);
      const span=Math.min(half-x,end-x+.45);
      ctx.drawImage(atlas,crop.x+(x+half)/scale,crop.y,span/scale,crop.height,
        0,(crop.y-crop.surface)*scaleY,span,crop.height*scaleY);
      ctx.restore();
    }
    if (atlas === islands && crop === islandCrops[1]) {
      ctx.translate(0,surfaceOffset(rock,rock.w*.245));
      ctx.scale(scale, scaleY);
      ctx.translate(-crop.x - crop.width / 2, -crop.surface);
      drawWaterfall(ctx, time + rock.mossHue, false);
    }
    ctx.restore();
    return;
  }

  // Keep platforms visible during loading or if the texture fails.
  // Subtle drop shadow behind floating island
  ctx.fillStyle = 'rgba(10, 20, 40, 0.18)';
  ctx.beginPath();
  ctx.moveTo(-rock.w / 2 + 4, 8);
  for (const pt of rock.bottomPoints) {
    ctx.lineTo(pt.x + 3, pt.y + 5);
  }
  ctx.lineTo(rock.w / 2 + 4, 8);
  ctx.closePath();
  ctx.fill();

  // Main jagged stone body
  ctx.fillStyle = rock.shadeColor;
  ctx.beginPath();
  ctx.moveTo(-rock.w / 2, 4);
  for (const pt of rock.bottomPoints) {
    ctx.lineTo(pt.x, pt.y);
  }
  ctx.lineTo(rock.w / 2, 4);
  ctx.closePath();
  ctx.fill();

  // Midtone facet
  ctx.fillStyle = rock.midColor;
  ctx.beginPath();
  ctx.moveTo(-rock.w / 2, 4);
  const midIdx = Math.floor(rock.bottomPoints.length * 0.55);
  for (let i = 0; i <= midIdx; i++) {
    ctx.lineTo(rock.bottomPoints[i].x, rock.bottomPoints[i].y * 0.92);
  }
  ctx.lineTo(rock.w * 0.16, 4);
  ctx.closePath();
  ctx.fill();

  // Upper-left sun highlight facet
  ctx.fillStyle = rock.highlightColor;
  ctx.beginPath();
  ctx.moveTo(-rock.w / 2, 4);
  ctx.lineTo(-rock.w * 0.2, rock.bottomPoints[2].y * 0.65);
  ctx.lineTo(rock.w * 0.05, 4);
  ctx.closePath();
  ctx.fill();

  // Stone pebbles / texture details
  ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
  for (const peb of rock.pebbles) {
    ctx.beginPath();
    ctx.arc(peb.x, peb.y, peb.r, 0, Math.PI * 2);
    ctx.fill();
  }

  // Natural mossy/grassy top ledge
  ctx.fillStyle = `hsl(${rock.mossHue}, 42%, 38%)`;
  ctx.beginPath();
  const heights=surfaceProfile(rock);
  heights.forEach((y,i)=>ctx.lineTo(rock.w*(i/(heights.length-1)-.5),y));
  ctx.strokeStyle=ctx.fillStyle;
  ctx.lineWidth=8;
  ctx.stroke();
  ctx.strokeStyle=`hsl(${rock.mossHue}, 52%, 52%)`;
  ctx.lineWidth=3;
  ctx.stroke();

  ctx.restore();
}

const explorer = new Image();
explorer.src = textureUrl('explorer');

// Each pose uses a hip center and boot baseline in atlas coordinates.
// Keep one scale across poses so the crouch and stride retain their proportions.
const poses = [
  { x: 100, y: 0, w: 190, h: 500, hip: 176, foot: 481 },
  { x: 390, y: 0, w: 360, h: 490, hip: 551, foot: 473 },
  { x: 790, y: 0, w: 330, h: 490, hip: 937, foot: 466 },
  { x: 1165, y: 170, w: 335, h: 325, hip: 1278, foot: 476 },
  { x: 0, y: 526, w: 425, h: 480, hip: 198, foot: 979 },
  { x: 464, y: 526, w: 245, h: 490, hip: 554, foot: 995 },
  { x: 759, y: 526, w: 418, h: 480, hip: 964, foot: 978 },
  { x: 1238, y: 526, w: 224, h: 490, hip: 1320, foot: 1000 },
];

// Collar height within each pose, including the raised arms in freefall.
const collarY = [77, 100, 143, 86, 91, 85, 94, 84];
const builds: HTMLCanvasElement[] = [];
function broadExplorer(index: number) {
  if (builds[index]) return builds[index];
  const pose = poses[index];
  const canvas = document.createElement('canvas');
  canvas.width = pose.w + 200;
  canvas.height = pose.h;
  const layer = canvas.getContext('2d')!;
  const hip = pose.hip - pose.x;
  // Bake the taper once. Keep the face close to its original proportions
  // and put most of the extra mass across the shoulders and upper chest.
  for (let y = 0; y < pose.h; y++) {
    const belowNeck = y - collarY[index];
    const shoulders = smoothStep((belowNeck + 12) / 48);
    const waist = smoothStep((belowNeck - 65) / 105);
    const width = 1.06 + shoulders * (0.39 - 0.18 * waist);
    layer.drawImage(explorer, pose.x, pose.y + y, pose.w, 1,
      100 + hip * (1 - width), y, pose.w * width, 1);
  }
  builds[index] = canvas;
  return canvas;
}

function drawExplorer(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camX: number,
  camY: number,
  w: number,
  h: number,
  actors?: Actors
): void {
  const p = world.player;
  const sx = w / 2 + (p.x - camX);
  const sy = h / 2 + (p.y - camY);

  if (p.grounded) {
    ctx.save();
    ctx.translate(sx + 2, sy + p.h / 2 + 0.6);
    ctx.rotate(Math.atan(p.slope ?? 0));
    ctx.scale(19, 3);
    const shadow = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    shadow.addColorStop(0, 'rgba(10,12,21,.8)');
    shadow.addColorStop(1, 'rgba(10,12,21,0)');
    ctx.fillStyle = shadow;
    ctx.fillRect(-1, -1, 2, 2);
    ctx.restore();
  }

  ctx.save();
  ctx.translate(sx,sy);
  if(p.grip) ctx.rotate(-p.grip.lean);
  ctx.translate(0,p.h/2);
  if (explorer.complete && explorer.naturalWidth) {
    if (actors?.climber(ctx,world,explorer,twilight(world))) {
      ctx.restore();
      return;
    }
    let index = 0;
    if (!p.grounded) index = p.vy < 0 ? 1 : 2;
    else if (p.landingTime > 0) index = 3;
    else if (Math.abs(p.vx) > 20) index = 4 + Math.floor(p.walkPhase * 2 / Math.PI) % 4;

    const pose = poses[index];
    const scale = 52 / 466;
    const frame = broadExplorer(index);
    const left = (pose.x - pose.hip - 100) * scale;
    const body = explorerLayer();
    body.save();
    body.scale(p.facing, 1);
    const time = world.elapsed + world.deathTime;
    const inhale = Math.sin(time * 2.35) + 0.18 * Math.sin(time * 4.7);
    const lift = index === 0 ? inhale * 0.86 :
      index >= 4 ? -0.9 * Math.cos(4 * p.walkPhase) : 0;
    const lean = index === 0 ? 0.55 * Math.sin(time * 2.35 - 0.8) :
      index >= 4 ? Math.sin(p.walkPhase * 2) : Math.min(2, Math.max(-2, p.vy / 500));
    drawScarf(body, index, time, p.vx, p.vy, lift, lean);
    // Rotate around the belt while the boots stay planted.
    if (index === 0) {
      const belt = 252;
      body.drawImage(frame, 0, belt, frame.width, pose.h - belt,
        left, (belt - pose.foot) * scale, frame.width * scale, (pose.h - belt) * scale);
      body.translate(0, (belt - pose.foot) * scale);
      body.rotate(lean / 26);
      body.scale(1, 1 + lift / 26);
      body.drawImage(frame, 0, 0, frame.width, belt + 1,
        left, -belt * scale, frame.width * scale, (belt + 1) * scale);
    } else {
      body.translate(0, -lift);
      body.rotate(lean * 0.021);
      body.drawImage(frame, left, (pose.y - pose.foot) * scale,
        frame.width * scale, pose.h * scale);
    }
    body.restore();
    lightExplorer(ctx, world, twilight(world));
    ctx.restore();
    return;
  }

  // Keep the player visible while the atlas loads.
  ctx.scale(p.scaleX, p.scaleY);
  ctx.translate(0, -p.h / 2);

  // Flowing adventurer scarf reacting dynamically to velocity & wind
  const windLift = Math.max(-20, Math.min(24, -p.vy * 0.025));
  const trailPull = -p.facing * (14 + Math.min(14, Math.abs(p.vx) * 0.025));
  ctx.strokeStyle = '#dc2626';
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-p.facing * 3, -5);
  ctx.quadraticCurveTo(
    trailPull * 0.65,
    -7 + windLift * 0.55 + Math.sin(p.scarfWave) * 4,
    trailPull * 1.15,
    -2 + windLift + Math.cos(p.scarfWave * 1.3) * 5
  );
  ctx.stroke();

  ctx.scale(p.facing, 1);

  // Explorer leather backpack
  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-14, -7, 9, 18, 3);
  ctx.fill();
  ctx.fillStyle = '#92400e';
  ctx.beginPath();
  ctx.roundRect(-13, -6, 6, 8, 2);
  ctx.fill();

  // Legs (animated walk cycle synced to movement, spread when freefalling)
  const stride = p.grounded ? Math.sin(p.walkPhase) * 5 : 0;
  const airSpread = !p.grounded && p.vy > 280 ? 4.5 : 0;
  ctx.strokeStyle = '#1e293b';
  ctx.lineWidth = 4.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-3, 9);
  ctx.lineTo(-4 - stride - airSpread, 20);
  ctx.moveTo(4, 9);
  ctx.lineTo(5 + stride + airSpread, 20);
  ctx.stroke();

  // Boots
  ctx.fillStyle = '#451a03';
  ctx.beginPath();
  ctx.arc(-4 - stride - airSpread, 20, 2.8, 0, Math.PI * 2);
  ctx.arc(5 + stride + airSpread, 20, 2.8, 0, Math.PI * 2);
  ctx.fill();

  // Expedition jacket
  ctx.fillStyle = '#d97706';
  ctx.beginPath();
  ctx.roundRect(-8, -8, 17, 20, 4);
  ctx.fill();

  // Jacket highlight
  ctx.fillStyle = '#f59e0b';
  ctx.beginPath();
  ctx.roundRect(-5, -7, 11, 16, 3);
  ctx.fill();

  // Head
  ctx.fillStyle = '#fde68a';
  ctx.beginPath();
  ctx.arc(1, -14, 7.2, 0, Math.PI * 2);
  ctx.fill();

  // Eye dot for directional clarity
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.arc(4.5, -14.2, 1.3, 0, Math.PI * 2);
  ctx.fill();

  // Wide-brim explorer hat
  ctx.fillStyle = '#5c2d0c';
  ctx.beginPath();
  ctx.ellipse(1, -18.5, 13, 3.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#78350f';
  ctx.beginPath();
  ctx.roundRect(-5.5, -25.5, 13, 8, 3);
  ctx.fill();

  // Hat band
  ctx.fillStyle = '#dc2626';
  ctx.fillRect(-5.5, -20.5, 13, 2);

  ctx.restore();
}

function drawParticles(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camX: number,
  camY: number,
  w: number,
  h: number
): void {
  for (const pt of world.particles) {
    if (!pt.active) continue;
    const sx = w / 2 + (pt.x - camX);
    const sy = h / 2 + (pt.y - camY);
    if (sx < -20 || sx > w + 20 || sy < -20 || sy > h + 20) continue;

    const alpha = Math.max(0, (pt.life / pt.maxLife) * 0.88);
    ctx.fillStyle = `rgba(${pt.r}, ${pt.g}, ${pt.b}, ${alpha})`;
    ctx.beginPath();
    ctx.arc(sx, sy, pt.size, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const chip of world.chips) {
    ctx.save();
    ctx.translate(w/2+chip.x-camX,h/2+chip.y-camY);
    ctx.rotate(chip.angle);
    ctx.scale(chip.size,chip.size);
    ctx.globalAlpha=Math.min(1,chip.life*4);
    ctx.fillStyle='#443b32';
    ctx.beginPath();
    ctx.moveTo(-1,-.5);
    ctx.lineTo(.63,-.72);
    ctx.lineTo(1,.29);
    ctx.lineTo(.14,.8);
    ctx.lineTo(-.94,.48);
    ctx.fill();
    ctx.fillStyle='#bf9964';
    ctx.fillRect(-.9,-.5,1.53,.4);
    ctx.restore();
  }
}

const reducedMotion=window.matchMedia('(prefers-reduced-motion: reduce)');

// The back of each cloud passes behind the island. The nearer wisps cross
// the explorer, then separate to either side of his wake.
function drawFallClouds(
  ctx:CanvasRenderingContext2D, world:WorldState, w:number, h:number,
  camX:number, camY:number, zoom:number, foreground:boolean, scene?:ThreeLandscape
) {
  const {cloudDistance:distance,mist}=world.descent;
  if(!mist || world.dead || !clouds.naturalWidth || !clouds.complete) return;
  const density=mist*(1-spaceDepth(upperSky(world)))*(1-.65*twilight(world))*
    (reducedMotion.matches ? .3 : 1);
  if(density<.01) return;
  const px=w/2+(world.player.x-camX)*zoom;
  const py=h/2+(world.player.y-camY)*zoom;
  const spacing=980;
  const first=Math.max(0,Math.floor((distance-170)/spacing)-1);
  const last=Math.ceil((distance+h/zoom+300)/spacing);
  ctx.save();
  for(let i=first;i<=last;i++) {
    const offset=170+i*spacing+110*Math.sin(i*4.12)-distance;
    const size=1+.15*Math.sin(i*2.65);
    const drift=55*Math.sin(i*8.3+world.elapsed*.35);
    function puff(top:boolean,x:number,y:number,width:number,height:number,alpha:number) {
      if(y-height/2>h || y+height/2<0 || x-width/2>w || x+width/2<0) return;
      const sy=top ? 0 : 495, sw=clouds.naturalWidth, sh=top ? 480 : clouds.naturalHeight-sy;
      if(scene) scene.plane(clouds,0,sy,sw,sh,x,y,width,height,alpha*density,.94);
      else {
        ctx.globalAlpha=alpha*density;
        ctx.drawImage(clouds,0,sy,sw,sh,x-width/2,y-height/2,width,height);
      }
    }
    if(!foreground) {
      const width=Math.max(w*1.55,980*zoom)*size;
      puff(i%2===0,w/2+drift,py+(offset-48)*zoom*.87,width,310*zoom*size,.85);
      continue;
    }
    const y=py+offset*zoom*1.16;
    const split=smoothStep((70-offset)/225);
    const spread=(115+split*155)*zoom;
    const width=900*size*zoom;
    const height=290*size*zoom;
    // Put the opaque billows just outside the silhouette, leaving the
    // translucent ends to brush across the character and nearby ledges.
    puff(true,px-spread+width*.19+drift,y-24*zoom,width,height,.46);
    puff(false,px+spread-width*.25+drift,y+32*zoom,width,height*.95,.43);
  }
  ctx.restore();
}

function drawFallSpeedLines(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  const vy = world.player.vy;
  if (world.player.grounded || vy < 580 || reducedMotion.matches) return;

  const intensity = Math.min(1, (vy - 580) / 880);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.28})`;
  ctx.lineWidth = 1.6;
  const scroll = world.descent.distance;

  for (let i = 0; i < 16; i++) {
    const lx = ((i * 151 + 39) % w);
    const ly = h - ((i * 223 + scroll * (1 + (i % 3) * 0.18)) % (h + 140));
    const len = 38 + intensity * 85;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx, ly + len);
    ctx.stroke();
  }
  ctx.restore();
}

function lerpCamera(start: number, end: number, t: number) {
  return start + (end - start) * t;
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  width: number,
  height: number,
  landscape?: ThreeLandscape | null
): void {
  const shakeMag = world.camera.trauma * world.camera.trauma * 12;
  const shakeX = shakeMag > 0.1 ? (Math.sin(world.elapsed * 95) * shakeMag) : 0;
  const shakeY = shakeMag > 0.1 ? (Math.cos(world.elapsed * 110) * shakeMag) : 0;
  const focus = smoothStep(world.deathTime / 0.84);
  const camX = lerpCamera(world.camera.x + shakeX, world.player.x, focus);
  const camY = lerpCamera(world.camera.y + shakeY, world.player.y - 9, focus);

  const dusk = twilight(world);
  const scene = sunrise.complete && sunrise.naturalWidth && landscape?.begin(world, width, height, dusk, sunrise,ctx.getTransform().a,upperSky(world))
    ? landscape : undefined;
  if (scene) ctx.clearRect(0, 0, width, height);
  else {
    // WebGL draws its own planets. Only download the atlas for Canvas.
    if (landscape!==null && (!landscape || sunrise.naturalWidth) && !planets.src) {
      planets.src=textureUrl('planets');
    }
    drawSky(ctx, world, width, height);
  }
  drawMountains(ctx, world, width, height, scene);
  drawClouds(ctx, world, width, height, scene);
  drawCloseClouds(ctx, world, width, height, false, scene);

  // Zoom the playable world independently of the sky, cloud layers and HUD.
  // Leave room for adjacent ledges on laptops and ease off on narrow screens.
  const baseZoom = Math.max(1.12, Math.min(1.85, width / 740, height / 420));
  const zoom = lerpCamera(baseZoom, Math.min(4.5, height / 132), focus);
  const viewWidth = width / zoom;
  const viewHeight = height / zoom;
  drawFallClouds(ctx,world,width,height,camX,camY,zoom,false,scene);
  const terrain = rockArt.every(({atlas}) => atlas.complete && atlas.naturalWidth) ? scene?.terrain : undefined;
  let order = 50;
  function platform(rock: Rock) {
    if (!terrain) {
      drawRock(ctx, rock, world.elapsed, camX, camY, viewWidth, viewHeight);
      return;
    }
    const x = viewWidth/2 + rock.x-camX;
    const y = viewHeight/2 + rock.y+rock.dipOffset-camY;
    const extent = rock.appearance===5 ? Math.max(190,rock.h*1.45,rootExtent(rock)) : rootExtent(rock);
    if (x < -rock.w*.6-15 || x > viewWidth+rock.w*.6+15 || y < -extent-16 || y > viewHeight+40) return;
    const {atlas,crop}=rockArt[rock.appearance];
    const light=terrain.place(rock,atlas,crop,x*zoom,y*zoom,zoom,1,order,1200+order*5,rock.appearance===5,rock,ledges);
    order++;
    light.fire.value.set(0,0,0);
    if(rock.dragon && rock.dragon.age>=0) {
      const fire=breath(rock,world.deathTime);
      const fade = Math.max(0,Math.min(1,(.5-world.deathTime)/.32));
      const energy = fire.clock<wakeDelay ? fire.clock/wakeDelay :
        Math.max(1-(fire.clock-wakeDelay)*9,Math.min(1,fire.length/30));
      const pulse = .9+.1*Math.sin((world.elapsed+world.deathTime)*29);
      light.fire.value.set(fire.x-rock.x,fire.height*fire.scale,energy*fade*pulse);
      light.jet.value.set(fire.facing*Math.cos(fire.angle),-Math.sin(fire.angle)).multiplyScalar(fire.length*fade);
    }
  }
  ctx.save();
  ctx.scale(zoom, zoom);
  drawAltitudeMarkers(ctx, world, viewWidth, viewHeight);
  // Generated rows are ordered top to bottom. Keep the starter in front
  // of any upper cliff that extends below its landing surface.
  for (const rock of world.rocks) {
    if (!rock.isStarter) platform(rock);
  }
  const starter = world.rocks[0];
  if (starter?.isStarter) platform(starter);
  scene?.render(world.camera.x,world.camera.y,zoom);
  for (const rock of world.rocks) {
    if (!rock.dragon) continue;
    const x = viewWidth / 2 + rock.x - camX;
    const y = viewHeight / 2 + rock.y + rock.dipOffset - camY;
    // An active dragon can fire into view from beyond the nest's bounds.
    if (rock.dragon.age<0 && (Math.abs(x - viewWidth / 2) > viewWidth / 2 + 550 || y < -440 || y > viewHeight + 540)) continue;
    drawDragon(ctx, rock, world.elapsed + world.deathTime, camX, camY, viewWidth, viewHeight, world.deathTime, dusk, scene?.actors);
    if (y >= -8 && y <= viewHeight + 8) drawNestLip(ctx, rock, x, y);
  }
  ctx.restore();
  drawCloseClouds(ctx, world, width, height, true);
  ctx.save();
  ctx.scale(zoom, zoom);
  if (world.dead) {
    drawDeath(ctx, world.deathTime, viewWidth / 2 + world.player.x - camX,
      viewHeight / 2 + world.player.y + world.player.h / 2 - camY, world.player.facing,
      () => drawExplorer(ctx, world, camX, camY, viewWidth, viewHeight, scene?.actors), scene?.actors);
  } else {
    drawParticles(ctx, world, camX, camY, viewWidth, viewHeight);
    drawExplorer(ctx, world, camX, camY, viewWidth, viewHeight, scene?.actors);
  }
  ctx.restore();
  if (!world.dead) {
    drawFallSpeedLines(ctx, world, width, height);
    drawFallClouds(ctx,world,width,height,camX,camY,zoom,true);
  }
}
