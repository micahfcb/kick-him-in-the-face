import * as T from "three";
import { kitPrint } from "./kit.ts";
import { castBody, LIMBS, PAINTS, type Paint } from "./scene/cast-body.ts";
import { eyeCell, facePicture, mouthCell, type Eyes, type Mouth } from "./scene/cast-faces.ts";
import {
  AT, blend, KEYS, newPose, perform, run, stand, type Act, type Face, type Pose,
} from "./scene/cast-poses.ts";
import { outline as addOutline, toon, type Hooks } from "./scene/toon.ts";

/** One of the sixteen characters. Number 7 keeps the swept dark hair. The
 * tones and the styles have different periods, so nobody looks the same. */
const SKINS = ["#b9714a", "#eeb68c", "#6b3f2b", "#d2925f", "#8f5636", "#f4c8a4", "#543020", "#c37f52"];
const HAIRS = ["#2a1a17", "#8a4b24", "#1d1719", "#3a231b", "#241a1c", "#d9a04a", "#19151a", "#5b2f1d"];
/** Hair style per player, as an index into HAIR_STYLES. */
const STYLES = [0, 1, 2, 3, 4, 7, 5, 6, 3, 4, 6, 7, 1, 5, 0, 2];
const SKIN_OF = [0, 1, 2, 3, 4, 5, 6, 7, 5, 3, 0, 2, 7, 4, 1, 6];
const HAIR_OF = [0, 1, 2, 3, 4, 5, 6, 2, 7, 1, 4, 6, 3, 0, 5, 2];

/** How each paint reflects light: skin, hair, shirt, accent, shorts, sock, boot, white, ink. */
const GLOSS = [0.08, 0.24, 0.2, 0.2, 0.16, 0.05, 0.75, 0.3, 0.2];

const VERTEX_HEAD = /* glsl */ `
attribute vec3 paint;
attribute vec2 look;
uniform vec4 uPaint[${PAINTS.length}];
uniform vec4 uFace;
varying vec4 vPaint;
varying vec4 vPrint;`;
const VERTEX = /* glsl */ `
vPaint = uPaint[int(paint.x + 0.5)];
vPaint.rgb *= paint.y;
// The first texel of each picture is empty.
vPrint = vec4(uv, 0.001, 0.001);
if (paint.z > 1.5) vPrint.zw = uFace.zw + look * vec2(0.125, 0.125);
else if (paint.z > 0.5) vPrint.zw = uFace.xy + look * 0.25;`;
const SURFACE_HEAD = /* glsl */ `
uniform sampler2D uKit, uFaces;
uniform vec4 uAura;
uniform vec2 uAuraShape;
varying vec4 vPaint;
varying vec4 vPrint;`;
const SURFACE = /* glsl */ `
vec4 print = texture2D(uKit, vPrint.xy), face = texture2D(uFaces, vPrint.zw);
albedo = vPaint.rgb * (1.0 - print.a) + print.rgb;
albedo = albedo * (1.0 - face.a) + face.rgb;
gloss = vPaint.a;
// Skin is matt, and a face has the normals of a flat plane, so a strong edge
// light would bleach it from the side.
if (gloss < 0.1) rim *= 0.22;
// Powers color the body: a tint, and a bright edge that also glows.
if (uAura.a > 0.0) {
  float turned = 1.0 - max(0.0, dot(normal, normalize(cameraPosition - vWorld)));
  albedo = mix(albedo, uAura.rgb * (0.45 + 0.75 * dot(albedo, vec3(0.3, 0.5, 0.2))), uAuraShape.x * uAura.a);
  glow += uAura.rgb * turned * turned * uAuraShape.y * uAura.a;
}`;

/** An empty picture for tests without a page. */
let blank: T.DataTexture | undefined;
const empty = () => {
  if (!blank) {
    blank = new T.DataTexture(new Uint8Array(4), 1, 1);
    blank.needsUpdate = true;
  }
  return blank;
};

function costume(id: number, color: string, accent: string) {
  const who = id % 16;
  const paints: Record<Paint, string> = {
    skin: SKINS[SKIN_OF[who]!]!, hair: HAIRS[HAIR_OF[who]!]!, shirt: color, accent,
    shorts: "#14233d", sock: "#fbf8f0", boot: id === 0 ? "#ff5b15" : accent, white: "#fffcf4", ink: "#101e34",
  };
  // Pale boots vanish against white socks.
  const pale = new T.Color(paints.boot);
  if (pale.r * 0.3 + pale.g * 0.6 + pale.b * 0.1 > 0.6) paints.boot = color;
  const print = kitPrint(id, color, accent);
  const uniforms = {
    uPaint: { value: PAINTS.map((name, i) => {
      const c = new T.Color(paints[name]);
      return new T.Vector4(c.r, c.g, c.b, GLOSS[i]);
    }) },
    uKit: { value: (print ?? empty()) as T.Texture },
    uFaces: { value: facePicture() ?? empty() },
    uFace: { value: new T.Vector4() },
    uAura: { value: new T.Vector4(1, 1, 1, 0) },
    uAuraShape: { value: new T.Vector2(0, 0) },
  } satisfies Hooks["uniforms"];
  const material = toon({
    gloss: 0.18,
    // Rivals matter more than the air: they still read across the field at sunset.
    haze: 0.5,
    // The shadow map is too coarse for an arm on a chest or hair on a face.
    shadeFrom: 0.55,
    hooks: { uniforms, vertexHead: VERTEX_HEAD, vertex: VERTEX, surfaceHead: SURFACE_HEAD, surface: SURFACE },
  });
  // release() frees the textures that it finds on a material.
  return { uniforms, material: Object.assign(material, { print, faces: uniforms.uFaces.value }), style: STYLES[who]! };
}

