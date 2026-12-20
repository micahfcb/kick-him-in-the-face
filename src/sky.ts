import type { Weather } from "./field.ts";

/** Painted once per venue: broad cloud silhouettes remain readable on a tablet. */
export function drawSky(
  ctx: CanvasRenderingContext2D,
  colors: string[],
  weather: Weather,
  city: number,
) {
  const sunset = weather === "sunset";
  const storm = weather === "rain";
  const snow = weather === "snow";
  const palette = sunset
    ? ["#545a9e", "#f2b7a5", "#ffe2ad"]
    : storm
      ? ["#324f7a", "#94b5c8", "#cadbdc"]
      : snow
        ? ["#618cb1", "#b8d9e4", "#e8f0e8"]
        : ["#1068a5", "#8bc9df", "#e0eee0"];
  // The scene samples this swatch for its distant atmospheric fog.
  colors[1] = palette[1]!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 350);
  gradient.addColorStop(0, palette[0]!);
  gradient.addColorStop(0.62, palette[1]!);
  gradient.addColorStop(1, palette[2]!);
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 1024, 512);
  const glow = ctx.createRadialGradient(230, 173, 8, 230, 173, 205);
  glow.addColorStop(0, sunset ? "#ffe7b9b8" : "#fff9d64a");
  glow.addColorStop(1, "#fff8dc00");
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, 1024, 350);
  let seed = (city + 31) * 7933;
  const rand = () => {
    seed = (Math.imul(seed, 1664525) + 1013904223) | 0;
    return (seed >>> 0) / 4294967296;
  };
  // Each cloud is one continuous silhouette, with three deliberate cel tones.
  // A narrow warm top edge and cool flat base suggest hand-inked animation cels.
  function cloud(x: number, y: number, w: number, h: number) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(w, h);
    const peak = -0.19 + rand() * 0.4;
    const lift = 0.72 + rand() * 0.48;
    const shoulder = 0.42 + rand() * 0.35;
    const shape = () => {
      ctx.beginPath();
      ctx.moveTo(-0.58, 0.15);
      ctx.bezierCurveTo(-0.75, 0.08, -0.49, -0.13, -0.39, -0.1);
      ctx.bezierCurveTo(
        -0.47,
        -shoulder,
        peak - 0.19,
        -0.49,
        peak - 0.14,
        -0.27,
      );
      ctx.bezierCurveTo(
        peak - 0.22,
        -lift,
        peak + 0.2,
        -lift,
        peak + 0.22,
        -0.29,
      );
      ctx.bezierCurveTo(0.47, -0.45, 0.64, -0.2, 0.48, -0.03);
      ctx.bezierCurveTo(0.71, -0.1, 0.7, 0.12, 0.89, 0.15);
      ctx.bezierCurveTo(0.65, 0.29, 0.26, 0.17, 0.05, 0.26);
      ctx.bezierCurveTo(-0.19, 0.34, -0.36, 0.18, -0.58, 0.15);
      ctx.closePath();
    };
    shape();
    ctx.fillStyle = storm
      ? "#758fa9"
      : sunset
        ? "#d399ac"
        : snow
          ? "#b5cbdc"
          : "#a5cbdc";
    ctx.fill();
    ctx.save();
    shape();
    ctx.clip();
    ctx.translate(-0.025, -0.09);
    shape();
    ctx.fillStyle = storm ? "#bed1d7" : sunset ? "#ffe4c8" : "#fffbed";
    ctx.fill();
    ctx.translate(0.12, 0.21);
    shape();
    ctx.fillStyle = storm ? "#98afbf" : sunset ? "#efbbc1" : "#d9e9e8";
    ctx.fill();
    // Small internal scallops describe volume without noisy outlines.
    ctx.beginPath();
    ctx.moveTo(-0.35, -0.08);
    ctx.bezierCurveTo(-0.28, -0.26, -0.13, -0.21, -0.11, -0.11);
    ctx.bezierCurveTo(0.01, -0.26, 0.12, -0.16, 0.14, -0.08);
    ctx.lineWidth = 0.018;
    ctx.strokeStyle = storm ? "#6987a14d" : "#668fa12b";
    ctx.stroke();
    ctx.restore();
    ctx.restore();
  }
  // Distant clouds have low contrast; the two foreground banks frame the skyline.
  ctx.globalAlpha = 0.62;
  for (let i = 0; i < 12; i++) {
    cloud(i * 94 - 25, 203 + rand() * 25, 95 + rand() * 95, 18 + rand() * 18);
  }
  ctx.globalAlpha = 1;
  const banks = [
    [-70, 96, 380, 108],
    [161, 127, 146, 40],
    [464, 45, 259, 118],
    [635, 99, 118, 35],
    [1041, 111, 349, 85],
  ];
  for (const [x, y, w, h] of banks) {
    cloud(x! + rand() * 24, y! + rand() * 12, w!, h!);
  }
  if (!storm) {
    // Signature graphic: distant wind ribbons, almost lost in the sunlit haze.
    ctx.strokeStyle = sunset ? "#ffefd45c" : "#e5f5ef66";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(235, 19);
    ctx.bezierCurveTo(340, 2, 418, 66, 601, 27);
    ctx.moveTo(693, 68);
    ctx.bezierCurveTo(784, 55, 778, 40, 896, 43);
    ctx.moveTo(711, 74);
    ctx.bezierCurveTo(783, 69, 822, 53, 851, 56);
    ctx.stroke();
  }
}
