import * as T from "three";
import { teams } from "./cities.ts";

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
  ctx.translate(0, 512 * 0.07);
  ctx.scale(1, 0.93);
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1024, 512);
  const ink = new T.Color(color);
  const light = ink.r * 0.21 + ink.g * 0.72 + ink.b * 0.07 > 0.52;
  const print = light ? "#091f37" : "#fffcf2";
  const border = light ? "#fff" : "#162139";
  // A woven two-tone chevron and narrow piped side panels.
  for (let y = -140; y < 560; y += 48) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(256, y + 94);
    ctx.lineTo(512, y);
    ctx.lineTo(768, y + 94);
    ctx.lineTo(1024, y);
    ctx.strokeStyle = "rgba(20,22,46,.062)";
    ctx.lineWidth = 20;
    ctx.stroke();
    ctx.lineWidth = 3;
    ctx.strokeStyle = "rgba(255,255,255,.09)";
    ctx.stroke();
  }
  for (const sign of [-1, 1]) {
    ctx.save();
    ctx.translate(512, 0);
    ctx.scale(sign, 1);
    ctx.fillStyle = accent;
    ctx.beginPath();
    ctx.moveTo(210, 0);
    ctx.bezierCurveTo(158, 130, 220, 338, 193, 512);
    ctx.lineTo(305, 512);
    ctx.lineTo(305, 0);
    ctx.fill();
    ctx.lineWidth = 6;
    ctx.strokeStyle = print;
    ctx.stroke();
    ctx.restore();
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
  const number = String([7, 9, 10, 4, 17, 5, 11, 8][id % 8]);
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

  const map = new T.CanvasTexture(c);
  map.colorSpace = T.SRGBColorSpace;
  return map;
}
