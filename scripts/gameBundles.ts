import { existsSync, readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { ShaderChunk } from 'three';
import type { Plugin } from 'vite';

// The game uses MeshBasicMaterial for cloud planes and ShaderMaterial for
// everything else. GLB materials are replaced before their first draw.
// Keep Three's actual shader text, following nested includes transitively.
function gameShaders() {
  const chunks:Record<string,string>={};
  function include(name:string) {
    if(Object.hasOwn(chunks,name)) return;
    const source=ShaderChunk[name as keyof typeof ShaderChunk];
    if(typeof source!=='string') throw new Error('Missing Three.js shader chunk '+name);
    chunks[name]=source;
    for(const match of source.matchAll(/#include\s*<([\w.]+)>/g)) include(match[1]);
  }
  for(const name of [
    'meshbasic_vert','meshbasic_frag',
    // WebGLProgram prepends these independently of material includes.
    'colorspace_pars_fragment','tonemapping_pars_fragment',
    'skinning_pars_vertex','skinbase_vertex','skinnormal_vertex','skinning_vertex',
  ]) include(name);
  return 'export const ShaderChunk = '+JSON.stringify(chunks)+';';
}

export function gameBundles():Plugin {
  const resolve=createRequire(import.meta.url).resolve;
  return {
    name:'game-bundles',
    apply:'build',
    enforce:'pre',
    resolveId(id) {
      // Use the modular entry for all imports, including GLTFLoader.
      if(id==='three') return resolve('three/src/Three.js');
    },
    transform(code,id) {
      const file=id.replaceAll('\\','/');
      if(file.endsWith('/three/src/renderers/shaders/ShaderChunk.js')) {
        return {code:gameShaders(),map:null};
      }
      if(!file.endsWith('/@dimforge/rapier3d-compat/rapier.es.js')) return;

      // The compat distribution includes the same WASM twice. Pass the
      // hashed asset URL to wasm-bindgen's own streaming initializer.
      const wasm=path.join(path.dirname(id),'rapier_wasm3d_bg.wasm');
      const embedded=/\b\w+\.toByteArray\("(AGFzbQ[A-Za-z0-9+/=]+)"\)\.buffer/;
      if(!existsSync(wasm) || embedded.exec(code)?.[1]!==readFileSync(wasm,'base64')) {
        this.warn('Unrecognized Rapier build. Keeping its inline WASM.');
        return;
      }
      return {
        code:'import rapierWasmUrl from "./rapier_wasm3d_bg.wasm?url";\n'+code.replace(embedded,'rapierWasmUrl'),
        map:null,
      };
    },
  };
}
