// Offline, orthographic portraits of Three meshes. A small depth buffer lets
// npm run power-icons run without a browser, a GPU or a native WebGL module.
import * as T from "three";
import { execFileSync } from "node:child_process";

export const size = 200;
const samples = 3, width = size * samples;
const smooth = T.MathUtils.smoothstep;
const sun = new T.Vector3(-0.58, 0.73, 0.55).normalize();
const half = sun.clone().add(new T.Vector3(0, 0, 1)).normalize();

// The six panel axes from scene/cast-ball.ts. Tip a pentagon toward the camera.
function football(n, paint) {
  const x = Math.abs(n.x), y = Math.abs(n.y * 0.88 + n.z * 0.475),
    z = Math.abs(n.z * 0.88 - n.y * 0.475);
  const a = 0.5257, b = 0.8507;
  const [one, two, three, four] = [a*y+b*z, a*x+b*y, b*x+a*z,
    Math.abs(a*y-b*z), Math.abs(a*x-b*y), Math.abs(b*x-a*z)].sort((l, r) => r-l);
  const pent = 1.0646 * one - 0.4585 * (one + two + three);
  if (pent > 0) return paint.set("#132543");
  return paint.multiplyScalar(0.48 + 0.52 * smooth(Math.min(-pent * 2.1, (three-four)*0.62), 0, 0.035));
}

// The two light bands, glint and rim from scene/glsl.ts, with a fixed
// daylight palette and contact shading baked into each portrait.
function light(n, color, gloss, contact) {
  const facing = n.dot(sun);
  const lit = smooth(facing, -0.02, 0.07);
  const high = smooth(facing, 0.4, 0.52);
  const sky = smooth(n.y, -0.7, 0.8);
  const shade = new T.Color(0.25 + sky*0.18, 0.32 + sky*0.2, 0.52 + sky*0.22);
  const key = new T.Color(1.18, 1.09, 0.96).multiplyScalar((0.69 + high*0.31) * (0.79 + 0.32*facing));
  const glint = Math.max(0, n.dot(half)) ** (18 + 122*gloss);
  const edge = 1 - Math.max(0, n.z);
  const rim = smooth(edge, 0.49, 0.73) * smooth(facing + 0.25*n.y, -0.1, 0.5);
  color.multiply(shade.lerp(key, lit)).multiplyScalar(contact);
  const shine = (0.55*smooth(glint, 0.42, 0.56) + 0.28*glint)*gloss*lit;
  color.r += shine + rim*0.42;
  color.g += shine + rim*0.46 + edge*edge*0.04;
  color.b += shine + rim*0.5 + edge*edge*0.12;
  return color.convertLinearToSRGB();
}

