import fs from "node:fs/promises";
import path from "node:path";

// Astro copies public/ verbatim. Only generated derivatives may be published.
const directory = "dist/photos";
for (const entry of await fs.readdir(directory, { withFileTypes: true })) {
  if (entry.name === "_resized" && entry.isDirectory()) continue;
  await fs.rm(path.join(directory, entry.name), {
    recursive: true,
    force: true,
  });
}
