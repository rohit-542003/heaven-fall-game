/// <reference types="@webgpu/types" />
import type { SkinnedMesh, Vector3 } from 'three';
import code from './actors.wgsl?raw';

const fields=[
  ['position','float32x3',12], ['skinIndex','uint16x4',8], ['skinWeight','float32x4',16],
  ['normal','float32x3',12], ['color','float32x3',12], ['_layout','float32x4',16],
] as const;
const buffers:GPUVertexBufferLayout[]=fields.map(([,format,arrayStride],shaderLocation)=>({
  arrayStride,attributes:[{offset:0,format,shaderLocation}],
}));
const samples=4;
const depthFormat='depth24plus';

export async function createGPUActors() {
  const adapter=await navigator.gpu?.requestAdapter();
  if(!adapter) return;
  const device=await adapter.requestDevice();
  try {
    const format=navigator.gpu.getPreferredCanvasFormat();
    const module=device.createShaderModule({label:'HeavenFall actor lighting',code});
    const [shadow,model]=await Promise.all([
      device.createRenderPipelineAsync({
        label:'Actor sun depth',layout:'auto',
        vertex:{module,entryPoint:'shadow',buffers:buffers.slice(0,3)},
        depthStencil:{format:depthFormat,depthWriteEnabled:true,depthCompare:'less',depthBias:1,depthBiasSlopeScale:1.2},
      }),
      device.createRenderPipelineAsync({
        label:'Skinned GLB with filtered shadows',layout:'auto',
        vertex:{module,entryPoint:'model',buffers},
        fragment:{module,entryPoint:'shade',targets:[{format}]},
        depthStencil:{format:depthFormat,depthWriteEnabled:true,depthCompare:'less'},
        multisample:{count:samples},
      }),
    ]);
    return stage(device,format,shadow,model);
  } catch(error) {
    device.destroy();
    throw error;
  }
}

