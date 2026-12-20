import * as T from "three";
import { cel, installInk } from "./cel.ts";
import { kitPrint } from "./kit.ts";

type Profile = [
  y: number,
  width: number,
  depth: number,
  z?: number,
  x?: number,
  light?: number,
  tint?: string,
];
type Vertex = {
  x: number;
  y: number;
  z: number;
  u: number;
  v: number;
  light: number;
  tint: string;
  bone: number;
  other: number;
  blend: number;
};
const mix = (value: number, low: number, high: number) =>
  T.MathUtils.smoothstep(value, low, high);

// One skeleton and one indexed draw per athlete. Each profile describes a
// surface in bind space. Blend neighbouring bones across the bend of a joint.
function tailor(id: number, color: string, accent: string) {
  const pos: number[] = [],
    rgb: number[] = [],
    uv: number[] = [],
    indices: number[] = [],
    joints: number[] = [],
    weights: number[] = [];
  const bones: T.Bone[] = [];
  function joint(name: string, parent: number, x: number, y: number, z = 0) {
    const bone = new T.Bone();
    bone.name = name;
    bone.position.set(x, y, z);
    if (parent >= 0) bones[parent].add(bone);
    return bones.push(bone) - 1;
  }
  const detail = id === 0 ? 24 : 12;
  const seams: [number, number][] = [];
  const swatch = new T.Color();
  function surface(
    tint: string,
    bone: number,
    profile: Profile[],
    shape?: (p: Vertex, angle: number) => void,
    n = detail,
  ) {
    const first = pos.length / 3;
    for (const [
      j,
      [y, w, d, z = 0, x = 0, light = 1, shade = tint],
    ] of profile.entries()) {
      seams.push([pos.length / 3, pos.length / 3 + n]);
      for (let i = 0; i <= n; i++) {
        const a = (i / n - 0.5) * 2 * Math.PI;
        const p = {
          x: x + w * Math.sin(a),
          y,
          z: z + d * Math.cos(a),
          light,
          tint: shade,
          bone,
          other: 0,
          blend: 0,
          u: 0.5,
          v: 0.969,
        };
        shape?.(p, a);
        pos.push(p.x, p.y, p.z);
        swatch.set(p.tint).multiplyScalar(p.light);
        rgb.push(swatch.r, swatch.g, swatch.b);
        uv.push(p.u, p.v);
        joints.push(p.bone, p.other, 0, 0);
        weights.push(1 - p.blend, p.blend, 0, 0);
        if (i === n || !j) continue;
        const k = first + j * (n + 1) + i,
          l = k - (n + 1);
        indices.push(l, l + 1, k, l + 1, k + 1, k);
      }
    }
  }
  // Grade the garment and skeleton together: a footballer's shoulders are
  // roughly a quarter of their height. Preserve the hips and calf volume.
  function lateral(y: number) {
    return y < 1.12
      ? 0.94
      : y < 1.65
        ? T.MathUtils.lerp(0.94, 0.76, mix(y, 1.12, 1.65))
        : T.MathUtils.lerp(0.76, 0.92, mix(y, 1.76, 1.94));
  }
  function depth(y: number) {
    return 0.96 - 0.12 * mix(y, 1.12, 1.5) + 0.12 * mix(y, 1.78, 1.95);
  }
  function finish() {
    for (let i = 0; i < pos.length; i += 3) {
      const y = pos[i + 1];
      pos[i] *= lateral(y);
      pos[i + 2] *= depth(y);
    }
    bones[0].updateMatrixWorld(true);
    const locations = bones.map((bone) => {
      const p = bone.getWorldPosition(new T.Vector3());
      p.x *= lateral(p.y);
      p.z *= depth(p.y);
      return p;
    });
    bones.forEach((bone, i) => {
      const parent = bones.indexOf(bone.parent as T.Bone);
      bone.position.copy(locations[i]);
      if (parent >= 0) bone.position.sub(locations[parent]);
    });
    bones[0].updateMatrixWorld(true);
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new T.Float32BufferAttribute(rgb, 3));
    geo.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    geo.setAttribute("skinIndex", new T.Uint16BufferAttribute(joints, 4));
    geo.setAttribute("skinWeight", new T.Float32BufferAttribute(weights, 4));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    // The same vertex has two UVs at the fabric seam. Light both sides alike.
    const normals = geo.getAttribute("normal");
    const a = new T.Vector3(),
      b = new T.Vector3();
    for (const [start, end] of seams) {
      a.fromBufferAttribute(normals, start)
        .add(b.fromBufferAttribute(normals, end))
        .normalize();
      normals.setXYZ(start, a.x, a.y, a.z);
      normals.setXYZ(end, a.x, a.y, a.z);
    }
    const material = cel(
      new T.MeshStandardMaterial({
        vertexColors: true,
        map: kitPrint(id, color, accent),
        roughness: 0.82,
      }),
    );
    const mesh = new T.SkinnedMesh(geo, material);
    mesh.name = "Player";
    mesh.add(bones[0]);
    mesh.castShadow = true;
    mesh.bind(new T.Skeleton(bones));
    installInk(mesh);
    mesh.boundingSphere = new T.Sphere(new T.Vector3(0, 1.12, 0), 1.72);
    return mesh;
  }
  return { surface, finish, joint, bones, detail };
}