export function portrait(root) {
  root.updateMatrixWorld();
  const bounds = new T.Box3().setFromObject(root, true);
  const center = bounds.getCenter(new T.Vector3());
  const extent = bounds.getSize(new T.Vector3());
  const scale = 0.91*width / Math.max(extent.x, extent.y);
  const depth = new Float32Array(width*width).fill(-Infinity);
  const pixels = [];
  const paint = new T.Color(), normal = new T.Vector3();
  root.traverse((mesh) => {
    if (!mesh.isMesh) return;
    const g = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
    const { position, normal: normals, color, finish } = g.attributes;
    const vertices = Array.from({length: position.count}, (_, i) =>
      new T.Vector3().fromBufferAttribute(position, i).sub(center).multiplyScalar(scale)
        .multiply(new T.Vector3(1, -1, 1)).addScalar(width/2));
    const ns = vertices.map((_, i) => new T.Vector3().fromBufferAttribute(normals, i));
    for (let i = 0; i < (g.index?.count ?? vertices.length); i += 3) {
      const [a,b,c] = [i,i+1,i+2].map(j => g.index ? g.index.getX(j) : j);
      const A = vertices[a], B = vertices[b], C = vertices[c];
      const dx = B.x-A.x, dy = B.y-A.y, ex = C.x-A.x, ey = C.y-A.y;
      const area = dx*ey - dy*ex;
      if (Math.abs(area) < 1e-7) continue;
      if (color) paint.fromBufferAttribute(color, a);
      else paint.set(mesh.userData.color);
      const gloss = finish?.getX(a) ?? mesh.userData.gloss;
      for (let y = Math.ceil(Math.min(A.y,B.y,C.y)); y <= Math.max(A.y,B.y,C.y); y++)
        for (let x = Math.ceil(Math.min(A.x,B.x,C.x)); x <= Math.max(A.x,B.x,C.x); x++) {
          const u = ((x-A.x)*ey-(y-A.y)*ex)/area;
          const v = ((y-A.y)*dx-(x-A.x)*dy)/area;
          const w = 1-u-v;
          if (Math.min(u,v,w) < -1e-6) continue;
          const p = y*width+x, z = w*A.z + u*B.z + v*C.z;
          if (z <= depth[p]) continue;
          depth[p] = z;
          normal.copy(ns[a]).multiplyScalar(w).addScaledVector(ns[b],u).addScaledVector(ns[c],v).normalize();
          const dye = paint.clone();
          if (mesh.userData.ball) football(normal, dye);
          pixels[p] = { n: normal.clone(), dye, gloss };
        }
    }
  });
  const rgba = Buffer.alloc(size*size*4);
  const ink = new T.Color(0.056, 0.12, 0.23);
  const nearby = Array.from({length: 12}, (_, i) => {
    const a = i*Math.PI/6;
    return r => Math.round(Math.cos(a)*r) + width*Math.round(Math.sin(a)*r);
  });
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let count = 0;
    const sum = new T.Color(0,0,0);
    for (let sy=0; sy<samples; sy++) for (let sx=0; sx<samples; sx++) {
      const p = (y*samples+sy)*width + x*samples+sx;
      if (pixels[p]) {
        const {n,dye,gloss} = pixels[p];
        let contact = 1;
        for (const offset of nearby) {
          if (depth[p+offset(8)] > depth[p]+12) contact -= 0.051;
          if (depth[p+offset(24)] > depth[p]+30) contact -= 0.021;
        }
        for (let j=5; j<=50; j+=5) {
          if (depth[p-Math.round(j*0.8)-width*j] > depth[p]+j*0.78+3) {
            contact *= 0.48 + j * 0.009;
            break;
          }
        }
        sum.add(light(n, dye, gloss, Math.max(0.15, contact)));
      } else if (nearby.some(offset => pixels[p+offset(7)])) sum.add(ink);
      else continue;
      count++;
    }
    if (!count) continue;
    const k = 4*(y*size+x);
    for (const [i,value] of sum.toArray().entries()) rgba[k+i] = Math.min(255, Math.round(value*255/count));
    rgba[k+3] = Math.round(255*count/(samples*samples));
  }
  return rgba;
}

// cwebp (libwebp) reads RGBA directly from a PAM stream.
export function encode(pictures, columns, path) {
  const w = columns*size, h = Math.ceil(pictures.length/columns)*size;
  const data = Buffer.alloc(w*h*4);
  pictures.forEach((pic, i) => {
    for (let y=0; y<size; y++) {
      const start = (Math.floor(i/columns)*size+y)*w + (i%columns)*size;
      pic.copy(data, 4*start, y*size*4, (y+1)*size*4);
    }
  });
  const header = Buffer.from(`P7\nWIDTH ${w}\nHEIGHT ${h}\nDEPTH 4\nMAXVAL 255\nTUPLTYPE RGB_ALPHA\nENDHDR\n`);
  execFileSync("cwebp", ["-quiet","-q","80","-m","6","-sharp_yuv","-o",path,"--","-"],
    {input: Buffer.concat([header, data])});
}
