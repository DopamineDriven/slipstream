import { relative } from "node:path";
import type { UserConfig } from "tsdown";
import { defineConfig } from "tsdown";


export default defineConfig(
  options =>
    ({
      ...options,
      entry: [
        "src/index.ts",
        "src/context/index.ts",
        "src/service/index.ts",
        "src/service/types.ts",
        "src/pubsub/channels.ts",
        "src/pubsub/enhanced-client.ts",
        "src/pubsub/extended-events.ts",
        "!src/test/**"
      ],
      target: ["node26"],
      dts: true,
      unbundle: true,
      fixedExtension: false,
      watch: process.env.NODE_ENV === "development",
      format: ["esm"],
      cwd: process.cwd(),
      sourcemap: false,
      tsconfig: relative(process.cwd(), "tsconfig.json"),
      clean: true,
      outDir: "dist"
    }) satisfies UserConfig
);
