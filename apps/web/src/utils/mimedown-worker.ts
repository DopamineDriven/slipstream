
import type {
  DocumentFacts,
  ImageFacts,
  Options,
} from "@d0paminedriven/mimedown-wasm/threadless";
import type { MetadataUnion } from "@slipstream/types";
import { MimeWorker } from "@d0paminedriven/mimedown-wasm/worker";
import { WAVEFORM_PEAK_SCALE } from "@slipstream/types";

const PEAK_COUNT = 1024;

export class FileMimeWorker extends MimeWorker {
  constructor(url: string | URL = "/workers/mimedown/worker.js") {
    if (typeof Worker === "undefined") {
      throw new Error(
        "FileMimeWorker needs a browser: create it in an effect or an event handler."
      );
    }
    super(url);
  }

  public documentDetail(document: DocumentFacts) {
    const t = document.detail;
    if (t.type === "office") {
      return { type: t.type, detail: t.office } as const;
    } else if (t.type === "pdf") {
      return { type: t.type, detail: t.pdf } as const;
    } else if (t.type === "rtf") {
      return { type: t.type, detail: t.rtf } as const;
    } else {
      return { type: t.type, detail: t.text } as const;
    }
  }

  public imageDetail(d: ImageFacts) {
    if (d.detail.type === "bmp") {
      return { type: d.detail.type, detail: d.detail.bmp } as const;
    } else if (d.detail.type === "gif") {
      return { type: d.detail.type, detail: d.detail.gif } as const;
    } else if (d.detail.type === "hdr") {
      return { type: d.detail.type, detail: d.detail.hdr } as const;
    } else if (d.detail.type === "heif") {
      return { type: d.detail.type, detail: d.detail.heif } as const;
    } else if (d.detail.type === "ico") {
      return { type: d.detail.type, detail: d.detail.ico } as const;
    } else if (d.detail.type === "jp2") {
      return { type: d.detail.type, detail: d.detail.jp2 } as const;
    } else if (d.detail.type === "jpeg") {
      return { type: d.detail.type, detail: d.detail.jpeg } as const;
    } else if (d.detail.type === "jxl") {
      return { type: d.detail.type, detail: d.detail.jxl } as const;
    } else if (d.detail.type === "jxr") {
      return { type: d.detail.type, detail: d.detail.jxr } as const;
    } else if (d.detail.type === "png") {
      return { type: d.detail.type, detail: d.detail.png } as const;
    } else if (d.detail.type === "svg") {
      return { type: d.detail.type, detail: d.detail.svg } as const;
    } else if (d.detail.type === "tiff") {
      return { type: d.detail.type, detail: d.detail.tiff } as const;
    } else {
      return { type: d.detail.type, detail: d.detail.webp } as const;
    }
  }

  public filterForDocumentPaperSize(s: string) {
    return (
      s === "A0" ||
      s === "A1" ||
      s === "A10" ||
      s === "A2" ||
      s === "A3" ||
      s === "A4" ||
      s === "A5" ||
      s === "A6" ||
      s === "A7" ||
      s === "A8" ||
      s === "A9" ||
      s === "B0" ||
      s === "B1" ||
      s === "B10" ||
      s === "B2" ||
      s === "B3" ||
      s === "B4" ||
      s === "B5" ||
      s === "B6" ||
      s === "B7" ||
      s === "B8" ||
      s === "B9" ||
      s === "EXECUTIVE" ||
      s === "LEGAL" ||
      s === "LETTER" ||
      s === "STATEMENT" ||
      s === "TABLOID" ||
      s === "UNKNOWN"
    );
  }

  public async specsForFile(file: File, signal?: AbortSignal) {
    await this.ready;
    const options = {
      fileName: file.name,
      retryOnUnknown: true
    } satisfies Options;

    signal?.throwIfAborted();
    const bytes = new Uint8Array(await file.arrayBuffer());
    signal?.throwIfAborted();
    const specs = await this.specsAsync(bytes, options);
    signal?.throwIfAborted();

    if (specs.facts.type === "image") {
      return {
        specs,
        mime: specs.mime,
        ext: specs.ext,
        facts: specs.facts.image,
        detail: this.imageDetail(specs.facts.image),
        sound: undefined,
        type: "IMAGE"
      } as const;
    } else if (specs.facts.type === "document") {
      return {
        specs,
        mime: specs.mime,
        ext: specs.ext,
        facts: specs.facts.document,
        detail: this.documentDetail(specs.facts.document),
        sound: undefined,
        type: "DOCUMENT"
      } as const;
    } else if (specs.facts.type === "audio") {
      const sound = await this.waveformAsync(bytes, { peakCount: PEAK_COUNT });
      signal?.throwIfAborted();
      return {
        specs,
        mime: specs.mime,
        ext: specs.ext,
        facts: specs.facts.audio,
        detail: undefined,
        sound,
        type: "AUDIO"
      } as const;
    } else if (specs.facts.type === "video") {
      const sound = specs.facts.video.hasAudio
        ? await this.waveformAsync(bytes, { peakCount: PEAK_COUNT })
        : undefined;
      signal?.throwIfAborted();
      return {
        specs,
        mime: specs.mime,
        ext: specs.ext,
        facts: specs.facts.video,
        detail: undefined,
        sound,
        type: "VIDEO"
      } as const;
    } else {
      return {
        specs,
        mime: specs.mime,
        ext: specs.ext,
        facts: undefined,
        detail: undefined,
        sound: undefined,
        type: "UNKNOWN"
      } as const;
    }
  }

