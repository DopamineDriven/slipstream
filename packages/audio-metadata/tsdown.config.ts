import { relative } from "node:path";
import type { UserConfig } from "tsdown";
import { defineConfig } from "tsdown";


export default defineConfig(
  options =>
    ({
      ...options,
      entry: [
        "!src/services/automate-tsdown.ts",
        "!src/test/service.test.ts",
        "src/audio/base/index.ts",
        "src/audio/index.ts",
        "src/audio/mp3/index.ts",
        "src/audio/wav/index.ts",
        "src/index.ts",
        "src/types/index.ts"
      ],
      cwd: process.cwd(),
      target: ["esnext"],
      fixedExtension: false,
      dts: true,
      platform: "neutral",
      format: ["esm"],
      sourcemap: false,
      tsconfig: relative(process.cwd(), "tsconfig.json"),
      clean: true,
      outDir: "dist",
      unbundle: true
    }) satisfies UserConfig
);
