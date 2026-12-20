import fs from "node:fs/promises";
import path from "node:path";
import { createHash } from "node:crypto";
import sharp from "sharp";

const root = "public/photos";
const manifestPath = "assets/photo-manifest.json";
const previousManifest = JSON.parse(
  await fs.readFile(manifestPath, "utf8").catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return "{}";
  }),
);
const manifest = {};
const derivatives = new Set();
// Reuse identical outputs so builds do not rewrite already processed photos.
async function writeIfChanged(file, buffer) {
  const existing = await fs.readFile(file).catch((error) => {
    if (error.code !== "ENOENT") throw error;
    return null;
  });
  if (existing?.equals(buffer)) return;
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, buffer);
}
async function removeStaleDerivatives(directory) {
  for (const entry of await fs
    .readdir(directory, { withFileTypes: true })
    .catch((error) => {
      if (error.code !== "ENOENT") throw error;
      return [];
    })) {
    const file = path.join(directory, entry.name);
    if (entry.isDirectory()) await removeStaleDerivatives(file);
    else if (!derivatives.has(file)) await fs.unlink(file);
  }
}
const hash = (buffer) => createHash("sha256").update(buffer).digest("hex");
function checkSize(buffer, name) {
  if (buffer.length > 1048576)
    throw new Error(
      `${name} は処理後も1MiBを超えています。写真を小さくしてください。`,
    );
}
async function walk(directory) {
  for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
    if (entry.name === "_resized") continue;
    const source = path.join(directory, entry.name);
    if (entry.isDirectory()) {
      await walk(source);
    } else if (/\.(jpe?g|png|webp)$/i.test(source)) {
      let buffer = await fs.readFile(source);
      if (previousManifest[source]?.sha256 !== hash(buffer)) {
        let image = sharp(buffer)
          .rotate()
          .resize({
            width: 1600,
            height: 1600,
            fit: "inside",
            withoutEnlargement: true,
          })
          .toColourspace("srgb");
        // Sharp strips metadata by default, including Exif/GPS and ICC.
        if (/\.jpe?g$/i.test(source)) image = image.jpeg({ quality: 80 });
        buffer = await image.toBuffer();
        checkSize(buffer, source);
        await writeIfChanged(source, buffer);
      }
      checkSize(buffer, source);
      manifest[source] = { version: 1, sha256: hash(buffer) };
      const relative = path.relative(root, source);
      for (const width of [800, 1200, 1600]) {
        const output = `${root}/_resized/${width}/${relative}.webp`;
        const derivative = await sharp(buffer)
          .rotate()
          .resize({ width, withoutEnlargement: true })
          .webp({ quality: 80 })
          .toBuffer();
        checkSize(derivative, output);
        derivatives.add(output);
        await writeIfChanged(output, derivative);
      }
    }
  }
}
await fs.mkdir(root, { recursive: true });
await walk(root);
await removeStaleDerivatives(`${root}/_resized`);
await fs.mkdir(path.dirname(manifestPath), { recursive: true });
await fs.writeFile(manifestPath, JSON.stringify(manifest, null, 2) + "\n");
