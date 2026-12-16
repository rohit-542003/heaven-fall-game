import { beginDragon, groundDragon } from './dragonLight';
import { textureUrl } from './assets';
import { drawMist, drawSleepingDragon } from './sleepingDragon';
import type { Actors } from './threeActors';
import { jetHeight, jetWidth, paintJet } from './fireJet';
import type { Rock } from './types';
import { breath, dragonTraits, fireHeight, poseScale, wakeDelay } from './dragons';
import { dragonAtlas, drawCrown } from './dragonVariants';

const jet = document.createElement('canvas');
jet.width = jetWidth;
jet.height = jetHeight;
const brush = jet.getContext('2d')!;
const frame = brush.createImageData(jetWidth, jetHeight);

function glow(ctx: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number, intensity: number) {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = Math.min(1, intensity);
  ctx.translate(x, y);
  ctx.scale(rx, ry);
  const light = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
  light.addColorStop(0, '#ff9024');
  light.addColorStop(0.34, '#fa48009c');
  light.addColorStop(1, '#ff390000');
  ctx.fillStyle = light;
  ctx.fillRect(-1, -1, 2, 2);
  ctx.restore();
}

const source = new Image();
source.src = textureUrl('dragon-motion');

export function drawDragon(ctx: CanvasRenderingContext2D, rock: Rock, time: number,
  camX: number, camY: number, w: number, h: number, deathTime: number, dusk: number, actors?: Actors) {
  if (!rock.dragon) return;
  const fire = breath(rock, deathTime);
  const { jaw, height, scale } = fire;
  const x = w / 2 + fire.x - camX;
  const y = h / 2 + fire.y - camY;
  const margin = rock.dragon.age < 0 ? 210*scale : fire.range + fireHeight/2;
  if (x < -margin || x > w + margin || y < -margin || y > h + margin) return;
  const footY = y+height*scale;
  if (!fire.length && (footY < -24*scale || footY > h+154*scale)) return;
  const age = fire.clock;
  fire.length *= Math.max(0, Math.min(1, (0.5 - deathTime) / 0.32));
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(rock.dragon.facing, 1);
  ctx.save();
  ctx.scale(scale,scale);
  const pulse = 0.88 + 0.08 * Math.sin(time * 29) + 0.04 * Math.sin(time * 53);
  if (actors && source.complete && source.naturalWidth) {
    ctx.save();
    ctx.translate(94-jaw,height);
    ctx.scale(102,7);
    const shadow=ctx.createRadialGradient(0,0,0,0,0,1);
    shadow.addColorStop(0,'rgba(11,9,18,.86)');
    shadow.addColorStop(1,'rgba(11,9,18,0)');
    ctx.fillStyle=shadow;
    ctx.fillRect(-1,-1,2,2);
    ctx.restore();
  }
  if (actors && source.complete && source.naturalWidth && actors.dragon(ctx,rock,fire,time,source,dusk)) {
    if (age<0) drawMist(ctx,time,rock.mossHue);
  } else {
    drawCanvasDragon(ctx,rock,fire,time,dusk,pulse);
  }
  ctx.restore();
  drawFlame(ctx,rock,fire,time,pulse,actors);
  ctx.restore();
}

