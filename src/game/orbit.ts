import {
  DoubleSide, Group, Mesh, RingGeometry, ShaderMaterial, SphereGeometry,
} from 'three';
import { planetLayout } from './skyProgress';

// Coordinates on the unit sphere keep cloud bands continuous across the UV seam.
const vertexShader = `
  varying vec3 local;
  varying vec3 viewNormal;
  void main() {
    local = position;
    viewNormal = normalMatrix * normal;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
  }
`;

const surface = `
  varying vec3 local;
  varying vec3 viewNormal;
  uniform float dusk;
  uniform bool moon;
  float hash(vec3 p) {
    p = fract(p * vec3(.1031, .1030, .0973));
    p += dot(p, p.yxz + 33.33);
    return fract((p.x + p.y) * p.z);
  }
  float noise(vec3 p) {
    vec3 i = floor(p), u = fract(p);
    u = u*u*(3.-2.*u);
    return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)),u.x),
                   mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),u.x),u.y),
               mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),u.x),
                   mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),u.x),u.y),u.z);
  }
  void main() {
    vec3 n = normalize(viewNormal);
    vec3 p = normalize(local);
    float light = dot(n,normalize(vec3(-.91,.42,.25)));
    float rim = pow(1.-max(n.z,0.), 3.);
    float storm = noise(p*6.)*.55 + noise(p*17.)*.27 + noise(p*54.)*.13 + noise(p*145.)*.05;
    vec3 albedo;
    if (moon) {
      albedo = mix(vec3(.37,.43,.55), vec3(1.,.91,.76),smoothstep(.32,.69,storm));
    } else {
      float latitude = p.y + .13*(storm-.5);
      float belts = sin(latitude*26.)*.26 + sin(latitude*57.)*.13 + sin(latitude*151.)*.07;
      albedo = mix(vec3(.38,.55,.71), vec3(.96,.81,.68), smoothstep(.10,.92,storm+belts));
      albedo += .14*smoothstep(.61,.75,storm);
      // Shadow of the tilted ring on the summer hemisphere.
      albedo *= 1.-.26*smoothstep(.04,.085,p.y)*(1.-smoothstep(.17,.22,p.y));
    }
    vec3 col = mix(vec3(.10,.16,.30),albedo,smoothstep(-.23,.7,light));
    col += vec3(1.,.79,.52)*max(0.,light)*.24;
    col += mix(vec3(.24,.54,.86),vec3(1.,.83,.58),smoothstep(0.,.7,light))*rim*.8;
    gl_FragColor = vec4(col, mix(.60,.96,dusk));
  }
`;

const rings = `
  varying vec3 local;
  uniform float dusk;
  // Fade fine dust lanes once a pixel spans half a wave.
  float lane(float r, float frequency) {
    return sin(r*frequency) * (1.-smoothstep(1.,3.14,fwidth(r)*frequency));
  }
  void main() {
    float r = length(local);
    float grain = .79 + .1*lane(r,35.) + .12*lane(r,92.) + .08*lane(r,263.);
    float band = smoothstep(1.25,1.54,r)*(1.-smoothstep(1.72,1.78,r))
      + .68*smoothstep(1.795,1.81,r)*(1.-smoothstep(2.01,2.05,r))
      + .30*smoothstep(2.08,2.1,r)*(1.-smoothstep(2.11,2.18,r));
    float shadow = smoothstep(.74,1.04,abs(local.y)) + step(local.x,0.);
    vec3 col = mix(vec3(.36,.42,.54),vec3(1.,.87,.69),min(1.,shadow)*grain);
    gl_FragColor = vec4(col, band*grain*(.65+.32*dusk));
  }
`;

export function createOrbit(dusk: { value: number }) {
  const group = new Group();
  const sphere = new SphereGeometry(1, 72, 48);
  function world(moon: boolean) {
    const mesh = new Mesh(sphere, new ShaderMaterial({
      vertexShader, fragmentShader: surface, transparent: true,
      uniforms: { dusk, moon: { value: moon } },
    }));
    mesh.renderOrder = 2;
    return mesh;
  }
  const giant = world(false);
  const satellite = world(true);
  const ring = new Mesh(new RingGeometry(1.25, 2.18, 180), new ShaderMaterial({
    vertexShader, fragmentShader: rings, uniforms: { dusk },
    side: DoubleSide, transparent: true, depthWrite: false,
  }));
  // The sphere writes depth first so it hides the far half of the ring.
  ring.renderOrder = 3;
  ring.rotation.x = Math.PI / 2;
  group.rotation.set(-.30, 0, .34, 'ZXY');
  group.add(giant, ring);
  return {
    group, satellite,
    update(w: number, h: number, pan: number, rise: number, time: number) {
      const layout=planetLayout(w,h,pan,rise);
      group.position.set(layout.x,h-layout.y,-2300);
      group.scale.setScalar(layout.span/4.15);
      giant.rotation.y = time*.038 + pan*.38;
      satellite.position.set(layout.moonX,h-layout.moonY,-2500);
      satellite.scale.setScalar(layout.moon/2);
      satellite.rotation.y = -time*.024;
    },
  };
}