  public metadataFromSpecs(
    got: Awaited<ReturnType<FileMimeWorker["specsForFile"]>>
  ) {
    if (got.type === "IMAGE") {
      const i = got.facts;
      return {
        type: "IMAGE",
        format:
          got.ext === "jpg" ? "jpeg" : got.ext === "heif" ? "heic" : got.ext,
        width: i.width,
        height: i.height,
        aspectRatio: i.aspectRatio,
        frames: i.frames,
        hasAlpha: i.hasAlpha,
        isAnimated: i.animated,
        orientation: i.orientation,
        colorSpace: i.colorSpace,
        colorModel: i.colorModel,
        exifDateTimeOriginal: i.exifDateTimeOriginal
          ? new Date(i.exifDateTimeOriginal)
          : null,
        cameraMake: i.cameraMake,
        cameraModel: i.cameraModel,
        lensModel: i.lensModel,
        gpsLat: i.gpsLat,
        gpsLon: i.gpsLon,
        dominantColorHex: null,
        iccProfile: i.iccProfile
      } satisfies MetadataUnion<"C->S">;
    } else if (got.type === "DOCUMENT") {
      const d = got.facts;
      return {
        type: "DOCUMENT",
        format: got.ext,
        pageCount: d.pageCount,
        wordCount: d.wordCount,
        language: d.language,
        title: d.title,
        author: d.author,
        subject: d.subject,
        keywords: d.keywords,
        pdfVersion: got.detail.type === "pdf" ? got.detail.detail.version : null,
        isEncrypted:
          got.detail.type === "pdf"
            ? (got.detail.detail.isEncrypted ?? false)
            : false,
        isSearchable:
          got.detail.type === "pdf"
            ? (got.detail.detail.isSearchable ?? false)
            : false,
        isLinearized:
          got.detail.type === "pdf"
            ? (got.detail.detail.isLinearized ?? false)
            : false,
        encoding: got.detail.type === "text" ? got.detail.detail.encoding : null,
        lineCount:
          got.detail.type === "text" ? got.detail.detail.lineCount : null,
        textPreview: d.textPreview,
        pageWidth: d.pageWidth,
        pageHeight: d.pageHeight,
        paperSize:
          d.paperSize && this.filterForDocumentPaperSize(d.paperSize)
            ? d.paperSize
            : "UNKNOWN",
        pageSizeUniform: d.pageSizeUniform,
        imageCount: d.imageCount ?? 0,
        annotCount: d.annotCount ?? 0
      } satisfies MetadataUnion<"C->S">;
    } else if (got.type === "AUDIO") {
      const a = got.facts;
      return {
        type: "AUDIO",
        format: got.ext,
        duration: a.durationMs ?? 0,
        bitrate: a.bitrateKbps,
        sampleRate: a.sampleRate,
        channels: a.channels,
        codec: a.codec,
        title: a.title,
        artist: a.artist,
        album: a.album,
        year: a.year,
        genre: a.genre,
        waveformPeaks:
          got.sound.type === "made"
            ? Array.from(
                got.sound.waveform.envelope,
                p =>
                  Math.round(
                    Math.min(1, Math.max(0, p)) * WAVEFORM_PEAK_SCALE * 1000
                  ) / 1000
              )
            : [0]
      } satisfies MetadataUnion<"C->S">;
    } else if (got.type === "VIDEO") {
      const v = got.facts;
      return {
        type: "VIDEO",
        format: got.ext,
        width: v.width,
        height: v.height,
        aspectRatio: v.aspectRatio,
        duration: v.durationMs ?? 0,
        frameRate: v.frameRate,
        bitrate: v.bitrateKbps,
        codec: v.codec,
        hasAudio: v.hasAudio,
        resolution: v.resolution,
        orientation: null,
        rotation: v.rotation,
        waveformPeaks:
          got.sound?.type === "made"
            ? Array.from(
                got.sound.waveform.envelope,
                p =>
                  Math.round(
                    Math.min(1, Math.max(0, p)) * WAVEFORM_PEAK_SCALE * 1000
                  ) / 1000
              )
            : [0],
        thumbnailCount: null,
        keyframeTimes: v.keyframeTimesMs
      } satisfies MetadataUnion<"C->S">;
    } else {
      return undefined;
    }
  }
}

export type FileSpecs = Awaited<ReturnType<FileMimeWorker["specsForFile"]>>;