function drawCanvasDragon(ctx: CanvasRenderingContext2D, rock: Rock, fire: ReturnType<typeof breath>,
  time:number, dusk:number, pulse:number) {
  const {pose,jaw,height,clock:age}=fire;
  const layer = beginDragon(jaw, height);
  layer.imageSmoothingQuality = 'high';
  const traits = dragonTraits(rock.dragon!.variant);
  const sprite = source.complete && source.naturalWidth ? dragonAtlas(source, traits.palette) : null;
  const turning = age > 0.24 && (fire.turn > 0 || Math.abs(fire.pitch) > 0.001);
  if (sprite && age < 0) {
    drawSleepingDragon(layer, sprite, time, rock.mossHue);
  } else if (sprite) {
    const width = pose.x ? 629 : 625;
    const h = pose.bottom - pose.y;
    const drawPose = () => layer.drawImage(sprite, pose.x, pose.y, width, h,
      (pose.x - pose.jawX) * poseScale, (pose.y - pose.jawY) * poseScale,
      width * poseScale, h * poseScale);
    layer.save();
    layer.translate(fire.baseJaw - jaw, height - fire.baseHeight);
    layer.rotate(fire.tilt);
    if (turning) {
      layer.beginPath();
      layer.rect(-250, -150, 300, 270);
      layer.rect(-24, -19, 58, 38);
      layer.clip('evenodd');
    }
    drawPose();
    layer.restore();
    if (turning) {
      const rootX = fire.baseJaw - jaw - 35;
      const rootY = height - fire.baseHeight;
      const endX = -fire.side * 19 * Math.cos(fire.pitch);
      const endY = -19 * Math.sin(fire.pitch);
      for (let i = 0; i <= 10; i++) {
        const t = i / 10;
        layer.save();
        layer.translate(rootX + (endX - rootX) * t, rootY + (endY - rootY) * t);
        layer.beginPath();
        layer.ellipse(0, 0, 12, 10 - t * 2, 0, 0, Math.PI * 2);
        layer.clip();
        layer.drawImage(sprite, 389 + i * 3, 772, 65, 61, -12, -10, 24, 20);
        layer.restore();
      }
      layer.save();
      layer.scale(fire.side, 1);
      layer.rotate(fire.pitch);
      layer.beginPath();
      layer.moveTo(-35, -17);
      layer.lineTo(16, -21);
      layer.lineTo(16, 20);
      layer.lineTo(-26, 17);
      layer.quadraticCurveTo(-19, 0, -35, -17);
      layer.clip();
      drawPose();
      layer.restore();
    }
  } else {
    layer.fillStyle = '#463327';
    layer.beginPath();
    layer.ellipse(-78, 17, 87, 22, 0, 0, Math.PI * 2);
    layer.fill();
  }
  if (sprite) {
    layer.save();
    layer.scale(fire.side, 1);
    layer.rotate(turning ? fire.pitch : fire.tilt);
    drawCrown(layer, pose, traits);
    layer.restore();
  }
  const heat = age < 0 ? 0 : age < wakeDelay ? age / wakeDelay : Math.min(1, fire.length / 24);
  groundDragon(ctx, rock, jaw, height, dusk, pulse * heat);
}

function drawFlame(ctx: CanvasRenderingContext2D,rock:Rock,fire:ReturnType<typeof breath>,time:number,pulse:number,actors?:Actors) {
  const {clock:age, scale} = fire;
  const jaw=fire.jaw*scale, height=fire.height*scale;
  ctx.scale(fire.side, 1);
  if (age >= 0 && age < wakeDelay) {
    const charge = age / wakeDelay;
    glow(ctx, -19 + charge * 16, 1, 18 + charge * 19, 8 + charge * 12, charge * pulse);
    glow(ctx, -2, 0, 9, 7, charge * charge);
  } else if (fire.length > 0) {
    const reach = fire.length;
    const power = pulse * Math.min(1, reach / 32);
    glow(ctx, -4, 0, 41, 29, power);

    const litRock = Math.min(reach, fire.side > 0 ? rock.w - jaw : jaw);
    glow(ctx, litRock * 0.5, height, litRock * 0.7, 19, power * 0.48);
    ctx.rotate(fire.angle);
    glow(ctx, reach * 0.5, 0, reach * 0.64, 44, power * 0.52);
    if (!actors?.flame(ctx,time,reach,fire.range)) {
      paintJet(frame.data, time, reach,fire.range);
      const cols = Math.ceil(reach * 1.5);
      brush.putImageData(frame, 0, 0, 0, 0, cols, jetHeight);
      ctx.drawImage(jet, 0, 0, cols, jetHeight, 0, -fireHeight/2, reach, fireHeight);
    }

    // Sparks follow individual trajectories instead of stretching with the jet.
    ctx.lineCap = 'round';
    for (let i = 0; i < 45; i++) {
      const u = (time * (1.5 + (i % 9) * 0.13) + i * 0.618034) % 1;
      const d = u * fire.range;
      if (d > reach) continue;
      const lift = Math.sin(i * 17.3) * 43;
      const dy = u * lift - u * u * 21;
      ctx.globalAlpha = (1 - u) * power;
      ctx.strokeStyle = i % 3 ? '#ff9e23' : '#fff6bf';
      ctx.lineWidth = 0.5 + i % 3 * 0.36;
      ctx.beginPath();
      ctx.moveTo(d, dy);
      ctx.lineTo(Math.max(0, d - 3 - i % 6), dy - (lift - 42 * u) * 0.021);
      ctx.stroke();
    }
  }
}
