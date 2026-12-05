import { Fs } from "@d0paminedriven/fs";

export class TsDownAuto {
  constructor(protected fs: Fs) {}

  private exclusion(s: string) {
    return (
      s === "src/services/automate-tsdown.ts" ||
      s === "src/test/service.test.ts"
    );
  }
  private fileArr() {
    return this.fs
      .readDir("src", { recursive: true })
      .filter(t => t.lastIndexOf(".") !== -1).filter((t) => !t.endsWith("json"))
      .map(v => `src/${v}`)
      .map(t => (this.exclusion(t) ? `!${t}` : t))
      .sort((a, b) => a.localeCompare(b) - b.localeCompare(a));
  }

  public exe() {
    const o = this.fileArr();
    this.fs.withWs("tsdown.config.ts", this.config(o));
  }

  private config(arr: string[]) {
    const toStr = JSON.stringify(arr, null, 2);
    // prettier-ignore
    return `import { relative } from "node:path";
import type { UserConfig } from "tsdown";
import { defineConfig } from "tsdown";

export default defineConfig(
  options =>
    ({
      ...options,
      entry: ${toStr},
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
` as const;
  }
}

if (process.argv[3] === "gen") {
  const fs = new Fs(process.cwd());
  const ts = new TsDownAuto(fs);
  ts.exe();
}
