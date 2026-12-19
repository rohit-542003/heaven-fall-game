import { DoubleSide, SkinnedMesh, OrthographicCamera, Scene, ShaderMaterial, Texture, Vector3, WebGLRenderer } from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { binaryUrl, loadBinary } from './assets';
import { ActorMesh, type ActorPose } from './actorMesh';
import { ModelRig } from './modelRig';
import type { GPUActors } from './gpuActors';
import { buildClimber } from './climberModel';
import { buildDragon, dragonColors } from './dragonModel';
import { breath, fireHeight, fireRange, wakeDelay } from './dragons';
import { createFlame } from './flameShader';
import { visibleArea } from './actorBounds';
import type { Rock, WorldState } from './types';

const vertexShader = `
  uniform vec3 viewpoint;
  #ifdef GLB_ACTOR
    attribute vec4 _layout;
    attribute vec3 color;
    uniform vec3 hideTint, sailTint;
  #else
    attribute vec2 pixel;
    attribute vec4 pigment;
  #endif
  varying vec4 tint;
  varying vec2 atlas;
  varying vec3 N, P;
  #include <skinning_pars_vertex>
  void main() {
    vec3 objectNormal = normal;
    vec3 transformed = position;
    // The exported GLBs use one joint per ring vertex. Avoid fetching
    // three extra bone matrices for vertices with a single influence.
    if (skinWeight.x == 1.) {
      mat4 bone = getBoneMatrix(skinIndex.x);
      objectNormal = ((bindMatrixInverse * bone * bindMatrix) * vec4(objectNormal,0.)).xyz;
      transformed = (bindMatrixInverse * (bone * (bindMatrix * vec4(transformed,1.)))).xyz;
    } else {
    #include <skinbase_vertex>
    #include <skinnormal_vertex>
    #include <skinning_vertex>
    }
    N = normalize(objectNormal);
    P = transformed;
    #ifdef GLB_ACTOR
      atlas=_layout.xy;
      // The GLB stores linear vertex colors. Regions 1 and 2 share the
      // same mesh across every hide and wing colorway.
      vec3 dye=mix(color*12.92,1.055*pow(color,vec3(1./2.4))-.055,step(vec3(.0031308),color));
      if(_layout.w>.5) dye=_layout.w<1.5 ? hideTint : sailTint;
      tint=vec4(dye,_layout.z);
    #else
      atlas = pixel;
      tint = pigment;
    #endif
    // Match cliff parallax. Keep the planted feet and the flame origin fixed.
    transformed.xy+=viewpoint.xy*(P.z-viewpoint.z)*smoothstep(2.,18.,P.y);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.);
  }
`;

