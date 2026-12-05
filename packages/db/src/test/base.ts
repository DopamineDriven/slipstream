export class BaseService {
  public safeErrMsg(err: unknown) {
    if (err instanceof Error) {
      return err.message;
    } else if (typeof err === "object" && err != null) {
      return JSON.stringify(err, Object.getOwnPropertyNames(err), 2);
    } else if (typeof err === "string") {
      return err;
    } else if (typeof err === "number") {
      return err.toPrecision(5);
    } else if (typeof err === "boolean") {
      return `${err}`;
    } else return String(err);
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

  public isUserImage(s: string) {
    return (
      this.isImage(s) ||
      s === "avif" ||
      s === "heic" ||
      s === "heif" ||
      s === "tif" ||
      s === "tiff" ||
      s === "bmp" ||
      s === "svg" ||
      s === "ico" ||
      s === "gif" ||
      s === "apng" ||
      s === "jxl" ||
      s === "jp2" ||
      s === "jpx" ||
      s === "jxr" ||
      s === "jls" ||
      s === "raw" ||
      s === "dng" ||
      s === "cr2" ||
      s === "nef" ||
      s === "arw" ||
      s === "hdr" ||
      s === "pic" ||
      s === "rgbe" ||
      s === "xyze" ||
      s === "jfif"
    );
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
}
declare global {
  interface JSON {
    parse<T = unknown>(
      text: string,
      reviver?: (this: any, key: string, value: any) => any
    ): T;
  }
  interface Body {
    json<T = unknown>(): Promise<T>;
  }
  interface ObjectConstructor {
    // PropertyKey -> string and number allowed, symbol disallowed (symbol can't be enumerable)
    keys<T = object>(
      o: T
    ): (keyof T extends infer K
      ? K extends string
        ? K
        : K extends number
          ? `${K}`
          : never
      : never)[];
  }
}
