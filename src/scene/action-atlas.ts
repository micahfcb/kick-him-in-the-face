import * as T from "three";
import { POWER_IDS, POWER_SHEET } from "./action-icons.ts";
import { powerCrop } from "../power-art.ts";

/** A loaded image can be drawn synchronously. Some browsers postpone decode()
 * until the tab is visible, so give it at most one short head start. */
export function loadPowerSheet(image: HTMLImageElement): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    function finish(result: HTMLImageElement | null) {
      clearTimeout(timer);
      image.onload = image.onerror = null;
      resolve(result);
    }
    // A stalled request must also let the match start with plain bolts.
    let timer = setTimeout(() => finish(null), 4000);
    image.onerror = () => finish(null);
    image.onload = () => {
      clearTimeout(timer);
      if (typeof image.decode !== "function" || globalThis.document?.hidden) {
        finish(image);
        return;
      }
      timer = setTimeout(() => finish(image), 80);
      image.decode().then(() => finish(image), () => finish(null));
    };
    image.src = POWER_SHEET;
  });
}

// Decide once before the atlas is painted. A late response never triggers an upload.
const sheet = typeof Image === "undefined" ? null : await loadPowerSheet(new Image());

const COLUMNS = 8,
  ROWS = 7,
  SIZE = 128,
  INK = "#0e2336";

type Paint = (c: CanvasRenderingContext2D) => void;

