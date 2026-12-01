// Cache-busting for GitHub Pages: phones keep scripts and styles cached for a
// while, so every local import and asset link carries ?v=<version>.
//   npm run bump            → new version from the current time
//   npm run bump -- 2.1.0   → a version of your choice
import { readFile, readdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const version = process.argv[2] || new Date().toISOString().replace(/\D/g, "").slice(0, 12);
const jsFiles = (await readdir(path.join(root, "js"))).filter((f) => f.endsWith(".js")).map((f) => path.join("js", f));
const files = ["index.html", "words.html", ...jsFiles];

let changed = 0;
for (const rel of files) {
  const file = path.join(root, rel);
  const before = await readFile(file, "utf8");
  const after = before
    // static and dynamic imports of sibling modules: "./name.js" or "./name.js?v=..."
    .replace(/(["'])\.\/([\w-]+)\.js(?:\?v=[\w.-]+)?\1/g, (_, q, name) => `${q}./${name}.js?v=${version}${q}`)
    // page assets: css/*.css and js/*.js in HTML
    .replace(/(href|src)="((?:css|js)\/[\w-]+\.(?:css|js))(?:\?v=[\w.-]+)?"/g, (_, attr, url) => `${attr}="${url}?v=${version}"`);
  if (after !== before) {
    await writeFile(file, after);
    changed++;
  }
}
console.log(`version ${version}: updated ${changed} file(s)`);
