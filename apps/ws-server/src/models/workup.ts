import type { ExpandedDocSpecs, ExpandedImgSpecs } from "@d0paminedriven/fs";
import { ByteCodec } from "@/byte-codec/index.ts";
import type { VideoGenValidation } from "@slipstream/video-gen";
import { ProviderValidation } from "@slipstream/img-gen";

export type VideoExt =
  | "3gp"
  | "3gpp"
  | "avi"
  | "flv"
  | "m2ts"
  | "m4v"
  | "mkv"
  | "mov"
  | "mp4"
  | "mpeg"
  | "mpg"
  | "mts"
  | "mxf"
  | "ogv"
  | "ts"
  | "vob"
  | "webm"
  | "wmv";
export type ImageExt =
  | "apng"
  | "arw"
  | "avif"
  | "bmp"
  | "cr2"
  | "dng"
  | "gif"
  | "hdr"
  | "heic"
  | "ico"
  | "jls"
  | "jp2"
  | "jpeg"
  | "jpx"
  | "jxl"
  | "jxr"
  | "nef"
  | "pic"
  | "png"
  | "raw"
  | "rgbe"
  | "svg"
  | "tiff"
  | "unknown"
  | "webp"
  | "xyze";

export type DocumentExt =
  | "azw"
  | "c"
  | "cjs"
  | "cpp"
  | "cs"
  | "csv"
  | "cts"
  | "doc"
  | "docx"
  | "epub"
  | "fb2"
  | "go"
  | "htm"
  | "html"
  | "java"
  | "js"
  | "json"
  | "jsonl"
  | "jsx"
  | "keynote"
  | "md"
  | "mhtml"
  | "mjs"
  | "mobi"
  | "mts"
  | "ndjson"
  | "numbers"
  | "odp"
  | "ods"
  | "odt"
  | "pages"
  | "pdf"
  | "php"
  | "ppt"
  | "pptx"
  | "py"
  | "rb"
  | "rs"
  | "rtf"
  | "sh"
  | "sql"
  | "swift"
  | "tex"
  | "toml"
  | "ts"
  | "tsv"
  | "tsx"
  | "txt"
  | "xls"
  | "xlsx"
  | "xml"
  | "xps"
  | "yaml"
  | "yml";

export type AudioExt =
  | "aac"
  | "ac3"
  | "aiff"
  | "alac"
  | "amr"
  | "ape"
  | "dsd"
  | "dts"
  | "flac"
  | "m3u8"
  | "m4a"
  | "m4b"
  | "m4p"
  | "m4r"
  | "mka"
  | "mp3"
  | "oga"
  | "ogg"
  | "opus"
  | "pcm"
  | "tta"
  | "wav"
  | "weba"
  | "webm"
  | "wma"
  | "wv";

export class ModelServiceWorkup extends ProviderValidation {
  constructor(public videoGen: VideoGenValidation) {
    super();
  }
  public mapParams = <const T extends readonly [string, string][] | string[][]>(
    params: T
  ) =>
    params
      .reduce<string[]>((arr, [k, v]) => {
        if (v) arr.push(`${k}=${encodeURIComponent(v)}`);
        return arr;
      }, [])
      .join("&");
  public encodeUTF8(text: string) {
    return ByteCodec.encode(text);
  }
  public isLocalToolName(s: string) {
    return s === "repo_search" || s === "read_file" || s === "list_directory";
  }

  public decodeUTF8(bytes: Uint8Array | NodeJS.NonSharedUint8Array) {
    return ByteCodec.decode(bytes);
  }
  public getCdnUrlBase<const T extends "dev" | "prod" = "dev">(
    target = "dev" as T
  ) {
    if (target === "prod") return "https://assets.aicoalesce.com";
    else return "https://assets-dev.aicoalesce.com";
  }

  public assetOriginAI(s: string) {
    return s === "generated";
  }
  public assetOriginUser(s: string) {
    return s === "pasted" || s === "upload";
  }

  public assetOriginToUppercase<
    const T extends "pasted" | "upload" | "generated" =
      "pasted" | "upload" | "generated"
  >(m: T) {
    return m.toUpperCase() as Uppercase<T>;
  }

