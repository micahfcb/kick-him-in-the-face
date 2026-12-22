import * as T from "three";

/** One picture with every eye and mouth, shared by the whole cast. The
 * athlete's shader picks two cells, so a new expression costs nothing. */

const EYES = [
  "open", "half", "closed", "happy", "focus", "effort", "shock", "dizzy",
  "sad", "left", "right", "wink",
] as const;
const MOUTHS = [
  "smile", "grin", "oh", "shout", "teeth", "wobble", "firm", "frown", "cheer", "smirk",
] as const;
export type Eyes = (typeof EYES)[number];
export type Mouth = (typeof MOUTHS)[number];

const WIDTH = 1024, HEIGHT = 512;
/** Eye cells are 256 x 128, four per row. Mouth cells are 128 x 64 below them. */
const EYE = [256, 128, 4] as const, MOUTH = [128, 64, 8] as const, MOUTH_TOP = 384;

/** Offset and size of a cell in texture space, v up. */
export function eyeCell(eyes: Eyes, out: T.Vector2) {
  const i = EYES.indexOf(eyes);
  return out.set((i % EYE[2]) * 0.25, 1 - (Math.floor(i / EYE[2]) + 1) * 0.25);
}
export function mouthCell(mouth: Mouth, out: T.Vector2) {
  const i = MOUTHS.indexOf(mouth);
  return out.set(
    (i % MOUTH[2]) * 0.125,
    1 - (MOUTH_TOP + (Math.floor(i / MOUTH[2]) + 1) * MOUTH[1]) / HEIGHT,
  );
}

const DARK = "#24131a", IRIS = "#6b3a1e", WHITE = "#fffdf8";

