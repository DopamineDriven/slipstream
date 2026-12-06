import { Fs } from "@d0paminedriven/fs";

const fs = new Fs(process.cwd());

const readDir = (env: "dev" | "prod") =>
  fs
    .readDir(
      fs.absPath([
        `/Users/andrew/dev/aic/slipstream/packages/db/src/test/__out__/att/${env}/nrr6h4r4480f6kviycyo1zhf`
      ]),
      { recursive: true }
    )
    .filter((t) => t.lastIndexOf(".") !== -1)
    .filter((t) => t.endsWith(".png"))
    .map((t) => {
      return `/Users/andrew/dev/aic/slipstream/packages/db/src/test/__out__/att/${env}/nrr6h4r4480f6kviycyo1zhf/${t}`.replace(
        ".png",
        ".json"
      );
    });

const reader = (files: string[], withXMP = false) => {
  const arr = Array.of<[string, number]>();
  for (const f of files) {
    const s = JSON.parse<Probe>(
      fs.fileToBuffer(fs.absPath([f])).toString("utf-8")
    );
    if (s.facts.image.orientation !== null) {
      arr.push([f, s.facts.image.orientation]);
    }
    if (
      withXMP &&
      !s.facts.image.orientation &&
      s.facts.image.xmp?.orientation
    ) {
      arr.push([f, Number.parseInt(s.facts.image.xmp.orientation, 10)]);
    }
  }
  return arr;
};

const readXmp = (files: string[]) => {
  const arr = Array.of<[string, object]>();
  for (const f of files) {
    const s = JSON.parse<Probe>(
      fs.fileToBuffer(fs.absPath([f])).toString("utf-8")
    );
    if (s.facts.image.xmp !== null) {
      arr.push([f, s.facts.image.xmp]);
    }
  }
  return arr;
};

function narrow(s: string) {
  return s === "dev" || s === "prod";
}
const a = (n: number) => process.argv[n];

const [a3, a5, a7] = [a(3), a(5), a(7)];

if (a3 === "orientation" && a5 && narrow(a5)) {
  const o = a7
    ? a7 === "true"
      ? reader(readDir(a5), true)
      : a7 === "false"
        ? reader(readDir(a5), false)
        : reader(readDir(a5))
    : reader(readDir(a5));
  console.log(o);
  const sLength = readDir(a5).length;
  const mLength = o.length;
  const percent = ((mLength / sLength) * 100).toPrecision(5).concat("%");
  console.log(sLength);
  console.log(mLength);
  console.log(percent);
}
if (a3 === "xmp" && a5 && narrow(a5)) {
  const o = readXmp(readDir(a5));
  console.log(o);
  const sLength = readDir(a5).length;
  const mLength = o.length;
  const percent = ((mLength / sLength) * 100).toPrecision(5).concat("%");
  console.log(sLength);
  console.log(mLength);
  console.log(percent);
}

export type PngText = {
  kind: string;
  keyword: string;
  text: string;
};
export type PngXMP = {
  toolkit: string | null;
  creatorTool: string | null;
  createDate: string | null;
  modifyDate: string | null;
  metadataDate: string | null;
  documentId: string | null;
  instanceId: string | null;
  originalDocumentId: string | null;
  creator: string | null;
  title: string | null;
  description: string | null;
  format: string | null;
  rights: string | null;
  colorMode: string | null;
  iccProfile: string | null;
  dateTimeOriginal: string | null;
  orientation: string | null;
  producer: string | null;
};
export type DPI = {
  x: number;
  y: number;
};
export type ICC = {
  description: string;
  version: string;
  class: string;
  dataColorSpace: string;
  connectionSpace: string;
  cmm: string;
  manufacturer: string;
  created: string;
};
export type Probe = {
  mime: string;
  topLevel: string;
  ext: string;
  parser: string | null;
  evidence: string;
  retry: number | null;
  needs: string | null;
  warnings: string[] | never[];
  facts: {
    type: string;
    image: {
      width: number;
      height: number;
      frames: number;
      animated: boolean;
      hasAlpha: boolean;
      orientation: number | null;
      aspectRatio: number;
      colorModel: string;
      colorSpace: string;
      iccProfile: string | null;
      exifDateTimeOriginal: string | null;
      cameraMake: string | null;
      cameraModel: string | null;
      lensModel: string | null;
      gpsLat: number | null;
      gpsLon: number | null;
      icc: ICC | null;
      xmp: PngXMP | null;
      detail: {
        type: string;
        png: {
          bitDepth: number;
          colorType: number;
          interlaced: boolean;
          dpi: DPI | null;
          pixelAspectRatio: number;
          gamma: string | number | null;
          loopCount: number | null;
          text: PngText[] | never[];
          modificationTime: string | null;
        };
      };
    };
  };
};
