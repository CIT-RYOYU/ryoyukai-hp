import { spawnSync } from "node:child_process";
import { validate } from "./validate.mjs";
const mode = process.argv[2];
process.env.PREVIEW = mode === "production" ? "0" : "1";
try {
  validate(process.env.PREVIEW === "1");
} catch (e) {
  console.error(e.message);
  process.exit(1);
}
for (const args of [
  ["scripts/photos.mjs"],
  [
    "node_modules/astro/bin/astro.mjs",
    mode === "dev" ? "dev" : "build",
    ...process.argv.slice(3),
  ],
]) {
  const result = spawnSync(process.execPath, args, {
    stdio: "inherit",
    env: process.env,
  });
  if (result.status !== 0) process.exit(result.status ?? 1);
}

if (mode !== "dev") {
  const result = spawnSync(
    process.execPath,
    ["scripts/clean-built-photos.mjs"],
    { stdio: "inherit", env: process.env },
  );
  if (result.status !== 0) process.exit(result.status ?? 1);
}
