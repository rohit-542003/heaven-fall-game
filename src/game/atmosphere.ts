import { Mesh, PlaneGeometry, ShaderMaterial, Vector2, type Vector4 } from 'three';
import { flowNoise } from './flowNoise';

// Project light through a drifting bank of moisture. Evaluate the smooth
// fields at mesh vertices so the cost doesn't multiply at high display DPI.
export function createAtmosphere(crop: Vector4, time: { value:number }, dusk: { value:number }, space: { value:number }) {
  const wind = new Vector2();
  const layer = new Mesh(new PlaneGeometry(1,1,144,88),new ShaderMaterial({
    transparent:true, depthWrite:false, depthTest:false,
    uniforms: {crop:{value:crop}, wind:{value:wind}, time, dusk, space},
    vertexShader: flowNoise + `
      uniform vec4 crop;
      uniform vec2 wind;
      uniform float time,dusk,space;
      varying vec4 scatter;
      void main() {
        vec2 sky = crop.xy+uv*crop.zw;
        // Use the sun in the uncropped sunrise panorama, even on phones.
        vec2 delta = (sky-vec2(.118,.525))*vec2(1.777,1.);
        float radius = length(delta);
        vec2 ray = delta/max(radius,.001);
        float daylight = 1.-dusk;
        vec2 motion = wind + vec2(-time*.014,time*.002);
        vec2 p = sky*vec2(5.,9.)+motion;
        float bank = flow(p)+.46*flow(p*2.73+motion)+.21*flow(p*6.1);
        float horizon = exp(-8.*abs(sky.y-.38));
        float mist = smoothstep(.36,1.47,bank)*(.038+.24*horizon);
        // Directions sample the same gaps along each shaft, while the
        // cloud field modulates the amount of light scattered along it.
        vec2 gap = ray*12.+motion*.53;
        float rays = smoothstep(.38,.86,.7*flow(gap)+.3*flow(gap*3.2));
        float haze = exp(-radius*3.5);
        float sun = daylight*haze*(.31 + rays*.46*smoothstep(.025,.18,radius));
        sun *= (.74+.42*bank);
        vec3 fog = mix(vec3(.78,.88,.99),vec3(.26,.39,.71),dusk);
        vec3 warm = vec3(1.,.83,.54);
        vec3 light = mix(fog,warm,sun/max(.001,sun+mist));
        scatter = vec4(light,(1.-space)*(1.-exp(-sun-mist)));
        gl_Position=vec4(2.*position.xy,0.,1.);
      }
    `,
    fragmentShader: `
      varying vec4 scatter;
      void main() { gl_FragColor=scatter; }
    `,
  }));
  // Haze passes in front of distant peaks but never obscures a jump.
  layer.renderOrder=13;
  layer.frustumCulled=false;
  return {layer,wind};
}
