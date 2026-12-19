import { DoubleSide, Mesh, Points, Scene, ShaderMaterial, Texture, Vector2, Vector3, Vector4 } from 'three';
import { cliffMesh, type Crop } from './cliffMesh';
import { cascadeMesh, sprayMesh, sprayVertex, sprayFragment, waterVertex, waterFragment } from './cascade';
import type { Rock } from './types';
import { island, mountain } from './waterfall';
import { rootMesh, rootVertex, rootFragment } from './rootMesh';
import { flowNoise } from './flowNoise';

const vertexCommon = `
  uniform vec2 viewSlope;
  uniform float unit, clock, pixels;
  vec4 projectCliff(vec3 p) {
    // Off-axis orthographic projection. The landing line at z=0 stays
    // fixed as the camera exposes different sides of the rock.
    p.xy += viewSlope*p.z;
    p.z *= .02;
    return projectionMatrix*modelViewMatrix*vec4(p,1.);
  }
`;
const fragmentCommon = `
  uniform float clock, opacity, dusk;
`;
const stoneVertex = `
  attribute float shade;
  varying vec3 local;
  varying vec2 texel;
  varying float occlusion;
  void main() {
    texel=uv;
    occlusion=shade;
    local=position;
    gl_Position=projectCliff(position);
  }
`;
const stoneFragment = flowNoise + `
  uniform float wetness;
  uniform sampler2D atlas;
  uniform sampler2D stone;
  uniform vec4 bounds;
  uniform vec3 fire;
  uniform vec2 jet;
  uniform vec2 viewSlope;
  varying vec3 local;
  varying vec2 texel;
  varying float occlusion;
  void main() {
    vec2 size=vec2(textureSize(atlas,0));
    vec2 inside=min(texel-bounds.xy,bounds.zw-texel);
    vec4 sampleRock=texture2D(atlas,texel/size,-.32);
    sampleRock.a*=smoothstep(1.,10.,min(inside.x,inside.y));
    vec3 n=normalize(cross(dFdx(local),dFdy(local)));
    vec3 base=sampleRock.rgb;
    // Restore local contrast only when a texel spans multiple display pixels.
    float closeup=1.-smoothstep(.55,1.4,length(fwidth(texel)));
    if(closeup>0. && sampleRock.a>.96) {
      vec3 blur=(texture2D(atlas,(texel+vec2(1.,0.))/size).rgb
                +texture2D(atlas,(texel-vec2(1.,0.))/size).rgb
                +texture2D(atlas,(texel+vec2(0.,1.))/size).rgb
                +texture2D(atlas,(texel-vec2(0.,1.))/size).rgb)*.25;
      base+=clamp(base-blur,-.09,.09)*.65*closeup;
    }
    // Sample the rock faces in world space, independent of shaft height.
    if(occlusion<.8) {
      vec2 p=vec2(local.x+local.z*.58,local.y+local.x*.21);
      vec2 fold=abs(fract(p/vec2(123.,75.))*2.-1.);
      vec2 fold2=abs(fract(p.yx/vec2(53.,42.))*2.-1.);
      vec3 basalt=texture2D(stone,(vec2(1040.,704.)+fold*vec2(205.,108.))/vec2(textureSize(stone,0))).rgb;
      vec3 grain=texture2D(stone,(vec2(1080.,725.)+fold2*vec2(167.,92.))/vec2(textureSize(stone,0))).rgb;
      base=mix(basalt,grain,.31)*1.14;
      sampleRock.a=1.;
    } else if(occlusion>1.05) {
      base*=.76+.075*sin(local.x*.56+local.z*.28)*cos(local.z*.39-local.x*.14);
    }
    if(sampleRock.a<.045) discard;
    vec3 sun=normalize(vec3(-.74,.69,.48));
    float diffuse=max(0.,dot(n,sun));
    vec3 key=mix(vec3(1.,.85,.62),vec3(.56,.73,1.),dusk);
    vec3 sky=mix(vec3(.70,.77,.85),vec3(.38,.5,.70),dusk);
    vec3 rock=base*(sky+key*(diffuse*.66+.21*max(0.,n.y)))*occlusion;
    vec3 view=normalize(vec3(-viewSlope,1.));
    float sheen=pow(max(0.,dot(n,normalize(view+sun))),18.);
    rock+=key*sheen*.09;
    if(wetness>0.){
      // Rain darkens porous stone. Fine channels hold their position on
      // the cliff while specular highlights run down them in world units.
      vec2 p=vec2(local.x+.23*local.z,-local.y);
      float ridges=flow(p*vec2(.25,.039));
      float water=flow(vec2(p.x*.43+ridges*.9,(p.y-clock*42.)*.087));
      float rivulet=smoothstep(.66,.88,ridges)*smoothstep(.48,.9,water);
      float rim=occlusion>1.05 ? .32+.68*water : 0.;
      float glint=pow(max(0.,dot(n,normalize(view+vec3(-.35,.86,.38)))),32.);
      rock*=1.-wetness*vec3(.28,.20,.13);
      rock+=wetness*vec3(.53,.78,.95)*(.31*glint+.37*rivulet+.32*rim);
    }
    float along=clamp(dot(local.xy-fire.xy,jet)/max(1.,dot(jet,jet)),0.,1.);
    vec2 dist=(fire.xy+jet*along-local.xy)*vec2(.012,.025);
    rock+=fire.z*vec3(1.,.32,.06)*(.18+base*.68)/(1.+dot(dist,dist));
    gl_FragColor=vec4(rock,opacity*sampleRock.a);
  }
`;

