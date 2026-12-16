import { DepthTexture, Mesh, OrthographicCamera, PlaneGeometry, Scene, ShaderMaterial,
  Vector2, WebGLRenderer, WebGLRenderTarget } from 'three';

const vertexShader = `
  varying vec2 vUv;
  void main(){
    vUv=uv;
    gl_Position=vec4(position.xy*2.,0.,1.);
  }`;

// The scenery shaders already produce display-space RGB. Keep the intermediate
// textures in that same space and convert only bloom energy to linear light.
export function createCinema(renderer:WebGLRenderer) {
  const frame=new WebGLRenderTarget(1,1,{depthTexture:new DepthTexture(1,1)});
  const glow=new WebGLRenderTarget(1,1,{depthBuffer:false});
  const scratch=glow.clone();
  const pixel=new Vector2(), travel=new Vector2(), size=new Vector2();
  const geometry=new PlaneGeometry(1,1);
  const screen=new Scene();
  const camera=new OrthographicCamera();
  const blur=new ShaderMaterial({
    depthTest:false, depthWrite:false, vertexShader,
    uniforms:{source:{value:frame.texture}, stepUV:{value:new Vector2()}, extract:{value:true}},
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D source;
      uniform vec2 stepUV;
      uniform bool extract;
      vec3 sampleGlow(float offset){
        vec3 c=texture2D(source,vUv+stepUV*offset).rgb;
        if(!extract) return c;
        float light=dot(c,vec3(.299,.587,.114));
        return c*c*smoothstep(.74,.99,light);
      }
      void main(){
        vec3 g=.227027*sampleGlow(0.);
        g+=.316216*(sampleGlow(1.384615)+sampleGlow(-1.384615));
        g+=.07027*(sampleGlow(3.230769)+sampleGlow(-3.230769));
        gl_FragColor=vec4(g,1.);
      }`,
  });
  const composite=new ShaderMaterial({
    depthTest:false,depthWrite:false,vertexShader,
    uniforms:{colorMap:{value:frame.texture},depthMap:{value:frame.depthTexture},
      bloom:{value:glow.texture},pixel:{value:pixel},travel:{value:travel}},
    fragmentShader:`
      varying vec2 vUv;
      uniform sampler2D colorMap, depthMap, bloom;
      uniform vec2 pixel, travel;
      void main(){
        vec3 c=texture2D(colorMap,vUv).rgb;
        // Orthographic depth: playable ledges at z >= 1200, distant peaks near zero.
        float depth=texture2D(depthMap,vUv).r;
        float farField=smoothstep(.395,.49,depth);
        vec2 radius=pixel*farField*(1.25+.65*smoothstep(.5,1.,depth));
        vec2 shutter=travel*mix(.12,1.,farField);
        if(farField>.01 || length(shutter/pixel)>.5){
          vec3 sum=c*2.;
          float total=2.;
          for(int i=0;i<8;i++){
            float angle=float(i)*2.399963;
            vec2 uv=vUv+radius*vec2(cos(angle),sin(angle))+shutter*((float(i)-3.5)/7.);
            float d=texture2D(depthMap,uv).r;
            float w=1.-smoothstep(.018,.075,abs(depth-d));
            sum+=texture2D(colorMap,uv).rgb*w;
            total+=w;
          }
          c=sum/total;
        }
        vec3 halo=texture2D(bloom,vUv).rgb;
        gl_FragColor=vec4(sqrt(c*c+.24*halo*(1.-c*c)),1.);
      }`,
  });
  const quad=new Mesh(geometry,blur);
  quad.frustumCulled=false;
  screen.add(quad);
  let lastX=0,lastY=0,lastTime=-1;
  const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
  return {
    render(scene:Scene, view:OrthographicCamera,x:number,y:number,time:number,zoom:number){
      renderer.getDrawingBufferSize(size);
      frame.setSize(size.x,size.y);
      const w=Math.max(1,Math.ceil(size.x/4)), h=Math.max(1,Math.ceil(size.y/4));
      glow.setSize(w,h);
      scratch.setSize(w,h);
      pixel.set(1/view.right,1/view.top);
      const dt=time-lastTime;
      travel.set(x-lastX,lastY-y);
      if(reduced.matches || dt<=0 || dt>.1 || travel.length()>120) travel.set(0,0);
      else travel.multiplyScalar(zoom*.008/Math.max(dt,.005)).clampLength(0,12).multiply(pixel);
      lastX=x;
      lastY=y;
      lastTime=time;
      try {
        renderer.setRenderTarget(frame);
        renderer.render(scene,view);
        quad.material=blur;
        const u=blur.uniforms;
        u.source.value=frame.texture;
        u.extract.value=true;
        u.stepUV.value.set(1.6/w,0);
        renderer.setRenderTarget(scratch);
        renderer.render(screen,camera);
        u.source.value=scratch.texture;
        u.extract.value=false;
        u.stepUV.value.set(0,1.6/h);
        renderer.setRenderTarget(glow);
        renderer.render(screen,camera);
      } finally {
        renderer.setRenderTarget(null);
      }
      quad.material=composite;
      renderer.render(screen,camera);
    },
    dispose(){
      for(const item of [frame,glow,scratch,geometry,blur,composite]) item.dispose();
    },
  };
}
