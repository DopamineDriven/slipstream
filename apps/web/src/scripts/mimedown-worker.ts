import { copyFile, mkdir } from "node:fs/promises";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";

const require = createRequire(import.meta.url);
const dist = dirname(require.resolve("@d0paminedriven/mimedown-wasm/worker"));
const target = new URL("../../public/workers/mimedown/", import.meta.url);
await mkdir(target, { recursive: true });
await Promise.all(
  ["worker.js", "worker.wasm"].map(name =>
    copyFile(join(dist, name), new URL(name, target))
  )
);