function stage(device:GPUDevice,format:GPUTextureFormat,shadow:GPURenderPipeline,model:GPURenderPipeline) {
  const queue=device.queue;
  const frame=new Float32Array(24);
  const uniforms=device.createBuffer({size:frame.byteLength,usage:GPUBufferUsage.UNIFORM|GPUBufferUsage.COPY_DST});
  const linear:GPUSamplerDescriptor={magFilter:'linear',minFilter:'linear'};
  const artSampler=device.createSampler(linear);
  const depthSampler=device.createSampler({...linear,compare:'less-equal'});
  const sun=device.createTexture({size:[1024,1024],format:depthFormat,
    usage:GPUTextureUsage.RENDER_ATTACHMENT|GPUTextureUsage.TEXTURE_BINDING}).createView();
  let active=true;
  const resources=new Map<SkinnedMesh,ReturnType<typeof upload>>();
  function dispose() {
    if(!active) return;
    active=false;
    for(const r of resources.values()) r.context.unconfigure();
    resources.clear();
    device.destroy();
  }
  function fallback(error:unknown) {
    if(active) console.warn('Returning to WebGL actors',error);
    dispose();
  }
  device.lost.then(fallback);
  device.onuncapturederror=e=>fallback(e.error);

  function staticBuffer(data:ArrayBufferView,usage:GPUBufferUsageFlags) {
    const buffer=device.createBuffer({size:Math.ceil(data.byteLength/4)*4,usage,mappedAtCreation:true});
    new Uint8Array(buffer.getMappedRange()).set(new Uint8Array(data.buffer,data.byteOffset,data.byteLength));
    buffer.unmap();
    return buffer;
  }
  function upload(actor:SkinnedMesh,image:HTMLImageElement) {
    const canvas=document.createElement('canvas');
    const context=canvas.getContext('webgpu');
    if(!context) throw new Error('WebGPU canvas unavailable');
    context.configure({device,format,alphaMode:'premultiplied'});
    const geometry=actor.geometry;
    const vertex=fields.map(([key])=>staticBuffer(geometry.getAttribute(key).array,GPUBufferUsage.VERTEX));
    const elements=geometry.index!;
    const index=staticBuffer(elements.array,GPUBufferUsage.INDEX);
    const indexFormat:GPUIndexFormat=elements.array instanceof Uint16Array?'uint16':'uint32';
    const bones=device.createBuffer({size:actor.skeleton.bones.length*64,
      usage:GPUBufferUsage.STORAGE|GPUBufferUsage.COPY_DST});
    const size=[image.naturalWidth,image.naturalHeight];
    const atlas=device.createTexture({size,format:'rgba8unorm',
      usage:GPUTextureUsage.TEXTURE_BINDING|GPUTextureUsage.COPY_DST|GPUTextureUsage.RENDER_ATTACHMENT});
    queue.copyExternalImageToTexture({source:image},{texture:atlas},size);
    const pose=[{binding:0,resource:{buffer:uniforms}},{binding:1,resource:{buffer:bones}}];
    const shadowGroup=device.createBindGroup({layout:shadow.getBindGroupLayout(0),entries:pose});
    const modelGroup=device.createBindGroup({layout:model.getBindGroupLayout(0),entries:[...pose,
      {binding:2,resource:artSampler},{binding:3,resource:atlas.createView()},
      {binding:4,resource:sun},{binding:5,resource:depthSampler}]});
    let depth:GPUTexture, color:GPUTexture;
    function draw(width:number,height:number) {
      if(!depth || canvas.width!==width || canvas.height!==height) {
        color?.destroy();
        depth?.destroy();
        canvas.width=width;
        canvas.height=height;
        const target={size:[width,height],sampleCount:samples,usage:GPUTextureUsage.RENDER_ATTACHMENT};
        depth=device.createTexture({...target,format:depthFormat});
        color=device.createTexture({...target,format});
      }
      actor.updateMatrixWorld(true);
      actor.skeleton.update();
      queue.writeBuffer(bones,0,actor.skeleton.boneMatrices.buffer,actor.skeleton.boneMatrices.byteOffset,
        actor.skeleton.bones.length*64);
      queue.writeBuffer(uniforms,0,frame);
      const commands=device.createCommandEncoder();
      function render(pass:GPURenderPassEncoder,pipeline:GPURenderPipeline,group:GPUBindGroup,count:number) {
        pass.setPipeline(pipeline);
        pass.setBindGroup(0,group);
        for(let i=0;i<count;i++) pass.setVertexBuffer(i,vertex[i]);
        pass.setIndexBuffer(index,indexFormat);
        pass.drawIndexed(elements.count);
        pass.end();
      }
      render(commands.beginRenderPass({
        colorAttachments:[],depthStencilAttachment:{view:sun,depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'store'},
      }),shadow,shadowGroup,3);
      render(commands.beginRenderPass({
        colorAttachments:[{view:color.createView(),resolveTarget:context!.getCurrentTexture().createView(),
          loadOp:'clear',clearValue:[0,0,0,0],storeOp:'discard'}],
        depthStencilAttachment:{view:depth.createView(),depthClearValue:1,depthLoadOp:'clear',depthStoreOp:'discard'},
      }),model,modelGroup,vertex.length);
      queue.submit([commands.finish()]);
      return canvas;
    }
    return {context,draw};
  }

  return {
    paint(ctx:CanvasRenderingContext2D,actor:SkinnedMesh,image:HTMLImageElement,
          width:number,height:number,scale:number,dragon:number,facing:number,dusk:number,
          viewpoint:Vector3,heat:Vector3,hide:Vector3,sail:Vector3) {
      if(!active) return false;
      try {
        let r=resources.get(actor);
        if(!r) {
          r=upload(actor,image);
          resources.set(actor,r);
        }
        frame.set([width,height,dragon,facing]);
        viewpoint.toArray(frame,4);
        heat.toArray(frame,8);
        hide.toArray(frame,12);
        sail.toArray(frame,16);
        const norm=Math.hypot(.56,.74,.42);
        frame.set([-.56*facing/norm,.74/norm,.42/norm,dusk],20);
        const canvas=r.draw(width*scale,height*scale);
        ctx.drawImage(canvas,-32,8-height,width,height);
        return true;
      } catch(error) {
        fallback(error);
        return false;
      }
    },
    dispose,
  };
}
export type GPUActors=Awaited<ReturnType<typeof createGPUActors>>;
