import { Fs } from "@d0paminedriven/fs";
import { asciiEpimer, isValidSymbol } from "@d0paminedriven/type-utils";

const fs = new Fs(process.cwd());

const readIt = fs
  .fileToBuffer(fs.absPath([process.cwd(), ".env"]))
  .toString("utf-8");

const splitIt = readIt
  .split(`\n`)
  .filter(v => !v.startsWith("#"))
  .filter(v => v.length > 1)
  .filter(v => v.lastIndexOf("=") !== -1);

function toKeyVal(splitIt: string[]) {
  const arr = Array.of<[string, string]>();
  for (const x of splitIt) {
    let o = 0;
    for (const [i, xx] of x.split("").entries()) {
      if (!isValidSymbol(xx)) continue;
      const toNum = asciiEpimer(xx);
      if (toNum === 61) {
        o = i;
        break;
      } else {
        continue;
      }
    }
    const [key, val] = [x.slice(0, o), x.slice(o + 1)];
    arr.push([key, val]);
  }
  return arr;
}

console.log(toKeyVal(splitIt));
