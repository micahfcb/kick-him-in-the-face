import * as T from "three";
import { makeGift } from "../src/gift.ts";
import { soft } from "../src/scene/action-model.ts";

const gold = "#ffbb12", cream = "#fff5d8", silver = "#d4f4ff", ink = "#122748";
function place(parent, object, at, turn = [0,0,0], scale = [1,1,1]) {
  object.position.set(...at);
  object.rotation.set(...turn);
  object.scale.set(...scale);
  parent.add(object);
  return object;
}
function part(parent, geometry, color, at, turn, scale, gloss = 0.4) {
  const mesh = new T.Mesh(geometry);
  mesh.userData = {color, gloss};
  return place(parent, mesh, at, turn, scale);
}
function plate(parent, points, color, z, depth, bevel = 0.08) {
  const shape = new T.Shape(points.map(([x,y]) => new T.Vector2(x,y)));
  return part(parent, new T.ExtrudeGeometry(shape, {
    depth, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 4,
  }), color, [0,0,z]);
}
function sphere(parent, color, at, x, y=x, z=x) {
  return part(parent, new T.SphereGeometry(1,48,32), color, at, undefined, [x,y,z]);
}
function shield(root) {
  const body = place(root, new T.Group(), [0,0,0], [0.09,-0.33,-0.09]);
  // A creased escutcheon. Each ring turns around a central ridge.
  const outline = [[0,4],[1.5,3.37],[3.45,3.1],[3.38,0.5],[3.1,-0.92],
    [2.53,-2.05],[1.5,-3.08],[0,-4.06]];
  const points = [...outline,...outline.slice(1,-1).reverse().map(([x,y])=>[-x,y])];
  function panel(color, outer, inner, back, front) {
    const g = new T.BufferGeometry();
    const p = [];
    for (const [r,z] of [[outer,back],[inner,front]]) {
      for (const [x,y] of points) p.push(x*r,y*r,z - Math.abs(x*r)*0.36);
    }
    const count = points.length, indices = [];
    for (let a = 0; a < count; a++) {
      const b = (a+1)%count;
      indices.push(a,a+count,b,b,a+count,b+count);
    }
    g.setAttribute("position", new T.Float32BufferAttribute(p,3));
    const faces = g.setIndex(indices).toNonIndexed();
    faces.computeVertexNormals();
    part(body, faces, color, [0,0,0], undefined, undefined, 0.85);
  }
  panel("#b35f2a",1,1,-0.67,0);
  panel(gold,1,0.93,0,0.27);
  panel("#ffda41",0.93,0.84,0.27,0.27);
  panel("#b34a0c",0.84,0.78,0.27,0.02);
  panel("#158aff",0.78,0,0.02,0.33);
  for (const x of [-2.95,2.95]) sphere(body, cream, [x,2.64,-0.75],0.18);
  sphere(body, cream, [0,-3.57,0.26],0.18);
  plate(body,[[-1.85,0.16],[-1.25,0.77],[-0.5,0],[1.35,1.92],[2,1.32],[-0.5,-1.46]],cream,0.25,0.22,0.095);
}

const coral = "#ff4832", aqua = "#30e7fa", blue = "#2274f8", violet = "#894afa", mint = "#42efb3";
const group = (parent, at, turn) => place(parent, new T.Group(), at, turn);
const box = (parent, color, at, w, h, d, r, turn) => part(parent, soft(w,h,d,r,3), color, at, turn);
const ring = (parent, color, at, r, thick, turn) =>
  part(parent, new T.TorusGeometry(r,thick,18,64), color, at, turn);
