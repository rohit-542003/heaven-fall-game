import { Bone, Skeleton, BufferAttribute, BufferGeometry, DynamicDrawUsage, Vector3 } from 'three';

export const parents = {
  root:null, spine:'root', head:'spine', leftArm:'spine', rightArm:'spine',
  leftElbow:'leftArm', rightElbow:'rightArm', leftBoot:'root', rightBoot:'root',
  tail:'root', leftWing:'root', rightWing:'root', leftTip:'leftWing', rightTip:'rightWing',
} as const;
export type Joint = keyof typeof parents;
export type ActorPose = Pick<ActorMesh,'cursor'|'tube'|'turn'|'skin'|'pose'> & {
  hide?:(start:number)=>void;
};
const joints = Object.keys(parents) as Joint[];

// A cross-section along a bone. The optional last three numbers select
// the center and signed half-span of a strip in the original painted atlas.
export type Section = [x:number, y:number, z:number, radius:number, depth:number,
  u?:number, v?:number, span?:number];
export type Point = [number, number, number];
const sides = 16;
const circle = Array.from({length:sides}, (_,i) => {
  const a = i * 2 * Math.PI / sides;
  return [Math.cos(a), Math.sin(a)];
});

// Batch the articulated surfaces into one indexed draw per creature.
// All positions are local to the feet, in game units, with +Z toward the viewer.
export class ActorMesh extends BufferGeometry {
  readonly skeleton = new Skeleton(joints.map(name => Object.assign(new Bone(), {name})));

  // The IK solver supplies joint centers in mesh space each frame. Rotate
  // about those centers relative to an identity bind pose, then inherit the parent.
  pose(name:Joint, [x,y,z]:Point, rx:number, ry:number, rz:number) {
    const bone = this.skeleton.bones[joints.indexOf(name)];
    bone.rotation.set(rx,ry,rz);
    bone.position.set(-x,-y,-z).applyQuaternion(bone.quaternion);
    bone.position.x+=x;
    bone.position.y+=y;
    bone.position.z+=z;
  }

  skin(start:number, name:Joint, blend?:(x:number,y:number,z:number)=>number) {
    const joint=joints.indexOf(name), parent=joints.indexOf(parents[name] ?? 'root');
    const indices=this.getAttribute('skinIndex'), weights=this.getAttribute('skinWeight');
    const p=this.getAttribute('position');
    for(let i=start;i<this.count;i++) {
      const w=blend ? blend(p.getX(i),p.getY(i),p.getZ(i)) : 1;
      indices.setXYZW(i,joint,parent,0,0);
      weights.setXYZW(i,w,1-w,0,0);
    }
  }

  private triangles = new Uint16Array(16384 * 6);
  private count = 0;
  private indices = 0;
  private tangent = new Vector3();
  private lateral = new Vector3();
  private front = new Vector3();

  constructor() {
    super();
    joints.forEach((name,i)=>{
      const parent=parents[name];
      if(parent) this.skeleton.bones[joints.indexOf(parent)].add(this.skeleton.bones[i]);
    });
    const index = new BufferAttribute(this.triangles, 1).setUsage(DynamicDrawUsage);
    this.setIndex(index);
    for (const [key, size] of [['position',3], ['normal',3], ['pixel',2], ['pigment',4], ['skinIndex',4], ['skinWeight',4]] as const) {
      this.setAttribute(key, new BufferAttribute(new Float32Array(16384 * size),size).setUsage(DynamicDrawUsage));
    }
  }

  reset() {
    this.count = this.indices = 0;
  }

  finish() {
    for (const key of ['position','normal','pixel','pigment','skinIndex','skinWeight']) {
      const a = this.getAttribute(key) as BufferAttribute;
      a.clearUpdateRanges();
      a.addUpdateRange(0, this.count * a.itemSize);
      a.needsUpdate = true;
    }
    this.index!.clearUpdateRanges();
    this.index!.addUpdateRange(0, this.indices);
    this.index!.needsUpdate = true;
    this.setDrawRange(0, this.indices);
  }

  // Rotate the skull and all its attached details about the mouth.
  turn(start: number, x: number, y: number, pitch: number, yaw: number, depth=0) {
    const c = Math.cos(pitch), s = Math.sin(pitch), a = Math.cos(yaw), b = Math.sin(yaw);
    for (const key of ['position','normal']) {
      const attr = this.getAttribute(key);
      for (let i = start; i < this.count; i++) {
        const dx = attr.getX(i), dy = attr.getY(i), dz = attr.getZ(i);
        const side = c*dx - s*dy;
        attr.setXYZ(i, (key === 'position' ? x : 0) + side*a + dz*b,
          (key === 'position' ? y : 0) + s*dx + c*dy, (key === 'position' ? depth : 0) + dz*a - side*b);
      }
    }
  }

  get cursor() { return this.count; }

  // Positive span samples a horizontal texture strip. Negative span samples
  // vertically, for the flanks, wings and muzzle. No span uses solid pigment.
  tube(color: number, rings: Section[], texture = 1, vertical = false) {
    const position = this.getAttribute('position'), normal = this.getAttribute('normal');
    const pixel = this.getAttribute('pixel'), pigment = this.getAttribute('pigment');
    const indices=this.getAttribute('skinIndex'), weights=this.getAttribute('skinWeight');
    if (this.count + rings.length*sides > position.count) throw new Error('Actor vertex capacity exceeded');
    const r = (color>>16)/255, g = ((color>>8)&255)/255, b = (color&255)/255;
    for (let j=0; j<rings.length; j++) {
      const [x,y,z,w,d,u=0,v=0,span=0] = rings[j];
      const prev = rings[Math.max(0,j-1)], next = rings[Math.min(rings.length-1,j+1)];
      const t = this.tangent.set(next[0]-prev[0],next[1]-prev[1],next[2]-prev[2]);
      const slope = (prev[3]-next[3])/Math.max(.01,t.length());
      t.normalize();
      const l = vertical ? this.lateral.set(0,1,0) : this.lateral.set(-t.y,t.x,0).normalize();
      if (l.lengthSq()<.001) l.set(1,0,0);
      const f = this.front.crossVectors(t,l).normalize();
      for (let k=0; k<sides; k++) {
        const [a,h] = circle[k], i = this.count++;
        position.setXYZ(i,x+l.x*w*a+f.x*d*h,y+l.y*w*a+f.y*d*h,z+f.z*d*h);
        const nz = h*w/Math.max(.01,d);
        normal.setXYZ(i,l.x*a+f.x*nz+t.x*slope,l.y*a+f.y*nz+t.y*slope,f.z*nz+t.z*slope);
        pixel.setXY(i,u+Math.max(span,0)*a,v+Math.min(span,0)*a);
        pigment.setXYZW(i,r,g,b,span ? texture : 0);
        indices.setXYZW(i,0,0,0,0);
        weights.setXYZW(i,1,0,0,0);
        if (j) {
          const n = k===sides-1 ? i-k : i+1;
          this.triangles[this.indices++] = i-sides;
          this.triangles[this.indices++] = n-sides;
          this.triangles[this.indices++] = i;
          this.triangles[this.indices++] = n-sides;
          this.triangles[this.indices++] = n;
          this.triangles[this.indices++] = i;
        }
      }
    }
  }
}
