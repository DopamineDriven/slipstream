import { createReadStream } from "fs";
import type { Specs, Waveform, WhyNot } from "@d0paminedriven/mimedown";
import { BaseService } from "@/test/base.ts";
import { Fs } from "@d0paminedriven/fs";
import { MimeDown } from "@d0paminedriven/mimedown";

const fs = new Fs(process.cwd());

type WaveformToJsonRT = {
  sampleRate: number;
  channelCount: number;
  frameCount: number;
  durationMs: number;
  peakCount: number;
  envelope: Float32Array;
  gapless: boolean;
  skippedPackets: number;
  boundaries: number[];
  channels: {
    min: number[];
    max: number[];
    peak: number[];
    rms: number[];
  }[];
};

export class Testing extends BaseService {
  constructor(protected fs: Fs) {
    super();
  }
  public waveformToJson({ boundaries, channels, ...rest }: Waveform) {
    return {
      ...rest,
      boundaries: Array.from(boundaries),
      channels: channels.map(({ min, max, peak, rms }) => ({
        min: Array.from(min),
        max: Array.from(max),
        peak: Array.from(peak),
        rms: Array.from(rms)
      }))
    };
  }
  async extraction(
    cdnUrl:
      | `https://assets-dev.aicoalesce.com/${string}`
      | `https://assets.aicoalesce.com/${string}`
  ) {
    const fileNameWithExt = this.getFileNameWithExt(cdnUrl),
      fileNameSansExt = fileNameWithExt.slice(
        0,
        fileNameWithExt.lastIndexOf(".")
      ),
      ext = fileNameWithExt.slice(fileNameWithExt.lastIndexOf(".") + 1),
      tmpName = this.fs.uniqueTmpName(fileNameSansExt, ext),
      tmpNameSansExt = tmpName.slice(0, tmpName.lastIndexOf(".")),
      absPathTmp = this.fs.absPath([`/tmp/${tmpNameSansExt}`]);

    try {
      await this.fs.fetchRemoteWriteLocalLargeFiles(
        cdnUrl,
        absPathTmp,
        true,
        true
      );
    } catch (err) {
      console.error(this.safeErrMsg(err));
    } finally {
      const arr = Array.of<Buffer>();

      const rs = createReadStream(absPathTmp.concat(`.${ext}`));

      const iterate = rs.iterator() as NodeJS.AsyncIterator<
        Buffer,
        undefined,
        any
      >;

      for await (const chunk of iterate) {
        arr.push(chunk);
      }

      const buf = Buffer.concat(arr);

      const uint8 = new Uint8Array(buf);

      const md = new MimeDown(uint8, {
        fileName: fileNameSansExt,
        retryOnUnknown: true
      });
      let data:
        | (Specs & {
            waveform: WaveformToJsonRT | WhyNot;
            waveformSuccess: boolean;
          })
        | Specs;
      if (ext === "mp3" || ext === "wav") {
        const [specs, waveform] = await Promise.all([
          md.specsAsync(),
          md.waveformAsync()
        ]);
        data =
          waveform.type === "made"
            ? ({
                ...specs,
                waveformSuccess: true,
                waveform: this.waveformToJson(waveform.waveform)
              } as const)
            : ({
                ...specs,
                waveformSuccess: false,
                waveform: waveform.why
              } as const);
      } else {
        data = await md.specsAsync();
      }

      console.log(`cleaning up tmp file ${tmpName}`);
      fs.rmFile(this.fs.absPath([`/tmp/${tmpName}`]));
      // eslint-disable-next-line no-unsafe-finally
      return data;
    }
  }
}

const t = new Testing(fs);

const urls = [
  "https://assets-dev.aicoalesce.com/generated/nrr6h4r4480f6kviycyo1zhf/1774776422885-pbfi70ff932yljphxoo7pxo9.mp3",
  "https://assets-dev.aicoalesce.com/upload/nrr6h4r4480f6kviycyo1zhf/1757020570434-tailwind-meme.png"
] as const;
for (const u of urls) {
  console.log(await t.extraction(u));
}
