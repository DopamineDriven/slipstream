import { RangedSpecs } from "@/range/index.ts";

/**
 * pnpm tsx src/test/ranged-specs.ts --url <cdnUrl>
 */

const url = process.argv[3];
if (process.argv[2] === "--url" && url) {
  const found = await new RangedSpecs().specs(url);
  console.dir(found, { depth: 6, maxArrayLength: 6 });
}
