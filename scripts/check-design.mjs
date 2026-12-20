import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const master = readFileSync(
  new URL("../design-system/nyaypath/MASTER.md", import.meta.url),
  "utf8",
);
const colors = Object.fromEntries(
  [
    ...master.matchAll(
      /\x60(#[0-9A-F]{6})\x60\s*\|\s*\x60--color-([a-z-]+)\x60/gi,
    ),
  ].map(([, hex, name]) => [name, hex]),
);
function luminance(name) {
  assert.ok(colors[name], "Missing token " + name);
  const [r, g, b] = colors[name]
    .slice(1)
    .match(/../g)
    .map((pair) => parseInt(pair, 16) / 255)
    .map((n) => (n <= 0.04045 ? n / 12.92 : ((n + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const pairs = [
  ["foreground", "background"],
  ["card-foreground", "card"],
  ["primary", "card"],
  ["on-primary", "primary"],
  ["on-secondary", "secondary"],
  ["on-accent", "accent"],
  ["muted-foreground", "muted"],
  ["on-destructive", "destructive"],
  ["accent", "card"],
  ["ring", "background"],
];
for (const [ink, paper] of pairs) {
  const a = luminance(ink),
    b = luminance(paper);
  const ratio = (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
  assert.ok(ratio >= 4.5, ink + " on " + paper + " has insufficient contrast");
}
for (const [family, subset] of [
  ["eb-garamond", "latin"],
  ["lato", "latin"],
  ...["devanagari", "tamil", "telugu", "kannada", "bengali", "malayalam"].map(
    (s) => ["noto-sans-" + s, s],
  ),
]) {
  const font = readFileSync(
    "node_modules/@fontsource/" +
      family +
      "/files/" +
      family +
      "-" +
      subset +
      "-400-normal.woff2",
  );
  assert.equal(font.toString("ascii", 0, 4), "wOF2");
}
console.log("OK  ", pairs.length, "color pairs and eight local font families");
