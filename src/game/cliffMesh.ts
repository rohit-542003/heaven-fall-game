import { BufferGeometry, Float32BufferAttribute } from 'three';
import type { Rock } from './types';
import { surfaceOffset, surfaceProfile } from './surface';

export interface Crop { x:number; y:number; width:number; height:number; surface:number }

// All mesh coordinates are in unzoomed game units, with the origin on the
// collision line. Distant peaks use atlas pixels and a centered origin.
export function cliffProfile(crop: Crop, rock?: Rock) {
  const width = rock ? rock.w * crop.width / (crop.width-28) : crop.width;
  const sx = width / crop.width;
  const depth = Math.min(58, width * .21);
  const lip = crop.surface - crop.y;
  const body = crop.height - lip;
  const height = rock?.spurs ? Math.min(rock.h*.88, Math.max(46,rock.w*.62),145) : body*sx;
  const seed = rock?.mossHue ?? crop.x;
  function point(u:number, v:number): [number, number, number] {
    const t = Math.max(0, (v*crop.height-lip)/body);
    const edge = Math.sin(Math.PI*u);
    const bulge = Math.sin(t*Math.PI);
    const ribs = Math.sin(38*u+seed+t*1.6)*.09 + Math.cos(93*u+seed-t*3)*.04
      + Math.sin(157*u+seed*3+t*7)*.024;
    const z = depth*((edge-1)*.55 + bulge*(.16+ribs) - .67*t*t);
    const y = rock ? (v*crop.height<lip ? (lip-v*crop.height)*Math.min(sx,.32) : -height*t)
      : (.5-v)*crop.height;
    const x=(u-.5)*width;
    // Ease the relief into the cliff face, keeping the bottom silhouette
    // and the waterfall plume intact. The contact rim stays at z=0.
    if(rock) return [x, y-surfaceOffset(rock,x)*Math.max(0,1-t), z*Math.min(1,t*4)];
    return [x,y,z];
  }
  return {width, depth, height, point};
}

export function cliffMesh(crop:Crop, rock?: Rock) {
  const {width,depth,height,point} = cliffProfile(crop,rock);
  const xyz:number[]=[], uv:number[]=[], shade:number[]=[], indices:number[]=[];
  function vertex(x:number,y:number,z:number,u:number,v:number,light:number) {
    xyz.push(x,y,z);
    uv.push(crop.x+crop.width*u,crop.y+crop.height*v);
    shade.push(light);
  }
  function quad(a:number,b:number,c:number,d:number) {
    indices.push(a,b,c,b,d,c);
  }
  // Curved face, recessed back and sloping sides. Anchor both rims to
  // the original silhouette so arches, roots and crystals stay distinct.
  const nx = rock ? 2*Math.max(16,Math.ceil(width*.16)) : 46;
  const ny = rock ? 24 : 42;
  const stride = nx+1;
  // Draw the back before the front to keep translucent foliage from
  // writing depth over the rocks behind it. Join both skins at the rim
  // instead of stretching the outermost transparent texel over the sides.
  for(let face=1;face>=0;face--){
    for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
      const u=i/nx, v=j/ny;
      const [x,y,z]=point(u,v);
      const a=shade.length;
      const join = face ? Math.min(1,i,nx-i,j*.45,ny-j) : 0;
      const back = -depth*(1.35+.19*Math.sin(Math.PI*u));
      vertex(x*(1-.11*join),y,z+(back-z)*join,u,v,face ? .81 : 1);
      if(i && j) quad(a-stride-1,a-1,a-stride,a);
    }
  }
  if(rock) {
    // An actual walkable shelf receding from the contact edge.
    const v=(crop.surface-crop.y)/crop.height;
    const profile=surfaceProfile(rock);
    for(let i=0;i<profile.length;i++) {
      const x=rock.w*(i/(profile.length-1)-.5);
      const u=x/width+.5;
      const a=shade.length;
      vertex(x,-profile[i],0,u,v+.018,1.1);
      vertex(x*.89,-surfaceOffset(rock,x*.89),-depth*1.36,u,v-.012,1.1);
      if(i) quad(a-2,a-1,a,a+1);
    }
  }
  if(rock?.spurs) {
    const shell=indices.splice(0);
    const levels=rock.spurs;
    const arch = rock.appearance===6 || rock.appearance===11 || rock.appearance===15;
    const peak = arch ? (levels[1]>levels[4]?1:4) : (levels[2]>levels[3]?2:3);
    // Let the arch pillars carry the depth instead of filling the opening.
    const cell=rock.w/levels.length;
    for (let i=0;i<levels.length;i++) {
      if(arch && (i===2 || i===3)) continue;
      const level=levels[i], center=cell*(i+.5)-rock.w/2;
      const taper=1-Math.abs(center/rock.w)*1.55;
      const length=rock.h*(i===peak?1:taper*(.7+level*.06));
      if(length<height*.35) continue;
      const count=5+level%3;
      const radius=cell*(i===0 || i===5 ? .44 : .69+.02*level);
      const tilt=Math.sin(i*31+rock.mossHue)*.19;
      const rings=[[.06,.66],[.21,1],[.36,.87],[.48,.93],[.64,.68],[.74,.71],[.87,.41],[.96,.26],[1,0]];
      for(let j=0;j<rings.length;j++) {
        const [t,k]=rings[j];
        for(let side=0; side<=count;side++) {
          const angle=side/count*Math.PI*2+level;
          const x=Math.cos(angle), z=Math.sin(angle);
          const a=shade.length;
          const vertical=t+(j>0 && j<rings.length-1 ? .033*Math.sin(3*angle+level+j) : 0);
          const y=-length*vertical;
          const u=.21+i*.107+x*.088;
          const v=(crop.surface-crop.y)/crop.height+.065+.126*(1-Math.cos(t*Math.PI*2))*.5;
          const facet=k*(1+.13*Math.sin(2*angle+j+level));
          vertex(center*(arch ? 1 : 1-.36*t)+radius*(x*facet+tilt*t),y,
            -depth*.97+z*facet*Math.min(depth*.44,radius),u,v,.46+.29*t);
          if(side && j) quad(a-count-2,a-1,a-count-1,a);
        }
      }
    }
    for(const index of shell) indices.push(index);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new Float32BufferAttribute(xyz,3));
  geometry.setAttribute('uv',new Float32BufferAttribute(uv,2));
  geometry.setAttribute('shade',new Float32BufferAttribute(shade,1));
  geometry.setIndex(indices);
  return geometry;
}