function paintEyes(c: CanvasRenderingContext2D, kind: Eyes) {
  for (const s of [-1, 1]) {
    c.save();
    c.translate(128 + s * 47, 75);
    c.scale(s, 1); // +x points to the temple on both sides
    c.lineCap = c.lineJoin = "round";
    c.strokeStyle = c.fillStyle = DARK;
    const line = (width: number, ...p: number[]) => {
      c.lineWidth = width;
      c.beginPath();
      c.moveTo(p[0]!, p[1]!);
      if (p.length === 6) c.quadraticCurveTo(p[2]!, p[3]!, p[4]!, p[5]!);
      else for (let i = 2; i < p.length; i += 2) c.lineTo(p[i]!, p[i + 1]!);
      c.stroke();
    };
    /** Brow from the nose side to the temple. */
    const brow = (inner: number, middle: number, outer: number, width = 9) =>
      line(width, -20, inner, 2, middle * 2 - (inner + outer) / 2, 25, outer);
    const round = (
      { rx = 24, ry = 29, iris = 17, pupil = 10, x = 0, y = 2, lid = 0, slant = 0, low = 0 } = {},
    ) => {
      c.save();
      c.beginPath();
      c.ellipse(0, 0, rx, ry, 0, 0, 7);
      c.fillStyle = WHITE;
      c.fill();
      c.clip();
      c.fillStyle = IRIS;
      c.beginPath();
      c.ellipse(x - 3, y, iris, iris * 1.2, 0, 0, 7);
      c.fill();
      c.fillStyle = "#a9652f";
      c.beginPath();
      c.ellipse(x - 3, y + iris * 0.55, iris * 0.62, iris * 0.5, 0, 0, 7);
      c.fill();
      c.fillStyle = DARK;
      c.beginPath();
      c.ellipse(x - 3, y, pupil, pupil * 1.2, 0, 0, 7);
      c.fill();
      c.fillStyle = "#fff";
      c.beginPath();
      c.ellipse(x - 3 - s * iris * 0.38, y - iris * 0.55, iris * 0.36, iris * 0.42, 0, 0, 7);
      c.ellipse(x - 3 + s * iris * 0.45, y + iris * 0.6, iris * 0.17, iris * 0.2, 0, 0, 7);
      c.fill();
      // A soft shadow under the lid gives the eye depth.
      c.fillStyle = "rgba(70,45,90,.28)";
      c.fillRect(-40, -40, 80, 40 - ry + lid + 8);
      c.restore();
      if (lid || low) {
        c.save();
        c.globalCompositeOperation = "destination-out";
        c.beginPath();
        c.moveTo(-40, -50);
        c.lineTo(-40, -ry + lid + slant);
        c.lineTo(40, -ry + lid - slant);
        c.lineTo(40, -50);
        if (low) c.rect(-40, ry - low, 80, 40);
        c.fill();
        c.restore();
      }
      const top = -ry + lid;
      if (lid) line(7, -rx * 0.94, top + slant * 0.6 + 2, 0, top - 4, rx * 1.02, top - slant * 0.6 + 2);
      else {
        c.lineWidth = 6.5;
        c.beginPath();
        c.ellipse(0, 1, rx, ry, 0, Math.PI * 1.06, Math.PI * 1.98);
        c.stroke();
      }
      // One lash at the outer corner.
      line(5, rx * 0.92, top + ry * 0.55 - (lid ? ry * 0.5 : 0), rx * 1.24, top + ry * 0.36 - (lid ? ry * 0.42 : 0));
      if (low) line(4, -rx * 0.7, ry - low, 0, ry - low - 5, rx * 0.75, ry - low);
    };
    switch (kind) {
      case "open": round(); brow(-41, -48, -40); break;
      case "left": round({ x: s * -9 }); brow(-41, -48, -40); break;
      case "right": round({ x: s * 9 }); brow(-41, -48, -40); break;
      case "half": round({ lid: 26 }); brow(-38, -45, -37); break;
      case "closed": line(7, -22, 4, 0, 16, 24, 3); brow(-36, -42, -34); break;
      case "happy": line(8.5, -23, 10, 0, -30, 24, 9); brow(-45, -54, -42); break;
      case "wink":
        if (s < 0) round(); else line(8.5, -23, 8, 0, -22, 24, 7);
        brow(-43, -51, -40);
        break;
      case "focus": round({ lid: 15, slant: 9, iris: 16 }); brow(-22, -36, -41, 11); break;
      case "effort": line(8.5, 20, -14, -14, 2, 20, 16, 20, 16); brow(-18, -30, -36, 11); break;
      case "shock": round({ rx: 27, ry: 34, iris: 10, pupil: 6, x: 3 }); brow(-49, -56, -47); break;
      case "sad": round({ lid: 9, slant: -7, y: 5 }); brow(-48, -44, -32); break;
      case "dizzy": {
        c.beginPath();
        c.ellipse(0, 0, 26, 30, 0, 0, 7);
        c.fillStyle = WHITE;
        c.fill();
        c.lineWidth = 5.5;
        c.stroke();
        c.beginPath();
        for (let a = 0; a < 15; a += 0.3) c.lineTo(Math.cos(a) * a * 1.35, Math.sin(a) * a * 1.5);
        c.lineWidth = 4.5;
        c.stroke();
        brow(-44, -44, -48);
      }
    }
    c.restore();
  }
  // The nose: a soft shade below and a small light on the tip.
  c.strokeStyle = "rgba(70,20,20,.5)";
  c.lineWidth = 4.5;
  c.lineCap = "round";
  c.beginPath();
  c.arc(128, 108, 9, 0.35, Math.PI - 0.35);
  c.stroke();
  c.fillStyle = "rgba(255,240,215,.36)";
  c.beginPath();
  c.ellipse(126, 105, 5, 6, 0, 0, 7);
  c.fill();
  // Warm cheeks, under every expression.
  c.globalCompositeOperation = "destination-over";
  for (const x of [50, 206]) {
    const blush = c.createRadialGradient(x, 116, 2, x, 116, 22);
    blush.addColorStop(0, "rgba(255,92,70,.3)");
    blush.addColorStop(1, "rgba(255,92,70,0)");
    c.fillStyle = blush;
    c.fillRect(x - 24, 92, 48, 36);
  }
  c.globalCompositeOperation = "source-over";
}