  public assetOrigin(s: string) {
    return this.assetOriginAI(s) || this.assetOriginUser(s);
  }

  public isImage(s: string) {
    return s === "jpg" || s === "jpeg" || s === "webp" || s === "png";
  }

  public isAudio(s: string) {
    return s === "mp3" || s === "wav";
  }

  public isUserDocument(s: string) {
    return (
      s === "pdf" ||
      s === "docx" ||
      s === "xlsx" ||
      s === "pptx" ||
      s === "md" ||
      s === "txt" ||
      s === "doc" ||
      s === "ppt" ||
      s === "csv" ||
      s === "rtf"
    );
  }
  public isImageExtDb(ext: string) {
    return (
      ext === "apng" ||
      ext === "arw" ||
      ext === "avif" ||
      ext === "bmp" ||
      ext === "cr2" ||
      ext === "dng" ||
      ext === "gif" ||
      ext === "hdr" ||
      ext === "heic" ||
      ext === "ico" ||
      ext === "jls" ||
      ext === "jp2" ||
      ext === "jpeg" ||
      ext === "jpx" ||
      ext === "jxl" ||
      ext === "jxr" ||
      ext === "nef" ||
      ext === "pic" ||
      ext === "png" ||
      ext === "raw" ||
      ext === "rgbe" ||
      ext === "svg" ||
      ext === "tiff" ||
      ext === "unknown" ||
      ext === "webp" ||
      ext === "xyze"
    );
  }
  public isUserImage(s: string) {
    return this.isImageExtDb(s);
  }

  public userCdnUrlConstituents(cdnUrl: string) {
    let assetOrigin: "pasted" | "upload";
    const senderType = "USER" as const;
    const type = "UserAttachment" as const;
    const [base, top] = [
      cdnUrl.slice(0, cdnUrl.lastIndexOf("/")),
      cdnUrl.slice(cdnUrl.lastIndexOf("/") + 1)
    ];
    // CompatStatus is "ACTIVE"
    // has the following shape: "https://assets.aicoalesce.com/pasted/converted/att_vz4h0zfw5w3cli5gn2dj91gp.png" (or upload, no userId, but attachmentId)
    if (top.startsWith("att_")) {
      const [attachmentId, ext, _convertedLiteral, toType] = [
        top.slice(4, top.lastIndexOf(".")),
        top.slice(top.lastIndexOf(".") + 1),
        base.slice(base.lastIndexOf("/") + 1),
        base.slice(0, base.lastIndexOf("/"))
      ];
      const urlOrigin = toType.slice(toType.lastIndexOf("/") + 1);

      if (this.assetOriginUser(urlOrigin)) {
        assetOrigin = urlOrigin;
      } else {
        assetOrigin = "upload";
      }

      if (this.isImage(ext)) {
        return {
          attachmentId,
          type,
          ext,
          senderType,
          compatStatus: "ACTIVE",
          assetOrigin: this.assetOriginToUppercase(assetOrigin),
          assetType: "IMAGE",
          filename: `att_${attachmentId}`
        } as const;
      } else {
        let extension:
          | "csv"
          | "doc"
          | "docx"
          | "md"
          | "pdf"
          | "ppt"
          | "pptx"
          | "rtf"
          | "txt"
          | "xlsx";
        if (this.isUserDocument(ext)) {
          extension = ext;
        } else {
          extension = "pdf";
        }
        // all docs currently normalized to pdf
        return {
          attachmentId,
          type,
          ext: extension,
          senderType,
          compatStatus: "ACTIVE",
          assetOrigin: this.assetOriginToUppercase(assetOrigin),
          assetType: "DOCUMENT",
          filename: `att_${attachmentId}`
        } as const;
      }
    }
    const [userId, toType, ext, timestampMs, filename] = [
      base.slice(base.lastIndexOf("/") + 1),
      base.slice(0, base.lastIndexOf("/")),
      top.slice(top.lastIndexOf(".") + 1),
      Number.parseInt(top.slice(0, 13), 10),
      top.slice(14, top.lastIndexOf("."))
    ];
    const urlOrigin = toType.slice(toType.lastIndexOf("/") + 1);
    if (this.assetOriginUser(urlOrigin)) {
      assetOrigin = urlOrigin;
    } else {
      assetOrigin = "upload";
    }

    if (this.isUserImage(ext)) {
      return {
        userId,
        timestampMs,
        senderType,
        type,
        filename,
        compatStatus: "ALIASED",
        ext,
        assetType: "IMAGE",
        assetOrigin: this.assetOriginToUppercase(assetOrigin)
      } as const;
    } else {
      let extension:
        | "csv"
        | "doc"
        | "docx"
        | "md"
        | "pdf"
        | "ppt"
        | "pptx"
        | "rtf"
        | "txt"
        | "xlsx";
      if (this.isUserDocument(ext)) {
        extension = ext;
      } else {
        extension = "pdf";
      }
      return {
        userId,
        timestampMs,
        type,
        senderType,
        filename,
        compatStatus: "ALIASED",
        assetType: "DOCUMENT",
        ext: extension,
        assetOrigin: this.assetOriginToUppercase(assetOrigin)
      } as const;
    }
  }

