import { Euler, Matrix4, Vector3 } from 'three';
import { parents, type ActorPose, type Joint, type Point, type Section } from './actorMesh';

// Each cross-section has a joint in the GLB. The game supplies the joint
// frames, while the asset owns all vertices, skin weights and surface detail.
export class ModelRig implements ActorPose {
  cursor=0;
  private rotations=new Map<Joint,Matrix4>();
  private euler=new Euler();
  private tangent=new Vector3();
  private up=new Vector3();
  private front=new Vector3();
  private tmp=new Matrix4();
  private axis=new Vector3();

  constructor(readonly frames:Matrix4[]=[]) {}

  tube(_color:number,rings:Section[],_texture=1,vertical=false) {
    for(let i=0;i<rings.length;i++) {
      const [x,y,z,w,d]=rings[i];
      const a=rings[Math.max(0,i-1)], b=rings[Math.min(i+1,rings.length-1)];
      const t=this.tangent.set(b[0]-a[0],b[1]-a[1],b[2]-a[2]).normalize();
      // The rolled sleeve ends with two concentric rings. Coincident
      // centers still need an invertible bind frame for the skin.
      if(t.lengthSq()<.001) {
        const prev=rings[Math.max(0,i-2)];
        t.set(x-prev[0],y-prev[1],z-prev[2]).normalize();
        if(t.lengthSq()<.001) t.set(1,0,0);
      }
      const l=vertical ? this.up.set(0,1,0) : this.up.set(-t.y,t.x,0).normalize();
      if(l.lengthSq()<.001) l.set(1,0,0);
      const f=this.front.crossVectors(t,l).normalize();
      t.crossVectors(l,f);
      const matrix=this.frames[this.cursor] ??= new Matrix4();
      this.cursor++;
      matrix.makeBasis(l.multiplyScalar(Math.max(.01,w)),f.multiplyScalar(Math.max(.01,d)),t);
      matrix.setPosition(x,y,z);
    }
  }

  turn(start:number,x:number,y:number,pitch:number,yaw:number,z=0) {
    const transform=this.tmp.makeRotationFromEuler(this.euler.set(0,yaw,pitch,'YXZ')).setPosition(x,y,z);
    for(let i=start;i<this.cursor;i++) this.frames[i].premultiply(transform);
  }

  hide(start:number) {
    const center=this.axis.setFromMatrixPosition(this.frames[start]);
    const hidden=this.tmp.makeScale(0,0,0).setPosition(center);
    for(let i=start;i<this.cursor;i++) this.frames[i].copy(hidden);
  }

  pose(name:Joint,[x,y,z]:Point,rx:number,ry:number,rz:number) {
    let transform=this.rotations.get(name);
    if(!transform) this.rotations.set(name,transform=new Matrix4());
    transform.makeRotationFromEuler(this.euler.set(rx,ry,rz,'XYZ'));
    const center=this.axis.set(-x,-y,-z).applyMatrix4(transform);
    transform.setPosition(x+center.x,y+center.y,z+center.z);
  }

  skin(start:number,name:Joint,blend?:(x:number,y:number,z:number)=>number) {
    const transform=this.rotations.get(name)!;
    for(let i=start;i<this.cursor;i++) {
      const frame=this.frames[i];
      if(blend) {
        const p=this.axis.setFromMatrixPosition(frame);
        const weight=blend(p.x,p.y,p.z);
        const base=this.tmp.identity().elements;
        for(let k=0;k<16;k++) base[k]+=(transform.elements[k]-base[k])*weight;
        frame.premultiply(this.tmp);
      } else frame.premultiply(transform);
      for(let parent=parents[name];parent && parent!=='root';parent=parents[parent]) {
        frame.premultiply(this.rotations.get(parent)!);
      }
    }
  }
}