function paintMouth(c: CanvasRenderingContext2D, kind: Mouth) {
  c.translate(64, 25);
  c.lineCap = c.lineJoin = "round";
  c.strokeStyle = DARK;
  c.lineWidth = 6;
  const curve = (x0: number, y0: number, cx: number, cy: number, x1: number, y1: number) => {
    c.beginPath();
    c.moveTo(x0, y0);
    c.quadraticCurveTo(cx, cy, x1, y1);
    c.stroke();
  };
  /** An open mouth with teeth above and a tongue below. */
  const open = (path: () => void, teeth: number, tongue: number) => {
    c.beginPath();
    path();
    c.closePath();
    c.fillStyle = "#5c1222";
    c.fill();
    c.save();
    c.clip();
    c.fillStyle = WHITE;
    if (teeth) c.fillRect(-50, -40, 100, 40 + teeth);
    c.fillStyle = "#f0686a";
    c.beginPath();
    c.ellipse(0, tongue, 19, 12, 0, 0, 7);
    c.fill();
    c.restore();
    c.beginPath();
    path();
    c.closePath();
    c.stroke();
  };
  const bowl = (w: number, top: number, low: number) => () => {
    c.moveTo(-w, top);
    c.quadraticCurveTo(0, top + 7, w, top);
    c.bezierCurveTo(w - 2, low, -w + 2, low, -w, top);
  };
  switch (kind) {
    case "smile": curve(-30, -5, 0, 24, 30, -5); break;
    case "smirk": curve(-22, 4, 8, 17, 30, -9); break;
    case "firm": curve(-22, 3, 0, 9, 22, 1); break;
    case "frown": curve(-19, 12, 0, -7, 19, 12); break;
    case "grin": open(bowl(34, -11, 32), -2, 19); break;
    case "cheer": open(bowl(40, -17, 45), -7, 22); break;
    case "oh": open(() => c.ellipse(0, 4, 12, 14, 0, 0, 7), 0, 19); break;
    case "shout": open(() => c.ellipse(0, 4, 24, 23, 0, 0, 7), -9, 21); break;
    case "teeth": {
      c.beginPath();
      c.roundRect(-26, -9, 52, 23, 10);
      c.fillStyle = WHITE;
      c.fill();
      c.stroke();
      c.lineWidth = 2.5;
      for (const x of [-13, 0, 13]) curve(x, -8, x, 2, x, 13);
      curve(-25, 2, 0, 5, 25, 2);
      break;
    }
    case "wobble": {
      c.beginPath();
      for (let x = -24; x <= 24; x += 2) c.lineTo(x, 3 + 5 * Math.sin(x * 0.38));
      c.stroke();
      c.beginPath();
      c.ellipse(11, 13, 7, 10, 0, 0, 7);
      c.fillStyle = "#f0686a";
      c.fill();
      c.lineWidth = 3;
      c.stroke();
    }
  }
}

let picture: T.Texture | null = null;
/** The tests run without a page, and then there is no picture. */
export function facePicture(): T.Texture | null {
  if (picture || typeof document === "undefined") return picture;
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const c = canvas.getContext("2d")!;
  const cell = (x: number, y: number, w: number, h: number, draw: () => void) => {
    c.save();
    c.beginPath();
    c.rect(x + 2, y + 2, w - 4, h - 4);
    c.clip();
    c.translate(x, y);
    draw();
    c.restore();
  };
  EYES.forEach((kind, i) =>
    cell((i % EYE[2]) * EYE[0], Math.floor(i / EYE[2]) * EYE[1], EYE[0], EYE[1], () => paintEyes(c, kind)));
  MOUTHS.forEach((kind, i) =>
    cell((i % MOUTH[2]) * MOUTH[0], MOUTH_TOP + Math.floor(i / MOUTH[2]) * MOUTH[1], MOUTH[0], MOUTH[1], () => paintMouth(c, kind)));
  picture = new T.CanvasTexture(canvas);
  picture.colorSpace = T.SRGBColorSpace;
  picture.premultiplyAlpha = true;
  picture.anisotropy = 4;
  return picture;
}
