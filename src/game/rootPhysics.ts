import { rootsFor, rootExtent, rootSideReach, rootBend, rootDrift, type Strand } from './roots';
import { surfaceY } from './surface';
import type { InputSnapshot, Rock, WorldState } from './types';

// Match the wind and pivot used by both renderers. Distance is measured
// down the unswung stem, whose knots are uniformly spaced in Y.
function handhold(rock:Rock, root:Strand, distance:number, world:WorldState) {
  const t=Math.min(1,distance/root.length);
  const f=t*(root.knots.length-1), i=Math.min(root.knots.length-2,Math.floor(f));
  const a=root.knots[i], b=root.knots[i+1], pivot=root.knots[0].x;
  const bend=rootBend(t,world.weather.wind);
  const dx=a.x+(b.x-a.x)*(f-i)-pivot+rootDrift(t,root.length,world.elapsed+rock.mossHue,root.phase,bend);
  const dy=distance*Math.sqrt(1-bend*bend);
  const angle=rock.rootSwing?.phase===root.phase ? rock.rootSwing.angle : 0;
  const c=Math.cos(angle), s=Math.sin(angle);
  return {x:rock.x+pivot+dx*c+dy*s, y:rock.y+rock.dipOffset+root.offset+4+dy*c-dx*s};
}

function catchStem(world:WorldState,dt:number) {
  const p=world.player;
  let best=Infinity;
  let grip:typeof p.grip;
  let facing=p.facing;
  // Each arm can reach out to either side, from shoulder height to overhead.
  // Sweep both through the frame so a brief fingertip catch counts in freefall.
  const reach=17, tolerance=21;
  const steps=Math.max(1,Math.ceil(Math.hypot(p.vx,p.vy)*dt/9));
  const handTop = p.y + Math.min(0,p.vy*dt) - 32 - tolerance;
  const handBottom = p.y + Math.max(0,p.vy*dt) - 14 + tolerance;
  const tipBend = rootBend(1,world.weather.wind);
  const minVertical = Math.sqrt(1-tipBend*tipBend);
  for(const rock of world.rocks) {
    if(Math.abs(p.x-rock.x)>rock.w*.6+155+rootSideReach(rock,world.weather.wind) || p.y<rock.y-85 || p.y>rock.y+rootExtent(rock)+65) continue;
    for(const [index,root] of rootsFor(rock).entries()) {
      if(!root.main) continue;
      // Wind lifts the tip, so include deeper knots in the hands' swept
      // height range. A rotating stem still needs the full sweep.
      const samples=Math.ceil((root.length-20)/4);
      let first = 0, last = samples;
      if (rock.rootSwing?.phase !== root.phase) {
        const anchorY = rock.y + rock.dipOffset + root.offset + 4;
        const stride = (root.length - 20) / samples;
        first = Math.max(0, Math.floor((handTop - anchorY - 18) / stride));
        last = Math.min(samples, Math.ceil(((handBottom - anchorY)/minVertical - 18) / stride));
      }
      for(let k=first;k<=last;k++) {
        const d=18+(root.length-20)*k/samples;
        const h=handhold(rock,root,d,world);
        for(let j=0;j<=steps;j++) {
          const dx=h.x-(p.x+p.vx*dt*j/steps);
          const dy=h.y-(p.y+p.vy*dt*j/steps-32);
          const side=Math.abs(dx)<1 ? p.facing : dx>0 ? 1 : -1;
          const gap=Math.hypot(Math.max(0,Math.abs(dx)-reach),dy-Math.max(0,Math.min(18,dy)));
          if(gap>tolerance) continue;
          // Prefer early contact near the eventual hanging pose.
          const score=Math.hypot(Math.abs(dx)-9,dy)+j*5;
          if(score>=best) continue;
          best=score;
          facing=side;
          grip={rock,index,distance:d,lean:0,pull:0,stride:0,climbing:false,
            catchHand:side===p.facing ? 1 : -1,catchTime:0};
        }
      }
    }
  }
  if(!grip) return;
  const {rock,index,distance}=grip;
  const root=rootsFor(rock)[index];
  const angle=rock.rootSwing?.phase===root.phase ? rock.rootSwing.angle : 0;
  rock.rootSwing={phase:root.phase,pivot:root.knots[0].x,angle,
    speed:Math.max(-4,Math.min(4,p.vx/(distance+32)))};
  p.facing=facing;
  p.grip=grip;
  p.grounded=false;
  p.landedRockId=null;
  p.jumpBufferTimer=p.coyoteTimer=p.peakFallSpeed=p.landingTime=0;
  p.scaleX=p.scaleY=1;
  p.launchTime=0;
}

