import * as T from "three";
import { teams } from "./cities.ts";
import { PRINT } from "./scene/cast-body.ts";

/** Stable player identity, shared by the mesh texture and compact roster art. */
export const kitNumber = (id: number) =>
  [7, 9, 10, 4, 17, 5, 11, 8, 3, 6, 12, 14, 15, 18, 21, 23][id % 16]!;

/** Shared print colors for the product illustration and the actual kit. */
export function kitInk(color: string) {
  const c = new T.Color(color);
  const luminance = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return luminance > 0.18 ? "#020712" : "#fffcf2";
}

/** Block numerals as pen strokes in a 60 x 100 box, so the number looks the
 * same on every device and does not depend on its fonts. */
const DIGITS: number[][][] = [
  [[0, 14, 14, 0, 46, 0, 60, 14, 60, 86, 46, 100, 14, 100, 0, 86, 0, 14, 14, 0]],
  [[8, 14, 34, 0, 34, 100]],
  [[0, 16, 14, 0, 46, 0, 60, 14, 60, 36, 0, 100, 62, 100]],
  [[0, 0, 60, 0, 60, 86, 46, 100, 14, 100, 0, 86], [18, 47, 58, 47]],
  [[46, 100, 46, 0, 0, 68, 64, 68]],
  [[58, 0, 4, 0, 4, 42, 46, 42, 60, 56, 60, 86, 46, 100, 0, 100]],
  [[56, 0, 14, 0, 0, 14, 0, 86, 14, 100, 46, 100, 60, 86, 60, 58, 46, 44, 2, 44]],
  [[0, 0, 60, 0, 60, 8, 24, 100]],
  [[14, 47, 0, 34, 0, 14, 14, 0, 46, 0, 60, 14, 60, 34, 46, 47, 14, 47, 0, 60, 0, 86, 14, 100, 46, 100, 60, 86, 60, 60, 46, 47]],
  [[58, 56, 14, 56, 0, 42, 0, 14, 14, 0, 46, 0, 60, 14, 60, 86, 46, 100, 4, 100]],
];

/** Draw a number centered on x, with its top at y. `height` includes the pen. */
function drawNumber(
  c: CanvasRenderingContext2D, text: string, x: number, y: number,
  height: number, width: number, ink: string, border: string,
) {
  const pen = 25, scale = height / (100 + pen);
  const gap = 60 + pen + 13, full = gap * text.length - 13;
  const narrow = Math.min(width, full * scale) / full;
  c.save();
  c.translate(x - (full / 2 - pen / 2) * narrow, y + (pen / 2) * scale);
  c.scale(narrow, scale);
  c.lineJoin = "miter";
  c.miterLimit = 3;
  for (const [style, extra] of [[border, 13], [ink, 0]] as const)
    [...text].forEach((digit, i) => {
      c.strokeStyle = style;
      c.lineWidth = pen + extra;
      c.lineCap = "butt";
      for (const line of DIGITS[Number(digit)]!) {
        c.beginPath();
        for (let k = 0; k < line.length; k += 2) c.lineTo(line[k]! + i * gap, line[k + 1]!);
        if (line[0] === line.at(-2) && line[1] === line.at(-1)) c.closePath();
        c.stroke();
      }
    });
  c.restore();
}