  public aiCdnUrlConstituents(cdnUrl: string) {
    const baseAlpha = cdnUrl.slice(0, cdnUrl.lastIndexOf("/"));
    const top = cdnUrl.slice(cdnUrl.lastIndexOf("/") + 1);
    const senderType = "AI" as const;
    const [filename, ext, timestampMs, userId, baseBeta] = [
      top.slice(14, top.lastIndexOf(".")),
      top.slice(top.lastIndexOf(".") + 1),
      Number.parseInt(top.slice(0, 13), 10),
      baseAlpha.slice(baseAlpha.lastIndexOf("/") + 1),
      baseAlpha.slice(0, baseAlpha.lastIndexOf("/"))
    ];
    const assetOrigin = baseBeta.slice(baseBeta.lastIndexOf("/") + 1);
    if (!this.assetOriginAI(assetOrigin)) {
      throw new Error("assetOrigin should always be generated for AI!");
    }
    /**
     *
     * "TTSJob" --> Grok TTS models output this (wav)
     *
     * example: https://assets-dev.aicoalesce.com/generated/nrr6h4r4480f6kviycyo1zhf/1775719777708-c7f00rus0uow8ufpa5uf92g2.wav
     *
     * "AudioGenOutput" --> Lyria models output this (mp3)
     *
     * example: https://assets-dev.aicoalesce.com/generated/nrr6h4r4480f6kviycyo1zhf/1774776422885-pbfi70ff932yljphxoo7pxo9.mp3
     *
     */
    if (/[a-z0-9]{24}/.test(filename) && this.isAudio(ext)) {
      if (ext === "mp3") {
        // "AudioGenOutput"

        return {
          type: "AudioGenOutput",
          senderType,
          ext,
          timestampMs,
          sId: filename,
          userId,
          assetOrigin: this.assetOriginToUppercase(assetOrigin),
          assetType: "AUDIO",
          compatStatus: "ALIASED"
        } as const;
      } else {
        return {
          type: "TTSJob",
          senderType,
          ext,
          timestampMs,
          sId: filename,
          userId,
          assetOrigin: this.assetOriginToUppercase(assetOrigin),
          assetType: "AUDIO",
          compatStatus: "ALIASED"
        } as const;
      }
    }

    const [sId, sOrdinal] = [
      filename.slice(0, filename.lastIndexOf("-")),
      Number.parseInt(filename.slice(filename.lastIndexOf("-") + 1), 10)
    ];
    const generatedType = /^[a-z0-9]{24}$/.test(sId)
      ? "InlineImageGenOutput"
      : "ImageGenOutput";

    if (this.isImage(ext)) {
      return {
        /**
         * "inlineImageGenOutput" uses cuid2 `/^[a-z0-9]{24}$/`
         *
         * "imageGenOutput" uses nanoid `/^[A-Za-z0-9]{21}$/` | `/^ig_[0-9a-f]{50}$/`
         */
        type: generatedType,
        senderType,
        sId,
        sOrdinal,
        ext,
        timestampMs,
        userId,
        assetOrigin: this.assetOriginToUppercase(assetOrigin),
        assetType: "IMAGE",
        compatStatus: "ALIASED"
      } as const;
    }
    return {
      /**
       *
       * "inlineImageGenOutput" uses cuid2 `/^[a-z0-9]{24}$/`
       *
       * "imageGenOutput" uses nanoid `/^[A-Za-z0-9]{21}$/` | `/^ig_[0-9a-f]{50}$/`
       */
      type: generatedType,
      senderType,
      sId,
      sOrdinal,
      ext: "pdf",
      timestampMs,
      assetType: "DOCUMENT",
      userId,
      assetOrigin: this.assetOriginToUppercase(assetOrigin),
      compatStatus: "ALIASED"
    } as const;
  }
  public trimBase<const T extends "dev" | "prod" = "dev">(
    cdnUrl: string,
    target = "dev" as T
  ) {
    const base = `${this.getCdnUrlBase(target)}/` as const;
    return cdnUrl.replace(base, "");
  }

