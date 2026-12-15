import { CONFIG } from './engine';
import type { Rock, WorldState } from './types';

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function drawSky(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  const altitude = Math.max(0, (world.startY - world.camera.y) / CONFIG.pixelsPerMeter);
  const t = Math.min(1, altitude / 650);

  // Shifts smoothly from sunlit azure sky to crisp cobalt & deep alpine twilight
  const topR = Math.round(lerp(29, 11, t));
  const topG = Math.round(lerp(90, 20, t));
  const topB = Math.round(lerp(168, 58, t));

  const midR = Math.round(lerp(86, 28, t));
  const midG = Math.round(lerp(156, 55, t));
  const midB = Math.round(lerp(218, 108, t));

  const botR = Math.round(lerp(184, 58, t));
  const botG = Math.round(lerp(222, 96, t));
  const botB = Math.round(lerp(245, 154, t));

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0, `rgb(${topR}, ${topG}, ${topB})`);
  grad.addColorStop(0.58, `rgb(${midR}, ${midG}, ${midB})`);
  grad.addColorStop(1, `rgb(${botR}, ${botG}, ${botB})`);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Faint high-altitude stars when climbing above 220m
  if (t > 0.3) {
    const starAlpha = Math.min(0.65, (t - 0.3) * 0.9);
    ctx.fillStyle = `rgba(248, 250, 252, ${starAlpha})`;
    for (let i = 0; i < 28; i++) {
      const sx = ((i * 193 + 47) % w);
      const sy = ((i * 113 + Math.round(world.camera.y * 0.04)) % (h * 0.65) + h * 0.65) % (h * 0.65);
      const r = (i % 3 === 0 ? 1.7 : 1.1);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sun / Celestial orb in upper-right quiet sky region
  const sunX = w * 0.78;
  const sunY = h * 0.21 + t * 110;
  const glowRadius = 210;
  const glow = ctx.createRadialGradient(sunX, sunY, 14, sunX, sunY, glowRadius);
  glow.addColorStop(0, `rgba(255, 248, 220, ${0.46 - t * 0.2})`);
  glow.addColorStop(0.45, `rgba(254, 240, 185, ${0.16 - t * 0.08})`);
  glow.addColorStop(1, 'rgba(254, 240, 185, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(
    sunX - glowRadius,
    sunY - glowRadius,
    glowRadius * 2,
    glowRadius * 2
  );

  ctx.fillStyle = `rgba(255, 251, 235, ${0.88 - t * 0.25})`;
  ctx.beginPath();
  ctx.arc(sunX, sunY, 26, 0, Math.PI * 2);
  ctx.fill();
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

function drawClouds(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  for (const c of world.clouds) {
    const sx = w / 2 + (c.x - world.camera.x * c.parallax);
    const sy = h / 2 + (c.y - world.camera.y * c.parallax);
    if (sy < -130 || sy > h + 130) continue;

    ctx.fillStyle = `rgba(255, 255, 255, ${c.alpha})`;
    const rx1 = c.w * 0.46;
    const ry1 = c.h * 0.48;
    const rx2 = c.w * 0.31;
    const ry2 = c.h * 0.4;
    const rx3 = c.w * 0.29;
    const ry3 = c.h * 0.38;

    ctx.beginPath();
    ctx.ellipse(sx, sy, rx1, ry1, 0, 0, Math.PI * 2);
    ctx.moveTo(sx - c.w * 0.25 + rx2, sy + 7);
    ctx.ellipse(sx - c.w * 0.25, sy + 7, rx2, ry2, 0, 0, Math.PI * 2);
    ctx.moveTo(sx + c.w * 0.26 + rx3, sy + 6);
    ctx.ellipse(sx + c.w * 0.26, sy + 6, rx3, ry3, 0, 0, Math.PI * 2);
    ctx.fill();
  }
}

function drawRock(
  ctx: CanvasRenderingContext2D,
  rock: Rock,
  camX: number,
  camY: number,
  w: number,
  h: number
): void {
  const sx = w / 2 + (rock.x - camX);
  const sy = h / 2 + (rock.y + rock.dipOffset - camY);
  if (sy < -140 || sy > h + 140 || sx < -rock.w - 40 || sx > w + rock.w + 40) return;

  ctx.save();
  ctx.translate(sx, sy);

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
  ctx.roundRect(-rock.w / 2 - 2, -2, rock.w + 4, 11, 5);
  ctx.fill();

  ctx.fillStyle = `hsl(${rock.mossHue}, 52%, 52%)`;
  ctx.beginPath();
  ctx.roundRect(-rock.w / 2, -2, rock.w, 6, 3);
  ctx.fill();

  ctx.restore();
}

function drawExplorer(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  camX: number,
  camY: number,
  w: number,
  h: number
): void {
  const p = world.player;
  const sx = w / 2 + (p.x - camX);
  const sy = h / 2 + (p.y - camY);

  // Subtle shadow directly on top of rock when grounded
  if (p.grounded) {
    ctx.fillStyle = 'rgba(15, 23, 42, 0.26)';
    ctx.beginPath();
    ctx.ellipse(sx, sy + p.h / 2 + 1, 13 * p.scaleX, 3.5, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.save();
  ctx.translate(sx, sy + p.h / 2);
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
}

function drawFallSpeedLines(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  w: number,
  h: number
): void {
  const vy = world.player.vy;
  if (world.player.grounded || vy < 580) return;

  const intensity = Math.min(1, (vy - 580) / 880);
  ctx.save();
  ctx.strokeStyle = `rgba(255, 255, 255, ${intensity * 0.28})`;
  ctx.lineWidth = 1.6;
  const scroll = (world.elapsed * 1150) % (h + 160);

  for (let i = 0; i < 16; i++) {
    const lx = ((i * 151 + 39) % w);
    const ly = ((i * 223 + scroll * (1 + (i % 3) * 0.18)) % (h + 140)) - 70;
    const len = 38 + intensity * 85;
    ctx.beginPath();
    ctx.moveTo(lx, ly);
    ctx.lineTo(lx, ly + len);
    ctx.stroke();
  }
  ctx.restore();
}

export function renderWorld(
  ctx: CanvasRenderingContext2D,
  world: WorldState,
  width: number,
  height: number
): void {
  const shakeMag = world.camera.trauma * world.camera.trauma * 12;
  const shakeX = shakeMag > 0.1 ? (Math.sin(world.elapsed * 95) * shakeMag) : 0;
  const shakeY = shakeMag > 0.1 ? (Math.cos(world.elapsed * 110) * shakeMag) : 0;
  const camX = world.camera.x + shakeX;
  const camY = world.camera.y + shakeY;

  drawSky(ctx, world, width, height);
  drawAltitudeMarkers(ctx, world, width, height);
  drawClouds(ctx, world, width, height);

  for (const rock of world.rocks) {
    drawRock(ctx, rock, camX, camY, width, height);
  }

  drawParticles(ctx, world, camX, camY, width, height);
  drawExplorer(ctx, world, camX, camY, width, height);
  drawFallSpeedLines(ctx, world, width, height);
}
