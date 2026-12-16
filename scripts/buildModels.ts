// Rebuild the two original, self-contained glTF skins with npm run models.
// Runtime texture atlases add finer color detail over the baked vertex colors.
import { writeFile } from 'node:fs/promises';
import { Bone, BufferGeometry, Color, DoubleSide, Float32BufferAttribute, MeshStandardMaterial,
  Scene, Skeleton, SkinnedMesh, Uint16BufferAttribute, Vector3 } from 'three';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { ModelRig } from '../src/game/modelRig';
import type { Section } from '../src/game/actorMesh';
import { buildClimber } from '../src/game/climberModel';
import { buildDragon, dragonColors } from '../src/game/dragonModel';
import { breath } from '../src/game/dragons';
import { createInitialWorld } from '../src/game/engine';

// The exporter uses the browser FileReader interface to join binary chunks.
Object.assign(globalThis,{FileReader:class {
  result?:ArrayBuffer;
  onloadend?:()=>void;
  async readAsArrayBuffer(blob:Blob) {
    this.result=await blob.arrayBuffer();
    this.onloadend?.();
  }
}});

const variant=3<<21;
const {hide,sail}=dragonColors(variant);
const world=createInitialWorld(1200,800,0,()=>.5);
const nest=world.cells.get('0,-1')!;
Object.assign(nest.dragon!,{variant,age:.92});

class BindPose extends ModelRig {
  parts:{start:number; rings:Section[]; color:number; texture:number}[]=[];
  override tube(color:number,rings:Section[],texture=1,vertical=false) {
    this.parts.push({start:this.cursor,rings,color,texture});
    super.tube(color,rings,texture,vertical);
  }
  // Joint rotations relative to this neutral pose are supplied at runtime.
  override skin() {}
}

