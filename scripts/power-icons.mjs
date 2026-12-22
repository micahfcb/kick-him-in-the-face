// Writes src/scene/action-icons.ts, the match's copy of the power pictures.
// Run: npm run power-icons (after any change to src/PowerIcon.tsx).
//
// The match paints the pictures on a canvas, which cannot draw React elements.
// So this script renders each icon and stores its shapes as data. A test
// compares the two files.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createServer } from "vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const server = await createServer({
  root,
  configFile: false,
  cacheDir: join(tmpdir(), "kick-him-in-the-face-icons"),
  server: { middlewareMode: true, ws: false },
  appType: "custom",
  logLevel: "error",
  optimizeDeps: { noDiscovery: true },
});
const tones = {},
  art = {};
try {
  const { PowerIcon } = await server.ssrLoadModule("/src/PowerIcon.tsx");
  const { powers } = await server.ssrLoadModule("/src/game.ts");
  for (const { id } of powers) {
    const svg = renderToStaticMarkup(createElement(PowerIcon, { name: id }));
    art[id] = shapes(svg.slice(svg.indexOf("sticker-art")), gradients(svg));
  }
} finally {
  await server.close();
}

/** Names of the gradients by the `url(#…)` that uses them. */
function gradients(svg) {
  const names = {};
  for (const [, id, body] of svg.matchAll(
    /<linearGradient id="([^"]+)"[^>]*>(.*?)<\/linearGradient>/g,
  )) {
    const stops = [...body.matchAll(/stop-color="([^"]+)"/g)].map((m) => m[1]);
    const name = id.match(/(gold|orange|pink|red|blue|cyan|teal|mint|purple|white)$/)[1];
    names[`url(#${id})`] = name;
    tones[name] = [stops[0], stops[1], stops[3]];
  }
  return names;
}

/** Every shape as [path, fill, stroke, line class, move]. */
function shapes(svg, names) {
  return [...svg.matchAll(/<(path|circle|ellipse)\s([^>]*?)\/?>/g)].map(
    ([, tag, attributes]) => {
      const get = (key) =>
        attributes.match(new RegExp(`(?:^|\\s)${key}="([^"]*)"`))?.[1];
      let d = get("d");
      if (tag !== "path") {
        const rx = +(get("r") ?? get("rx")),
          ry = +(get("r") ?? get("ry"));
        d = `M${+get("cx") - rx} ${get("cy")}a${rx} ${ry} 0 1 0 ${2 * rx} 0a${rx} ${ry} 0 1 0 ${-2 * rx} 0Z`;
      }
      const paint = (key) => names[get(key)] ?? get(key) ?? "";
      const move = get("transform")
        ?.match(/translate\(([-\d.]+) ([-\d.]+)\) scale\(([-\d.]+)\)/)
        ?.slice(1)
        .map((n) => +(+n).toFixed(3));
      const row = [d.replace(/\s+/g, " "), paint("fill"), paint("stroke"), get("class") ?? "", move ?? ""];
      while (row.length > 1 && !row[row.length - 1]) row.pop();
      return row;
    },
  );
}

const rows = Object.entries(art).map(
  ([id, list]) =>
    `  ${id}: [\n${list.map((row) => `    ${JSON.stringify(row)},`).join("\n")}\n  ],`,
);
const file = join(root, "src/scene/action-icons.ts");
writeFileSync(
  file,
  `/** The pictures of the powers for the match, in a 64 by 64 square. They are the
 * shapes of src/PowerIcon.tsx, written as data because a canvas cannot draw
 * React elements; a test compares the two.
 * Generated: change the icons there, then run \`npm run power-icons\`. */
type Stroke = [path: string, fill?: string, stroke?: string, line?: string, move?: number[]];
/** Light, middle and shade. */
export const TONES: Record<string, string[]> = ${JSON.stringify(tones)};
export const POWER_ART: Record<string, Stroke[]> = {
${rows.join("\n")}
};
`,
);
console.log(`Wrote ${file} with ${rows.length} icons`);
