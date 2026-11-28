// Builds public/vendor/three.min.js — a tree-shaken, minified ES module that
// contains only the parts of three.js the AI core uses. The output is
// committed, so deployments need no build step. Re-run after upgrading three:
//   npm run build:vendor
import { build } from "esbuild";
import { mkdir, writeFile, rm } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const entry = path.join(root, "scripts", ".three-entry.mjs");
const out = path.join(root, "public", "vendor", "three.min.js");

const names = [
  "AdditiveBlending",
  "BufferAttribute",
  "BufferGeometry",
  "Color",
  "DoubleSide",
  "Group",
  "IcosahedronGeometry",
  "Line",
  "LineSegments",
  "MathUtils",
  "Mesh",
  "PerspectiveCamera",
  "PlaneGeometry",
  "Points",
  "RingGeometry",
  "Scene",
  "ShaderMaterial",
  "Vector2",
  "Vector3",
  "WebGLRenderer",
  "WireframeGeometry",
];

await writeFile(entry, `export { ${names.join(", ")} } from "three";\n`);
await mkdir(path.dirname(out), { recursive: true });
try {
  await build({
    entryPoints: [entry],
    bundle: true,
    format: "esm",
    minify: true,
    target: ["es2020", "safari15"],
    legalComments: "inline",
    outfile: out,
    logLevel: "info",
  });
} finally {
  await rm(entry, { force: true });
}