/** Six shields, five symbols and four divisions give each city its own crest. */
function drawCrest(c: CanvasRenderingContext2D, team: number, x: number, y: number, size: number, ink: string, color: string, accent: string) {
  c.save();
  c.translate(x, y);
  c.scale(size, size);
  c.beginPath();
  switch (team % 6) {
    case 0: c.moveTo(-1, -1); c.lineTo(1, -1); c.lineTo(1, 0.2); c.quadraticCurveTo(0.9, 0.9, 0, 1.25); c.quadraticCurveTo(-0.9, 0.9, -1, 0.2); break;
    case 1: c.arc(0, 0, 1.08, 0, 7); break;
    case 2: c.moveTo(0, -1.2); c.lineTo(1.05, -0.6); c.lineTo(1.05, 0.6); c.lineTo(0, 1.2); c.lineTo(-1.05, 0.6); c.lineTo(-1.05, -0.6); break;
    case 3: c.moveTo(-1, -0.8); c.quadraticCurveTo(-0.5, -0.8, 0, -1.2); c.quadraticCurveTo(0.5, -0.8, 1, -0.8); c.quadraticCurveTo(1.05, 0.7, 0, 1.2); c.quadraticCurveTo(-1.05, 0.7, -1, -0.8); break;
    case 4: c.roundRect(-0.95, -1.1, 1.9, 2.2, 0.5); break;
    default: c.moveTo(0, -1.25); c.lineTo(1.1, 0); c.lineTo(0, 1.25); c.lineTo(-1.1, 0);
  }
  c.closePath();
  c.fillStyle = accent;
  c.fill();
  c.save();
  c.clip();
  c.fillStyle = ink;
  c.globalAlpha = 0.9;
  switch (Math.floor(team / 6) % 4) {
    case 0: c.fillRect(-2, -2, 2, 4); break;
    case 1: c.fillRect(-2, 0.1, 4, 2); break;
    case 2: c.rotate(-0.7); c.fillRect(-2, -0.32, 4, 0.64); c.rotate(0.7); break;
    default: for (const k of [-0.75, 0, 0.75]) c.fillRect(k - 0.17, -2, 0.34, 4);
  }
  c.restore();
  c.lineWidth = 0.2;
  c.strokeStyle = ink;
  c.stroke();
  // The symbol sits on a disc in the shirt color, so it reads on any division.
  c.fillStyle = color;
  c.beginPath();
  c.arc(0, 0, 0.64, 0, 7);
  c.fill();
  c.fillStyle = ink;
  c.beginPath();
  switch (team % 5) {
    case 0: case 3: {
      const n = team % 5 ? 4 : 5;
      for (let i = 0; i < n * 2; i++) {
        const r = i % 2 ? 0.22 : 0.56, a = (i * Math.PI) / n;
        c.lineTo(r * Math.sin(a), -r * Math.cos(a));
      }
      break;
    }
    case 1: c.moveTo(-0.45, 0.3); c.lineTo(-0.5, -0.3); c.lineTo(-0.2, 0); c.lineTo(0, -0.45); c.lineTo(0.2, 0); c.lineTo(0.5, -0.3); c.lineTo(0.45, 0.3); break;
    case 2: c.moveTo(0.12, -0.55); c.lineTo(-0.32, 0.1); c.lineTo(-0.02, 0.1); c.lineTo(-0.12, 0.55); c.lineTo(0.32, -0.12); c.lineTo(0.02, -0.12); break;
    default: c.moveTo(-0.55, 0.35); c.lineTo(-0.15, -0.4); c.lineTo(0.08, -0.02); c.lineTo(0.22, -0.2); c.lineTo(0.55, 0.35);
  }
  c.closePath();
  c.fill();
  c.restore();
}

/** Everything printed on one kit. Empty places show the plain paint below, so
 * the fabric is exactly the team's color. The torso wraps from the front seam
 * around the back, which lies in the middle of the picture. */