  public cdnUrlHandler<const T extends "dev" | "prod" = "dev">(
    cdnUrl: string,
    target = "dev" as T
  ) {
    const origin = this.trimBase(cdnUrl, target);
    if (origin.startsWith("generated"))
      return this.aiCdnUrlConstituents(cdnUrl);
    else {
      return this.userCdnUrlConstituents(cdnUrl);
    }
  }

  public getFileNameWithExt(cdnUrl: string) {
    const d = this.cdnUrlHandler(cdnUrl);
    if (d.senderType === "AI") {
      if (d.assetType === "IMAGE") {
        return `${d.sId}-${d.sOrdinal}.${d.ext}`;
      } else if (d.assetType === "AUDIO") {
        return `${d.sId}.${d.ext}`;
      } else {
        return `${d.sId}.${d.ext}`;
      }
    } else {
      return `${d.filename}.${d.ext}`;
    }
  }
  public handleImgExtension(
    ext:
      | "png"
      | "jpeg"
      | "webp"
      | "apng"
      | "gif"
      | "bmp"
      | "avif"
      | "heic"
      | "svg"
      | "ico"
      | "tiff"
      | "unknown"
      | "jpg"
  ) {
    return ext === "png"
      ? "image/png"
      : ext === "webp"
        ? "image/webp"
        : ext === "jpeg"
          ? "image/jpeg"
          : ext === "jpg"
            ? "image/jpeg"
            : "application/octet-stream";
  }

  public getGenMime(target: string) {
    return target === "jpeg"
      ? "image/jpeg"
      : target === "jpg"
        ? "image/jpeg"
        : target === "png"
          ? "image/png"
          : target === "webp"
            ? "image/webp"
            : "application/octet-stream";
  }
  public get sysNote() {
    return "Note: Previous responses may be tagged with their source model for context in the form of [PROVIDER/MODEL] notation.\nOlder messages are made searchable via tooling to keep things light." as const;
  }

  public formatSysNote(systemPrompt?: string) {
    return systemPrompt ? `${systemPrompt}\n\n${this.sysNote}` : this.sysNote;
  }

  /**
   * Twin of packages/db/src/test/scrub-model-wrappers.ts: anchored strip of
   * model-mimicked <model provider name> wrapper stacks — leading opening-tag
   * stacks and trailing closing-tag stacks ONLY; interior tags are content.
   * Idempotent; the trim fires only when a strip fired.
   *
   * NOT operationalized (deliberate): the mimicry root cause was the anthropic
   * formatter's XML enclosure — now bracket-prefixed — and the corpus is
   * scrubbed, so persist-time scrubbing would be a hot-path pass against a
   * cause that no longer exists. Kept as a utility.
   */
  public scrubModelWrappers(content: string) {
    const leading = /^(?:\s*<model\s+provider="[^"]*"\s+name="[^"]*"\s*>)+\s*/;
    const trailing = /(?:\s*<\/model>)+\s*$/;
    const stripped = content.replace(leading, "").replace(trailing, "");
    return stripped === content ? content : stripped.trim();
  }
  public arrToArrOfArrs = <const T = unknown>(
    arr: readonly T[],
    int = 10,
    agg = Array.of<T[]>()
  ) => {
    for (let i = 0; i < arr.length; i += int) {
      agg.push(arr.slice(i, i + int));
    }
    return agg;
  };

