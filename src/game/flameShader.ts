import { Mesh, PlaneGeometry, Scene, ShaderMaterial } from 'three';
import { fireHeight, fireRange } from './dragons';
import { flowNoise } from './flowNoise';

// The local X axis follows the damage ray. Work in world units, so the
// turbulence keeps moving outwards even as the end of the jet retreats.
export function createFlame() {
  const scene = new Scene();
  const uniforms = {
    clock: { value: 0 },
    reach: { value: 0 },
    rising: { value: false },
    range: { value: fireRange },
  };
  const material = new ShaderMaterial({
    uniforms,
    depthTest: false,
    depthWrite: false,
    vertexShader: `
      varying vec2 st;
      void main() {
        st = uv;
        gl_Position = vec4(position.xy*2.,0.,1.);
      }
    `,
    fragmentShader: flowNoise + `
      uniform float clock, reach, range;
      uniform bool rising;
      varying vec2 st;

      vec3 emission(float heat) {
        vec3 c = mix(vec3(.93,.115,.012),vec3(1.,.39,.018),smoothstep(.0,.37,heat));
        c = mix(c,vec3(1.,.81,.25),smoothstep(.27,.76,heat));
        return mix(c,vec3(1.,.99,.87),smoothstep(.72,1.21,heat));
      }
      void main() {
        float x = rising ? st.y*88. : st.x*reach;
        float y = rising ? (st.x-.5)*58. : (st.y-.5)*${fireHeight.toFixed(1)};
        float u = rising ? st.y : x/range;
        float radius = rising ? 9.5 : 6.+.055*x;
        float speed = rising ? 96. : 485.;
        float travel = x - speed*clock;
        // Slower boundary flow rolls back on the fast central stream.
        vec2 q = vec2(travel/(rising ? 15. : 33.),y/(rising ? 5. : 12.));
        vec2 eddy = vec2(flow(q*.79+clock*.65),flow(q.yx*.91+17.7-clock*.52))-.5;
        vec2 p = q + eddy*1.48;
        float curl = flow(p*1.8 + vec2(clock*1.3,0.));
        float fine = flow(p*4.6+curl*2.);
        vec2 filaments = p*6.7 + vec2(curl,fine)*1.72;
        // Average adjacent samples along the flow to soften fast flicker.
        vec2 grain = filaments+vec2(clock*2.,0.);
        float folds = .5*(flow(grain)+flow(grain+vec2(.52,0.)));
        float fringe = flow(filaments*2.62+folds*1.6);
        float turbulence = .38*flow(p)+.28*curl+.21*fine+.13*folds-.5;
        float sway = (flow(vec2(q.x*.76,clock*1.42))-.5)*.84;
        float across = y/radius - sway*(.2+u) - (rising ? -.33*u : .24*u*u);
        float dist = abs(across + eddy.y*(.25+u*.6));
        float endFade = rising ? 1.-smoothstep(.28,1.,u) :
          smoothstep(0.,min(radius*2.1,reach),reach-x);
        float fuel = 1.21-.69*u-.78*dist + turbulence*(1.2+2.47*u);
        float envelope = 1.-smoothstep(.76,1.,abs(st.y-.5)*2.);
        if(rising) {
          fuel = .79-.67*dist + 1.94*turbulence + .45*eddy.x;
          endFade *= smoothstep(0.,.14,u)*(1.-smoothstep(.62,1.32,clock));
          envelope = 1.-smoothstep(.6,1.,abs(st.x-.5)*2.);
        }
        float shear = smoothstep(.05,.94,dist)*.75+.25;
        float heat = fuel - (1.-endFade)*.93 + shear*((folds-.5)*.79+(fringe-.5)*.35);
        float flame = smoothstep(-.22,.42,heat)*smoothstep(0.,.42,endFade);
        float smoke = smoothstep(-1.22,-.12,fuel)*(.13+.39*curl)*u*endFade;
        float glow = .34*exp(-1.34*dist)*endFade;
        float alpha = clamp(flame+(smoke+glow)*(1.-flame),0.,1.)*envelope;
        vec3 soot = mix(vec3(.21,.16,.14),vec3(1.,.24,.032),glow/(glow+smoke+.001));
        vec3 color = mix(soot, emission(heat), smoothstep(-.47,.12,heat));
        // The transparent WebGL stage is composited by Canvas in premultiplied form.
        gl_FragColor = vec4(color*alpha,alpha);
      }
    `,
  });
  const quad = new Mesh(new PlaneGeometry(),material);
  quad.frustumCulled = false;
  scene.add(quad);
  return {
    scene, uniforms,
    dispose() {
      material.dispose();
      quad.geometry.dispose();
    },
  };
}
