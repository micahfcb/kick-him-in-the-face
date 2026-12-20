import * as T from "three";
import { teams } from "./cities.ts";

/** Stable player identity, shared by the mesh texture and compact roster art. */
export const kitNumber = (id: number) =>
  [7, 9, 10, 4, 17, 5, 11, 8, 3, 6, 12, 14, 15, 18, 21, 23][id % 16];

/** Shared print colors for the product illustration and the actual kit. */
export function kitInk(color: string) {
  const c = new T.Color(color);
  const luminance = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722;
  return luminance > 0.18 ? "#020712" : "#fffcf2";
}

// UVs wrap around the waist, with the seam at the front. Leave a white swatch
// for vertex-coloured skin, boots, trim and shorts on the same draw call.
export function kitPrint(id: number, color: string, accent: string) {
  if (typeof document === "undefined") return null;
  const c = document.createElement("canvas");
  c.width = id ? 256 : 1024;
  c.height = c.width / 2;
  const ctx = c.getContext("2d")!;
  ctx.fillStyle = "white";
  ctx.fillRect(0, 0, c.width, c.height);
  ctx.scale(c.width / 1024, c.height / 512);
  // Clip fabric art away from the neutral swatch, including pattern strokes.
  // Every untextured vertex samples the center of this reserved top strip.
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 512 * 0.07, 1024, 512 * 0.93);
  ctx.clip();
  ctx.translate(0, 512 * 0.07);
  ctx.scale(1, 0.93);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1024, 512);
  const print = kitInk(color);
  const border = print === "#020712" ? "#fffcf2" : "#091f37";
  // A woven two-tone chevron and narrow piped side panels.
  for (let y = -140; y < 560; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + 94);
    ctx.lineTo(512, y);
    ctx.lineTo(768, y + 94);
    ctx.lineTo(1024, y);
    ctx.strokeStyle = "rgba(20,22,46,.035)";
    ctx.lineWidth = 12;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,255,.055)";
    ctx.stroke();
  }
  // Narrow curved side gussets follow the two underarm seams. Broad panels
  // used to cross the back at low mesh resolution and looked like scraps.
  for (const side of [256, 768]) {
    ctx.beginPath();
    ctx.moveTo(side - 15, 0);
    ctx.bezierCurveTo(side - 31, 180, side - 23, 360, side - 14, 512);
    ctx.lineTo(side + 14, 512);
    ctx.bezierCurveTo(side + 23, 360, side + 31, 180, side + 15, 0);
    ctx.closePath();
    ctx.fillStyle = accent;
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = print;
    ctx.stroke();
  }
  // Custom shield with a star on the front of the kit.
  ctx.fillStyle = print;
  ctx.beginPath();
  ctx.moveTo(66, 114);
  ctx.lineTo(115, 114);
  ctx.lineTo(112, 151);
  ctx.lineTo(90, 166);
  ctx.lineTo(69, 151);
  ctx.fill();
  ctx.fillStyle = accent;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const angle = (i * Math.PI) / 5,
      radius = i % 2 ? 8 : 18;
    ctx.lineTo(90 + radius * Math.sin(angle), 137 - radius * Math.cos(angle));
  }
  ctx.fill();
  const team = teams.find((t) => t.color === color && t.accent === accent);
  ctx.textAlign = "center";
  ctx.font = "900 40px Arial, sans-serif";
  ctx.fillStyle = print;
  ctx.fillText((team?.name ?? "CITY").toUpperCase(), 512, 103, 245);
  ctx.lineJoin = "round";
  ctx.save();
  ctx.translate(512, 396);
  ctx.scale(0.78, 1);
  ctx.font = "1000 384px Arial, sans-serif";
  const number = String(kitNumber(id));
  ctx.lineWidth = 17;
  ctx.strokeStyle = border;
  ctx.strokeText(number, 0, 0, 332);
  ctx.fillStyle = print;
  ctx.fillText(number, 0, 0, 332);
  ctx.restore();
  ctx.fillStyle = accent;
  ctx.fillRect(0, 493, 1024, 19);
  ctx.fillStyle = print;
  ctx.fillRect(0, 488, 1024, 4);

  ctx.restore();

  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