export function makeAthlete(id: number, color: string, accent: string) {
  const body = new T.Group();
  body.rotation.order = "YXZ";
  const { surface, joint, finish, bones, detail } = tailor(id, color, accent);
  const base = joint("Pelvis", -1, 0, 1.03);
  const torso = joint("Chest", base, 0, 0.148);
  const head = joint("Neck", torso, 0, 0.667, -0.022);
  const skin = [
    "#b96d45",
    "#de9d6a",
    "#73432e",
    "#d5915b",
    "#a4643b",
    "#e5b68a",
    "#80462d",
    "#ce8958",
  ][id % 8];
  const hair = [
    "#21130e",
    "#553525",
    "#151315",
    "#936036",
    "#352623",
    "#36211a",
    "#19181a",
    "#463322",
  ][id % 8];
  const navy = "#101e34",
    white = "#fffcf6";
  const arms: T.Bone[] = [],
    elbows: T.Bone[] = [],
    legs: T.Bone[] = [],
    knees: T.Bone[] = [],
    feet: T.Bone[] = [];
  const shoulders: number[] = [];
  for (const s of [-1, 1]) {
    const arm = joint("Shoulder", torso, s * 0.295, 0.529);
    const elbow = joint("Elbow", arm, 0, -0.356);
    const leg = joint("Hip", base, s * 0.129, 0);
    const knee = joint("Knee", leg, 0, -0.478);
    const foot = joint("Ankle", knee, 0, -0.448);
    shoulders.push(arm);
    arms.push(bones[arm]);
    elbows.push(bones[elbow]);
    legs.push(bones[leg]);
    knees.push(bones[knee]);
    feet.push(bones[foot]);
    // A single profile runs from the fingertips through the elbow into the
    // sleeve. Keep the outside of the elbow full as the forearm folds.
    surface(
      skin,
      arm,
      [
        [0.897, 0, 0, -0.046, s * 0.348],
        [0.91, 0.022, 0.045, -0.043, s * 0.352, 0.74],
        [0.937, 0.035, 0.068, -0.028, s * 0.359],
        [0.972, 0.042, 0.071, -0.012, s * 0.362],
        [1.021, 0.046, 0.065, -0.002, s * 0.36],
        [1.068, 0.043, 0.049, 0.005, s * 0.357],
        [1.096, 0.044, 0.048, 0.009, s * 0.355, 0.85, s === 1 ? white : skin],
        [1.157, 0.052, 0.056, 0.012, s * 0.351, 1, s === 1 ? white : skin],
        [1.16, 0.051, 0.054, 0.012, s * 0.351],
        [1.24, 0.067, 0.071, 0.014, s * 0.34],
        [1.297, 0.071, 0.074, 0.012, s * 0.331],
        [1.339, 0.067, 0.074, 0.011, s * 0.324, 0.91],
        [1.373, 0.066, 0.079, 0.002, s * 0.321],
        [1.44, 0.078, 0.091, -0.004, s * 0.323],
        [1.49, 0.086, 0.097, -0.005, s * 0.317, 0.69],
        [1.495, 0.101, 0.113, -0.006, s * 0.317, 0.74, accent],
        [1.524, 0.103, 0.116, -0.005, s * 0.316, 1, accent],
        [1.527, 0.103, 0.116, -0.005, s * 0.316, 1, white],
        [1.535, 0.103, 0.117, -0.005, s * 0.316, 1, white],
        [1.538, 0.103, 0.117, -0.005, s * 0.316, 1, color],
        [1.591, 0.105, 0.12, 0, s * 0.313, 0.89, color],
        [1.628, 0.11, 0.124, 0, s * 0.31, 1, color],
        [1.69, 0.111, 0.126, 0, s * 0.299, 1, color],
        [1.735, 0.099, 0.115, 0, s * 0.288, 1, color],
        [1.774, 0.075, 0.092, 0, s * 0.262, 1, color],
        [1.796, 0.038, 0.051, 0, s * 0.23, 1, color],
        [1.798, 0, 0, 0, s * 0.21, 1, color],
      ],
      (p, a) => {
        p.other = elbow;
        p.blend = 1 - mix(p.y, 1.26, 1.441);
        if (p.y > 1.58) {
          p.other = torso;
          p.blend =
            mix(p.y, 1.59, 1.79) * mix(0.375 - Math.abs(p.x), -0.06, 0.16);
        }
        if (p.y > 1.55 && p.y < 1.71)
          p.light *= 1 + 0.09 * Math.sin(5 * a + 32 * p.y);
        if (p.y > 1.54 && s * Math.sin(a) > 0.91) p.tint = accent;
        if (p.y < 1.015) p.light *= 1 - 0.31 * Math.pow(Math.cos(a * 4), 10);
      },
      detail,
    );
    surface(
      skin,
      elbow,
      [
        [0.947, 0, 0, -0.06, s * 0.337],
        [0.958, 0.018, 0.014, -0.064, s * 0.334],
        [1, 0.024, 0.029, -0.056, s * 0.329],
        [1.035, 0.019, 0.022, -0.035, s * 0.334],
        [1.045, 0, 0, -0.02, s * 0.34],
      ],
      undefined,
      8,
    );
    // Foot, ribbed sock, knee, quadriceps and the leg of the shorts are skinned
    // along the same contour. Deform the shoe last for a broad toe and slim heel.
    const boot = id === 0 ? "#ff5b15" : color;
    surface(
      skin,
      leg,
      [
        [0.022, 0, 0, -0.083, 0, 0.55, navy],
        [0.023, 0.071, 0.17, -0.084, 0, 0.74, boot],
        [0.043, 0.077, 0.178, -0.084, 0, 1, boot],
        [0.048, 0.077, 0.179, -0.084, 0, 0.8, navy],
        [0.082, 0.074, 0.174, -0.084, 0, 1, navy],
        [0.099, 0.072, 0.156, -0.068, 0, 1, navy],
        [0.123, 0.067, 0.111, -0.027, 0, 1, navy],
        [0.148, 0.061, 0.084, -0.004, 0, 0.84, navy],
        [0.153, 0.055, 0.061, 0.003, 0, 0.68, white],
        [0.187, 0.052, 0.058, 0.007, 0, 0.85, white],
        [0.234, 0.051, 0.055, 0.011, 0, 1, white],
        [0.302, 0.061, 0.067, 0.02, 0, 1, white],
        [0.388, 0.079, 0.087, 0.023, 0, 1, white],
        [0.433, 0.077, 0.085, 0.015, 0, 1, white],
        [0.436, 0.078, 0.086, 0.015, 0, 1, color],
        [0.451, 0.08, 0.085, 0.014, 0, 1, color],
        [0.454, 0.08, 0.086, 0.014, 0, 1, white],
        [0.463, 0.081, 0.086, 0.013, 0, 1, white],
        [0.466, 0.081, 0.087, 0.013, 0, 1, accent],
        [0.49, 0.083, 0.088, 0.011, 0, 1, accent],
        [0.494, 0.076, 0.081, 0.01, 0, 0.72],
        [0.542, 0.076, 0.087, 0],
        [0.576, 0.08, 0.09, -0.003],
        [0.627, 0.083, 0.096, 0.001],
        [0.702, 0.098, 0.119, 0.004],
        [0.771, 0.11, 0.134, 0.006, 0, 0.67],
        [0.775, 0.13, 0.156, 0.005, 0, 0.9, accent],
        [0.795, 0.131, 0.157, 0.004, 0, 1, accent],
        [0.798, 0.131, 0.158, 0.004, 0, 0.95, navy],
        [0.88, 0.134, 0.162, 0.012, 0, 1, navy],
        [0.95, 0.135, 0.166, 0.017, 0, 1, navy],
        [1.01, 0.135, 0.168, 0.012, 0, 1, navy],
        [1.08, 0.12, 0.157, 0.007, 0, 1, navy],
        [1.126, 0.104, 0.133, 0, 0, 1, navy],
      ],
      (p, a) => {
        p.x += s * (0.129 + 0.018 * (1 - mix(p.y, 0.2, 0.92)));
        p.other = knee;
        p.blend = 1 - mix(p.y, 0.464, 0.644);
        if (p.y < 0.23) {
          p.bone = knee;
          p.other = foot;
          p.blend = 1 - mix(p.y, 0.1, 0.203);
        }
        if (p.y > 0.94) {
          p.other = base;
          p.blend = mix(p.y, 0.94, 1.12);
        }
        if (p.y > 0.79) {
          if (s * Math.sin(a) > 0.94) p.tint = color;
          p.light *= 1 + 0.17 * Math.sin(6 * a + 8 * p.y);
          p.z += 0.004 * Math.cos(7 * a + 5 * p.y);
        } else if (p.y < 0.15) {
          p.x += s * (-p.z * 0.088);
          p.x -= Math.sin(a) * p.z * 0.039;
          if (p.y > 0.05 && Math.abs(Math.cos(a) + (p.y - 0.09) * 9) < 0.28)
            p.tint = white;
        } else if (p.y < 0.49) p.light *= 1 + 0.055 * Math.sin(10 * a);
      },
    );
    if (!id)
      for (const toe of [-0.2, -0.125, 0.042])
        for (const side of [-1, 1]) {
          const x = s * (0.147 - toe * 0.088) + side * 0.039;
          surface(
            boot,
            foot,
            [
              [0.003, 0.011, 0.012, toe, x],
              [0.026, 0.016, 0.017, toe, x],
            ],
            undefined,
            6,
          );
        }
  }
  // Seat and curved side gussets meet the leg panels around the hips.
  surface(navy, base, [
    [0.91, 0.097, 0.026, 0.014],
    [0.962, 0.191, 0.094, 0.012],
    [1.038, 0.243, 0.156, 0.009],
    [1.1, 0.237, 0.166],
    [1.15, 0.209, 0.139],
  ]);
  surface(
    white,
    torso,
    [
      [1.066, 0.244, 0.178, 0.008, 0, 0.63],
      [1.083, 0.258, 0.184, 0.008, 0, 0.97],
      [1.111, 0.26, 0.187, 0.008],
      [1.153, 0.238, 0.166, 0.005, 0, 0.83],
      [1.186, 0.247, 0.171, 0.005],
      [1.229, 0.232, 0.163],
      [1.296, 0.229, 0.156],
      [1.368, 0.246, 0.164],
      [1.44, 0.266, 0.179],
      [1.526, 0.287, 0.189, -0.004],
      [1.586, 0.303, 0.191, -0.006],
      [1.653, 0.317, 0.177, -0.004],
      [1.723, 0.325, 0.155, -0.002],
      [1.765, 0.294, 0.134, -0.005],
      [1.792, 0.228, 0.12, -0.01],
      [1.821, 0.142, 0.109, -0.017],
      [1.838, 0.113, 0.103, -0.015],
    ],
    (p, a) => {
      p.u = a / (2 * Math.PI) + 0.5;
      p.v = (0.93 * (p.y - 1.067)) / 0.774;
      p.other = base;
      p.blend = 1 - mix(p.y, 1.11, 1.36);
      if (p.y > 1.57) {
        p.other = shoulders[p.x > 0 ? 1 : 0];
        p.blend = 0.55 * mix(Math.abs(p.x), 0.155, 0.32) * mix(p.y, 1.57, 1.71);
      }
      const fold =
        Math.sin(a * 7 + p.y * 10) + 0.47 * Math.cos(a * 12 - p.y * 23);
      const gather = 1 - mix(p.y, 1.1, 1.47);
      p.z += Math.cos(a) * (0.003 + 0.006 * gather) * fold;
      p.y += 0.011 * gather * Math.sin(a * 3 + p.y * 18);
      p.light *=
        1 +
        fold * (0.035 + 0.064 * gather) -
        0.26 * Math.pow(Math.abs(Math.sin(a)), 6);
    },
    detail * 2,
  );
  surface(accent, torso, [
    [1.81, 0.174, 0.12, -0.016],
    [1.832, 0.154, 0.119, -0.019],
    [1.844, 0.133, 0.117, -0.021],
    [1.846, 0.092, 0.106, -0.021, 0, 0.54],
  ]);
  surface(skin, head, [
    [1.786, 0.126, 0.118, -0.017, 0, 0.61],
    [1.86, 0.097, 0.096, -0.026, 0, 0.75],
    [1.94, 0.093, 0.095, -0.037, 0, 0.65],
    [2, 0.11, 0.11, -0.047, 0, 0.78],
  ]);
  // Jaw, cheekbones and brow are carved into one contour. The face points -Z.
  surface(
    skin,
    head,
    [
      [1.894, 0.018, 0.032, -0.141, 0, 0.68],
      [1.908, 0.066, 0.07, -0.13, 0, 0.82],
      [1.94, 0.108, 0.102, -0.094],
      [1.972, 0.132, 0.132, -0.067],
      [2.017, 0.144, 0.153, -0.048],
      [2.04, 0.146, 0.155, -0.044],
      [2.067, 0.145, 0.162, -0.041],
      [2.092, 0.144, 0.169, -0.043],
      [2.143, 0.142, 0.155, -0.04],
      [2.19, 0.113, 0.118, -0.03],
      [2.224, 0, 0, -0.027],
    ],
    (p, a) => {
      if (Math.cos(a) > -0.48) return;
      const x = Math.abs(p.x);
      if (p.y > 2.02 && p.y < 2.07 && x > 0.025 && x < 0.107) {
        p.z += 0.01;
        p.light *= 0.74;
      }
      if (p.y > 1.95 && p.y < 2.08 && x < 0.04)
        p.z -=
          0.034 * (1 - x / 0.04) * Math.max(0, 1 - Math.abs(2.017 - p.y) * 16);
    },
    detail * 2,
  );
  for (const s of [-1, 1]) {
    const x = s * 0.144;
    surface(
      skin,
      head,
      [
        [1.966, 0.009, 0.012, -0.025, x],
        [1.996, 0.024, 0.029, -0.02, x, 0.88],
        [2.035, 0.022, 0.027, -0.016, x],
        [2.054, 0, 0, -0.013, x],
      ],
      undefined,
      8,
    );
    // Angle each brow and eye around the plane of the cheek.
    for (const brow of [true, false]) {
      const y = brow ? 2.07 : 2.034;
      surface(
        brow ? hair : "#ffefe1",
        head,
        [
          [y - (brow ? 0.006 : 0.012), 0.018, 0.005, -0.183, s * 0.065],
          [y, brow ? 0.037 : 0.03, 0.008, -0.184, s * 0.065],
          [y + (brow ? 0.006 : 0.012), 0.018, 0.006, -0.183, s * 0.065],
        ],
        (p) => {
          p.z += (Math.abs(p.x) - 0.065) * 0.58 - (brow ? 0.007 : 0);
          p.y += (Math.abs(p.x) - 0.065) * 0.13;
        },
        10,
      );
    }
    const eye = s * 0.062;
    surface(
      "#261914",
      head,
      [
        [2.022, 0.004, 0.003, -0.194, eye],
        [2.03, 0.012, 0.005, -0.194, eye],
        [2.042, 0.011, 0.005, -0.194, eye],
        [2.046, 0.004, 0.003, -0.194, eye],
      ],
      (p) => {
        p.z += (Math.abs(p.x) - 0.062) * 0.58;
      },
      10,
    );
  }
  surface(
    "#80422e",
    head,
    [
      [1.945, 0.021, 0.003, -0.198],
      [1.95, 0.046, 0.004, -0.199],
      [1.955, 0.033, 0.002, -0.199],
    ],
    (p) => {
      p.z += p.x * p.x * 3;
      p.y += p.x * p.x * 2.5;
    },
    12,
  );
  // Tapered fade at the nape rising into a textured swept crown. Corrugate
  // the continuous scalp in two directions to break up the hairline.
  const rows = id === 0 ? 23 : 12;
  const profile: Profile[] = Array.from({ length: rows + 1 }, (_, k) => [
    k / rows,
    1,
    1,
  ]);
  surface(
    hair,
    head,
    profile,
    (p, a) => {
      const t = p.y,
        back = Math.cos(a),
        side = Math.sin(a);
      const wave =
        Math.sin(19 * a - 7 * t) * Math.sin(17 * t + 5 * a) +
        0.48 * Math.sin(27 * a + 22 * t);
      const hairline =
        2.038 - 0.101 * back + 0.027 * Math.cos(3 * a) + 0.004 * wave;
      const angle = t * 1.57;
      const crest = mix(t, 0.12, 0.62);
      const r =
        Math.cos(angle) *
        (1 + 0.275 * Math.sin(t * 3.14) + wave * (0.015 + crest * 0.049));
      p.y =
        hairline +
        (2.259 - hairline) * Math.sin(angle) +
        r * crest * (0.012 * wave + 0.023 * side);
      p.z = -0.038 + (0.177 + 0.025 * t) * r * back - 0.012 * t;
      p.x = 0.16 * r * side - 0.023 * t;
      p.light = 0.77 + 0.47 * wave + 0.18 * Math.sin(15 * t);
      if (t < 0.14) {
        p.tint = "#452a20";
        p.light = 0.58 - 0.2 * t;
      }
    },
    detail * 3,
  );
  const mesh = finish();
  body.add(mesh);
  function animate(
    phase: number,
    moving: boolean,
    kick: number,
    backwards: boolean | number,
    intensity = 1,
  ) {
    const drive = moving ? T.MathUtils.clamp(intensity, 0, 1) : 0;
    const shot = T.MathUtils.clamp(kick, 0, 1);
    const run = drive * (1 - shot);
    const direction = typeof backwards === "number"
      ? T.MathUtils.clamp(backwards, -1, 1)
      : backwards ? -1 : 1;
    const swing = Math.sin(phase) * run;
    const pelvis = bones[base];
    // The pelvis carries the crouch, spring and weight transfer. The scene
    // remains free to place and turn the athlete on the shared ground plane.
    pelvis.position.set(
      0.018 * Math.cos(phase) * run - shot * 0.035,
      1.018 - run * 0.118 + Math.cos(phase * 2) * run * 0.014 - shot * 0.018,
      0,
    );
    pelvis.rotation.set(0, swing * 0.065 - shot * 0.1, 0);
    bones[torso].rotation.set(
      -0.025 - run * (0.0425 + direction * 0.0775) + shot * 0.065,
      -swing * 0.105 + shot * 0.21,
      Math.cos(phase) * run * 0.025 - shot * 0.065,
    );
    bones[head].rotation.set(0.025 + run * 0.09, swing * 0.07 - shot * 0.16, 0);
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1;
      const cycle = (((phase / (Math.PI * 2) + j * 0.5) % 1) + 1) % 1;
      const stance = 0.58 - drive * 0.23;
      const halfStride = 0.43 * drive;
      let z: number,
        lift = 0;
      if (cycle < stance) {
        // During contact the boot moves steadily backwards relative to the
        // pelvis, countering forward travel rather than skating in an arc.
        z = T.MathUtils.lerp(-halfStride, halfStride, cycle / stance);
      } else {
        const t = (cycle - stance) / (1 - stance);
        // Hermite endpoints match the contact velocity, so toe-off and
        // landing have no sudden reversal in the boot's travel.
        const tangent = (2 * halfStride * (1 - stance)) / stance;
        z =
          halfStride * (4 * t ** 3 - 6 * t * t + 1) +
          tangent * (2 * t ** 3 - 3 * t * t + t);
        lift = 0.29 * drive * Math.pow(Math.sin(t * Math.PI), 1.3);
      }
      z += 0.015;
      const footY = 0.107 + lift;
      const h = pelvis.position.y - footY;
      const upper = 0.478,
        lower = 0.448;
      const reach = Math.min(upper + lower - 0.001, Math.hypot(h, z));
      const hip =
        Math.atan2(-z, h) +
        Math.acos(
          T.MathUtils.clamp(
            (upper * upper + reach * reach - lower * lower) /
              (2 * upper * reach),
            -1,
            1,
          ),
        );
      const knee = -Math.acos(
        T.MathUtils.clamp(
          (reach * reach - upper * upper - lower * lower) / (2 * upper * lower),
          -1,
          1,
        ),
      );
      legs[j].rotation.set(
        hip * (1 - shot) + shot * (j ? 1.36 : 0.17),
        side * (0.025 + shot * 0.065),
        side * (0.012 - run * 0.018),
      );
      knees[j].rotation.set(knee * (1 - shot) - shot * (j ? 0.1 : 0.34), 0, 0);
      // Level the sole in contact; let the toe trail naturally in recovery.
      feet[j].rotation.set(
        (-hip - knee + lift * 1.1) * (1 - shot) + shot * (j ? 0.49 : 0.17),
        0,
        0,
      );
      const stride = Math.cos(phase + j * Math.PI) * run;
      arms[j].rotation.set(
        -0.12 - stride * 0.47 + shot * side * 0.48,
        -side * (0.06 + run * 0.075),
        side * (0.055 + run * 0.035 + shot * 0.28),
        "ZXY",
      );
      elbows[j].rotation.set(
        0.28 + run * 0.81 + stride * 0.16,
        0,
        -side * 0.045,
      );
    }
  }
  animate(0, false, 0, false);
  // Blend over the running pose, leaving the feet and torso in the stride.
  // Endpoints are relative to the bent forearms so beams stay on the palms.
  function raiseHands(amount: number, tips: T.Vector3[]) {
    for (let j = 0; j < 2; j++) {
      const side = j ? 1 : -1;
      const arm = arms[j].rotation,
        elbow = elbows[j].rotation;
      arm.set(
        T.MathUtils.lerp(arm.x, 1.42, amount),
        T.MathUtils.lerp(arm.y, -side * 0.3, amount),
        T.MathUtils.lerp(arm.z, side * 0.11, amount),
        "YXZ",
      );
      elbow.set(T.MathUtils.lerp(elbow.x, 0.3, amount), 0, -side * 0.04);
      elbows[j].localToWorld(tips[j].set(side * 0.074, -0.39, -0.02));
    }
  }
  return { body, legs, arms, animate, raiseHands };
}
