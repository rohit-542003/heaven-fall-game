// Inverse-project the viewport onto the local axes of a rotated or mirrored
// sprite. Keep a guard band for scaling and texture filtering at the edges.
export function visibleArea(matrix: DOMMatrixReadOnly, canvasWidth:number, canvasHeight:number,
  left:number, top:number, width:number, height:number) {
  const {a,b,c,d,e,f}=matrix;
  const det=a*d-b*c;
  if (!det) return;
  const x=canvasWidth*.5-e, y=canvasHeight*.5-f;
  const cx=(d*x-c*y)/det-left, cy=(a*y-b*x)/det-top;
  const rx=(Math.abs(d)*canvasWidth+Math.abs(c)*canvasHeight)/(2*Math.abs(det))+4;
  const ry=(Math.abs(b)*canvasWidth+Math.abs(a)*canvasHeight)/(2*Math.abs(det))+4;
  const x0=Math.max(0,cx-rx), y0=Math.max(0,cy-ry);
  const x1=Math.min(width,cx+rx), y1=Math.min(height,cy+ry);
  if (x1>x0 && y1>y0) return {x0,y0,x1,y1};
}