const fill = (c: CanvasRenderingContext2D, d: string, color: string) => {
  c.fillStyle = color;
  c.fill(new Path2D(d));
};
const line = (c: CanvasRenderingContext2D, d: string, color: string, width: number) => {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.stroke(new Path2D(d));
};
/** A shape with a navy line around it, and a lighter upper part. */
const sticker = (d: string, color = "#ffffff", width = 7): Paint => (c) => {
  line(c, d, INK, width * 2);
  fill(c, d, color);
};
const circle = (x: number, y: number, r: number) =>
  `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
/** A star or gear around the middle of the cell. */
function star(points: number, outer: number, inner: number, turn = 0) {
  let d = "";
  for (let i = 0; i < points * 2; i++) {
    const a = (i * Math.PI) / points - Math.PI / 2 + turn,
      r = i % 2 ? inner : outer;
    d += `${i ? "L" : "M"}${64 + Math.cos(a) * r} ${64 + Math.sin(a) * r}`;
  }
  return `${d}Z`;
}
/** A round picture for danger or help at the edge of the screen. */
const badge = (color: string, light: string, picture: Paint): Paint => (c) => {
  fill(c, circle(64, 64, 60), INK);
  fill(c, circle(64, 64, 55), "#ffffff");
  fill(c, circle(64, 64, 48), color);
  c.save();
  c.clip(new Path2D(circle(64, 64, 48)));
  fill(c, circle(64, 24, 52), light);
  c.restore();
  picture(c);
};
const football: Paint = (c) => {
  fill(c, circle(64, 64, 33), INK);
  fill(c, circle(64, 64, 28), "#ffffff");
  c.save();
  c.clip(new Path2D(circle(64, 64, 28)));
  c.translate(64, 64);
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI * 2) / 5;
    c.save();
    if (i) c.translate(Math.sin(a) * 27, -Math.cos(a) * 27);
    c.scale(i ? 0.21 : 0.23, i ? 0.21 : 0.23);
    c.translate(-64, -64);
    let d = "";
    for (let j = 0; j < 5; j++) {
      const b = (j * Math.PI * 2) / 5 + (i ? Math.PI : 0);
      d += `${j ? "L" : "M"}${64 + Math.sin(b) * 52} ${64 - Math.cos(b) * 52}`;
    }
    fill(c, `${d}Z`, INK);
    c.restore();
  }
  c.restore();
};
const digit = (n: number): Paint => (c) => {
  fill(c, circle(64, 64, 58), INK);
  fill(c, circle(64, 64, 51), "#ffc52e");
  fill(c, circle(64, 58, 43), "#ffe07a");
  c.fillStyle = INK;
  c.font = "900 84px system-ui,sans-serif";
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(String(n), 64, 69);
};
const soft = (color: string, power: number): Paint => (c) => {
  const g = c.createRadialGradient(64, 64, 0, 64, 64, 62);
  for (let i = 0; i <= 8; i++)
    g.addColorStop(i / 8, color + Math.round((1 - i / 8) ** power * 255).toString(16).padStart(2, "0"));
  c.fillStyle = g;
  c.fillRect(0, 0, 128, 128);
};
const CROWN = "M14 100 8 38l30 24L64 18l26 44 30-24-6 62Z";
const pictures = {
  star: sticker(star(5, 54, 25)),
  glint: (c) => fill(c, "M64 2Q69 59 126 64 69 69 64 126 59 69 2 64 59 59 64 2Z", "#ffffff"),
  puff: (c) => {
    const d = `${circle(44, 74, 30)}${circle(82, 78, 32)}${circle(66, 46, 32)}${circle(64, 74, 30)}`;
    fill(c, d, "#d9dfea");
    c.save();
    c.clip(new Path2D(d));
    c.translate(-7, -9);
    fill(c, d, "#ffffff");
    c.restore();
  },
  streak: (c) => fill(c, "M64 1Q100 84 64 127 28 84 64 1Z", "#ffffff"),
  lane: (c) => fill(c, "M20 4H108V124H20Z", "#ffffff"),
  blade: (c) => {
    fill(c, "M22 122Q30 40 108 8 96 84 22 122Z", "#ffffff");
    line(c, "M30 112Q62 66 98 22", "#c9d6c4", 5);
  },
  paper: (c) => {
    fill(c, "M22 30H106V98H22Z", "#ffffff");
    fill(c, "M22 78H106V98H22Z", "#d5dbe8");
  },
  chevron: sticker("M12 92 64 34 116 92 100 108 64 68 28 108Z"),
  // A wide dark edge: these lie on grass, on wet turf and on snow.
  dash: sticker("M64 16a18 18 0 0 1 18 18V94a18 18 0 0 1-36 0V34a18 18 0 0 1 18-18Z", "#ffffff", 11),
  arrow: sticker("M64 12 114 74H84V114H44V74H14Z", "#ffffff", 10),
  crown: (c) => {
    sticker(CROWN, "#ffc52e")(c);
    fill(c, "M14 100 11 78H117L114 100Z", "#f09a1c");
    fill(c, "M22 58 40 72 64 32 66 52 42 86 24 84Z", "#ffe88f");
    for (const [x, y] of [[8, 34], [64, 14], [120, 34]]) sticker(circle(x! * 0.92 + 5, y!, 7), "#fff2b8", 3)(c);
    fill(c, circle(64, 88, 8), "#f35c83");
  },
  // A stop light with a cut metal rim and a raised white !. Same dark
  // silhouette on grass and snow. Keep the centre legible even at 18 px.
  bang: (c) => {
    const shell = "M41 8H87L120 41V87L87 120H41L8 87V41Z";
    line(c, shell, INK, 11);
    fill(c, shell, "#a00922");
    fill(c, "M8 87V41L41 8H87L120 41 108 45 82 21H46L20 46 20 81Z", "#ffbea0");
    fill(c, "M87 120H41L8 87 21 82 46 105 82 105 108 82 120 87Z", "#7b1025");
    const lens = c.createLinearGradient(54, 16, 80, 108);
    lens.addColorStop(0, "#ff5743");
    lens.addColorStop(0.47, "#ff2b18");
    lens.addColorStop(0.5, "#ed151e");
    lens.addColorStop(1, "#d80b28");
    c.fillStyle = lens;
    c.fill(new Path2D("M44 16H84L112 44V82L84 110H44L16 82V44Z"));
    const mark = "M48 26H80L74 74H54Z" + circle(64, 94, 12);
    line(c, mark, "#b30c23", 5);
    fill(c, mark, "#ffffff");
  },
  car: badge("#dc2a20", "#f4584a", (c) => {
    fill(c, "M30 92V66Q30 58 38 56L46 38Q48 33 54 33H74Q80 33 82 38L90 56Q98 58 98 66V92H82V84H46V92Z", INK);
    fill(c, "M48 54 54 41H74L80 54Z", "#bfeaff");
    fill(c, circle(43, 69, 8), "#fff2a8");
    fill(c, circle(85, 69, 8), "#fff2a8");
    fill(c, "M32 58 54 66 52 58ZM96 58 74 66 76 58Z", INK);
  }),
  boot: badge("#dc2a20", "#f4584a", (c) => {
    fill(c, "M30 34H54L58 58Q66 68 84 70 98 72 98 84H34Q28 60 30 34Z", INK);
    fill(c, "M36 40H49L53 60Q62 74 82 76 90 77 92 80H39Q34 60 36 40Z", "#ffffff");
    c.save();
    c.translate(50, 52);
    c.scale(0.5, 0.5);
    football(c);
    c.restore();
  }),
  laser: badge("#dc2a20", "#f4584a", (c) => {
    fill(c, "M64 26 70 48 102 58V68L70 63 68 74 78 80V86H50V80L60 74 58 63 26 68V58L58 48Z", INK);
    fill(c, "M60 84H68L78 108H50Z", "#ffe25a");
  }),
  ball: badge("#f7a81b", "#ffd15a", football),
  present: badge("#f7a81b", "#ffd15a", (c) => {
    fill(c, "M32 52H96V98H32Z", INK);
    fill(c, "M37 62H91V93H37ZM35 55H93V60H35Z", "#fff2cf");
    fill(c, "M58 52H70V94H58Z", "#f35c83");
    line(c, "M64 52Q44 30 42 44 44 52 64 52 84 52 86 44 84 30 64 52Z", "#f35c83", 7);
  }),
  flake: (c) => {
    const d = "M64 8V120M15 36 113 92M15 92 113 36M48 16 64 32 80 16M48 112 64 96 80 112M14 56 36 50 30 28M114 72 92 78 98 100M14 72 36 78 30 100M114 56 92 50 98 28";
    line(c, d, "#1f5f94", 17);
    line(c, d, "#ffffff", 9);
  },
  bolt: (c) => {
    const d = "M78 4 22 72H56L44 124 106 50H70Z";
    line(c, d, INK, 12);
    fill(c, d, "#ffffff");
  },
  swirl: (c) => {
    const d = "M64 64C70 54 84 62 80 76 74 94 44 92 38 68 34 38 72 22 98 40 116 56 114 84 104 98";
    line(c, d, INK, 24);
    line(c, d, "#ffffff", 13);
  },
  swoosh: (c) => fill(c, "M20 8C84 6 124 56 112 122 100 70 74 32 20 8Z", "#ffffff"),
  tread: (c) => {
    c.fillStyle = "#14231c";
    for (let y = 0; y < 128; y += 16) {
      c.fillRect(34, y + 1, 26, 11);
      c.fillRect(68, y + 7, 26, 11);
    }
  },
  // White shapes that take the color of a rival.
  jersey: (c) => {
    const d = "M42 12 8 34 22 62 36 55V114H92V55L106 62 120 34 86 12Q64 30 42 12Z";
    line(c, d, INK, 13);
    fill(c, d, "#ffffff");
    fill(c, "M36 96H92V114H36ZM8 34 22 62 29 58 15 30Z", "#d3d8e4");
    line(c, "M43 13Q64 36 85 13", INK, 7);
  },
  disc: (c) => {
    fill(c, circle(64, 64, 60), "#26304a");
    fill(c, circle(64, 64, 54), "#ffffff");
  },
  blob: soft("#0a1f1c", 1.5),
  note: sticker(star(4, 56, 20, 0.4)),
  heart: sticker("M64 112C-2 66 16 16 46 20 58 22 64 34 64 38 64 34 70 22 82 20 112 16 130 66 64 112Z", "#ff6d92"),
  one: digit(1),
  two: digit(2),
  three: digit(3),
  four: digit(4),
  five: digit(5),
  six: digit(6),
} satisfies Record<string, Paint>;

export type Picture = keyof typeof pictures | `power-${string}`;
const order = [...Object.keys(pictures), ...POWER_IDS.map((id) => `power-${id}`)];
const numbers = new Map(order.map((name, i) => [name, i]));
/** Place of a picture in the sheet. */
export const cell = (name: Picture) => numbers.get(name)!;
export const COUNTDOWN = (["one", "two", "three", "four", "five", "six"] as const).map(cell);
export const ATLAS = { columns: COLUMNS, rows: ROWS, used: order.length };

/** The crop actually copied to each power cell, in atlas order. */
export function powerAt(index: number) {
  const name = order[index];
  return name?.startsWith("power-") ? powerCrop(name.slice(6)) : null;
}

/** All small pictures of the match in one texture: one upload, one draw. */
export function paintAtlas() {
  // The tests run the views without a page.
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = COLUMNS * SIZE;
  canvas.height = ROWS * SIZE;
  const c = canvas.getContext("2d")!;
  c.lineJoin = c.lineCap = "round";
  order.forEach((name, i) => {
    c.save();
    c.translate((i % COLUMNS) * SIZE, Math.floor(i / COLUMNS) * SIZE);
    c.beginPath();
    c.rect(1, 1, SIZE - 2, SIZE - 2);
    c.clip();
    // Keep a border free, so that small copies do not pick up a neighbour.
    c.translate(5, 5);
    c.scale(118 / 128, 118 / 128);
    const crop = powerAt(i);
    if (!crop) pictures[name as keyof typeof pictures](c);
    else if (sheet) c.drawImage(sheet, ...crop, 0, 0, SIZE, SIZE);
    else pictures.bolt(c);
    c.restore();
  });
  const map = new T.CanvasTexture(canvas);
  // Stored with its alpha multiplied in, so that white shapes get no dark edge.
  // The shader divides it out again and converts the color.
  map.premultiplyAlpha = true;
  map.generateMipmaps = true;
  map.minFilter = T.LinearMipmapLinearFilter;
  map.anisotropy = 2;
  return map;
}
