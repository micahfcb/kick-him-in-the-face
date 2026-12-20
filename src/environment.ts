import * as THREE from "three";
import { blocks, streets } from "./streets.ts";

/** Original procedural street districts with independently occludable city lots. */
export function createEnvironment(city: number): {
  group: THREE.Group;
  lots: THREE.Group[];
  scenery: THREE.InstancedMesh;
  dispose(): void;
} {
  const id = ((Math.floor(city) % 18) + 18) % 18;
  const group = new THREE.Group();
  group.name = `City streets ${id}`;
  type Block = {
    x: number;
    y: number;
    z: number;
    w: number;
    h: number;
    d: number;
    color: string;
    ry: number;
    rz: number;
  };
  const voxels: Block[] = [];
  let destination = voxels;
  const lotVoxels: Block[][] = [];
  const lots: THREE.Group[] = [];
  const cube = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: string,
    ry = 0,
    rz = 0,
  ) => {
    destination.push({ x, y, z, w, h, d, color, ry, rz });
  };
  const palettes = [
    ["#eed9ad", "#dc8e62", "#7dbbd0", "#15536e", "#ef613d"],
    ["#e8bf84", "#f3d9ae", "#d4966b", "#258fbe", "#eb893c"],
    ["#b5664f", "#e5d7ba", "#ae8667", "#163d63", "#e84643"],
    ["#ffcf5d", "#f69b91", "#77c8c0", "#22a4b5", "#ffdf43"],
    ["#f4c87b", "#ef99a4", "#9dc7dc", "#3379a9", "#f3ce49"],
    ["#df6952", "#f4bf47", "#45a5a2", "#087f82", "#ef4790"],
    ["#e6d5b9", "#f5e6ce", "#b9c6c8", "#53677e", "#d1535a"],
    ["#e6b07e", "#f0cea0", "#d38771", "#a95840", "#569d87"],
    ["#ecc294", "#e7aa76", "#e7d5bd", "#ae5750", "#edbd39"],
    ["#f0d1a1", "#f4b5a0", "#e5daaf", "#758c8f", "#4294d4"],
    ["#ba7054", "#a95444", "#e6bc81", "#303f52", "#ff972e"],
    ["#f4d89d", "#ffcc55", "#f0a4a1", "#2388bc", "#46b8ba"],
    ["#e5c19f", "#d58a75", "#e3d8bd", "#56b7be", "#e26151"],
    ["#e7bd7d", "#d99d61", "#f4d39e", "#3e9eaf", "#df7542"],
    ["#f8afc1", "#78c9bf", "#ffc960", "#4b8294", "#aa78bd"],
    ["#e5dbce", "#f0a39d", "#b8ced0", "#e5574a", "#3e969e"],
    ["#e7d5bb", "#eaaf85", "#bccbd0", "#239b9c", "#e36c58"],
    ["#b8644f", "#bd8163", "#d2a16e", "#475b70", "#f2c14f"],
  ];
  const p = palettes[id]!;
  const cream = "#fff0ce",
    white = "#fffbea",
    dark = "#29465a",
    green = "#39a967";
  // Seeded variety keeps every revisit stable and requires no external assets.
  let seed = id * 7349 + 137;
  const rand = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  const groundGeometry = new THREE.PlaneGeometry(240, 240);
  const groundMaterial = new THREE.MeshStandardMaterial({
    color: "#d4c8ad",
    roughness: 1,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.09;
  ground.receiveShadow = true;
  group.add(ground);
  // The ground is continuous paving; all road paint stays flush below y=0.
  const flat = (
    x: number,
    z: number,
    w: number,
    d: number,
    c: string,
    y = -0.025,
  ) => cube(x, y, z, w, 0.02, d, c);
  const road = [0, 15, 16].includes(id)
    ? "#8b9eaa"
    : [7, 8, 11, 13].includes(id)
      ? "#b3aaa0"
      : "#99a5a8";
  for (const street of streets) {
    flat(street, 0, 11.8, 99, road, -0.055);
    flat(0, street, 99, 11.8, road, -0.054);
    for (const side of [-1, 1]) {
      flat(street + side * 5.8, 0, 0.15, 90, cream, -0.025);
      flat(0, street + side * 5.8, 90, 0.15, cream, -0.025);
    }
    for (let n = -43; n <= 43; n += 4) {
      if (streets.some((c) => Math.abs(c - n) < 7)) continue;
      flat(street, n, 0.12, 1.8, "#f8e9b7", -0.012);
      flat(n, street, 1.8, 0.12, "#f8e9b7", -0.012);
    }
  }
  // Zebra crossings connect every block, while the central junction is a soccer plaza.
  for (const x of streets)
    for (const z of streets) {
      if (x === 0 && z === 0) continue;
      for (const side of [-1, 1])
        for (let n = -3; n <= 3; n++) {
          flat(x + n * 0.95, z + side * 4.6, 0.58, 1.65, white, -0.012);
          flat(x + side * 4.6, z + n * 0.95, 1.65, 0.58, white, -0.012);
        }
    }
  flat(0, 0, 10, 10, "#48a77b", -0.028);
  for (let n = -4; n <= 4; n += 2) flat(n, 0, 1, 9.8, "#50b58a", -0.015);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    cube(
      Math.cos(a) * 3.3,
      -0.008,
      Math.sin(a) * 3.3,
      0.48,
      0.012,
      0.09,
      white,
      -a,
    );
  }
  flat(0, 0, 9, 0.1, white, -0.007);
  // Sidewalk tile bands carry local color at foot level, never as collision obstacles.
  for (const block of blocks) {
    flat(block.x, block.z, 10, 10, "#e7d8b8", -0.022);
    for (let n = -4; n <= 4; n++)
      for (const side of [-1, 1]) {
        const tileColor =
          id === 3
            ? n % 3
              ? cream
              : "#3c6670"
            : id === 9 || id === 11
              ? n % 2
                ? "#539fcb"
                : cream
              : id === 4
                ? n % 3
                  ? "#a6d5e7"
                  : cream
                : n % 2
                  ? p[4]!
                  : cream;
        flat(block.x + n, block.z + side * 4.85, 0.8, 0.22, tileColor, -0.008);
        flat(block.x + side * 4.85, block.z + n, 0.22, 0.8, tileColor, -0.008);
      }
  }
  const tree = (x: number, z: number, palm = false) => {
    const h = 4 + rand() * 2;
    cube(x, h / 2, z, 0.75, h, 0.75, "#9c7149");
    if (palm) {
      for (let k = 0; k < 6; k++) {
        const a = (k * Math.PI) / 3;
        cube(
          x + Math.cos(a) * 1.25,
          h + 0.15,
          z + Math.sin(a) * 1.25,
          3.6,
          0.45,
          1.1,
          k % 2 ? "#278c5b" : "#42ad68",
          -a,
        );
      }
    } else {
      cube(x, h + 0.3, z, 3.8, 3.2, 3.8, "#32965c");
      cube(
        x - 0.6,
        h + 1.8,
        z - 0.4,
        2.8,
        1.7,
        2.8,
        id === 15 ? "#efa5b8" : "#59b75f",
      );
      cube(
        x + 1.2,
        h + 0.2,
        z + 0.4,
        1.8,
        2,
        2.5,
        id === 15 ? "#ffc2cd" : "#79c96a",
      );
    }
  };
  const palm = [0, 3, 5, 11, 13, 14].includes(id);
  for (let i = 0; i < 36; i++) {
    const a = (i / 36) * Math.PI * 2;
    // The north vista is kept clear for the city's signature building.
    if (Math.sin(a) < -0.91) continue;
    const r = 49 + (i % 2) * 2;
    const tx = Math.cos(a) * r,
      tz = Math.sin(a) * r;
    // Keep the three avenues open even where they meet the perimeter.
    if (streets.some((s) => Math.abs(tx - s) < 8 || Math.abs(tz - s) < 8))
      continue;
    tree(tx, tz, palm);
  }
  const building = (
    x: number,
    z: number,
    w: number,
    h: number,
    d: number,
    index: number,
    ry = Math.PI,
  ) => {
    const col = p[index % 3]!;
    const part = (
      lx: number,
      y: number,
      lz: number,
      bw: number,
      bh: number,
      bd: number,
      c: string,
    ) => {
      cube(
        x + Math.cos(ry) * lx + Math.sin(ry) * lz,
        y,
        z - Math.sin(ry) * lx + Math.cos(ry) * lz,
        bw,
        bh,
        bd,
        c,
        ry,
      );
    };
    part(0, h / 2, 0, w, h, d, col);
    part(0, h + 0.25, 0, w + 0.7, 0.5, d + 0.7, cream);
    part(0, 0.6, -d / 2 - 0.05, w + 0.2, 1.2, 0.25, p[3]!);
    for (let row = 0; row < Math.floor((h - 2) / 2.7); row++)
      for (let c = -1; c <= 1; c++) {
        part(
          (c * w) / 3.7,
          2.7 + row * 2.7,
          -d / 2 - 0.13,
          w / 7,
          1.3,
          0.2,
          dark,
        );
        part(
          (c * w) / 3.7,
          2.02 + row * 2.7,
          -d / 2 - 0.25,
          w / 6,
          0.18,
          0.45,
          cream,
        );
        if ([1, 4, 8, 11].includes(id))
          part(
            (c * w) / 3.7,
            2.3 + row * 2.7,
            -d / 2 - 0.6,
            w / 5,
            0.25,
            1,
            p[3]!,
          );
      }
    part(0, 1.7, -d / 2 - 0.7, w * 0.8, 0.3, 1.4, index % 2 ? p[4]! : cream);
    if ([6, 10, 17].includes(id)) {
      for (let k = 0; k < 4; k++)
        part(
          0,
          h + 0.7 + k * 0.6,
          0,
          w * (1 - k * 0.22),
          0.65,
          d * 0.9,
          id === 6 ? p[3]! : col,
        );
    }
    if ([9, 17].includes(id)) {
      part(0, h + 1.3, 0, w + 0.5, 0.5, d + 0.7, "#945c4e");
      for (const s of [-1, 1])
        part(s * w * 0.3, h / 2, -d / 2 - 0.2, 0.26, h, 0.3, "#694e42");
    }
  };
  for (let i = 0; i < 22; i++) {
    const a = (i / 22) * Math.PI * 2;
    const x = Math.sin(a) * 76,
      z = Math.cos(a) * 76;
    if (z < -55 && Math.abs(x) < 27) continue;
    building(x, z, 7 + rand() * 5, 7 + rand() * 10, 7 + rand() * 3, i, a);
  }
  // Layer the north neighborhood behind the monument without filling its center.
  // Close facades frame the silhouette; the farther row forms a varied city horizon.
  for (const side of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      building(
        side * [12, 19, 27][j]!,
        -83 - j * 2,
        5.6 + j * 0.6,
        11 + ((j + id) % 3) * 3,
        7,
        j + (side > 0 ? 1 : 0),
      );
      building(
        side * [15, 24, 34][j]!,
        -102 + j * 2,
        7 + j,
        17 + ((j + id + 1) % 3) * 3.5,
        9,
        j + 2,
      );
    }
  }
  // Landmark helpers place all signature silhouettes in the north-facing vista.
  const L = (
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    c: string,
    ry = 0,
    rz = 0,
  ) => cube(x, y, -64 + z, w, h, d, c, ry, rz);
  const tier = (
    x: number,
    z: number,
    y: number,
    size: number,
    color: string,
    levels = 5,
  ) => {
    for (let k = 0; k < levels; k++)
      L(
        x,
        y + (k * size) / levels,
        z,
        size * (1 - k / levels),
        size / levels + 0.05,
        size * (1 - k / levels),
        color,
      );
  };
  const tower = (
    x: number,
    z: number,
    height: number,
    color: string,
    width = 3,
  ) => {
    L(x, height / 2, z, width, height, width, color);
    tier(x, z, height, width * 1.7, p[3]!, 5);
  };
  const columns = (
    count: number,
    width: number,
    y: number,
    z: number,
    height: number,
    color: string,
  ) => {
    for (let k = 0; k < count; k++)
      L((k - (count - 1) / 2) * width, y, z, width * 0.42, height, 1, color);
  };
  switch (id) {
    case 0: {
      // Houston: stepped downtown and an original space exploration garden.
      for (const [x, h, w] of [
        [-13, 24, 9],
        [-3, 34, 10],
        [9, 27, 10],
        [20, 19, 8],
      ]) {
        L(x!, h! / 2, -5, w!, h!, 10, "#71b6cb");
        for (let y = 2; y < h!; y += 3)
          L(x!, y, 0.1, w! + 0.1, 0.4, 0.2, "#d6f0e2");
        L(x!, h! + 1.5, -5, w! * 0.65, 3, 7, "#b3d8d6");
      }
      L(-27, 10, 5, 3.6, 20, 3.6, white);
      tier(-27, 5, 20, 3.6, "#ff6e44");
      L(-27, 3, 5, 7, 5, 1, "#e64f3c");
      L(-27, 14, 6.85, 1.8, 2, 0.1, "#1984ba");
      for (const x of [-29.4, -24.6]) L(x, 6, 5, 1.2, 12, 1.2, "#f6e5c2");
      break;
    }
    case 1: {
      // Barcelona: branching basilica towers, warm stone, mosaic forecourt.
      L(0, 7, 0, 23, 14, 11, "#d9b27b");
      for (let i = 0; i < 7; i++) {
        const x = (i - 3) * 3.1,
          h = 23 + (3 - Math.abs(i - 3)) * 3;
        L(x, h / 2, -1 - (i % 2) * 3, 2, h, 2.4, "#ebc993");
        for (let k = 0; k < 4; k++)
          L(
            x,
            h + k * 0.7,
            -1 - (i % 2) * 3,
            2 - k * 0.4,
            0.75,
            2 - k * 0.4,
            k === 3 ? "#eea23b" : "#ebc993",
          );
        L(x, h + 3.2, -1 - (i % 2) * 3, 0.65, 1.6, 0.65, "#f7df7a");
      }
      for (let k = -3; k <= 3; k++) {
        L(k * 3, 7, 5.6, 1.2, 7, 0.2, "#836f59");
        L(k * 3, 12, 5.9, 1.9, 0.5, 0.5, cream);
      }
      break;
    }
    case 2: {
      // London: Parliament, clock tower and an open-spoked wheel.
      L(-5, 6, 0, 31, 12, 10, "#d2b37d");
      columns(12, 2.6, 7, 5.2, 6, "#8e8163");
      tower(12, 0, 27, "#d8bd87", 5);
      L(12, 23, 2.65, 3.6, 3.6, 0.15, cream);
      L(12, 23.5, 2.8, 0.22, 1.1, 0.15, dark);
      L(12.6, 23, 2.8, 1.2, 0.22, 0.15, dark);
      for (let i = 0; i < 24; i++) {
        const a = (i / 24) * Math.PI * 2;
        L(
          -29 + Math.cos(a) * 10,
          13 + Math.sin(a) * 10,
          -8,
          2.2,
          0.55,
          0.6,
          cream,
          0,
          a + Math.PI / 2,
        );
        if (i % 3 === 0)
          L(
            -29 + Math.cos(a) * 10,
            13 + Math.sin(a) * 10,
            -8,
            1.6,
            1.6,
            1.8,
            "#a2d8df",
          );
      }
      L(-29, 8, -8, 0.7, 16, 0.7, cream);
      break;
    }
    case 3: {
      // Rio: block-carved granite peaks and the arms-open ridge monument.
      for (let k = 0; k < 8; k++)
        L(
          14,
          k * 2,
          -10,
          24 - k * 2.1,
          2.2,
          21 - k * 1.8,
          k % 2 ? "#619d79" : "#77ad7f",
        );
      for (let k = 0; k < 7; k++)
        L(-17, k * 3, -14, 26 - k * 3, 3.1, 22 - k * 2.8, "#789c7d");
      L(-17, 23, -14, 2.3, 7, 2, white);
      L(-17, 25, -14, 11, 1.4, 1.7, white);
      L(-17, 28, -14, 2, 2, 2, white);
      for (let i = -3; i <= 3; i++)
        building(i * 7, -61 + Math.abs(i) * 1.2, 6, 5 + Math.abs(i), 5, i + 3);
      break;
    }
    case 4: {
      // Buenos Aires: the Obelisk and pastel port-front houses.
      L(0, 16, 0, 3.2, 32, 3.2, cream);
      tier(0, 0, 32, 3.2, cream, 4);
      for (const s of [-1, 1]) {
        L(s * 16, 5, 1, 19, 10, 9, "#eaaaab");
        L(s * 16, 11, 1, 21, 2, 10, "#f6d5bb");
      }
      columns(12, 4, 6, 5.7, 5, "#d78086");
      for (let i = 0; i < 5; i++) {
        cube(
          59 + i * 5,
          3,
          -27,
          4.6,
          6,
          6,
          [p[4]!, "#de6661", "#54b5bd", "#ec8f57", "#7b8bbd"][i]!,
        );
      }
      break;
    }
    case 5: {
      // Mexico City: stepped temple beside a grand civic square.
      for (let k = 0; k < 7; k++)
        L(0, k * 1.5, 0, 25 - k * 2.7, 1.6, 20 - k * 2, "#bca784");
      L(0, 12, 0, 7, 4, 5, "#d4bea0");
      for (let k = 0; k < 12; k++)
        L(0, k * 0.8 + 0.2, 11 - k * 0.65, 3, 0.8, 1, "#ead3a7");
      for (const s of [-1, 1]) {
        tower(s * 23, -2, 20, "#d8b891", 4);
        L(s * 23, 13, 0.2, 1.5, 3, 0.2, "#526369");
      }
      break;
    }
    case 6: {
      // Paris: four-legged iron tower with open air below its decks.
      for (let k = 0; k < 19; k++) {
        const y = k * 1.65 + 0.9,
          spread = 9 * Math.pow(1 - k / 21, 1.6) + 0.5;
        for (const s of [-1, 1])
          L(s * spread, y, s * 1.8, 1.15, 1.8, 1.15, "#97785a");
        if (k > 4 && k % 3 === 0) L(0, y, 0, spread * 2, 0.6, 4, "#aa8b64");
      }
      L(0, 10, 0, 17, 1.3, 7, "#8d735a");
      L(0, 21, 0, 7, 0.9, 4, "#8d735a");
      L(0, 34, 0, 0.6, 6, 0.6, "#8d735a");
      for (const s of [-1, 1]) building(s * 24, -67, 12, 12, 10, 0);
      break;
    }
    case 7: {
      // Rome: three-tier amphitheatre, individually open arcades.
      for (let row = 0; row < 3; row++)
        for (let k = 0; k < 28; k++) {
          const a = (k / 28) * Math.PI * 2;
          L(
            Math.cos(a) * 17,
            2 + row * 4,
            Math.sin(a) * 8,
            1.5,
            4,
            1.5,
            "#dec398",
            -a,
          );
          L(
            Math.cos(a) * 17,
            4 + row * 4,
            Math.sin(a) * 8,
            3.9,
            0.8,
            1.8,
            "#efd7ac",
            -a - Math.PI / 2,
          );
        }
      L(0, 0.6, 0, 35, 1.2, 18, "#c5b08a");
      break;
    }
    case 8: {
      // Madrid: grand central civic palace with four corner towers.
      L(0, 8, 0, 29, 16, 11, "#eee1c7");
      for (const x of [-13, -6, 6, 13])
        tower(x, -1, Math.abs(x) === 13 ? 19 : 22, "#eee1c7", 3);
      L(0, 16, 0, 7, 13, 7, "#eee1c7");
      tier(0, 0, 23, 7, "#658990");
      columns(11, 2.5, 9, 5.6, 5, "#719399");
      L(0, 15, 5.7, 4, 1.7, 0.2, "#d3ae66");
      break;
    }
    case 9: {
      // Munich: paired brick cathedral towers with copper onion caps.
      L(0, 8, -2, 20, 16, 13, "#ca9876");
      for (const x of [-8, 8]) {
        L(x, 15, 3, 5, 30, 5, "#dcb18a");
        L(x, 26, 5.6, 2, 3, 0.2, dark);
        for (let k = 0; k < 5; k++)
          L(
            x,
            30 + k * 0.8,
            3,
            [4.5, 6, 5.3, 3.6, 1.4][k]!,
            0.9,
            [4.5, 6, 5.3, 3.6, 1.4][k]!,
            "#639a8a",
          );
      }
      for (let k = 0; k < 7; k++)
        L(0, 16 + k * 0.7, -2, 15 - k * 1.8, 0.75, 14, "#9b6a51");
      break;
    }
    case 10: {
      // Amsterdam: tightly packed stepped canal gables and canal water.
      L(0, 0.015, 8, 53, 0.04, 5, "#56b9c2");
      for (let i = -3; i <= 3; i++)
        building(i * 6.4, -68, 5.8, 10 + ((i + 3) % 3) * 2.3, 7, i + 3);
      L(0, 1.1, 8, 6, 0.8, 7, "#d8c4a0");
      for (const x of [-2.7, 2.7]) L(x, 1.8, 8, 0.25, 1.5, 7, "#486a72");
      break;
    }
    case 11: {
      // Lisbon: river watchtower, tile bands, and a yellow street tram.
      L(0, 3, 0, 21, 6, 12, "#e8d6b1");
      L(0, 11, -2, 10, 18, 9, "#f0dfbf");
      for (const x of [-5, 5])
        for (const z of [-6.5, 2.5]) {
          L(x, 20, z, 2.4, 5, 2.4, "#f3e4c6");
          tier(x, z, 22.5, 3.5, "#d5bea0", 3);
        }
      for (let i = -2; i <= 2; i++) {
        L(i * 3.5, 5, 6.1, 1.6, 2.5, 0.2, "#7c9a9c");
        L(i * 2, 14, 2.6, 0.9, 2, 0.2, "#5f8990");
      }
      cube(48, 2, 21, 3.6, 3.6, 9, "#ffd54d");
      cube(48, 4, 21, 3.9, 0.45, 9.3, cream);
      for (let z = 18; z <= 24; z += 2)
        cube(49.85, 2.8, z, 0.1, 1.3, 1.4, "#458997");
      for (const z of [18, 24]) cube(48, 0.6, z, 4, 1, 1, dark);
      break;
    }
    case 12: {
      // Istanbul: cascading domes and four slender minarets.
      L(0, 6, 0, 24, 12, 15, "#e9d8bf");
      for (const x of [-8, 0, 8])
        tier(x, 0, 12, x === 0 ? 13 : 8, "#7faaa7", 6);
      for (const x of [-17, 17])
        for (const z of [-6, 5]) {
          L(x, 13, z, 1.5, 26, 1.5, "#eedec6");
          L(x, 20, z, 2.8, 0.5, 2.8, cream);
          tier(x, z, 26, 2.5, "#709e9e", 6);
        }
      columns(9, 2.5, 5, 7.6, 5, "#809b98");
      break;
    }
    case 13: {
      // Cairo: three stone pyramids behind a city arcade.
      for (const [x, z, size] of [
        [-16, -12, 31],
        [10, -18, 26],
        [28, -20, 16],
      ]) {
        for (let k = 0; k < 16; k++)
          L(
            x!,
            (k * size!) / 26,
            z!,
            size! * (1 - k / 16),
            size! / 26 + 0.1,
            size! * (1 - k / 16),
            k % 3 === 0 ? "#edcc86" : "#dfb978",
          );
      }
      L(0, 3.5, 7, 38, 7, 6, "#d5a674");
      columns(13, 2.8, 3, 10.1, 4, "#8f8166");
      break;
    }
    case 14: {
      // Cape Town: flat-topped mountain, colorful terraces, cable line.
      for (let k = 0; k < 9; k++)
        L(
          -3,
          k * 2,
          -15,
          61 - k * 3.2,
          2.2,
          22 - k,
          ["#82a38a", "#7c9a83", "#95ad8d"][k % 3]!,
        );
      L(-3, 19, -15, 34, 2, 12, "#a7b99a");
      for (let i = -4; i <= 4; i++)
        building(i * 5.5, -58, 5, 5 + (i % 2 === 0 ? 1 : 0), 6, i + 6);
      L(23, 14, -1, 0.5, 28, 0.5, "#80918a");
      L(16, 24, -4, 3, 3, 3, "#f2b958");
      break;
    }
    case 15: {
      // Tokyo: crimson lattice broadcasting tower and tiled temple roof.
      for (let k = 0; k < 18; k++) {
        const spread = 7 * (1 - k / 20);
        for (const s of [-1, 1])
          L(
            s * spread,
            1 + k * 1.8,
            -4,
            1,
            1.9,
            1.2,
            k % 5 < 2 ? cream : "#e96549",
          );
        if (k % 3 === 0) L(0, 1 + k * 1.8, -4, spread * 2, 0.5, 2, "#e96549");
      }
      L(0, 18, -4, 11, 2.5, 6, "#f4e5cc");
      L(0, 36, -4, 0.7, 8, 0.7, "#ef775c");
      L(-21, 4, 1, 13, 8, 9, "#bd6250");
      for (let k = 0; k < 5; k++)
        L(-21, 8 + k * 0.7, 1, 17 - k * 2.4, 0.75, 12 - k * 1.6, "#496b73");
      break;
    }
    case 16: {
      // Seoul: palace gate, broad upturned eaves, distant observation tower.
      L(0, 3, 0, 26, 6, 11, "#e6d9bd");
      columns(9, 2.7, 7.5, 4, 4, "#b76650");
      for (let story = 0; story < 2; story++) {
        L(0, 7 + story * 5, 0, 20 - story * 5, 4, 9 - story * 2, "#e8b181");
        for (let k = 0; k < 4; k++)
          L(
            0,
            9 + story * 5 + k * 0.65,
            0,
            30 - story * 5 - k * 4.5,
            0.7,
            14 - story * 2 - k * 1.7,
            "#3c757b",
          );
        for (const s of [-1, 1])
          L(
            s * (14 - story * 2.5),
            10 + story * 5,
            0,
            2.5,
            0.7,
            13 - story * 2,
            "#468d8c",
          );
      }
      L(24, 16, -15, 1.6, 32, 1.6, "#e9e0d2");
      L(24, 26, -15, 6, 3, 6, "#74b5c0");
      L(24, 35, -15, 0.5, 7, 0.5, "#df785a");
      break;
    }
    case 17: {
      // Manchester: Gothic civic tower, red brick mills and canal heritage.
      L(0, 6, 0, 31, 12, 10, "#be9c79");
      tower(0, 0, 29, "#c6a680", 5);
      L(0, 25, 2.65, 3, 3, 0.2, cream);
      L(0, 25, 2.8, 1.6, 0.2, 0.2, dark);
      L(0, 25.5, 2.8, 0.2, 1, 0.2, dark);
      columns(13, 2.3, 7, 5.2, 5, "#5b6667");
      for (const x of [-25, 25]) {
        L(x, 8, -5, 12, 16, 11, "#b86850");
        L(x + 5, 14, -8, 1.5, 28, 1.5, "#a45e49");
      }
      break;
    }
  }
  // Corner football plazas, benches, low bunting and anonymous striped club scarves.
  for (const s of [-1, 1]) {
    for (let k = 0; k < 4; k++) {
      const x = s * (46 + k * 0.15),
        z = -28 + k * 17;
      cube(x, 0.85, z, 1.2, 0.25, 3.3, "#c69b65");
      cube(x + s * 0.55, 1.3, z, 0.2, 1, 3.3, "#a5815d");
      for (const dz of [-1.1, 1.1]) cube(x, 0.4, z + dz, 0.5, 0.8, 0.4, dark);
    }
    for (const z of [-41, 41]) {
      cube(s * 38, 2.3, z, 0.18, 4.6, 0.18, "#d5b174");
      cube(s * 49, 2.3, z, 0.18, 4.6, 0.18, "#d5b174");
      cube(s * 43.5, 4.2, z, 11, 0.06, 0.06, cream);
      for (let k = 0; k < 8; k++)
        cube(
          s * (38.7 + k * 1.36),
          3.9 - Math.sin((k / 7) * Math.PI) * 0.35,
          z,
          0.85,
          0.8,
          0.08,
          k % 2 ? cream : p[4]!,
        );
    }
  }
  // Each collision footprint owns its own batch, so the camera can hide only that lot.
  blocks.forEach((lot, index) => {
    const data: Block[] = [];
    destination = data;
    const lotGroup = new THREE.Group();
    lotGroup.name = `Street lot ${index}`;
    lotGroup.userData.blockIndex = index;
    lotGroup.userData.center = { x: lot.x, z: lot.z };
    lots.push(lotGroup);
    lotVoxels.push(data);
    group.add(lotGroup);
    const B = (
      x: number,
      y: number,
      z: number,
      w: number,
      h: number,
      d: number,
      c: string,
      ry = 0,
    ) => cube(lot.x + x, y, lot.z + z, w, h, d, c, ry);
    const side = (
      face: number,
      u: number,
      y: number,
      out: number,
      w: number,
      h: number,
      depth: number,
      c: string,
    ) => {
      const a = (face * Math.PI) / 2;
      B(
        Math.cos(a) * u + Math.sin(a) * out,
        y,
        -Math.sin(a) * u + Math.cos(a) * out,
        w,
        h,
        depth,
        c,
        a,
      );
    };
    const type = index % 3;
    const localRoof = [2, 6, 10, 17].includes(id)
      ? "#52647a"
      : [7, 8, 9, 11, 12].includes(id)
        ? "#bd6c4d"
        : id === 15 || id === 16
          ? "#3c6973"
          : p[3]!;
    const accent = [p[3]!, p[4]!, "#477c79", "#a95057"][(index + id) % 4]!;
    // Low residences have actual doors, steps and little gardens, never a shop frontage.
    // Lot 6, visible at the starting intersection, is deliberately one of these houses.
    if (type === 0) {
      lotGroup.userData.archetype = "local house";
      const timber = id === 15 || id === 16;
      const terrace = [2, 6, 10, 17].includes(id);
      const flatRoof = [0, 3, 4, 5, 13, 14].includes(id);
      const h = timber ? 4.1 : terrace ? 5.8 : 3.8 + (index % 2) * 1.4;
      const houseColor =
        id === 0
          ? "#d0e1d0"
          : id === 2 || id === 17
            ? ["#b96149", "#cd8061"][index % 2]!
            : id === 6
              ? "#f0e2c8"
              : id === 13
                ? "#e2bc83"
                : id === 15
                  ? "#e8d2b0"
                  : id === 16
                    ? "#f2e5c6"
                    : p[(index / 3) % 3]!;
      const faceOut = 3.26;
      B(0, h / 2, 0, 6.4, h, 6.4, houseColor);
      for (let face = 0; face < 4; face++) {
        const entrance = face === (lot.x < 0 ? 1 : 3) || face === 0;
        side(face, 0, 0.18, 3.3, 6.6, 0.36, 0.22, cream);
        if (entrance) {
          side(face, -0.9, 1.25, faceOut, 1.2, 2.3, 0.14, accent);
          side(face, -0.9, 2.55, 3.3, 1.55, 0.25, 0.25, cream);
          side(face, -0.9, 1.95, 3.35, 0.7, 0.45, 0.12, "#abd9d9");
          side(face, -0.5, 1.15, 3.37, 0.1, 0.1, 0.1, "#e4ba5a");
          for (let k = 0; k < 3; k++)
            side(
              face,
              -0.9,
              0.075 + k * 0.12,
              4.2 - k * 0.25,
              1.9,
              0.15,
              0.55,
              cream,
            );
          side(face, 2, 1.85, faceOut, 1.5, 1.55, 0.16, "#5b8e9a");
          side(face, 2, 1.85, 3.38, 0.08, 1.55, 0.1, cream);
          side(face, 2, 1.85, 3.38, 1.5, 0.08, 0.1, cream);
          side(face, 2, 1, 3.5, 1.9, 0.15, 0.5, cream);
          if ([1, 7, 8, 9, 11, 14].includes(id))
            for (const t of [-1, 1])
              side(face, 2 + t * 0.95, 1.85, 3.35, 0.32, 1.7, 0.15, accent);
        } else {
          for (const u of [-1.7, 1.7]) {
            side(face, u, 1.9, faceOut, 1.4, 1.5, 0.15, "#6796a2");
            side(face, u, 1.9, 3.38, 0.09, 1.5, 0.12, cream);
          }
        }
        if (h > 5)
          for (const u of [-1.75, 1.75]) {
            side(face, u, 4.4, faceOut, 1.4, 1.65, 0.15, "#6b9aa4");
            side(face, u, 3.55, 3.4, 1.7, 0.12, 0.35, cream);
            side(face, u, 4.4, 3.4, 0.1, 1.65, 0.1, cream);
          }
        // Regional wall construction changes the whole house, rather than its sign.
        if (id === 2 || id === 17)
          for (let r = 0; r < 8; r++)
            side(face, 0, 0.55 + r * 0.65, 3.24, 6.4, 0.045, 0.08, "#e0a583");
        if (id === 11)
          for (let u = -5; u <= 5; u++)
            for (let r = 0; r < 4; r++)
              side(
                face,
                u * 0.56,
                3 + r * 0.22,
                3.3,
                0.24,
                0.15,
                0.08,
                (u + r) % 2 ? "#3789b7" : cream,
              );
        if (id === 4)
          for (let u = -10; u <= 10; u++)
            side(face, u * 0.3, h - 0.5, 3.27, 0.055, 0.75, 0.08, p[4]!);
        if (id === 9 || timber) {
          for (const u of [-3.05, 0, 3.05])
            side(
              face,
              u,
              h / 2,
              3.35,
              0.17,
              h,
              0.15,
              timber ? "#87664d" : "#725243",
            );
          side(face, 0, h - 0.35, 3.35, 6.4, 0.2, 0.15, "#87664d");
        }
        if (id === 13 || id === 5) {
          side(face, -0.9, 2.6, 3.34, 1.7, 0.3, 0.2, p[4]!);
          side(face, -0.9, 2.85, 3.34, 1.1, 0.25, 0.2, p[4]!);
          if (id === 13)
            for (const u of [1.5, 2, 2.5])
              side(face, u, 1.85, 3.45, 0.09, 1.6, 0.14, "#a98057");
        }
        if (id === 12) {
          side(face, 0, h - 0.8, 3.6, 3.4, 1.5, 0.8, p[(index + 1) % 3]!);
          side(face, 0, h - 0.8, 4.05, 2.4, 0.9, 0.12, "#6c969a");
        }
        if (id === 1)
          for (let k = -3; k <= 3; k++)
            side(
              face,
              k * 0.8,
              h + 0.15,
              3.3,
              0.65,
              0.3 + (k % 2) * 0.12,
              0.2,
              k % 2 ? p[3]! : p[4]!,
            );
      }
      if (flatRoof) {
        for (const q of [-3.3, 3.3]) {
          B(q, h + 0.3, 0, 0.2, 0.6, 6.8, houseColor);
          B(0, h + 0.3, q, 6.8, 0.6, 0.2, houseColor);
        }
        if (id === 0) {
          for (let k = 0; k < 4; k++)
            B(
              0,
              h + 0.2 + k * 0.18,
              0,
              7.2 - k * 1.4,
              0.2,
              7.2 - k * 1.4,
              "#7c8b81",
            );
        }
        if (id === 3 || id === 14) {
          B(-2, h + 0.5, -1.4, 1.4, 0.9, 1.4, accent);
          B(-2, h + 1.1, -1.4, 1.9, 0.4, 1.7, "#5fb87b");
        }
      } else if (id === 10) {
        for (let k = 0; k < 6; k++)
          B(0, h + 0.25 + k * 0.5, 0, 6.6 - k * 0.95, 0.55, 6.5, houseColor);
      } else if (id === 6) {
        for (let k = 0; k < 5; k++)
          B(
            0,
            h + 0.3 + k * 0.4,
            0,
            6.8 - k * 0.65,
            0.45,
            6.8 - k * 0.65,
            localRoof,
          );
        for (const x of [-1.8, 1.8]) {
          B(x, h + 1, 3, 0.9, 1.1, 0.7, cream);
          B(x, h + 1, 3.4, 0.55, 0.7, 0.1, "#6796a2");
        }
      } else {
        for (let k = 0; k < 5; k++)
          B(
            0,
            h + 0.3 + k * 0.4,
            0,
            (timber ? 7.8 : 7.2) - k * 1.15,
            0.45,
            (timber ? 7.7 : 7.2) - k * (timber ? 0.9 : 0),
            localRoof,
          );
        if (id === 2 || id === 17)
          B(-2.2, h + 2.1, -1.8, 0.65, 1.9, 0.7, houseColor);
      }
      // Individual gardens and wall lanterns replace repeated boulevard lamp pairs.
      if (timber || id === 12)
        for (const x of [-2.2, 2.2]) {
          B(x, 2.2, 3.8, 0.35, 0.65, 0.35, id === 15 ? "#ed8b61" : "#ffdd95");
          B(x, 2.6, 3.8, 0.6, 0.12, 0.55, localRoof);
        }
      else {
        B(2.8, 0.24, 4.1, 1.5, 0.48, 1.2, accent);
        B(2.8, 0.66, 4.1, 1.6, 0.5, 1.25, "#62ae71");
        for (const x of [2.35, 2.8, 3.25])
          B(x, 0.98, 4.1, 0.25, 0.16, 0.25, id === 14 ? "#f2b84a" : "#ed9ca4");
      }
      destination = voxels;
      return;
    }
    // The third type has a completely different arcade or a glass lobby, with no awning.
    if (type === 2) {
      const glass = [0, 15, 16].includes(id);
      lotGroup.userData.archetype = glass ? "glass lobby" : "local arcade";
      const h = glass ? 13 + (index % 4) * 1.8 : 5.5 + (index % 2) * 2;
      const col = p[(index + 1) % 3]!;
      B(0, h / 2, 0, 7.4, h, 7.4, glass ? "#69b2c7" : col);
      for (let face = 0; face < 4; face++) {
        if (glass) {
          side(face, 0, 1.8, 3.76, 6.3, 3.6, 0.14, "#4b899f");
          for (const u of [-3, 0, 3])
            side(face, u, h / 2, 3.83, 0.15, h, 0.18, cream);
          for (let r = 0; r < 4; r++)
            side(face, 0, 3.5 + r * 2.7, 3.83, 7.6, 0.15, 0.18, "#c7e9e3");
          side(face, 0, 3.7, 4.05, 4.2, 0.3, 1.5, "#b5dadd");
          side(face, 0, 1.5, 3.95, 1.5, 2.9, 0.16, "#92d1da");
        } else {
          for (const u of [-2.5, 0, 2.5]) {
            // Recessed masonry portals and stepped arch lintels.
            side(face, u, 1.3, 3.76, 1.6, 2.6, 0.15, accent);
            side(face, u, 2.8, 3.83, 1.9, 0.25, 0.3, cream);
            side(face, u, 3.02, 3.83, 1.35, 0.25, 0.3, cream);
            for (const q of [-1, 1])
              side(face, u + q * 0.96, 1.4, 3.86, 0.25, 2.9, 0.35, cream);
            side(face, u, h - 1.1, 3.78, 1.2, 1.25, 0.16, "#62909a");
          }
          side(face, 0, 3.4, 3.86, 7.8, 0.3, 0.45, cream);
          if ([1, 4, 7, 8, 11, 12].includes(id)) {
            side(face, 0, h - 1.9, 4.05, 6.8, 0.15, 0.75, accent);
            side(face, 0, h - 1.5, 4.4, 6.8, 0.6, 0.12, accent);
          }
          if (id === 9)
            for (const u of [-3.4, 0, 3.4])
              side(face, u, h / 2, 3.96, 0.2, h, 0.16, "#745442");
          if (id === 11 || id === 5 || id === 13)
            for (let k = -5; k <= 5; k++)
              side(
                face,
                k * 0.65,
                3.85,
                3.96,
                0.4,
                0.28,
                0.12,
                k % 2 ? accent : cream,
              );
          if (id === 2 || id === 17)
            for (let r = 0; r < 6; r++)
              side(face, 0, 0.7 + r * 0.8, 3.8, 7.4, 0.05, 0.08, "#e8b08b");
        }
      }
      if (glass) {
        B(0, h + 0.2, 0, 7.8, 0.4, 7.8, "#dcece0");
        B(1, h + 1, 0, 3, 1.4, 4, "#9dc5cc");
      } else if ([0, 3, 4, 5, 13, 14].includes(id)) {
        for (const q of [-3.8, 3.8]) {
          B(q, h + 0.3, 0, 0.2, 0.6, 7.6, col);
          B(0, h + 0.3, q, 7.6, 0.6, 0.2, col);
        }
      } else
        for (let k = 0; k < 5; k++)
          B(
            0,
            h + 0.3 + k * 0.45,
            0,
            8.3 - k * 1.35,
            0.5,
            8.2 - k * ([6, 15, 16].includes(id) ? 1.1 : 0),
            localRoof,
          );
      // Two sculptural planters, a seat and one small lantern distinguish public entrances.
      for (const x of [-4.35, 4.35]) {
        B(x, 0.4, 0, 0.85, 0.8, 1.8, cream);
        B(x, 1, 0, 0.85, 0.55, 1.8, "#70b47a");
      }
      B(0, 0.6, 4.25, 3.2, 0.2, 0.55, accent);
      B(-1.2, 0.3, 4.25, 0.2, 0.6, 0.4, accent);
      B(1.2, 0.3, 4.25, 0.2, 0.6, 0.4, accent);
      destination = voxels;
      return;
    }
    lotGroup.userData.archetype = "neighborhood shop";
    const modern = false;

    const short = [3, 5, 13, 14].includes(id);
    const height = modern
      ? 12 + (index % 3) * 3.2
      : short
        ? 5.8 + (index % 3) * 1.8
        : 6.5 + (index % 4) * 1.4;
    const facade = p[(Math.floor(index / 3) + id) % 3]!;
    const roofColor = [2, 6, 10, 17].includes(id)
      ? p[3]!
      : [7, 8, 9, 11, 12].includes(id)
        ? "#bc7959"
        : p[3]!;
    B(0, height / 2, 0, 8.3, height, 8.3, modern ? "#c7dce0" : facade);
    // Ground-floor glazing and broad doors face all four streets.
    for (let face = 0; face < 4; face++) {
      side(face, 0, 1.35, 4.18, 6.8, 2.3, 0.12, "#3d7888");
      for (const u of [-3.3, -1.1, 1.1, 3.3])
        side(face, u, 1.4, 4.28, 0.16, 2.5, 0.16, cream);
      side(face, 0, 0.16, 4.3, 7.4, 0.32, 0.4, p[3]!);
      // Striped shop awnings and fascia signs make the streets readable at player height.
      for (let k = 0; k < 7; k++)
        side(
          face,
          (k - 3) * 0.95,
          2.9,
          4.4,
          0.96,
          0.22,
          0.98,
          k % 2 ? cream : accent,
        );
      side(face, 0, 3.35, 4.22, 4.8, 0.65, 0.18, accent);
      for (let k = -2; k <= 2; k++)
        side(
          face,
          k * 0.65,
          3.35,
          4.33,
          0.35,
          0.14 + (Math.abs(k) % 2) * 0.15,
          0.08,
          cream,
        );
      for (let row = 0; row < Math.floor((height - 3.5) / 2.5); row++) {
        const y = 4.7 + row * 2.5;
        side(
          face,
          0,
          y - 1.05,
          4.2,
          8.5,
          0.17,
          0.2,
          modern ? "#e4f1e8" : cream,
        );
        for (const u of [-2.65, 0, 2.65]) {
          side(
            face,
            u,
            y,
            4.2,
            modern ? 2.15 : 1.3,
            1.55,
            0.18,
            modern ? "#65adc6" : "#3e6877",
          );
          side(face, u, y - 0.86, 4.28, 1.65, 0.15, 0.38, cream);
          if ([1, 4, 7, 8, 11, 12].includes(id)) {
            side(face, u, y - 0.65, 4.55, 1.9, 0.12, 0.7, p[3]!);
            side(face, u, y - 0.3, 4.87, 1.9, 0.55, 0.08, p[3]!);
            for (const q of [-0.7, 0, 0.7])
              side(face, u + q, y - 0.28, 4.87, 0.07, 0.55, 0.08, cream);
          }
          if ([7, 9, 14].includes(id))
            for (const q of [-1, 1])
              side(face, u + q * 0.86, y, 4.26, 0.32, 1.65, 0.13, p[3]!);
          if (id === 13)
            for (const q of [-0.4, 0, 0.4])
              side(face, u + q, y, 4.36, 0.1, 1.55, 0.14, "#9f7956");
        }
      }
      // Local masonry, azulejo panels, colorful corrugation and timber framing.
      if (id === 11 || id === 1)
        for (let k = -4; k <= 4; k++)
          for (let r = 0; r < 2; r++)
            side(
              face,
              k * 0.9,
              3.95 + r * 0.3,
              4.3,
              0.32,
              0.23,
              0.1,
              (k + r) % 2 ? p[3]! : cream,
            );
      if (id === 4)
        for (let k = -9; k <= 9; k++)
          side(face, k * 0.42, height - 0.45, 4.22, 0.08, 0.65, 0.12, p[4]!);
      if (id === 9) {
        for (const u of [-3.8, 0, 3.8])
          side(
            face,
            u,
            height / 2 + 1,
            4.31,
            0.18,
            height - 2,
            0.15,
            "#775d4c",
          );
        side(face, 0, height - 0.8, 4.3, 8.3, 0.2, 0.18, "#775d4c");
      }
      if (id === 17 || id === 2)
        for (let r = 0; r < 4; r++)
          side(face, 0, 4 + r * 1.6, 4.28, 8.3, 0.1, 0.12, "#e2b494");
      if (id === 12)
        side(face, 0, height - 2, 4.45, 3.5, 2.5, 0.8, p[(index + 1) % 3]!);
    }
    B(0, height + 0.2, 0, 8.7, 0.4, 8.7, cream);
    // Country-specific roof silhouettes are visible from the first block.
    if ([2, 7, 8, 9, 11, 12, 17].includes(id)) {
      for (let k = 0; k < 5; k++)
        B(0, height + 0.55 + k * 0.45, 0, 8.8 - k * 1.45, 0.48, 8.7, roofColor);
      if (id === 17) B(2.7, height + 2.4, -2.8, 0.8, 3.5, 0.8, "#a3614b");
      if (id === 2)
        for (const x of [-2.8, 2.8])
          B(x, height + 2.4, -2.8, 1, 2.6, 1, "#b96c55");
    } else if (id === 10) {
      for (const x of [-2.8, 0, 2.8])
        for (let k = 0; k < 5; k++)
          B(x, height + 0.55 + k * 0.5, 0, 2.6 - k * 0.45, 0.55, 8.4, facade);
    } else if (id === 15 || id === 16) {
      if (!modern)
        for (let k = 0; k < 4; k++)
          B(
            0,
            height + 0.6 + k * 0.45,
            0,
            9.6 - k * 1.8,
            0.5,
            9.3 - k * 1.4,
            id === 15 ? "#54767b" : "#417f80",
          );
      else B(0, height + 0.9, 0, 4.6, 1.5, 5.5, "#cfddd4");
    } else {
      for (const x of [-4, 4]) B(x, height + 0.6, 0, 0.3, 0.9, 8.3, facade);
      for (const z of [-4, 4]) B(0, height + 0.6, z, 8.3, 0.9, 0.3, facade);
      B(-1.9, height + 0.6, -1.8, 2, 0.8, 2.4, "#b4c9bd");
      if (id === 0) B(1.6, height + 1.8, 0.8, 2.3, 3.1, 2.6, "#7aabba");
      if (id === 1)
        for (let k = -3; k <= 3; k++)
          B(
            k * 1.1,
            height + 0.95,
            4,
            0.7,
            0.6 + (k % 2) * 0.2,
            0.5,
            k % 2 ? p[3]! : p[4]!,
          );
    }
    // Compact corner lamps and planters remain entirely inside their collision lot.
    for (const s of [-1, 1]) {
      B(s * 4.55, 1.7, -4.55, 0.12, 3.4, 0.12, dark);
      B(s * 4.55, 3.5, -4.55, 0.48, 0.55, 0.48, "#ffe5a0");
      B(s * 4.55, 3.82, -4.55, 0.65, 0.12, 0.65, p[3]!);
      B(s * 4.4, 0.3, 4.4, 0.9, 0.6, 0.9, p[3]!);
      B(s * 4.4, 0.85, 4.4, 0.9, 0.6, 0.9, id === 15 ? "#f7adc0" : "#5ebc76");
      B(
        s * 4.4,
        1.15,
        4.4,
        0.55,
        0.25,
        0.55,
        id === 15 ? "#ffd2d7" : "#8ad88a",
      );
    }
    if (id === 0 && index % 4 === 0) {
      B(4.5, 1.4, 0, 0.5, 2.8, 0.5, cream);
      B(4.5, 2.9, 0, 0.35, 0.35, 0.35, "#ed7955");
    }
    if (id === 2 && index % 3 === 0) {
      B(4.45, 1.1, 1.6, 0.8, 2.2, 0.9, "#e7574e");
      B(4.88, 1.4, 1.6, 0.06, 1.2, 0.55, "#badbd9");
    }
    if (id === 15 && index % 2 === 0) {
      B(4.5, 1.2, 1, 0.8, 2.4, 1.4, "#f2eee0");
      B(4.92, 1.4, 1, 0.04, 1.1, 1, "#66b9c3");
    }
    if (id === 16 && index % 2 === 1)
      for (const x of [-2, 0, 2])
        B(x, height + 0.8, 1.6, 0.8, 0.9, 0.8, "#986c50");
    destination = voxels;
  });
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.91,
    metalness: 0,
  });
  const meshes: THREE.InstancedMesh[] = [];
  const batch = (data: Block[], parent: THREE.Group, name: string) => {
    const mesh = new THREE.InstancedMesh(geometry, material, data.length);
    mesh.name = name;
    const matrix = new THREE.Matrix4(),
      rotation = new THREE.Quaternion(),
      scale = new THREE.Vector3(),
      position = new THREE.Vector3(),
      euler = new THREE.Euler(),
      color = new THREE.Color();
    data.forEach((b, i) => {
      position.set(b.x, b.y, b.z);
      scale.set(b.w, b.h, b.d);
      euler.set(0, b.ry, b.rz);
      rotation.setFromEuler(euler);
      matrix.compose(position, rotation, scale);
      mesh.setMatrixAt(i, matrix);
      mesh.setColorAt(i, color.set(b.color));
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    meshes.push(mesh);
    return mesh;
  };
  const scenery = batch(voxels, group, "Landmarks, streets, city skyline");
  lotVoxels.forEach((data, i) =>
    batch(data, lots[i]!, `Occludable building ${i}`),
  );
  return {
    group,
    lots,
    scenery,
    dispose() {
      for (const mesh of meshes) mesh.dispose();
      geometry.dispose();
      material.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      for (const lot of lots) lot.clear();
      group.clear();
    },
  };
}
