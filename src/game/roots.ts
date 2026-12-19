import type { Rock } from './types';
import { surfaceOffset } from './surface';
import { CONFIG } from './config';

type Knot = { x:number; y:number; z:number; radius:number };
export type Strand = { knots:Knot[]; phase:number; length:number; main:boolean; offset:number };

// The starter's painted cliff extends well below its collision body.
function rootLength(rock:Rock) {
  return Math.min(236, 35 + .33*rock.w + (rock.isStarter ? 62 : .54*rock.h));
}

export function rootExtent(rock:Rock) {
  return Math.max(rock.h,(rock.longRootLength ?? rootLength(rock))+27);
}

// A swinging tip may be visible or within reach long after its cliff
// has left the viewport. Include wind as well as the pendulum arc.
export function rootSideReach(rock: Rock, wind = 0) {
  const swing = rock.rootSwing;
  if (!wind && !swing && !rock.longRootLength) return 0;
  const length = rock.longRootLength ?? rootLength(rock);
  return length * (.04 + Math.abs(rootBend(1,wind)) + (swing ? Math.abs(Math.sin(swing.angle)) : 0));
}

// Horizontal fraction of the hanging length. Bend the tip more than the
// anchor and shorten the vertical projection as the stem blows sideways.
export function rootBend(t: number, wind: number) {
  return wind * CONFIG.rootWindBend * (.4 + .6*t);
}

export function rootDrift(t: number, length: number, time: number, phase: number, bend: number) {
  return t*length*(bend + t*.04*Math.sin(time*1.3+phase-t*2));
}

