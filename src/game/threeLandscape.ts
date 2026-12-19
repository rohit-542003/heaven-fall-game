import {
  BufferGeometry, Float32BufferAttribute, Mesh,
  MeshBasicMaterial, OrthographicCamera, PlaneGeometry, Points, Scene,
  ShaderMaterial, Texture, Vector4, WebGLRenderer,
} from 'three';
import { createOrbit } from './orbit';
import { createCinema } from './cinema';
import type { Actors } from './threeActors';
import type { WorldState } from './types';
import type { Lightning } from './lightning';
import { createTerrain } from './threeTerrain';
import { createAtmosphere } from './atmosphere';
import { flowNoise } from './flowNoise';
import { skyFrame, spaceDepth } from './skyProgress';

export type ThreeLandscape = ReturnType<typeof createLandscape>;

export function createLandscape(canvas: HTMLCanvasElement) {
  // The final pass is a full-screen quad. Only the offscreen landscape
  // target needs depth, and multisampling the composite adds no detail.
  const context = canvas.getContext('webgl2', { alpha: false, antialias: false, depth: false });
  if (!context) return undefined;
  const renderer = new WebGLRenderer({ canvas, context });
  let actors: Actors;
  let disposed = false;
  // Load the rigs only after the scenery context succeeds. A device that
  // cannot allocate a second context can still render the Three.js sky.
  import('./threeActors').then(({createActors}) => {
    if (!disposed) actors = createActors();
  }).catch(error => console.warn('Using Canvas actors', error));
  const scene = new Scene();
  const cinema = createCinema(renderer);
  const terrain = createTerrain(scene, renderer.capabilities.getMaxAnisotropy());
  // One camera unit equals one CSS pixel at every depth. The same placement
  // functions therefore work for the GPU scenery and the Canvas fallback.
  const camera = new OrthographicCamera(0, 1, 1, 0, 1, 10000);
  camera.position.z = 5000;
  const dusk = { value: 0 };
  const lift = { value: 0 };
  const stage = { value: 0 }, space = { value: 0 };
  const time = { value: 0 };
  const orbit = createOrbit(dusk);
  scene.add(orbit.group, orbit.satellite);

  const sunrise = new Texture();
  const crop = new Vector4();
  const atmosphere = createAtmosphere(crop,time,dusk,space);
  scene.add(atmosphere.layer);
  const sky = new Mesh(new PlaneGeometry(1,1,144,88), new ShaderMaterial({
    uniforms: { dusk, lift, stage, space, sunrise: { value: sunrise }, crop: { value: crop } },
    depthWrite: false,
    vertexShader: flowNoise + `
      varying vec2 vUv;
      varying vec3 dust;
      uniform float stage,space;
      void main() {
        vUv = uv;
        dust=vec3(0.);
        if(space>0.) {
          vec2 p=uv*vec2(4.,3.)+vec2(.23,.11)*stage;
          float cloud=flow(p)+.52*flow(p*2.67)+.26*flow(p*7.3)+.13*flow(p*18.);
          float ridge=uv.y-.5+(uv.x-.5)*.52+.24*cos(stage*.95)+.22*(cloud-1.);
          float band=exp(-abs(ridge)*6.);
          vec3 hue=mix(vec3(.025,.35,.48),vec3(.48,.095,.56),.5+.5*sin(stage*1.65));
          dust=hue*band*smoothstep(.48,1.62,cloud);
        }
        gl_Position = vec4(position.xy*2., 1., 1.);
      }`,
    fragmentShader: `
      varying vec2 vUv;
      uniform sampler2D sunrise;
      varying vec3 dust;
      uniform float space;
      uniform vec4 crop;
      uniform float lift;
      uniform float dusk;
      void main() {
        vec3 day = texture2D(sunrise, crop.xy + vUv * crop.zw).rgb;
        vec3 high = mix(day, vec3(.02,.047,.184), .12+.81*dusk);
        vec3 mid = mix(day, vec3(.086,.173,.404), .72*dusk);
        vec3 low = mix(day, vec3(.078,.133,.29), .19+.27*dusk);
        vec3 color = mix(low,mid,smoothstep(0.,.41,vUv.y));
        color = mix(color,high,smoothstep(.41,1.,vUv.y));
        float upper = smoothstep(.58,1.,vUv.y);
        vec3 violet = mix(vec3(.91,.36,.56),vec3(.38,.19,.72),smoothstep(.2,.64,vUv.y));
        violet = mix(violet,vec3(.075,.04,.30),upper);
        float tint = .14+.31*smoothstep(.15,.6,vUv.y)+.28*upper;
        vec3 night=vec3(.008,.012,.055)+vec3(.07,.12,.22)*pow(1.-vUv.y,3.);
        gl_FragColor = vec4(mix(mix(color,violet,tint*lift),night+dust,space),1.);
      }`,
  }));
  sky.frustumCulled = false;
  scene.add(sky);

  const stars = new Points(new BufferGeometry(), new ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: { time, dusk, lift, space, offset: { value: 0 } },
    vertexShader: `
      uniform float time, offset, space;
      varying float intensity;
      void main() {
        float y = fract(position.y + offset);
        intensity = (.72+.24*sin(time*1.7+position.x*304.))*smoothstep(0.,.36,y);
        intensity *= smoothstep(position.z-.18,position.z,.12+.88*space);
        gl_PointSize = 1.5 + position.z*2.;
        gl_Position = vec4(position.x*2.-1.,1.-(1.-y)*(1.55+.45*space),0.,1.);
      }`,
    fragmentShader: `
      uniform float dusk;
      uniform float lift, space;
      varying float intensity;
      void main() {
        float a = 1.-smoothstep(.08,.5,length(gl_PointCoord-.5));
        gl_FragColor = vec4(.88,.94,1.,a*intensity*min(1.,smoothstep(.12,.85,dusk)+.64*lift+.35*space));
      }`,
  }));
  const seeds = Array.from({ length: 420 * 3 }, (_, i) => (Math.sin(i*741.37)*7823.13 % 1 + 1) % 1);
  stars.geometry.setAttribute('position', new Float32BufferAttribute(seeds, 3));
  stars.frustumCulled = false;
  stars.renderOrder = 1;
  scene.add(stars);

  // Cache atlas UVs and share the backing textures between all visible planes.
  const maps = new Map<HTMLImageElement, Texture>();
  const crops = new Map<string, PlaneGeometry>();
  const planes: Mesh<PlaneGeometry, MeshBasicMaterial>[] = [];
  let used = 0;
  function plane(image: HTMLImageElement, sx: number, sy: number,
    sw: number, sh: number, x: number, y: number, w: number, h: number, opacity: number, depth: number) {
    let map = maps.get(image);
    if (!map) {
      map = new Texture(image);
      // Match the display-space landscape shaders when rendering offscreen.
      map.needsUpdate = true;
      maps.set(image, map);
    }
    const key = [map.id, sx, sy, sw, sh].join('/');
    let geometry = crops.get(key);
    if (!geometry) {
      geometry = new PlaneGeometry();
      const uv = geometry.getAttribute('uv');
      for (let i = 0; i < uv.count; i++) {
        uv.setXY(i, (sx + uv.getX(i)*sw) / image.width, 1 - (sy + (1-uv.getY(i))*sh) / image.height);
      }
      crops.set(key, geometry);
    }
    let mesh = planes[used];
    if (!mesh) {
      mesh = new Mesh(geometry, new MeshBasicMaterial({ transparent: true, depthWrite: false }));
      planes.push(mesh);
      scene.add(mesh);
    }
    mesh.visible = true;
    mesh.material.map = map;
    mesh.material.opacity = opacity;
    mesh.geometry = geometry;
    mesh.renderOrder = 10 + used++;
    mesh.position.set(x, camera.top - y, 1000 * depth);
    mesh.scale.set(w, h, 1);
  }

  let failed = false;
  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    failed = true;
    console.warn('Using Canvas scenery', gl.getProgramInfoLog(program),
      gl.getShaderInfoLog(vertex), gl.getShaderInfoLog(fragment));
  };
  return {
    get actors() { return actors; },
    plane,
    terrain,
    begin(world: WorldState, w: number, h: number, twilight: number, image: HTMLImageElement, ratio: number, upperSky=0) {
      if (failed || context.isContextLost()) return false;
      if (camera.right !== w || camera.top !== h || renderer.getPixelRatio() !== ratio) {
        camera.right = w;
        camera.top = h;
        camera.updateProjectionMatrix();
        renderer.setDrawingBufferSize(w, h, ratio);
      }
      if (sunrise.image !== image) {
        sunrise.image = image;
        sunrise.needsUpdate = true;
      }
      const { x, y } = world.camera;
      atmosphere.wind.set(x*.00015,-y*.00024);
      const frame=skyFrame(w,h,image.width,image.height,y);
      crop.set(frame.left,1-frame.top-frame.height,frame.width,frame.height);
      dusk.value = twilight;
      stage.value = upperSky;
      space.value = spaceDepth(upperSky);
      lift.value = Math.min(1,upperSky)*(1-space.value);
      time.value = world.elapsed;
      terrain.begin(w,h,renderer.getPixelRatio(),time.value,twilight);
      orbit.update(w, h, Math.tanh(x/8500), Math.tanh(-y/11000), time.value);
      stars.visible = twilight > .12 || upperSky>0;
      stars.material.uniforms.offset.value = y*.016/h;
      used = 0;
      return true;
    },
    render(x:number,y:number,zoom:number,rain=0,bolt?:Lightning) {
      for (let i = used; i < planes.length; i++) planes[i].visible = false;
      try {
        cinema.render(scene,camera,x,y,time.value,zoom,rain,bolt);
      } catch (error) {
        failed = true;
        console.warn('Using Canvas scenery', error);
      }
    },
    dispose() {
      disposed = true;
      actors?.dispose();
      cinema.dispose();
      terrain.dispose();
      scene.traverse(obj => {
        if (obj instanceof Mesh || obj instanceof Points) {
          obj.geometry.dispose();
          obj.material.dispose();
        }
      });
      for (const geometry of crops.values()) geometry.dispose();
      for (const map of maps.values()) map.dispose();
      sunrise.dispose();
      renderer.dispose();
    },
  };
}
