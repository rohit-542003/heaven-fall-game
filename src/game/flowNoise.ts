// Smooth, deterministic value noise for moving fields. No frame-dependent
// random samples: pausing the simulation also freezes the shader motion.
export const flowNoise = `
  float lattice(vec2 p) {
    vec3 q = fract(p.xyx * vec3(.1031, .1030, .0973));
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float flow(vec2 p) {
    vec2 i = floor(p), f = fract(p);
    f = f*f*(3.-2.*f);
    return mix(mix(lattice(i),lattice(i+vec2(1.,0.)),f.x),
               mix(lattice(i+vec2(0.,1.)),lattice(i+1.),f.x),f.y);
  }
`;