/** Pick the full or the coarse triangles. Everybody shares one geometry, so
 * each mesh sets its own part just before it is drawn. */
export function athleteDetail(mesh: T.SkinnedMesh, fine: boolean) {
  mesh.userData.range = mesh.userData[fine ? "fine" : "coarse"];
}

/** Springs give hair, hems and heads a late, soft follow-through. */
export type Drag = { hem: T.Vector3; hair: T.Vector3 };

const { sin, cos, acos, atan2, hypot, max, min } = Math;

export function makeAthlete(id: number, color: string, accent: string, outline?: T.Material) {
  const sculpt = castBody();
  const body = new T.Group();
  body.rotation.order = "YXZ";
  const bones = sculpt.bones();
  const { uniforms, material, style } = costume(id, color, accent);
  const mesh = new T.SkinnedMesh(sculpt.geometry, material);
  mesh.name = "Player";
  mesh.castShadow = true;
  mesh.add(bones[0]!);
  mesh.bind(new T.Skeleton(bones));
  mesh.boundingSphere = sculpt.geometry.boundingSphere!.clone();
  Object.assign(mesh.userData, { fine: sculpt.fine[style], coarse: sculpt.coarse[style] });
  athleteDetail(mesh, true);
  const hull = addOutline(mesh, outline);
  const show = ({ start, count }: { start: number; count: number }) =>
    sculpt.geometry.setDrawRange(start, count);
  mesh.onBeforeRender = hull.onBeforeRender = () => show(mesh.userData.range);
  // A shadow texel is wider than an arm facet, so shadows use the coarse body.
  mesh.onBeforeShadow = () => show(mesh.userData.coarse);
  body.add(mesh);

  const bone = (name: string) => bones.filter((b) => b.name === name);
  const [root] = bone("Root"), [pelvis] = bone("Pelvis"), [waist] = bone("Waist"),
    [chest] = bone("Chest"), [neck] = bone("Neck"), [head] = bone("Head"),
    [hair] = bone("Hair"), [hem] = bone("Hem");
  const arms = bone("Shoulder"), elbows = bone("Elbow"), hands = bone("Hand"),
    legs = bone("Hip"), knees = bone("Knee"), feet = bone("Ankle");
  for (const b of [...arms, ...legs]) b.rotation.order = "ZXY";
  const pose = newPose(), mood: Face = { eyes: "open", mouth: "smile" };
  const cell = new T.Vector2();

  const target = new T.Vector3(), turn = new T.Quaternion(), wish = new T.Quaternion(),
    sole = new T.Euler();

  /** Bend a leg so that the boot stands where the pose wants it. */
  function plant(j: number) {
    const side = j ? 1 : -1, at = j ? AT.footR : AT.footL;
    const pitch = pose[at + 3]!, height = LIMBS.ankle;
    // The heel rolls up over the ball of the foot, and the toes over the heel.
    const pivot = pitch < 0 ? -0.14 + max(pitch, -0.6) * 0.07 : 0.07, arm = -pivot;
    sole.set(pitch, -side * pose[at + 4]!, 0, "YXZ");
    target.set(0, height * cos(pitch) - arm * sin(pitch) , height * sin(pitch) + arm * cos(pitch) + pivot);
    target.x += side * (LIMBS.hipX + pose[at]!);
    target.y += pose[at + 1]!;
    target.z += pose[at + 2]!;
    target.sub(pelvis!.position);
    turn.copy(pelvis!.quaternion).invert();
    target.applyQuaternion(turn).sub(legs[j]!.position);
    const { thigh, shin } = LIMBS;
    const reach = max(0.2, min(thigh + shin - 0.0005, target.length()));
    const out = atan2(target.x, max(0.16, -target.y));
    const swing = atan2(-target.z, target.y < 0 ? hypot(target.x, target.y) : -target.y);
    const cosine = (a: number, b: number, c: number) =>
      acos(max(-1, min(1, (a * a + b * b - c * c) / (2 * a * b))));
    legs[j]!.rotation.set(swing + cosine(thigh, reach, shin), 0, out);
    knees[j]!.rotation.set(cosine(thigh, shin, reach) - Math.PI, 0, 0);
    // Keep the sole as asked, whatever the leg does.
    turn.copy(pelvis!.quaternion).multiply(legs[j]!.quaternion).multiply(knees[j]!.quaternion).invert();
    feet[j]!.quaternion.copy(turn).multiply(wish.setFromEuler(sole));
  }

  /** Put the pose on the bones. */
  function apply(drag?: Drag) {
    const p = pose, squash = p[AT.squash]!;
    root!.scale.set(1 + squash * 0.6, 1 - squash, 1 + squash * 0.6);
    pelvis!.position.set(p[0]!, 0.98 + p[1]!, p[2]!);
    pelvis!.rotation.set(p[3]!, p[4]!, p[5]!);
    waist!.rotation.set(p[6]!, p[7]!, p[8]!);
    chest!.rotation.set(p[9]!, p[10]!, p[11]!);
    neck!.rotation.set(p[12]! * 0.45, p[13]! * 0.4, p[14]! * 0.4);
    head!.rotation.set(p[12]! * 0.55, p[13]! * 0.6, p[14]! * 0.6);
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1, a = j ? AT.right : AT.left;
      arms[j]!.rotation.set(p[a]!, side * p[a + 1]!, side * p[a + 2]!, "ZXY");
      elbows[j]!.rotation.set(p[a + 3]!, 0, 0);
      hands[j]!.rotation.set(p[a + 4]!, 0, 0);
      plant(j);
    }
    // The hem hangs from the belt and does not follow the pelvis fully.
    hem!.rotation.set(-p[3]! * 0.35 + (drag?.hem.x ?? 0), 0, -p[5]! * 0.4 + (drag?.hem.z ?? 0));
    hair!.rotation.set(drag?.hair.x ?? 0, 0, drag?.hair.z ?? 0);
  }

  /** Change the expression. It moves two offsets in one shared picture. */
  function face(eyes: Eyes, mouth: Mouth) {
    const f = uniforms.uFace.value;
    eyeCell(eyes, cell);
    f.x = cell.x;
    f.y = cell.y;
    mouthCell(mouth, cell);
    f.z = cell.x;
    f.w = cell.y;
  }

  /** Color the body for a power. Strength 0 turns it off. */
  function aura(color: T.Color | null, strength = 0, tint = 0, edge = 0) {
    const { uAura, uAuraShape } = uniforms;
    if (color) uAura.value.set(color.r, color.g, color.b, strength);
    else uAura.value.w = 0;
    uAuraShape.value.set(tint, edge);
  }

  /** Run, stand or kick by plain numbers. The match uses cast-motion.ts. */
  function animate(
    phase: number, moving: boolean, kick: number,
    backwards: boolean | number, intensity = 1,
  ) {
    const drive = moving ? T.MathUtils.clamp(intensity, 0, 1) : 0;
    const direction = typeof backwards === "number"
      ? T.MathUtils.clamp(backwards, -1, 1) : backwards ? -1 : 1;
    if (drive > 0) run(pose, phase, drive, direction);
    else stand(pose, 0, id, true);
    blend(pose, KEYS.strike, kick);
    apply();
  }

  const palm = new T.Vector3();
  /** Hold both palms out in front, wide enough to see past them, and return
   * the points where a beam or a ball leaves them. They stay level however
   * the body leans. */
  function raiseHands(amount: number, tips: T.Vector3[]) {
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1, arm = arms[j]!, elbow = elbows[j]!, hand = hands[j]!;
      elbow.rotation.x = T.MathUtils.lerp(elbow.rotation.x, 0.5, amount);
      hand.rotation.x = T.MathUtils.lerp(hand.rotation.x, 0.9, amount);
      wish.copy(arm.quaternion);
      // Where is the palm with a straight shoulder, and where should it be?
      arm.quaternion.identity();
      elbow.updateMatrix();
      hand.updateMatrix();
      palm.set(0, -0.1, -0.03).applyMatrix4(hand.matrix).applyMatrix4(elbow.matrix);
      target.set(side * 0.44, 1.52, -0.68);
      chest!.updateWorldMatrix(true, false);
      chest!.worldToLocal(body.localToWorld(target)).sub(arm.position);
      turn.setFromUnitVectors(palm.normalize(), target.normalize());
      arm.quaternion.copy(wish.slerp(turn, amount));
      hand.updateWorldMatrix(true, false);
      hand.localToWorld(tips[j]!.set(0, -0.1, -0.03));
    }
  }

  /** Play one performance of the ceremony at a time in seconds. Call it on
   * every frame, after the players are drawn. `calm` holds a still version. */
  function act(name: Act, seconds: number, calm = false) {
    perform(pose, mood, name, seconds, id, calm);
    face(mood.eyes, mood.mouth);
    aura(null);
    apply();
  }

  const other = new T.Vector3();
  /** The world point between the palms, for a trophy. */
  function grip(out: T.Vector3) {
    for (const hand of hands) hand.updateWorldMatrix(true, false);
    hands[0]!.localToWorld(out.set(0.05, -0.08, 0));
    return out.add(hands[1]!.localToWorld(other.set(-0.05, -0.08, 0))).multiplyScalar(0.5);
  }

  animate(0, false, 0, false);
  face("open", "smile");
  return { body, mesh, hull, legs, arms, head: head!, stance: pose, animate, apply, face, aura, raiseHands, act, grip };
}
export type { Act, Pose };
