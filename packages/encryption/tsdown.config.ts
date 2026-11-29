import { relative } from "node:path";
import type { UserConfig } from "tsdown";
import { defineConfig } from "tsdown";


export default defineConfig(
  options =>
    ({
      ...options,
      entry: [
        "src/index.ts",
        "src/encryption/index.ts",
        "src/types/index.ts",
        "!src/test/**",
        "!src/service/**"
      ],
      cwd: process.cwd(),
      target: ["node26"],
      dts: true,
      fixedExtension: false,
      watch: process.env.NODE_ENV === "development",
      format: ["esm"],
      sourcemap: false,
      tsconfig: relative(process.cwd(), "tsconfig.json"),
      clean: true,
      outDir: "dist",
      unbundle: true
    }) satisfies UserConfig
);