function buildItem(scene: Scene, atlas:Texture, stone:Texture, crop:Crop, wet:boolean, rock?:Rock) {
  const path = rock ? island : mountain;
  const drop = path[path.length-1][1]-path[0][1];
  const uniforms={
    shelf:{value:(path[rock ? 3 : 4][1]-path[0][1])/drop},
    atlas:{value:atlas}, stone:{value:stone}, viewSlope:{value:new Vector2()}, fire:{value:new Vector3()},
    jet:{value:new Vector2()}, rootSwing:{value:new Vector3(-1,0,0)}, stormWind:{value:0},
    bounds:{value:new Vector4(crop.x,crop.y,crop.x+crop.width,crop.y+crop.height)},
    unit:{value:rock ? rock.w/(crop.width-28) : 1}, pixels:{value:1},
    clock:{value:0}, opacity:{value:1}, dusk:{value:0}, wetness:{value:0},
  };
  function shader(vertex:string,fragment:string,solid=false) {
    const mat=new ShaderMaterial({
      uniforms, vertexShader:vertexCommon+vertex, fragmentShader:fragmentCommon+fragment,
      side:DoubleSide, transparent:true, depthWrite:solid,
    });
    mat.forceSinglePass=true;
    return mat;
  }
  const parts:(Mesh | Points)[]=[
    new Mesh(cliffMesh(crop,rock),shader(stoneVertex,stoneFragment,true)),
  ];
  if(rock) parts.push(new Mesh(rootMesh(rock),shader(rootVertex,rootFragment,true)));
  if(wet) {
    parts.push(new Mesh(cascadeMesh(crop,rock),shader(waterVertex,waterFragment)),
      new Points(sprayMesh(crop,rock),shader(sprayVertex,sprayFragment)));
  }
  for(const part of parts) {
    part.frustumCulled=false;
    scene.add(part);
  }
  return {uniforms,parts,seen:0};
}

// Keep GPU resources bounded even on an endless climb. The world recycles
// rock objects when the player travels beyond the terrain streaming window.
export function createTerrain(scene:Scene, maxAnisotropy=1) {
  const textures=new Map<HTMLImageElement,Texture>();
  const items=new Map<object,ReturnType<typeof buildItem>>();
  function texture(image:HTMLImageElement) {
    let map=textures.get(image);
    if(!map) {
      map=new Texture(image);
      map.flipY=false;
      // A short, broad shelf can compress the vertical texture coordinates
      // much more than the horizontal ones. Preserve detail along the ledge.
      map.anisotropy=Math.min(8,maxAnisotropy);
      map.needsUpdate=true;
      textures.set(image,map);
    }
    return map;
  }
  let frame=0, width=0, height=0, ratio=1, time=0, dusk=0;
  function release(key:object) {
    for(const part of items.get(key)!.parts) {
      scene.remove(part);
      part.geometry.dispose();
      (part.material as ShaderMaterial).dispose();
    }
    items.delete(key);
  }
  return {
    begin(w:number,h:number,dpr:number,t:number,light:number) {
      frame++;
      width=w;
      height=h;
      ratio=dpr;
      time=t;
      dusk=light;
      for(const [key,item] of items) {
        if(frame-item.seen>45) release(key);
        else for(const part of item.parts) part.visible=false;
      }
    },
    place(key:object, image:HTMLImageElement, crop:Crop, x:number,y:number,
      scale:number,opacity:number,order:number,z:number,wet:boolean,rock?:Rock,stone=image) {
      let item=items.get(key);
      if(!item) {
        item=buildItem(scene,texture(image),texture(stone),crop,wet,rock);
        items.set(key,item);
      }
      const {parts,uniforms}=item;
      item.seen=frame;
      uniforms.clock.value=time+(rock?.mossHue ?? order*.73);
      uniforms.dusk.value=dusk;
      uniforms.pixels.value=ratio*scale;
      uniforms.opacity.value=opacity;
      const swing=rock?.rootSwing;
      uniforms.rootSwing.value.set(swing?.phase ?? -1,swing?.pivot ?? 0,swing?.angle ?? 0);
      uniforms.viewSlope.value.set(.14*Math.tanh((x/width-.5)*2),-.075-.075*Math.tanh((y/height-.5)*2));
      for(const [i,part] of parts.entries()) {
        part.visible=true;
        part.position.set(x,height-y,z);
        part.scale.set(scale,scale,1);
        part.renderOrder=order+i*.1;
      }
    return uniforms;
    },
    dispose() {
      for(const key of items.keys()) release(key);
      for(const texture of textures.values()) texture.dispose();
    },
  };
}