function stripe(parent, color, points, width) {
  const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
  return part(parent, new T.TubeGeometry(path,32,width,12), color, [0,0,0]);
}
function radial(count, r, inner = r, turn = 0) {
  return Array.from({length: count*2}, (_,i) => {
    const theta = i*Math.PI/count + turn, d = i%2 ? inner : r;
    return [d*Math.sin(theta), d*Math.cos(theta)];
  });
}
function ball(parent, at, r, color = "#ffffff") {
  sphere(parent,color,at,r).userData.ball = true;
}
function gift(root) {
  part(root, makeGift(), gold, [0,0,0],[0.29,-0.51,-0.1]);
}
function speed(root) {
  const shoe = group(root,[0,0,0],[0.51,-0.51,-0.18]);
  plate(shoe,[[-2,2.12],[-1,1.49],[0,1.38],[0.7,1.74],[1.3,1.15],[2.4,0.52],
    [3.56,0.31],[4.04,0.01],[4.22,-0.47],[3.96,-0.7],[-2,-0.7],[-2.22,0.03]], coral,-1.1,2,0.27);
  sphere(shoe,ink,[-0.97,1.79,-0.14],0.99,0.19,0.81).rotation.z=-0.25;
  box(shoe,cream,[0.96,-0.97,-0.08],6.7,0.55,2.54,0.26);
  for (const x of [-1.63,-0.71,2.1,3.22]) box(shoe,ink,[x,-1.36,0.77],0.52,0.58,0.55,0.13);
  for (const x of [-1.65,-0.66]) plate(shoe,[[x,-0.44],[x+1.3,0.81],[x+1.94,0.81],[x+0.75,-0.44]],cream,1.14,0.04,0.03);
  for (const i of [0,1,2]) box(shoe,silver,[0.99+0.51*i,1.64-0.32*i,0.2],0.31,0.27,1.85,0.11,[0.24,0,-0.44]);
  for (const i of [0,1,2]) plate(root,[[-1.7,1.7-i*0.79],[-5.13+i*0.52,1.83-i*0.83],[-1.7,1.02-i*0.79]],gold,-0.6,0.35);
}
function magnet(root) {
  const u = group(root,[0,0,0],[0.38,-0.32,-0.37]);
  const arc = (r) => Array.from({length:33}, (_,i)=>[r*Math.cos(i*Math.PI/32),-r*Math.sin(i*Math.PI/32)]);
  plate(u,[[3,1.34],...arc(3),[-3,1.34],[-1.3,1.34],...arc(1.3).reverse(),[1.3,1.34]],"#f5254d",-1,1.95,0.15);
  for (const d of [-1,1]) {
    box(u,silver,[d*2.15,2,-0.02],2.02,1.42,2.27,0.17);
    const spark = group(u,[d*2.04,4.37,0],[0,0,-d*0.35]);
    spark.scale.setScalar(1.28);
    plate(spark,[[0.2,1.2],[-0.73,-0.06],[-0.08,-0.06],[-0.37,-1],[0.74,0.32],[0.13,0.32]],gold,0,0.2);
  }
}
function clock(root) {
  const dial = group(root,[0,0,0],[0.14,-0.39,0.17]);
  box(dial,ink,[0,3.31,0],0.84,1.1,0.7,0.2);
  box(dial,gold,[0,3.79,0],1.7,0.8,1.27,0.18);
  box(dial,coral,[2.21,2.39,0],1.2,0.78,1,0.14,[0,0,-0.73]);
  ring(dial,blue,[0,0,0],2.63,0.56);
  sphere(dial,cream,[0,0,0],2.56,2.56,0.42);
  for (let i=0;i<12;i++) {
    const tick = group(dial,[0,0,0],[0,0,i*Math.PI/6]);
    box(tick,ink,[0,1.91,0.32],0.18,i%3 ? 0.22 : 0.45,0.08,0.03);
  }
  box(dial,ink,[0,0.71,0.47],0.41,1.84,0.21,0.09);
  box(dial,ink,[0.5,-0.33,0.49],1.55,0.37,0.21,0.09,[0,0,-0.59]);
  sphere(dial,coral,[0,0,0.68],0.41,0.41,0.2);
}
function recall(root) {
  ball(root,[0,0,0],2.08);
  const track = group(root,[0,0,0],[0.21,0.38,-0.16]);
  const arc = (r) => Array.from({length:41},(_,i) => [r*Math.cos(0.93+i*0.127),r*Math.sin(0.93+i*0.127)]);
  plate(track,[...arc(3.89),...arc(2.78).reverse()],"#56caff",-0.3,0.67,0.11);
  plate(track,[[1.11,1.87],[4.16,1.02],[3.51,4.33]],"#56caff",-0.49,1.15,0.15);
}
function boomerang(root) {
  const toy = group(root,[0,0,0],[0.38,-0.38,-0.34]);
  const arm = [[0,1.19],[1.04,0.83],[2.96,-1.25],[4.26,-3.32],[4.14,-3.96],[3.42,-4.02],[1.44,-2.03],[0,-1.39]];
  const bend = new T.CatmullRomCurve3(
    [...arm,...arm.slice(1,-1).reverse().map(([x,y])=>[-x,y])].map(([x,y])=>new T.Vector3(x,y,0)),true
  );
  plate(toy,bend.getPoints(96).slice(1).map(({x,y})=>[x,y]),"#ff9622",-0.48,0.67,0.21);
  for (const d of [-1,1]) {
    const trim = group(toy,[d*2.98,-2.41,0],[0,0,d*0.7]);
    for (const y of [-0.51,0.18]) box(trim,cream,[0,y,0.54],1.66,0.34,0.16,0.07);
  }
  sphere(toy,cream,[0,0,0.45],0.57,0.57,0.27);
  sphere(toy,aqua,[0,0,0.73],0.32,0.32,0.13);
}
function sizeChange(root, grow) {
  const shirt = group(root,[grow ? -1.72 : -1.38,grow ? 0 : -1.2,0],[0.4,-0.49,0.14]);
  if (!grow) shirt.scale.setScalar(0.62);
  plate(shirt,[[-2.15,2.45],[-1,2.78],[0,2.1],[1,2.78],[2.15,2.45],[3.45,1.33],[2.77,0.08],
    [2,0.39],[2,-2.59],[-2,-2.59],[-2,0.39],[-2.77,0.08],[-3.45,1.33]],grow ? "#ff5b1c" : mint,-0.6,1.06,0.19);
  for (const d of [-1,1]) box(shirt,ink,[d*3.19,0.67,-0.04],0.42,1.87,1.5,0.19,[0,0,-d*0.52]);
  stripe(shirt,ink,[[-1.04,2.78,0.61],[0,2.27,0.61],[1.04,2.78,0.61]],0.21);
  plate(shirt,[[-1,1.48],[1,1.48],[1,0.85],[0,-1.79],[-0.78,-1.79],[0.3,0.93],[-1,0.93]],cream,0.65,0.14);
  const arrow = group(root,[2.8,0,2.67],[0.1,-0.55,grow ? 0: Math.PI]);
  plate(arrow,[[-0.54,-3.03],[0.54,-3.03],[0.54,0.92],[1.59,0.92],[0,3.01],[-1.59,0.92],[-0.54,0.92]],grow ? "#ffba0c" : "#15baff",-0.37,0.66,0.13);
}
function clear(root) {
  const broom = group(root,[0,0,0],[0.22,-0.38,-0.72]);
  box(broom,"#e6792b",[0,2.04,0],0.83,6.35,0.8,0.4);
  plate(broom,[[-1.2,0],[1.1,0],[1.42,-1.67],[2.62,-3.34],[1.55,-3.94],[1.15,-3.55],[1.18,-4.09],[0.39,-4.24],[0.19,-3.85],[0,-4.28],
    [-1.34,-4.02],[-1.29,-3.42],[-1.64,-3.87],[-2.36,-3.38],[-1.59,-2.12]],"#ffb42b",-0.56,1.04,0.11);
  for (const i of [-2,-1,0,1,2]) stripe(broom,"#ed801b",[[i*0.35,-1.23,0.64],[i*0.54,-2.86,0.64],[i*0.76,-3.66,0.64]],0.09);
  box(broom,"#00bcad",[0,-0.16,0],3.58,1.28,1.87,0.28);
  for (const x of [-1.12,1.12]) sphere(broom,silver,[x,-0.15,0.94],0.17);
  plate(root,radial(4,0.92,0.32),cream,0,0.13).position.x = -2.8;
}
function ice(root) {
  const crystal = group(root,[0,0,0],[0.26,-0.42,-0.14]);
  for (let i=0;i<6;i++) {
    const arm = group(crystal,[0,0,0],[0,0,i*Math.PI/3]);
    plate(arm,[[-0.24,0],[0.24,0],[0.24,1.95],[0.91,2.54],[0.84,3.04],[0.24,2.63],[0.24,3.42],[0,3.69],
      [-0.24,3.42],[-0.24,2.63],[-0.84,3.04],[-0.91,2.54],[-0.24,1.95]],aqua,-0.28,0.59,0.1);
    plate(arm,[[-0.15,1.2],[0,3.53],[0.15,1.2]],"#ebffff",0.41,0.04,0.03);
  }
  part(crystal,new T.OctahedronGeometry(1.4),silver,[0,0,0.39],[0.3,0.51,0]);
}
function warp(root) {
  const portal = group(root,[0.9,0,0],[0.19,-0.78,-0.16]);
  ring(portal,violet,[0,0,0],3.23,0.76);
  ring(portal,aqua,[0,0,0.31],2.41,0.27);
  sphere(portal,"#302d94",[0,0,-0.13],2.51,2.51,0.39);
  plate(root,[[-4.35,-0.62],[-4.35,0.62],[-1.78,0.62],[-1.78,1.87],[0.54,0],[-1.78,-1.87],[-1.78,-0.62]],gold,1.43,0.87,0.16).rotation.x=0.32;
}
function triple(root) {
  for (const i of [-1,0,1]) {
    const lane = group(root,[0,-3.51,0],[0,0,i*0.65]);
    plate(lane,[[0,0],[0.56,4],[-0.56,4]],i ? "#ff8722":gold,-0.1,0.2);
    ball(lane,[0,4.48+(i ? 0:1.34),0.5],i ? 1.33:1.62);
  }
}
function mini(root) {
  const glove = group(root,[-1.53,-1.58,0],[0.25,-0.37,-0.67]);
  box(glove,cream,[0,0,0],3.31,2.72,1.44,0.61);
  for (let i=0;i<4;i++) box(glove,cream,[i*0.82-1.22,1.46,0.33],0.82,1.59,0.94,0.41);
  box(glove,cream,[-1.73,0.07,0.57],1.27,2.21,1.05,0.51,[0,0,0.4]);
  box(glove,blue,[0,-1.69,0],3.38,1.08,2,0.36);
  for (const [x,y] of [[-1.69,3.44],[0.92,3.31],[3.32,2.03],[3.91,-0.56],[3.02,-3]]) {
    ball(root,[x,y,0.48],1.15,"#ffdc4a");
  }
}
function bolt(parent, at, scale) {
  const flash = group(parent,at,[0.15,-0.33,-0.06]);
  flash.scale.setScalar(scale);
  plate(flash,[[0.53,3.86],[2.28,3.86],[0.42,0.95],[2.61,0.95],[-1.65,-4.01],[-0.52,-0.42],[-2.42,-0.42]],gold,-0.64,1.24,0.13);
  plate(flash,[[0.59,3.48],[1.4,3.48],[-0.69,0.35],[0.97,0.35],[-1.73,0.03]],cream,0.76,0.03,0.035);
}
function thunder(root) {
  plate(root,[[-5.22,2.93],[0.06,2.13],[2.1,0.1],[0.42,-2.24],[-4.21,-2.05],[-2.74,-1.21],
    [-5.49,0.59],[-3.43,0.53]],"#fe4025",-1.01,0.77,0.22);
  ball(root,[0.8,0,0],3.11,"#fff7cf");
  bolt(root,[-2.61,0.39,2.08],0.78);
}
function lightning(root) {
  bolt(root,[0,0,0],1);
  for (const d of [-1,1]) {
    const spark = group(root,[d*3.01,-d*1.63,0],[0,0,d*0.27]);
    plate(spark,radial(4,1.05,0.3),cream,0,0.26);
  }
}
function face(parent,x,y,z) {
  sphere(parent,ink,[x,y,z],0.33,0.57,0.18);
  sphere(parent,"#ffffff",[x-0.06,y+0.19,z+0.17],0.1);
}
function ghost(root) {
  const phantom = group(root,[0,0,0],[-0.04,-0.16,-0.17]);
  const sheet = new T.LatheGeometry([[0,3.39],[1.06,3.18],[1.9,2.61],[2.36,1.62],[2.46,0.48],
    [2.52,-0.88],[2.64,-1.79],[3.08,-2.7]].reverse().map(p=>new T.Vector2(...p)),64);
  const points = sheet.attributes.position;
  for (let i=0; i<points.count; i++) {
    const x = points.getX(i), y = points.getY(i), z = points.getZ(i);
    const wave = Math.cos(7*Math.atan2(x,z))*Math.max(0,-y/2.7)**2;
    points.setXYZ(i,x*(1-0.095*wave),y-0.53*wave,z*(1-0.095*wave));
  }
  sheet.computeVertexNormals();
  part(phantom,sheet,"#bbffeb",[0,0,0]);
  for (const d of [-1,1]) {
    face(phantom,d*0.91,1,2.2);
    sphere(phantom,mint,[d*2.76,-0.43,0.53],0.58,1.33,0.74).rotation.z=-d*0.78;
  }
  sphere(phantom,ink,[0,-0.42,2.49],0.48,0.55,0.17);
}
function pulse(root) {
  const orbit = group(root,[0,0,0],[0.18,0,0.24]);
  ring(orbit,violet,[0,0,0],3.18,0.39,[1.06,0,0]).scale.y=0.94;
  ring(orbit,"#cd89ff",[0,-0.58,0],2.66,0.17,[1.06,0,0]);
  for (const [x,y,z,s,angle] of [[-3.14,0,0.48,1.33,0.34],[2.95,0.56,0.6,1.43,-0.57],[0,-0.81,3.24,1.98,0.16]]) {
    const star = group(orbit,[x,y,z],[0.03,angle,angle]);
    plate(star,radial(5,s,s*0.52),gold,0,0.5,0.14);
    plate(star,radial(5,s*0.71,s*0.38),"#ffe864",0.65,0.03,0.025);
  }
}
function armor(root) {
  ring(root,aqua,[0,-0.57,0],4.02,0.16,[1.19,0.09,0.42]);
  const casque = group(root,[0,0,0],[0.21,-0.38,-0.11]);
  sphere(casque,violet,[0,0,0],2.96,3.1,2.92);
  sphere(casque,"#211b56",[0,-0.55,1.33],2.7,1.58,2.12);
  for (const d of [-1,1]) {
    ring(casque,silver,[d*2.71,-0.45,0],1.16,0.29,[0,Math.PI/2,0]);
    box(casque,"#b597fc",[d*2,-1.86,1.46],0.99,2.33,2.13,0.38,[0.13,d*0.65,0]);
    box(casque,aqua,[d*1.29,-0.55,3.11],1.48,0.31,0.21,0.15,[0,d*0.4,d*0.25]);
  }
  stripe(casque,silver,[[-2.74,1,1.16],[0,0.24,3.37],[2.74,1,1.16]],0.32);
  box(casque,silver,[0,-0.99,3.43],0.78,2.89,0.58,0.24);
  stripe(casque,gold,[[0,0.24,3.37],[0,2.78,2.5],[0,3.51,0],[0,2.56,-2.51]],0.42);
}
function laser(root) {
  const hand = group(root,[-1.06,-0.9,0],[0.37,-0.35,-0.78]);
  box(hand,cream,[0,0,0],3.36,3.28,1.69,0.79);
  for (let i=0;i<4;i++) {
    const x = -1.31+i*0.89;
    box(hand,cream,[x,1.34,0.58],0.94,1.51,1.22,0.43);
    if (i===1 || i===2) {
      box(hand,"#ff1674",[x*1.68,4.3,0.55],1.28,4.76,0.79,0.37);
      box(hand,"#fff7ee",[x*1.68,4.3,0.95],0.4,4.76,0.24,0.12);
      const flash = group(hand,[x*1.68,6.51,0.94],[0,0,0.41]);
      if (i===1) plate(flash,radial(4,1.36,0.56),cream,0,0.26);
    }
  }
  box(hand,cream,[-1.49,0,0.6],1.33,2.23,1.39,0.66,[0,0,0.4]);
  box(hand,blue,[0,-1.87,0],3.82,1.19,2.27,0.39);
  sphere(hand,"#ff367a",[0,-0.2,0.89],0.78,0.78,0.36);
}
export const models = {
  speed, recall, shield, shrink: root => sizeChange(root,false), magnet,
  clear, refill: gift, mini, ice, pulse,
  triple, warp, slow: clock, boomerang, grow: root => sizeChange(root,true),
  laser, ghost, thunder, armor, lightning,
};
