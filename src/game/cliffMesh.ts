import { BufferGeometry, BufferAttribute } from 'three';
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
  const nx = rock ? 2*Math.max(16,Math.ceil(width*.16)) : 46;
  const ny = rock ? 24 : 42;
  const stride = nx+1;
  // Reserve both skins, the shelf and up to nine rings of eight vertices per spur.
  const faceSize = stride*(ny+1);
  const shelf = rock ? surfaceProfile(rock).length : 0;
  const spurs = rock?.spurs?.length ?? 0;
  const capacity = faceSize*2 + shelf*2 + spurs*9*8;
  const xyz=new Float32Array(capacity*3), uv=new Float32Array(capacity*2), shade=new Float32Array(capacity);
  const Index = capacity >= 65535 ? Uint32Array : Uint16Array;
  const shellSize = 12*nx*ny + 6*Math.max(0,shelf-1);
  const indices=new Index(shellSize+spurs*8*7*6);
  let count=0, cursor=0;
  function vertex(x:number,y:number,z:number,u:number,v:number,light:number,at=count++) {
    xyz[3*at]=x; xyz[3*at+1]=y; xyz[3*at+2]=z;
    uv[2*at]=crop.x+crop.width*u; uv[2*at+1]=crop.y+crop.height*v;
    shade[at]=light;
  }
  function quad(a:number,b:number,c:number,d:number) {
    indices[cursor++]=a; indices[cursor++]=b; indices[cursor++]=c;
    indices[cursor++]=b; indices[cursor++]=d; indices[cursor++]=c;
  }
  // Draw the back before the front to keep translucent foliage from
  // writing depth over the rocks behind it. Join both skins at the rim
  // instead of stretching the outermost transparent texel over the sides.
  // Evaluate the relief once and write the matching front vertex directly.
  for(let j=0;j<=ny;j++) for(let i=0;i<=nx;i++){
    const u=i/nx, v=j/ny;
    const [x,y,z]=point(u,v);
    const a=count;
    const join=Math.min(1,i,nx-i,j*.45,ny-j);
    const back=-depth*(1.35+.19*Math.sin(Math.PI*u));
    vertex(x*(1-.11*join),y,z+(back-z)*join,u,v,.81);
    vertex(x,y,z, u,v,1,a+faceSize);
    if(i && j) quad(a-stride-1,a-1,a-stride,a);
  }
  count+=faceSize;
  const backIndices=cursor;
  for(let i=0;i<backIndices;i++) indices[cursor++]=indices[i]+faceSize;
  if(rock) {
    // An actual walkable shelf receding from the contact edge.
    const v=(crop.surface-crop.y)/crop.height;
    const profile=surfaceProfile(rock);
    for(let i=0;i<profile.length;i++) {
      const x=rock.w*(i/(profile.length-1)-.5);
      const u=x/width+.5;
      const a=count;
      vertex(x,-profile[i],0,u,v+.018,1.1);
      vertex(x*.89,-surfaceOffset(rock,x*.89),-depth*1.36,u,v-.012,1.1);
      if(i) quad(a-2,a-1,a,a+1);
    }
  }
  if(rock?.spurs) {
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
      const sides=5+level%3;
      const radius=cell*(i===0 || i===5 ? .44 : .69+.02*level);
      const tilt=Math.sin(i*31+rock.mossHue)*.19;
      const rings=[[.06,.66],[.21,1],[.36,.87],[.48,.93],[.64,.68],[.74,.71],[.87,.41],[.96,.26],[1,0]];
      for(let j=0;j<rings.length;j++) {
        const [t,k]=rings[j];
        for(let side=0; side<=sides;side++) {
          const angle=side/sides*Math.PI*2+level;
          const x=Math.cos(angle), z=Math.sin(angle);
          const a=count;
          const vertical=t+(j>0 && j<rings.length-1 ? .033*Math.sin(3*angle+level+j) : 0);
          const y=-length*vertical;
          const u=.21+i*.107+x*.088;
          const v=(crop.surface-crop.y)/crop.height+.065+.126*(1-Math.cos(t*Math.PI*2))*.5;
          const facet=k*(1+.13*Math.sin(2*angle+j+level));
          vertex(center*(arch ? 1 : 1-.36*t)+radius*(x*facet+tilt*t),y,
            -depth*.97+z*facet*Math.min(depth*.44,radius),u,v,.46+.29*t);
          if(side && j) quad(a-sides-2,a-1,a-sides-1,a);
        }
      }
    }
    // Keep the original draw order with spurs before the translucent shell.
    const spurIndices=indices.slice(shellSize,cursor);
    indices.copyWithin(spurIndices.length,0,shellSize);
    indices.set(spurIndices);
  }
  const geometry=new BufferGeometry();
  geometry.setAttribute('position',new BufferAttribute(xyz.subarray(0,count*3),3));
  geometry.setAttribute('uv',new BufferAttribute(uv.subarray(0,count*2),2));
  geometry.setAttribute('shade',new BufferAttribute(shade.subarray(0,count),1));
  geometry.setIndex(new BufferAttribute(indices.subarray(0,cursor),1));
  return geometry;
}