async function make(name:'climber'|'dragon') {
  const rig=new BindPose();
  const dragon=name==='dragon';
  if(dragon) buildDragon(rig,nest,breath(nest),0);
  else buildClimber(rig,world.player,0);
  const vertices:number[]=[], colors:number[]=[], layout:number[]=[], indices:number[]=[];
  const joints:number[]=[], weights:number[]=[];
  const rgb=new Color(), p=new Vector3();
  function vertex(joint:number,color:number,u=0,v=0,texture=0,shade=1) {
    vertices.push(p.x,p.y,p.z);
    rgb.setHex(color);
    colors.push(Math.min(1,rgb.r*shade),Math.min(1,rgb.g*shade),Math.min(1,rgb.b*shade));
    layout.push(u,v,texture,dragon && color===hide ? 1 : dragon && color===sail ? 2 : 0);
    joints.push(joint+1,0,0,0);
    weights.push(1,0,0,0);
  }
  function stitch(n:number,sides:number) {
    for(let k=0;k<sides;k++) {
      const a=n+k,b=n+(k+1)%sides;
      indices.push(a-sides,b-sides,a,b-sides,b,a);
    }
  }
  // Small sculpted forms bound directly to their supporting joint.
  function form(j:number,color:number,x:number,y:number,z:number,
    w:number,h:number,d:number,sweep=0) {
    const center=new Vector3().setFromMatrixPosition(rig.frames[j]);
    for(let i=0;i<=6;i++) {
      const t=Math.PI*i/6, r=Math.sin(t);
      const n=vertices.length/3;
      for(let k=0;k<10;k++) {
        const a=k*Math.PI/5;
        p.set(x+w*r*Math.cos(a)+sweep*Math.cos(t),y+h*Math.cos(t),z+d*r*Math.sin(a)).add(center);
        const shade=.83+.17*Math.cos(t);
        if(dragon && color===hide) {
          vertex(j,color,417+Math.cos(a)*r*8+(j%5)*8,162-6*Math.cos(t),.94,shade);
        } else vertex(j,color,0,0,0,shade);
      }
      if(i) stitch(n,10);
    }
  }

  for(const {start,rings,color,texture} of rig.parts) {
    const wide=rings.some(r=>r[3]>3);
    const sides=wide ? 28 : 12;
    for(let j=0;j<rings.length;j++) {
      const [, , ,w,d,u=0,v=0,span=0]=rings[j];
      const n=vertices.length/3;
      for(let k=0;k<sides;k++) {
        const a=k*Math.PI*2/sides, c=Math.cos(a), s=Math.sin(a);
        const fluting=dragon && color===0xc3966d ? .09*Math.cos(a*7) :
          !dragon && color===0xc79466 ? .045*Math.sin(a*8+j*.7) : 0;
        p.set(w?c*(1+fluting):0,d?s*(1+fluting):0,0).applyMatrix4(rig.frames[start+j]);
        vertex(start+j,color,u+Math.max(0,span)*c,v+Math.min(0,span)*c,span?texture:0);
      }
      if(j) stitch(n,sides);
    }
    if(!dragon) {
      if(color===0x513124) {
        // Swept hair, ears, brow, nose and short beard.
        for(let i=0;i<11;i++) {
          const a=i*2.4;
          form(start+2,i%2?0x311e16:0x41261b,Math.cos(a)*2.56,.54+.61*Math.sin(i),
            Math.sin(a)*2.4,1.73,1.42,1.4,-.68);
        }
        for(const s of [-1,1]) {
          form(start+4,0xa96142,-.9,-.2,3.6*s,.78,1.12,.5);
          form(start+4,0x2b1c14,3.22,.68,s*2.05,1.08,.32,.52,.22);
          form(start+4,0x281912,3.47,.04,s*1.9,.44,.25,.34);
          form(start+7,0x462b20,1.1,-.2,2.3*s,1.97,1.25,.78,-.56);
        }
        form(start+5,0xb77551,3.62,-.09,0,.94,1.05,.85,-.38);
        form(start+8,0x39221a,.26,.24,0,2.22,1.14,2.29,.3);
      }
      if(color===0x573420 && rings.length===7) {
        for(const s of [-1,1]) {
          form(start+1,0xb28a4d,.22,0,s*2.04,1.06,.49,.19);
          form(start+5,0x261916,0,.26,s*.41,4.14,.49,1.74);
        }
      }
      if(color===0x573420 && rings.length===5) {
        form(start+1,0x75452b,0,.04,2.1,2.92,1.04,.42);
        form(start+1,0xd9aa60,0,-.5,2.55,.57,.57,.29);
      }
      if(color===0xc79466 && rings.length===6) {
        for(const s of [-1,1]) {
          form(start+1,0x56331f,2.8,.22,4.28*s,1.06,2.32,.85,.34);
          form(start+1,0xc79956,3.08,.24,5.1*s,.98,.66,.26);
        }
      }
    } else {
      if(color===hide && rings.length===13) {
        // Staggered, overlapping scutes along both sides of the arched neck.
        for(let j=1;j<12;j++) for(const side of [-1,1]) for(let row=0;row<3;row++) {
          const r=rings[j][3], a=(row-1)*.49;
          form(start+j,hide,row%2 ? 1.35 : 0,r*Math.sin(a)-1,
            side*(r*Math.cos(a)-.56),3.74,2.21,1,-1.79);
        }
      }
      if(color===0xc3966d) {
        for(let j=1;j<4;j++) {
          const r=rings[j][3];
          form(start+j,0xa67d52,0,0,0,r*1.19,r*1.1,r);
        }
      }
      if(color===hide && rings.length===8 && rings[0][0]===-33) {
        for(const side of [-1,1]) for(let j=0;j<4;j++) {
          form(start+2,hide,-5+j*2.82,4.5-j*.48,side*8.2,2.5,1.48,1.64,-.82);
        }
        for(let j=0;j<3;j++) form(start+4,0xb6956c,-j*3.3,4+j*.68,0,.98,1.33+j*.31,1.12,-.8);
      }
    }
  }

  const geo=new BufferGeometry();
  geo.setAttribute('position',new Float32BufferAttribute(vertices,3));
  geo.setAttribute('color',new Float32BufferAttribute(colors,3));
  geo.setAttribute('layout',new Float32BufferAttribute(layout,4));
  geo.setAttribute('skinIndex',new Uint16BufferAttribute(joints,4));
  geo.setAttribute('skinWeight',new Float32BufferAttribute(weights,4));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  const normals=geo.getAttribute('normal');
  for(let i=0;i<normals.count;i++) {
    if(p.fromBufferAttribute(normals,i).lengthSq()<.01) normals.setXYZ(i,0,1,0);
  }
  const material=new MeshStandardMaterial({vertexColors:true,side:DoubleSide,roughness:dragon?.52:.84});
  const mesh=new SkinnedMesh(geo,material);
  mesh.name=name;
  const root=new Bone();
  root.name='Root';
  const bones=rig.frames.map((frame,i)=>{
    const bone=new Bone();
    bone.name='Joint_'+i;
    frame.decompose(bone.position,bone.quaternion,bone.scale);
    root.add(bone);
    return bone;
  });
  mesh.add(root);
  mesh.bind(new Skeleton([root,...bones]));
  const scene=new Scene();
  scene.add(mesh);
  const data=await new GLTFExporter().parseAsync(scene,{binary:true,trs:true});
  if(!(data instanceof ArrayBuffer)) throw new Error('Expected binary glTF');
  await writeFile('public/models/'+name+'.glb',new Uint8Array(data));
  console.log(name,vertices.length/3,'vertices',indices.length/3,'triangles',bones.length,'joints');
}
await make('climber');
await make('dragon');