const fragmentShader = `
  varying vec4 tint;
  varying vec2 atlas;
  varying vec3 N, P;
  uniform sampler2D art;
  uniform float dusk, facing, dragon;
  uniform vec3 heat;
  void main() {
    vec3 n = normalize(N);
    vec4 sampleColor = texture2D(art, atlas / vec2(textureSize(art, 0)), -.35);
    vec3 hide=sampleColor.rgb;
    float scales=0., membrane=0.;
    // Scale relief and wing veins never contribute to the climber.
    if (dragon>.5) {
      float grain = dot(sampleColor.rgb,vec3(.28,.57,.15));
      hide = mix(tint.rgb,vec3(dot(tint.rgb,vec3(.3,.6,.1))),.17) * (.21 + grain*1.68);
      // Stagger rows of overlapping scales. Fade the ridges below pixel size.
      vec2 rows = atlas * vec2(.118,.179);
      float detail = 1.-smoothstep(.34,.83,length(fwidth(rows)));
      rows.x += .5*mod(floor(rows.y),2.);
      vec2 cell = fract(rows)-.5;
      float ridge = cell.y-.67*cell.x*cell.x;
      float edge = smoothstep(.09,.27,ridge)-smoothstep(.27,.4,ridge);
      scales=smoothstep(.83,.98,tint.a)*detail;
      membrane=dragon*smoothstep(.7,.81,tint.a)*(1.-smoothstep(.83,.98,tint.a));
      float flute=atlas.x*.158+atlas.y*.083+.35*sin(atlas.y*.28);
      float vein=pow(max(0.,cos(flute*3.)),14.);
      hide*=1.+scales*(.27*edge-.32*smoothstep(.27,.45,ridge));
      hide*=1.+membrane*(.14*sin(flute)-.24*vein);
      // Perturb the highlight along the raised lip of each scale and the
      // shallow folds between wing ribs. Use surface derivatives to follow turns.
      float relief=scales*(.38*ridge+.24*edge)+membrane*(.62*sin(flute)+.08*vein);
      vec3 dx=dFdx(P), dy=dFdy(P);
      vec3 gx=cross(dy,n), gy=cross(n,dx);
      float det=dot(dx,gx);
      vec3 gradient=(gx*dFdx(relief)+gy*dFdy(relief))*sign(det)/max(.001,abs(det));
      n=normalize(n-dragon*clamp(gradient,vec3(-.28),vec3(.28)));
    }
    vec3 surface = mix(tint.rgb, mix(sampleColor.rgb, hide, dragon), tint.a*sampleColor.a);
    vec3 sun = normalize(vec3(-.56*facing,.74,.42));
    vec3 key = mix(vec3(1.,.85,.66),vec3(.61,.81,1.),dusk);
    vec3 ambient = mix(vec3(.69,.74,.86),vec3(.38,.51,.76),dusk);
    float rim = pow(1.-abs(n.z), 3.);
    vec3 color = surface * (ambient * (.78+.21*n.y) + key*.76*max(dot(n,sun),0.));
    color += key * (.39*rim*max(dot(n,sun),0.) + .14*pow(max(dot(n,normalize(sun+vec3(0,0,1))),0.),22.));
    if(dragon>.5) {
      float glint=pow(max(0.,dot(n,normalize(sun+vec3(0.,0.,1.)))),42.);
      color+=key*glint*scales*.26;
      color+=membrane*surface*vec3(.42,.21,.09)*max(0.,-dot(sun,n));
      color*=mix(.64,1.,smoothstep(-23.,13.,P.z));
      color+=ambient*vec3(.08,.105,.135)*rim*max(n.y,0.);
    }
    vec3 toFire = vec3(heat.xy-P.xy,12.);
    float power = heat.z/(1.+dot(toFire,toFire)*.00082);
    color += vec3(1.,.36,.055)*power*(.22+max(dot(n,normalize(toFire)),0.));
    color *= .74+.26*smoothstep(0.,5.,P.y);
    gl_FragColor = vec4(color,1.);
  }
`;

