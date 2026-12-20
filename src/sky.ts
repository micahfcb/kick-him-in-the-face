import type { Weather } from "./field.ts";

// Small, seed-stable cloud texture painted once for each venue. Layered noise
// and a side-lit horizon keep sky detail away from the action on the ground.
export function drawSky(
  ctx: CanvasRenderingContext2D,
  colors: string[],
  weather: Weather,
  city: number,
) {
  const gradient = ctx.createLinearGradient(0, 0, 0, 260);
  gradient.addColorStop(0, colors[0]);
  gradient.addColorStop(0.66, colors[1]);
  gradient.addColorStop(1, colors[2]);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  const texture = document.createElement("canvas");
  texture.width = 512;
  texture.height = 128;
  const small = texture.getContext("2d")!;
  const cloud = small.createImageData(512, 128);
  let seed = (city + 31) * 7933;
  const values = Float32Array.from({ length: 128 * 128 }, () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  });
  function noise(x: number, y: number) {
    const i = Math.floor(x),
      j = Math.floor(y);
    const t = x - i,
      u = y - j;
    const a = t * t * (3 - 2 * t),
      b = u * u * (3 - 2 * u);
    const l = i & 127,
      r = (i + 1) & 127,
      s = (j & 127) << 7,
      v = ((j + 1) & 127) << 7;
    return (
      (1 - b) * (values[l + s] * (1 - a) + values[r + s] * a) +
      b * (values[l + v] * (1 - a) + values[r + v] * a)
    );
  }
  const overcast = weather === "rain" || weather === "snow";
  const sunset = weather === "sunset";
  for (let y = 0; y < 128; y++)
    for (let x = 0; x < 512; x++) {
      const offset = (x + 512 * y) * 4;
      let v = 0;
      for (let scale = 1; scale <= 16; scale *= 2) {
        v += noise(x * scale * 0.015, (y + x * 0.022) * scale * 0.048) / scale;
      }
      const cover = Math.min(
        1,
        Math.max(0, (v - (overcast ? 0.64 : 0.91)) * 1.9),
      );
      const shade = Math.max(0, v - 1) * (overcast ? 142 : 46);
      cloud.data[offset] = 255 - shade;
      cloud.data[offset + 1] = (sunset ? 201 : 252) - shade;
      cloud.data[offset + 2] = (sunset ? 177 : 255) - shade;
      cloud.data[offset + 3] =
        cover * (overcast ? 134 : 115) * Math.max(0, 1 - y / 120);
    }
  small.putImageData(cloud, 0, 0);
  ctx.drawImage(texture, 0, 0, 1024, 256);
  const haze = ctx.createRadialGradient(230, 144, 3, 230, 144, 270);
  haze.addColorStop(0, sunset ? "#ffedbfe5" : "#fff8e84f");
  haze.addColorStop(1, "#fffbdc00");
  ctx.fillStyle = haze;
  ctx.fillRect(0, 0, 1024, 512);
}