export function kitPrint(id: number, color: string, accent: string) {
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = id ? 512 : 1024;
  canvas.height = canvas.width / 2;
  const c = canvas.getContext("2d")!;
  c.scale(canvas.width / 1024, canvas.height / 512);
  const ink = kitInk(color), border = ink === "#020712" ? "#fffcf2" : "#071a30";
  const team = teams.findIndex((t) => t.color === color && t.accent === accent);
  const area = (name: keyof typeof PRINT, draw: (w: number, h: number) => void) => {
    const [x, y, w, h] = PRINT[name];
    c.save();
    c.beginPath();
    c.rect(x, y, w, h);
    c.clip();
    c.translate(x, y);
    draw(w, h);
    c.restore();
  };
  const band = (y: number, h: number, w: number, style: string) => {
    c.fillStyle = style;
    c.fillRect(0, y, w, h);
  };
  area("torso", (w, h) => {
    // A woven tone-on-tone chevron, as on the team screen.
    for (let y = -120; y < h + 60; y += 44) {
      c.beginPath();
      for (let k = 0; k <= 4; k++) c.lineTo((k * w) / 4, y + (k % 2) * 78);
      c.lineWidth = 15;
      c.strokeStyle = "rgba(10,18,46,.055)";
      c.stroke();
      c.lineWidth = 3;
      c.strokeStyle = "rgba(255,255,255,.13)";
      c.stroke();
    }
    // Curved side panels follow the seams under the arms.
    for (const x of [w / 4, (w * 3) / 4]) {
      c.beginPath();
      c.moveTo(x - 9, 100);
      c.bezierCurveTo(x - 30, 200, x - 22, 300, x - 25, h);
      c.lineTo(x + 25, h);
      c.bezierCurveTo(x + 22, 300, x + 30, 200, x + 9, 100);
      c.closePath();
      c.fillStyle = accent;
      c.fill();
      c.lineWidth = 2.5;
      c.strokeStyle = ink;
      c.stroke();
    }
    band(h - 17, 17, w, accent);
    band(h - 21, 4, w, ink);
    // City and number on the back.
    const name = (teams[team]?.name ?? "City").toUpperCase();
    c.textAlign = "center";
    c.textBaseline = "alphabetic";
    c.font = "900 34px Arial, sans-serif";
    c.fillStyle = ink;
    c.lineJoin = "round";
    c.lineWidth = 4;
    c.strokeStyle = border;
    c.strokeText(name, w / 2, 107, 226);
    c.fillText(name, w / 2, 107, 226);
    drawNumber(c, String(kitNumber(id)), w / 2, 122, 228, 236, ink, border);
    // Short city code and number on the chest; the seam cuts them in half.
    for (const x of [0, w]) {
      c.font = "900 34px Arial, sans-serif";
      c.fillStyle = ink;
      c.fillText(teams[team]?.code ?? "FC", x, 196, 130);
      drawNumber(c, String(kitNumber(id)), x, 210, 120, 122, ink, border);
    }
    drawCrest(c, Math.max(0, team), 72, 142, 25, ink, color, accent);
  });
  area("sleeve", (w, h) => {
    band(h - 26, 26, w, accent);
    band(h - 31, 5, w, ink);
    // Two stripes run over the shoulder.
    c.fillStyle = accent;
    for (const x of [-15, 5]) c.fillRect(w / 2 + x, 0, 10, h - 31);
  });
  area("shorts", (w, h) => {
    c.fillStyle = color;
    c.fillRect(w / 2 - 17, 0, 34, h);
    c.fillStyle = accent;
    c.fillRect(w / 2 - 22, 0, 5, h);
    c.fillRect(w / 2 + 17, 0, 5, h);
    band(h - 13, 13, w, accent);
  });
  area("sock", (w, h) => {
    for (let x = 0; x < w; x += 16) {
      c.fillStyle = "rgba(20,30,60,.05)";
      c.fillRect(x, 0, 6, h);
    }
    band(33, 13, w, color);
    band(51, 6, w, accent);
  });
  area("boot", (w, h) => {
    // u runs around the boot with the laces in the middle, v from heel to toe.
    c.fillStyle = "#fffdf6";
    for (const y of [40, 58, 76]) {
      for (const [a, b] of [[38, 86], [w - 38, w - 86]]) {
        c.beginPath();
        c.moveTo(a!, y - 12);
        c.lineTo(b!, y + 6);
        c.lineTo(b!, y + 15);
        c.lineTo(a!, y - 1);
        c.fill();
      }
    }
    c.lineCap = "round";
    c.strokeStyle = "#fffdf6";
    c.lineWidth = 5;
    for (let y = 48; y < 78; y += 11) {
      c.beginPath();
      c.moveTo(w / 2 - 17, y);
      c.lineTo(w / 2 + 17, y - 4);
      c.stroke();
    }
    c.fillStyle = accent;
    c.fillRect(0, h - 17, w, 17);
  });
  const map = new T.CanvasTexture(canvas);
  map.colorSpace = T.SRGBColorSpace;
  map.premultiplyAlpha = true;
  map.anisotropy = 4;
  return map;
}
