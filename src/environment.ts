import * as THREE from "three";

/** Original, entirely procedural city parks. One instanced voxel batch per environment. */
export function createEnvironment(city: number): {
  group: THREE.Group;
  dispose(): void;
} {
  const id = ((Math.floor(city) % 18) + 18) % 18;
  const group = new THREE.Group();
  group.name = `City park ${id}`;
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
  const blocks: Block[] = [];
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
    blocks.push({ x, y, z, w, h, d, color, ry, rz });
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
    color: "#299b42",
    roughness: 1,
  });
  const ground = new THREE.Mesh(groundGeometry, groundMaterial);
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.09;
  ground.receiveShadow = true;
  group.add(ground);
  // Open lawn extends into the avenues, with broad mowing bands rather than a fenced pitch.
  for (let x = -112; x < 120; x += 12)
    cube(x, -0.075, 0, 6, 0.025, 240, "#31a949");
  // Four broad promenades skirt the play space. Buildings start beyond them.
  for (const s of [-1, 1]) {
    cube(s * 50.5, -0.035, 0, 7, 0.07, 220, "#e5d6af");
    cube(0, -0.035, s * 50.5, 94, 0.07, 7, "#e5d6af");
    cube(s * 57, -0.04, 0, 5, 0.06, 220, "#70878b");
    cube(0, -0.04, s * 57, 110, 0.06, 5, "#70878b");
    for (let t = -96; t <= 96; t += 12) {
      cube(s * 57, 0.005, t, 0.2, 0.025, 3, "#f9dc81");
      cube(t, 0.005, s * 57, 3, 0.025, 0.2, "#f9dc81");
    }
  }
  // Broken football arcs leave an open park, with no enclosing pitch rectangle.
  for (let i = 0; i < 64; i++) {
    const a = (i / 64) * Math.PI * 2;
    cube(
      Math.cos(a) * 11.5,
      -0.035,
      Math.sin(a) * 11.5,
      0.75,
      0.035,
      0.18,
      "#e0eebc",
      -a,
    );
  }
  for (const s of [-1, 1]) {
    cube(s * 23, -0.03, 0, 7, 0.035, 0.2, "#e9efc4");
    cube(0, -0.03, s * 23, 0.2, 0.035, 7, "#e9efc4");
  }
  // Local paving motifs lie flush with the grass, close enough to see while playing.
  const tile = (
    x: number,
    z: number,
    color: string,
    w = 0.8,
    d = 0.8,
    ry = 0,
  ) => cube(x, -0.022, z, w, 0.035, d, color, ry);
  const tiledCorner = (kind: number) => {
    for (const side of [-1, 1])
      for (let a = -6; a <= 6; a++)
        for (let b = -3; b <= 3; b++) {
          const x = side * 27 + a * 0.85,
            z = 13 + b * 0.85;
          let color: string;
          if (kind === 0) color = (a + b) % 3 === 0 ? p[4]! : cream;
          else if (kind === 1) color = (a + b) % 2 === 0 ? p[3]! : cream;
          else if (kind === 2)
            color = Math.sin(a * 0.8 + b) > 0 ? p[3]! : cream;
          else color = (Math.abs(a) + Math.abs(b)) % 3 === 0 ? p[4]! : p[3]!;
          if (id === 3) color = Math.sin(a * 0.8 + b) > 0 ? "#345d67" : cream;
          if (id === 9) color = (a + b) % 2 === 0 ? "#53a4d5" : cream;
          if (id === 4) color = Math.abs(b) > 1 ? "#8ecce5" : cream;
          if (id === 2)
            color = Math.abs(a) < 1 || Math.abs(b) < 1 ? "#d35950" : cream;
          tile(x, z, color, 0.78, 0.78, kind === 3 ? Math.PI / 4 : 0);
        }
  };
  tiledCorner([0, 3, 0, 2, 1, 3, 1, 0, 3, 1, 1, 1, 3, 3, 3, 1, 3, 0][id]!);
  // Inset colored park running lanes and little touchline dashes.
  for (let j = -4; j <= 4; j++)
    for (const s of [-1, 1]) {
      tile(s * 36, j * 6, p[4]!, 0.45, 2.7);
      tile(j * 6, s * 36, cream, 2.7, 0.45);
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
    tree(Math.cos(a) * r, Math.sin(a) * r, palm);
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
    tree(side * 14, -47, palm);
    tree(side * 18, -51, palm);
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
  // Every visible block shares geometry and material; instance colors carry the art.
  const geometry = new THREE.BoxGeometry(1, 1, 1);
  const material = new THREE.MeshStandardMaterial({
    roughness: 0.91,
    metalness: 0,
  });
  const mesh = new THREE.InstancedMesh(geometry, material, blocks.length);
  mesh.name = "City architecture, trees and park mosaics";
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    scale = new THREE.Vector3(),
    position = new THREE.Vector3(),
    euler = new THREE.Euler(),
    color = new THREE.Color();
  blocks.forEach((b, i) => {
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
  group.add(mesh);
  return {
    group,
    dispose() {
      mesh.dispose();
      geometry.dispose();
      material.dispose();
      groundGeometry.dispose();
      groundMaterial.dispose();
      group.clear();
    },
  };
}