// A single transparent, reusable stage for both models. Composite each
// actor at the correct point between rock, flame, mist and death passes.
export function createActors() {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2',{alpha:true,antialias:true});
  if (!context) return undefined;
  const renderer = new WebGLRenderer({canvas, context, alpha:true});
  renderer.setSize(768,456,false);
  renderer.setClearColor(0,0);
  const scene = new Scene();
  const flame = createFlame();
  const camera = new OrthographicCamera(-32,224,144,-8,1,500);
  camera.position.z=250;
  // Start linking the jet while models load, before the first attack.
  void renderer.compileAsync(flame.scene,camera).catch(error=>console.warn('Fire warmup failed',error));
  const geometry = new ActorMesh();
  const textures = [new Texture(),new Texture()];
  for (const texture of textures) {
    texture.flipY = false;
    texture.anisotropy = Math.min(8,renderer.capabilities.getMaxAnisotropy());
  }
  const uniforms = {
    art:{value:textures[0]}, facing:{value:1}, dusk:{value:0},
    dragon:{value:0}, heat:{value:new Vector3()}, viewpoint:{value:new Vector3()},
    hideTint:{value:new Vector3()}, sailTint:{value:new Vector3()},
  };
  const material = new ShaderMaterial({vertexShader,fragmentShader,uniforms,side:DoubleSide});
  const mesh = new SkinnedMesh(geometry,material);
  mesh.add(geometry.skeleton.bones[0]);
  mesh.bind(geometry.skeleton);
  mesh.frustumCulled=false;
  scene.add(mesh);
  const glbMaterial=new ShaderMaterial({vertexShader,fragmentShader,uniforms,side:DoubleSide,
    defines:{GLB_ACTOR:1}});
  const models=new Map<number,{actor:SkinnedMesh;rig:ModelRig}>();
  let disposed=false;
  let gpu:GPUActors;
  if(navigator.gpu) {
    import('./gpuActors').then(({createGPUActors})=>disposed?undefined:createGPUActors())
      .then(stage=>{
        if(disposed) stage?.dispose();
        else gpu=stage;
      }).catch(error=>console.warn('Using WebGL actors',error));
  }
  const loader=new GLTFLoader();
  for(const [id,name] of ['climber','dragon'].entries()) {
    loadBinary(binaryUrl('models/'+name+'.glb')).then(bytes=>loader.parseAsync(bytes,'')).then(({scene:asset})=>{
      const actor=asset.getObjectByName(name);
      if(!(actor instanceof SkinnedMesh) || !actor.geometry.hasAttribute('_layout')) {
        throw new Error('Unexpected actor rig');
      }
      const original=actor.material;
      for(const mat of Array.isArray(original)?original:[original]) mat.dispose();
      if(disposed) {
        actor.geometry.dispose();
        actor.skeleton.dispose();
        return;
      }
      actor.material=glbMaterial;
      actor.visible=false;
      actor.frustumCulled=false;
      // The first joint is the shared origin. The remaining matrices
      // receive live joint poses without rebuilding or uploading vertices.
      const frames=actor.skeleton.bones.slice(1).map(bone=>{
        bone.matrixAutoUpdate=false;
        return bone.matrix;
      });
      models.set(id,{actor,rig:new ModelRig(frames)});
      scene.add(actor);
    }).catch(error=>console.warn('Using procedural '+name,error));
  }
  function animate(id:number,build:(pose:ActorPose)=>void) {
    const model=models.get(id);
    for(const entry of models.values()) entry.actor.visible=entry===model;
    mesh.visible=!model;
    if(model) {
      model.rig.cursor=0;
      build(model.rig);
      if(model.rig.cursor===model.actor.skeleton.bones.length-1) return;
      console.warn('Actor joint count changed. Rebuild with npm run models.');
      model.actor.visible=false;
      mesh.visible=true;
    }
    geometry.reset();
    build(geometry);
    geometry.finish();
  }
  let failed=false;
  renderer.debug.onShaderError=(gl,program,vertex,fragment)=>{
    failed=true;
    console.warn('Using Canvas actors',gl.getProgramInfoLog(program),gl.getShaderInfoLog(vertex),gl.getShaderInfoLog(fragment));
  };
  function paint(ctx:CanvasRenderingContext2D, image:HTMLImageElement, dragon:number, facing:number, dusk:number) {
    const texture=textures[dragon];
    if(texture.image!==image) {
      texture.image=image;
      texture.needsUpdate=true;
    }
    uniforms.art.value=texture;
    uniforms.facing.value=facing;
    uniforms.dusk.value=dusk;
    uniforms.dragon.value=dragon;
    camera.left=-32;
    camera.right=dragon?224:32;
    camera.top=dragon?144:72;
    camera.bottom=-8;
    camera.updateProjectionMatrix();
    const w=camera.right-camera.left, h=camera.top-camera.bottom;
    const target=Math.abs(ctx.getTransform().a);
    const scale=Math.max(dragon?3:5,Math.min(dragon?6:12,Math.ceil(target)));
    const actor=models.get(dragon)?.actor;
    if(actor?.visible && gpu?.paint(ctx,actor,image,w,h,scale,dragon,facing,dusk,
      uniforms.viewpoint.value,uniforms.heat.value,uniforms.hideTint.value,uniforms.sailTint.value)) return true;
    // Grow only when a close-up needs extra pixels. Reuse the larger stage
    // between actors rather than reallocating the WebGL buffer each draw.
    if(canvas.width<w*scale || canvas.height<h*scale) {
      renderer.setSize(Math.max(canvas.width,w*scale),Math.max(canvas.height,h*scale),false);
    }
    renderer.setViewport(0,0,w*scale,h*scale);
    renderer.setScissor(0,0,w*scale+2,h*scale+2);
    renderer.setScissorTest(true);
    try {
      renderer.render(scene,camera);
      if(failed || renderer.getContext().isContextLost()) return false;
      ctx.drawImage(canvas,0,canvas.height-h*scale,w*scale,h*scale,camera.left,-camera.top,w,h);
      return true;
    } catch (error) {
      failed=true;
      console.warn('Using Canvas actors',error);
      return false;
    }
  }
  return {
    flame(ctx: CanvasRenderingContext2D, time: number, reach?: number, range=fireRange) {
      if (failed || context.isContextLost()) return false;
      const rising = reach === undefined;
      const w = reach ?? 58;
      const h = rising ? 88 : fireHeight;
      if (w <= 0 || (rising && time >= 1.32)) return true;
      const transform = ctx.getTransform();
      const area=visibleArea(transform,ctx.canvas.width,ctx.canvas.height,rising ? -w/2 : 0,rising ? -h : -h/2,w,h);
      if (!area) return true;
      const density = Math.min(4, Math.ceil(Math.hypot(transform.a, transform.b)));
      const width = Math.ceil(w*density), height = h*density;
      // Reserve the entire burst at ignition so extending the jet never
      // forces a drawing-buffer allocation in the middle of an attack.
      const reservedWidth=rising ? width : Math.ceil(range*density);
      if (canvas.width < reservedWidth || canvas.height < height) {
        renderer.setSize(Math.max(canvas.width,reservedWidth),Math.max(canvas.height,height),false);
      }
      renderer.setViewport(0,0,width,height);
      // Clear a gutter so bilinear filtering never picks up the last
      // dragon render when the jet rotates across the compositing canvas.
      // Scissor only the shaded pixels. Keep the full viewport and jet UVs
      // so the visible turbulence still tracks the physical damage ray.
      const sx=Math.floor(area.x0*width/w), sy=Math.floor((h-area.y1)*density);
      renderer.setScissor(sx,sy,Math.ceil(area.x1*width/w)+2-sx,Math.ceil((h-area.y0)*density)+2-sy);
      renderer.setScissorTest(true);
      flame.uniforms.clock.value = time;
      flame.uniforms.rising.value = rising;
      flame.uniforms.reach.value = w;
      flame.uniforms.range.value = range;
      try {
        renderer.render(flame.scene,camera);
        if (failed || context.isContextLost()) return false;
        ctx.drawImage(canvas,0,canvas.height-height,width,height,rising ? -w/2 : 0,rising ? -h : -h/2,w,h);
        return true;
      } catch (error) {
        failed = true;
        console.warn('Using Canvas fire',error);
        return false;
      }
    },
    climber(ctx:CanvasRenderingContext2D, world:WorldState, image:HTMLImageElement, dusk:number) {
      if(failed || context.isContextLost()) return false;
      const p=world.player;
      const heat=uniforms.heat.value.set(0,0,0);
      for(const rock of world.rocks) {
        if(!rock.dragon || rock.dragon.age<0) continue;
        const f=breath(rock,world.deathTime);
        if(!f.length) continue;
        const dx=f.facing*Math.cos(f.angle),dy=Math.sin(f.angle);
        const along=Math.max(0,Math.min(f.length,(p.x-f.x)*dx+(p.y-f.y)*dy));
        const x=f.x+along*dx-p.x, y=p.y-f.y-along*dy;
        const power=Math.max(0,1-Math.hypot(x,y)/145);
        if(power>heat.z) heat.set(x*p.facing,y+p.h/2,power);
      }
      animate(0,pose=>buildClimber(pose,p,world.elapsed+world.deathTime));
      uniforms.viewpoint.value.set(0,0,0);
      ctx.save();
      ctx.scale(p.facing,1);
      const ok=paint(ctx,image,0,p.facing,dusk);
      ctx.restore();
      return ok;
    },
    dragon(ctx:CanvasRenderingContext2D,rock:Rock,fire:ReturnType<typeof breath>,time:number,image:HTMLImageElement,dusk:number) {
      if(failed || context.isContextLost()) return false;
      const {hide,sail}=dragonColors(rock.dragon!.variant);
      uniforms.hideTint.value.set(hide>>16,(hide>>8)&255,hide&255).divideScalar(255);
      uniforms.sailTint.value.set(sail>>16,(sail>>8)&255,sail&255).divideScalar(255);
      const view=ctx.getTransform();
      // A distant dragon can have a visible jet while the entire body is
      // outside the frame. Skip its rig and shadow pass but keep the jet.
      if (!visibleArea(view,ctx.canvas.width,ctx.canvas.height,-32-fire.jaw,fire.height-144,256,152)) return true;
      animate(1,pose=>buildDragon(pose,rock,fire,time));
      const center=(view.e+view.a*(94-fire.jaw))/ctx.canvas.width;
      const foot=(view.f+view.d*fire.height)/ctx.canvas.height;
      uniforms.viewpoint.value.set(.14*Math.tanh((center-.5)*2)*rock.dragon!.facing,
        -.075-.075*Math.tanh((foot-.5)*2),29*fire.turn);
      const heat=fire.clock<wakeDelay? Math.max(0,fire.clock/wakeDelay):Math.min(1,fire.length/24);
      uniforms.heat.value.set(fire.jaw,fire.height,heat*(.9+.1*Math.sin(time*31)));
      ctx.save();
      ctx.translate(-fire.jaw,fire.height);
      const ok=paint(ctx,image,1,rock.dragon!.facing,dusk);
      ctx.restore();
      return ok;
    },
    dispose() {
      disposed=true;
      gpu?.dispose();
      for(const {actor} of models.values()) {
        actor.skeleton.dispose();
        actor.geometry.dispose();
      }
      models.clear();
      glbMaterial.dispose();
      flame.dispose();
      geometry.skeleton.dispose();
      geometry.dispose();
      material.dispose();
      textures.forEach(texture=>texture.dispose());
      renderer.dispose();
    },
  };
}
export type Actors = ReturnType<typeof createActors>;