// Stable per mountain, independent of load order and gameplay randomness.
// Coordinates use the Canvas convention (+Y down from the landing line).
export function growRoots(rock:Rock) {
  let seed=Math.floor(rock.mossHue*1000000) ^ Math.round(rock.w*100);
  function random() {
    seed=(Math.imul(seed,1664525)+1013904223)>>>0;
    return seed/4294967296;
  }
  const strands:Strand[]=[];
  const scale=Math.min(1.25,.42+rock.w/300);
  const count=rock.w<84 ? 1 : rock.w<185 ? 2 : 3+Math.floor(random()*2);
  const first=rock.appearance===5 || random()<.5 ? -1 : 1;
  for(let i=0;i<count;i++) {
    const side=i%2 ? -first : first;
    // Leave a corridor for the waterfall on the right of the wet islands.
    const wet=rock.appearance===5 && side===1 && i<2;
    const anchor=rock.w*side*(wet ? .32 : (i<2 ? .25 : .075)+.07*random());
    const reach=side*rock.w*(wet ? .115 : i<2 ? .10+.085*random() :
      rock.appearance===5 ? -.04 : .03+.07*random());
    const long = i === 0 && rock.longRootLength !== undefined;
    const length = i === 0 ? rock.longRootLength ?? rootLength(rock) : rootLength(rock)*(.46+.49*random());
    const phase=random()*6.28;
    const radius=(long ? Math.max(1.18,scale) : scale)*(2.55+random()*1.4);
    const twist=random()*6.28;
    const knots:Knot[]=[];
    const steps=Math.ceil(length/3.4)+10;
    // Keep decorative growth on its own sequence so extra rootlets do
    // not change the placement of any of the climbable stems.
    let growthSeed=seed;
    function growth() {
      growthSeed=(Math.imul(growthSeed,22695477)+1)>>>0;
      return growthSeed/4294967296;
    }
    const joint=.23+growth()*.22;
    for(let j=0;j<=steps;j++) {
      const t=j/steps;
      const arc=1-Math.pow(1-Math.min(1,t*2.7),3);
      const wave=t*(long ? 24 : 11)+twist;
      const x=anchor+reach*arc+scale*(Math.sin(wave)*3.2+Math.sin(wave*2.4)*1.3)*Math.min(t*8,1);
      const z=scale*(-20+Math.min(1,arc*1.27)*25+Math.sin(wave)*2.6);
      // Flared insertion, a woody knot at a fork, then taper under gravity.
      const swelling=1+.28*Math.exp(-((t-joint)**2)/.0016)+.88*Math.exp(-t*11);
      const r=radius*Math.pow(1-t,long ? .68 : 1.12)*swelling*(.95+.11*Math.sin(wave*2)+.08*growth())
        *Math.min(1,t*18);
      knots.push({x,y:4+t*length,z,radius:r});
    }
    const offset=surfaceOffset(rock,anchor);
    strands.push({knots,phase,length,offset,main:true});
    // Fork from actual trunk knots so the wind never separates the junctions.
    // A smaller root coils around the main stem before hanging free.
    const wrap=knots.slice(2,-3).map((p,j)=>{
      const t=j/(knots.length-6);
      const angle=phase+t*10+Math.sin(7*t+twist)*1.4;
      const offset=p.radius*Math.min(1,t*9)+scale*6*Math.max(0,t-.54);
      return {x:p.x+offset*Math.sin(angle),y:p.y,z:p.z+offset*Math.cos(angle),
        radius:p.radius*.49*(1-t*t)};
    });
    strands.push({knots:wrap,phase,length,offset,main:false});
    const forks=2+Math.floor(random()*3);
    for(let k=0;k<forks;k++) {
      const start=knots[Math.floor(steps*(k===0 ? joint : .12+.51*(k-1)/forks))];
      const drop=(length+4-start.y)*(.35+.63*random());
      const spread=(k%2 ? side : -side)*Math.min(drop*.32,scale*(4+random()*10));
      const angle=random()*6.28;
      const branch:Knot[]=[];
      const n=8+Math.ceil(drop/5);
      const width=start.radius*(.28+.34*random());
      for(let j=0;j<=n;j++) {
        const t=j/n;
        const bend=1-Math.exp(-t*6);
        const x=start.x+bend*(spread*(.88+.12*Math.sin(t*5))+scale*1.6*Math.sin(t*9+angle));
        branch.push({x,y:start.y+drop*t,z:start.z+bend*(3.5*Math.sin(angle+t*8)+3),radius:width*(1-t)});
      }
      strands.push({knots:branch,phase,length,offset,main:false});
    }

    // Bundles begin inside the wood, follow it briefly, then separate
    // into pendulous fibers. Keep the longest strands on the thick roots.
    const bundles=2+Math.floor(growth()*3);
    for(let b=0;b<bundles;b++) {
      const startIndex=Math.floor(steps*(b===0 ? .105 : .14+.46*growth()));
      const start=knots[startIndex];
      const direction=b%2 ? side : -side;
      const spread=direction*scale*(4+11*growth());
      const drop=(length+4-start.y)*(.21+.57*growth());
      const count=2+Math.floor(3*growth());
      for(let k=0;k<count;k++) {
        const extent=drop*(1-k/count*.67);
        const width=start.radius*(k===0 ? .40 : .10+.11*growth());
        const fan=spread+(growth()-.5)*8*scale;
        const curl=growth()*6.28;
        const thread:Knot[]=[];
        const n=Math.ceil(extent/5)+5;
        for(let j=0;j<=n;j++) {
          const t=j/n, bend=1-Math.exp(-t*7);
          const follow=Math.min(steps-startIndex,t*extent*steps/length,3);
          const knot=knots[startIndex+Math.floor(follow)];
          const next=knots[Math.min(steps,startIndex+Math.floor(follow)+1)];
          const center=knot.x+(next.x-knot.x)*(follow%1);
          const wave=Math.sin(t*6+curl)+.35*Math.sin(t*17+curl);
          thread.push({
            x:center+bend*(fan+wave*scale),y:start.y+t*extent,
            z:start.z+bend*(5+Math.sin(curl+t*4)*3),
            radius:width*(1-t)*(.92+.08*Math.sin(t*12+curl)),
          });
        }
        strands.push({knots:thread,phase,length,offset,main:false});
      }
    }
  }
  return strands;
}

const cache=new WeakMap<Rock,Strand[]>();
export function rootsFor(rock:Rock) {
  let roots=cache.get(rock);
  if(!roots) {
    roots=growRoots(rock);
    cache.set(rock,roots);
  }
  return roots;
}

export function drawRoots(ctx:CanvasRenderingContext2D,rock:Rock,time:number,wind=0) {
  ctx.save();
  ctx.lineCap='round';
  for(const {knots,phase,length,offset} of rootsFor(rock)) {
    ctx.save();
    ctx.translate(0,offset);
    const swing=rock.rootSwing;
    if(swing && swing.phase===phase) {
      ctx.translate(swing.pivot,4);
      ctx.rotate(-swing.angle);
      ctx.translate(-swing.pivot,-4);
    }
    let lastX=0, lastY=0;
    for(let i=0;i<knots.length;i++) {
      const b=knots[i];
      const t=(b.y-4)/length;
      const bend=rootBend(t,wind);
      const x=b.x+rootDrift(t,length,time,phase,bend);
      const y=4+(b.y-4)*Math.sqrt(1-bend*bend);
      if(i) {
        ctx.beginPath();
        ctx.moveTo(lastX,lastY);
        ctx.lineTo(x,y);
        ctx.strokeStyle=t<.26 ? '#52552d' : '#473427';
        ctx.lineWidth=knots[i-1].radius+b.radius;
        ctx.stroke();
      }
      lastX=x;
      lastY=y;
    }
    ctx.restore();
  }
  ctx.restore();
}
