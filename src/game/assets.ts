export function textureUrl(name:string) {
  return import.meta.env.BASE_URL + name + (import.meta.env.PROD ? '.webp' : '.png');
}

export function binaryUrl(path:string) {
  return import.meta.env.BASE_URL + path + (import.meta.env.PROD ? '.gz' : '');
}

export async function loadBinary(url:string) {
  const response=await fetch(url);
  if(!response.ok) throw new Error('Asset request failed: '+response.status+' '+url);
  const data=await response.arrayBuffer();
  // Some hosts already send Content-Encoding: gzip and the browser unpacks it.
  const bytes=new Uint8Array(data);
  if(bytes[0]!==0x1f || bytes[1]!==0x8b) return data;
  if(typeof DecompressionStream!=='undefined') {
    const stream=new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'));
    return new Response(stream).arrayBuffer();
  }
  const {gunzipSync}=await import('three/addons/libs/fflate.module.js');
  return Uint8Array.from(gunzipSync(bytes)).buffer;
}
