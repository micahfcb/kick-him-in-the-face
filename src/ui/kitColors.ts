// The same ink and numbers as kit.ts, without Three.js, so that the team screen
// can appear before the 3D code arrives. tests/kit.test.ts keeps them equal.
const numbers = [7, 9, 10, 4, 17, 5, 11, 8, 3, 6, 12, 14, 15, 18, 21, 23];
export const kitNumber = (id: number) => numbers[id % 16];

/** One sRGB channel, 0 to 255, as linear light. */
function linear(channel: number) {
  const c = channel / 255;
  return c < 0.04045 ? c * 0.0773993808 : (c * 0.9478672986 + 0.0521327014) ** 2.4;
}
export function kitInk(color: string) {
  const value = parseInt(color.slice(1), 16);
  const luminance =
    linear(value >> 16) * 0.2126 +
    linear((value >> 8) & 255) * 0.7152 +
    linear(value & 255) * 0.0722;
  return luminance > 0.18 ? "#020712" : "#fffcf2";
}