// Return true while the root, rather than free flight, drives the player.
export function stepRoots(world:WorldState,input:InputSnapshot,dt:number,dir:number) {
  const p=world.player;
  if(!input.grabHeld) p.grabLocked=false;
  for(const rock of world.rocks) {
    const swing=rock.rootSwing;
    if(!swing || rock===p.grip?.rock) continue;
    swing.speed+=(-18*swing.angle-4*swing.speed)*dt;
    swing.angle+=swing.speed*dt;
    if(Math.abs(swing.angle)+Math.abs(swing.speed)<.004) rock.rootSwing=undefined;
  }
  if(p.grip && (input.grabPressed || input.jumpJustPressed || !world.rocks.includes(p.grip.rock))) {
    p.grip=undefined;
    p.grabLocked=true;
    p.launchTime=.26;
    if(input.jumpJustPressed) p.jumpsRemaining=Math.max(1,p.jumpsRemaining);
    return false;
  }
  if(!p.grip && !p.grabLocked && (input.grabHeld || input.grabPressed) && !input.jumpJustPressed) catchStem(world,dt);
  const g=p.grip;
  if(!g) return false;
  g.catchTime=Math.min(.2,(g.catchTime ?? .2)+dt);
  const {rock}=g, root=rootsFor(rock)[g.index], swing=rock.rootSwing!;
  const climb=Number(!!input.climb)-Number(!!input.descend);
  const before=g.distance;
  g.distance=Math.max(18,Math.min(root.length-2,before-climb*dt*105));
  g.climbing=before!==g.distance;
  g.stride+=(before-g.distance)*.14;
  if(g.pull || (g.distance<=18 && climb>0)) {
    g.pull=Math.min(1,g.pull+dt/.36);
  }
  // Damped pendulum. Include the offset of a curved trunk from its pivot.
  const radius=g.distance+32;
  const at=handhold(rock,root,g.distance,world);
  const offset=at.x-rock.x-swing.pivot;
  // The hanging climber also catches the gust, but can still pump against it.
  swing.speed+=dt*((dir*920+world.weather.wind*440-1050*offset/radius)/radius-1.12*swing.speed);
  swing.angle+=dt*swing.speed;
  if(Math.abs(swing.angle)>.97) {
    swing.angle=Math.sign(swing.angle)*.97;
    swing.speed*=-.18;
  }
  const hold=handhold(rock,root,g.distance,world);
  const pull=g.pull*g.pull*(3-2*g.pull);
  g.lean=(1-pull)*Math.atan2(hold.x-rock.x-swing.pivot,radius)*.85;
  const c=Math.cos(g.lean), s=Math.sin(g.lean);
  const margin=Math.max(0,rock.w/2-16);
  const topX=rock.x+Math.max(-margin,Math.min(margin,swing.pivot));
  p.x=(hold.x-9*p.facing*c+32*s)*(1-pull)+topX*pull;
  p.y=(hold.y+9*p.facing*s+32*c)*(1-pull)+(surfaceY(rock,topX)-p.h/2)*pull;
  p.vx=Math.max(-480,Math.min(480,swing.speed*radius*c));
  p.vy=-swing.speed*offset-(g.distance!==before ? climb*105 : 0);
  // There is no handhold below the last usable knot. Keep the swing's
  // horizontal momentum and require a fresh grab before catching again.
  if(climb<0 && g.distance>=root.length-2 && !g.pull) {
    p.grip=undefined;
    p.grabLocked=true;
    p.launchTime=.26;
    p.vy=Math.max(105,p.vy);
    return false;
  }
  if(g.pull===1) {
    p.grip=undefined;
    p.grabLocked=true;
    p.vx=p.vy=0;
    return false;
  }
  return true;
}
