/**
 * Draws the app icon (the traveller on a stamp) and the sign-in email's picture from the doodles.
 *   node scripts/icons.mjs
 * Writes src/app/icon.png and apple-icon.png (Next links them), public/icons (the manifest) and public/email.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import sharp from "sharp"; // comes with Next

const root = fileURLToPath(new URL("..", import.meta.url));
const tokens = readFileSync(`${root}src/styles/leave/tokens.css`, "utf8");
const token = (name) => tokens.match(new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`, "i"))[1]; // the first is the light theme's
const GROUND = token("sticker-tomato-fill"), INK = token("sticker-tomato-ink"), PAPER = "#fbf8f1";

/** A doodle placed in a box; `fat` thickens its line so it holds up small. */
function doodle(name, x, y, w, h, fat = 0) {
  const svg = readFileSync(`${root}public/doodles/${name}.svg`, "utf8");
  const box = svg.match(/viewBox="([^"]+)"/)[1];
  const body = svg.match(/<svg[^>]*>([\s\S]*)<\/svg>/)[1]
    .replace(/ clip-path="[^"]*"|<defs>[\s\S]*?<\/defs>/g, "").replace(/#000000|#000|\bblack\b/g, INK);
  return `<svg x="${x}" y="${y}" width="${w}" height="${h}" viewBox="${box}" fill="none" overflow="visible"><g stroke="${INK}" stroke-width="${fat}" stroke-linejoin="round">${body}</g></svg>`;
}

/** The traveller's stamp, centred on 256,256: paper with holes punched along each edge. */
function stamp(fat = 0) {
  const w = 332, h = 392, x = 256 - w / 2, y = 256 - h / 2, across = 7, down = 8;
  const holes = [];
  for (let i = 0; i <= across; i++) holes.push([x + (w * i) / across, y], [x + (w * i) / across, y + h]);
  for (let i = 1; i < down; i++) holes.push([x, y + (h * i) / down], [x + w, y + (h * i) / down]);
  return `<g transform="rotate(-6 256 256)"><rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${PAPER}"/>`
    + holes.map(([cx, cy]) => `<circle cx="${cx}" cy="${cy}" r="17" fill="${GROUND}"/>`).join("")
    + `${doodle("traveller", 104, 84, 316, 336, fat)}</g>`;
}

const icon = ({ scale = 1, radius = 0, fat = 0 } = {}) => `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 512 512">
<rect width="512" height="512" rx="${radius}" fill="${GROUND}"/><g transform="translate(256 256) scale(${scale}) translate(-256 -256)">${stamp(fat)}</g></svg>`;

async function save(svg, path, width) {
  writeFileSync(root + path, await sharp(Buffer.from(svg)).resize(width).png({ palette: true, quality: 90 }).toBuffer());
  console.log(path);
}

await save(icon({ radius: 96, scale: 1.16, fat: 2 }), "src/app/icon.png", 96); // browser tab
await save(icon(), "src/app/apple-icon.png", 180); // iOS rounds the corners itself
await save(icon({ radius: 96 }), "public/icons/icon-192.png", 192);
await save(icon({ radius: 96 }), "public/icons/icon-512.png", 512);
await save(icon({ scale: 0.82 }), "public/icons/maskable-512.png", 512); // Android crops to a circle

// The email's picture: a flight path to the stamp, postmarked. Shown 560 wide.
await save(`<svg xmlns="http://www.w3.org/2000/svg" width="1120" height="440" viewBox="0 0 560 220"><rect width="560" height="220" fill="${GROUND}"/>
<path d="M36 176 C 110 176, 120 84, 214 92" fill="none" stroke="${INK}" stroke-width="3" stroke-linecap="round" stroke-dasharray="1 10"/><circle cx="36" cy="176" r="5" fill="${INK}"/>
${doodle("plane", 222, 48, 72, 64)}
<g transform="translate(356 8) scale(.4)">${stamp()}</g>${doodle("postmark", 318, 112, 96, 84)}</svg>`, "public/email/sign-in.png", 1120);