  public extToContentType(metadata?: ExpandedImgSpecs | ExpandedDocSpecs) {
    return metadata?.format && metadata.format !== "unknown"
      ? metadata.type === "IMAGE"
        ? this.extToMime[metadata.format][0]
        : metadata.type === "DOCUMENT"
          ? (metadata.mimeType ?? "application/octet-stream")
          : "application/octet-stream"
      : "application/octet-stream";
  }

  public mimeToExt = {
    "application/dash+xml": ["mpd"],
    "application/epub+zip": ["epub"],
    "application/font-sfnt": ["ttf"],
    "application/gzip": ["gz"],
    "application/java-archive": ["jar"],
    "application/json": ["json", "jsonc"],
    "application/jsonc": ["jsonc"],
    "application/json5": ["json5"],
    "application/ld+json": ["jsonld"],
    "application/manifest+json": ["webmanifest"],
    "application/msword": ["doc"],
    "application/node": ["node", "js"],
    "application/octet-stream": ["bin", "obj"],
    "application/ogg": ["ogx"],
    "application/pdf": ["pdf"],
    "application/rtf": ["rtf"],
    "application/sql": ["sql"],
    "application/text": ["md"],
    "application/toml": ["toml"],
    "application/vnd.amazon.ebook": ["azw"],
    "application/vnd.apple.installer+xml": ["mpkg"],
    "application/vnd.apple.mpegurl": ["m3u8"],
    "application/vnd.apple.pkpass": ["pkpass"],
    "application/vnd.json5": ["json5"],
    "application/vnd.mozilla.xul+xml": ["xul"],
    "application/vnd.ms-excel": ["xls"],
    "application/vnd.ms-fontobject": ["eot"],
    "application/vnd.ms-powerpoint": ["ppt"],
    "application/vnd.oasis.opendocument.presentation": ["odp"],
    "application/vnd.oasis.opendocument.spreadsheet": ["ods"],
    "application/vnd.oasis.opendocument.text": ["odt"],
    "application/vnd.openxmlformats-officedocument.presentationml.presentation":
      ["pptx"],
    "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": [
      "xlsx"
    ],
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": [
      "docx"
    ],
    "application/vnd.rar": ["rar"],
    "application/vnd.visio": ["vsd"],
    "application/wasm": ["wasm"],
    "application/x-7z-compressed": ["7z"],
    "application/x-abiword": ["abw"],
    "application/x-bzip": ["bz"],
    "application/x-bzip2": ["bz2"],
    "application/x-cdf": ["cda"],
    "application/x-csh": ["csh"],
    "application/x-freearc": ["arc"],
    "application/x-gzip": ["gz"],
    "application/x-httpd-php": ["php"],
    "application/x-mdx": ["mdx"],
    "application/x-ndjson": ["ndjson"],
    "application/x-python-code": ["pyc"],
    "application/x-sh": ["sh"],
    "application/x-tar": ["tar"],
    "application/x-zip-compressed": ["zip"],
    "application/xhtml+xml": ["xhtml"],
    "application/xml": ["xml"],
    "application/yaml": ["yml", "yaml"],
    "application/zip": ["zip"],
    "audio/aac": ["aac"],
    "audio/midi": ["mid"],
    "audio/mp4": ["m4a"],
    "audio/mpeg": ["mp3"],
    "audio/ogg": ["opus", "ogg", "oga"],
    "audio/wav": ["wav"],
    "audio/webm": ["weba"],
    "audio/x-midi": ["midi"],
    "font/otf": ["otf"],
    "font/ttf": ["ttf"],
    "font/woff": ["woff"],
    "font/woff2": ["woff2"],
    "haptics/hjif": ["hjif"],
    "haptics/hmpg": ["hmpg"],
    "haptics/ivs": ["ivs", "ivt"],
    "image/aces": ["aces"],
    "image/apng": ["apng"],
    "image/avci": ["avci"],
    "image/avif": ["avif"],
    "image/bmp": ["bmp"],
    "image/dpx": ["dpx"],
    "image/emf": ["emf"],
    "image/gif": ["gif"],
    "image/heic": ["heic"],
    "image/jpeg": ["jpg", "jpeg"],
    "image/ktx": ["ktx"],
    "image/ktx2": ["ktx2"],
    "image/png": ["png"],
    "image/svg+xml": ["svg"],
    "image/tiff": ["tiff"],
    "image/vnd.microsoft.icon": ["ico"],
    "image/webp": ["webp"],
    "image/x-icon": ["ico", "cur"],
    "model/gltf-binary": ["glb"],
    "model/gltf+json": ["gltf"],
    "model/obj": ["obj"],
    "model/vnd.usdz+zip": ["usdz"],
    "multipart/voice-message": ["bin"],
    "text/calendar": ["ics"],
    "text/css": ["css"],
    "text/csv": ["csv"],
    "text/event-stream": ["sse", "ts", "rs", "py", "txt"],
    "text/html": ["html", "htm"],
    "text/javascript": ["cjs", "js", "mjs"],
    "text/markdown": ["md"],
    "text/plain": ["txt"],
    "text/rust": ["rs"],
    "text/typescript": ["ts"],
    "text/vtt": ["vtt"],
    "text/x-c": ["c"],
    "text/x-c++": ["cpp"],
    "text/x-csharp": ["cs"],
    "text/x-java": ["java"],
    "text/x-php": ["php"],
    "text/x-python": ["py"],
    "text/x-ruby": ["rb"],
    "text/x-script.python": ["py"],
    "text/x-tex": ["tex"],
    "text/xml": ["xml"],
    "video/3gpp": ["3gp"],
    "video/3gpp2": ["3g2"],
    "video/mp2t": ["ts"],
    "video/mp4": ["mp4"],
    "video/mpeg": ["mpeg"],
    "video/ogg": ["ogv"],
    "video/vnd.dlna.mpeg-tts": ["ts"],
    "video/webm": ["weba"],
    "video/x-msvideo": ["avi"]
  } as const;

  public extToMime = {
    aac: ["audio/aac"],
    abw: ["application/x-abiword"],
    aces: ["image/aces"],
    apng: ["image/apng"],
    arc: ["application/x-freearc"],
    avci: ["image/avci"],
    avif: ["image/avif"],
    avi: ["video/x-msvideo"],
    azw: ["application/vnd.amazon.ebook"],
    bin: ["application/octet-stream", "multipart/voice-message"],
    bmp: ["image/bmp"],
    bz: ["application/x-bzip"],
    bz2: ["application/x-bzip2"],
    c: ["text/x-c"],
    cda: ["application/x-cdf"],
    cjs: ["text/javascript", "application/node"],
    cpp: ["text/x-c++"],
    cs: ["text/x-csharp"],
    csh: ["application/x-csh"],
    css: ["text/css"],
    csv: ["text/csv"],
    cur: ["image/x-icon"],
    doc: ["application/msword"],
    docx: [
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
    ],
    dpx: ["image/dpx"],
    emf: ["image/emf"],
    eot: ["application/vnd.ms-fontobject"],
    epub: ["application/epub+zip"],
    gif: ["image/gif"],
    glb: ["model/gltf-binary"],
    gltf: ["model/gltf+json"],
    gz: ["application/gzip", "application/x-gzip"],
    heic: ["image/heic"],
    hjif: ["haptics/hjif"],
    hmpg: ["haptics/hmpg"],
    htm: ["text/html"],
    html: ["text/html"],
    ico: ["image/vnd.microsoft.icon", "image/x-icon"],
    ics: ["text/calendar"],
    ivs: ["haptics/ivs"],
    ivt: ["haptics/ivs"],
    jar: ["application/java-archive"],
    java: ["text/x-java"],
    jfif: ["image/jpeg"],
    jif: ["image/jpeg"],
    jpe: ["image/jpeg"],
    jpeg: ["image/jpeg"],
    jpg: ["image/jpeg"],
    js: ["text/javascript", "application/node"],
    json: ["application/json"],
    jsonc: ["application/json", "application/jsonc"],
    json5: ["application/json", "application/json5"],
    jsonld: ["application/ld+json"],
    ktx: ["image/ktx"],
    ktx2: ["image/ktx2"],
    m3u8: ["application/vnd.apple.mpegurl"],
    m4a: ["audio/mp4"],
    m4v: ["video/mp4"],
    md: ["text/markdown"],
    mdx: ["application/x-mdx"],
    mid: ["audio/midi"],
    midi: ["audio/x-midi"],
    mjs: ["text/javascript"],
    mp3: ["audio/mpeg"],
    mp4: ["video/mp4"],
    mpd: ["application/dash+xml"],
    mpeg: ["video/mpeg"],
    mpkg: ["application/vnd.apple.installer+xml"],
    mtlx: ["application/xml"],
    ndjson: ["application/x-ndjson"],
    node: ["application/node", "text/javascript"],
    obj: ["model/obj", "application/octet-stream", "text/plain"],
    odp: ["application/vnd.oasis.opendocument.presentation"],
    ods: ["application/vnd.oasis.opendocument.spreadsheet"],
    odt: ["application/vnd.oasis.opendocument.text"],
    oga: ["audio/ogg"],
    ogg: ["audio/ogg"],
    ogv: ["video/ogg"],
    ogx: ["application/ogg"],
    opus: ["audio/ogg"],
    otf: ["font/otf"],
    pk1: ["application/octet-stream"],
    png: ["image/png"],
    pdf: ["application/pdf"],
    php: ["text/x-php", "application/x-httpd-php"],
    pjp: ["image/jpeg"],
    pjpeg: ["image/jpeg"],
    pkpass: ["application/vnd.apple.pkpass"],
    ppt: ["application/vnd.ms-powerpoint"],
    pptx: [
      "application/vnd.openxmlformats-officedocument.presentationml.presentation"
    ],
    py: ["text/x-python", "text/x-script.python"],
    pyc: ["application/x-python-code"],
    rar: ["application/vnd.rar"],
    rb: ["text/x-ruby"],
    rs: ["text/rust"],
    rtf: ["application/rtf"],
    sh: ["application/x-sh"],
    sql: ["application/sql"],
    sse: ["text/event-stream"],
    svg: ["image/svg+xml"],
    tar: ["application/x-tar"],
    tex: ["text/x-tex"],
    tif: ["image/tiff"],
    tiff: ["image/tiff"],
    toml: ["application/toml"],
    ts: [
      "text/typescript",
      "application/typescript",
      "video/mp2t",
      "video/vnd.dlna.mpeg-tts"
    ],
    ttf: ["application/font-sfnt", "font/ttf"],
    txt: ["text/plain"],
    usdz: ["model/vnd.usdz+zip"],
    vsd: ["application/vnd.visio"],
    vtt: ["text/vtt"],
    wasm: ["application/wasm"],
    wav: ["audio/wav"],
    weba: ["audio/webm"],
    webm: ["video/webm"],
    webmanifest: ["application/manifest+json"],
    webp: ["image/webp"],
    woff: ["font/woff"],
    woff2: ["font/woff2"],
    xhtml: ["application/xhtml+xml"],
    xls: ["application/vnd.ms-excel"],
    xlsx: ["application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"],
    xml: ["application/xml", "text/xml"],
    xul: ["application/vnd.mozilla.xul+xml"],
    yaml: ["application/yaml"],
    yml: ["application/yaml"],
    zip: ["application/zip", "application/x-zip-compressed"],
    "3gp": ["video/3gpp"],
    "3g2": ["video/3gpp2"],
    "7z": ["application/x-7z-compressed"]
  } as const;
  public isImageExt(ext: string) {
    return this.isImageExtDb(ext);
  }

  public isDocumentExt(ext: string) {
    return (
      ext === "pdf" ||
      ext === "docx" ||
      ext === "doc" ||
      ext === "md" ||
      ext === "txt" ||
      ext === "csv" ||
      ext === "tsv" ||
      ext === "json" ||
      ext === "ndjson" ||
      ext === "jsonl" ||
      ext === "yaml" ||
      ext === "htm" ||
      ext === "html" ||
      ext === "mhtml" ||
      ext === "pages" ||
      ext === "numbers" ||
      ext === "keynote" ||
      ext === "xps" ||
      ext === "yml" ||
      ext === "xml" ||
      ext === "tex" ||
      ext === "rtf" ||
      ext === "odt" ||
      ext === "pptx" ||
      ext === "ppt" ||
      ext === "xlsx" ||
      ext === "xls" ||
      ext === "ods" ||
      ext === "odp" ||
      ext === "epub" ||
      ext === "mobi" ||
      ext === "azw" ||
      ext === "fb2" ||
      ext === "js" ||
      ext === "jsx" ||
      ext === "mjs" ||
      ext === "cjs" ||
      ext === "ts" ||
      ext === "tsx" ||
      ext === "mts" ||
      ext === "cts" ||
      ext === "py" ||
      ext === "java" ||
      ext === "cpp" ||
      ext === "c" ||
      ext === "cs" ||
      ext === "go" ||
      ext === "rs" ||
      ext === "rb" ||
      ext === "swift" ||
      ext === "sql" ||
      ext === "php" ||
      ext === "sh" ||
      ext === "toml"
    );
  }

  public isAudioExt(ext: string) {
    return (
      ext === "mp3" ||
      ext === "aac" ||
      ext === "ogg" ||
      ext === "opus" ||
      ext === "wma" ||
      ext === "m4a" || // music/general audio
      ext === "m4b" || // audiobooks
      ext === "m4p" || // protected/DRM audio (iTunes Store)
      ext === "m4r" || // iPhone ringtones
      ext === "amr" ||
      ext === "flac" ||
      ext === "alac" ||
      ext === "ape" ||
      ext === "wv" ||
      ext === "tta" ||
      ext === "wav" ||
      ext === "aiff" ||
      ext === "pcm" ||
      ext === "dsd" ||
      ext === "mka" ||
      ext === "ac3" ||
      ext === "dts" ||
      ext === "webm" ||
      ext === "m3u8" ||
      ext === "weba" ||
      ext === "oga"
    );
  }

  public isVideoExt(ext: string) {
    return (
      ext === "mp4" ||
      ext === "mkv" ||
      ext === "webm" ||
      ext === "mov" ||
      ext === "ogv" ||
      ext === "avi" ||
      ext === "flv" ||
      ext === "3gpp" ||
      ext === "3gp" ||
      ext === "wmv" ||
      ext === "m4v" ||
      ext === "mpeg" ||
      ext === "mpg" ||
      ext === "vob" ||
      ext === "ts" ||
      ext === "mts" ||
      ext === "m2ts" ||
      ext === "mxf"
    );
  }

  public isSupportedType(
    type: "IMAGE" | "DOCUMENT" | "VIDEO" | "AUDIO" | "UNKNOWN",
    ext: string
  ) {
    let o: VideoExt | AudioExt | ImageExt | DocumentExt | "unknown";
    if (type === "AUDIO") {
      if (this.isAudioExt(ext)) {
        o = ext;
      } else {
        o = "unknown";
      }
    } else if (type === "DOCUMENT") {
      if (this.isDocumentExt(ext)) {
        o = ext;
      } else {
        o = "unknown";
      }
    } else if (type === "IMAGE") {
      if (this.isImageExt(ext)) {
        o = ext;
      } else {
        o = "unknown";
      }
    } else if (type === "VIDEO") {
      if (this.isVideoExt(ext)) {
        o = ext;
      } else {
        o = "unknown";
      }
    } else {
      o = "unknown";
    }
    return o;
  }

  public chunkArray<T extends number>(arr: string[], maxChunkLength: T) {
    const chunks = Array.of<string[]>();
    let currentChunkLength = 0;
    let currentChunk = Array.of<string>();

    for (const [index, val] of arr.entries()) {
      if (val.length + currentChunkLength >= maxChunkLength) {
        if (currentChunk.length) {
          chunks.push(currentChunk);
        }
        currentChunkLength = val.length;
        currentChunk = [val];
      } else {
        currentChunk.push(val);
        currentChunkLength += val.length + 1; // for comma
      }

      if (arr.length === index + 1) {
        chunks.push(currentChunk);
      }
    }
    return chunks.length ? chunks : [arr];
  }
}
