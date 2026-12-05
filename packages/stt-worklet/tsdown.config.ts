import { relative } from "node:path";
import type { UserConfig } from "tsdown";
import { defineConfig } from "tsdown";


export default defineConfig(
  options =>
    ({
      ...options,
      entry: [
        "!src/services/automate-tsdown.ts",
        "src/index.ts",
        "src/worklet.ts",
        "src/types/index.ts",
        "src/bin/cli.ts"
      ],
      copy: [
        {
          from: "src/types/audioworklet.d.ts",
          to: "dist/types"
        }
      ],
      cwd: process.cwd(),
      target: ["esnext"],
      fixedExtension: false,
      dts: true,
      format: ["esm"],
      sourcemap: false,
      tsconfig: relative(process.cwd(), "tsconfig.json"),
      clean: true,
      outDir: "dist",
      unbundle: true
    }) satisfies UserConfig
);
