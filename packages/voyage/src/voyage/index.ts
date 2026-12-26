import type { Voyage } from "@/voyage/types.ts";
import type { VoyageImageLimits } from "@d0paminedriven/voyagedown";
import { Fs } from "@d0paminedriven/fs";
import { specsAsync } from "@d0paminedriven/mimedown";
import { imageUsage, VoyageDown } from "@d0paminedriven/voyagedown";

export class VoyageEmbeddingService extends Fs {
  #voyageDown: Promise<VoyageDown> | undefined;
  #imageLimits: Promise<VoyageImageLimits> | undefined;
  /**
   * @type {"https://api.voyageai.com/v1/"}
   */
  private baseUrl = "https://api.voyageai.com/v1/" as const;
  constructor(private readonly apiKey: string) {
    super(process.cwd());
  }
  /* oxlint-disable no-useless-default-assignment */
  private targetUrl<
    const T extends Voyage.EndpointUnion = "contextualizedembeddings"
  >(target: T) {
    return `${this.baseUrl}${target}` as const;
  }

  private async fetcher<
    const T extends Voyage.EndpointUnion = "contextualizedembeddings"
  >(target: T, opts?: RequestInit) {
    const method = opts?.method ?? "POST";
    return await fetch(this.targetUrl(target), {
      method,
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        "Content-Type": "application/json",
        // oxlint-disable-next-line
        ...opts?.headers
      },
      ...opts
    });
  }
  public async embedChunksText<
    const T extends Voyage.Embeddings.Model = "voyage-4-large"
  >({
    input_type = "document",
    inputs,
    model,
    encoding_format = null,
    output_dimension = null,
    output_dtype = "float"
  }: Voyage.Embeddings.Input<T>) {
    const res = await this.fetcher("embeddings", {
      body: JSON.stringify({
        inputs,
        encoding_format,
        input_type,
        output_dimension,
        output_dtype,
        model
      })
    });
    if (res.status < 500) {
      const resp = await res.json<Voyage.Embeddings.Output<T>>();
      console.log(resp);
      if (this.isError(resp)) {
        throw new Error(
          `error in voyage text embedding post: [code]: ${res.status}; [text]: ${resp.detail}`
        );
      } else {
        return resp;
      }
    } else {
      throw new Error(
        `something went wrong with the text embeddings voyage method: [code]: ${res.status} [text]: ${res.statusText}`
      );
    }
  }

  public async embedChunksContextual<const T extends Voyage.InputType>({
    inputs,
    input_type,
    model = "voyage-context-4",
    encoding_format = null,
    output_dimension = 1024,
    output_dtype = "float"
  }: Voyage.Contextual.Input<T>) {
    const res = await this.fetcher("contextualizedembeddings", {
      body: JSON.stringify({
        inputs,
        encoding_format,
        input_type,
        output_dimension,
        output_dtype,
        model
      })
    });
    if (res.status < 500) {
      const resp = await res.json<Voyage.Contextual.Output<T>>();
      if (this.isError(resp)) {
        throw new Error(
          `error in voyage contextual embedding post: [code]: ${res.status}; [text]: ${resp.detail}`
        );
      } else {
        return resp;
      }
    } else {
      throw new Error(
        `something went wrong with the embedChunksContextual method: [code]: ${res.status} [text]: ${res.statusText}`
      );
    }
  }

  public async embedChunksMultimodal<
    const T extends Voyage.Multimodal.Input.ContentUnion
  >(
    type: T,
    {
      input_type = "document",
      inputs,
      model = "voyage-multimodal-3.5",
      output_encoding = null,
      truncation = true
    }: Voyage.Multimodal.Input<typeof type>
  ) {
    const res = await this.fetcher("multimodalembeddings", {
      body: JSON.stringify({
        inputs,
        input_type,
        output_encoding,
        truncation,
        model
      })
    });
    if (res.status < 500) {
      const resp = await res.json<Voyage.Multimodal.Output>();
      if (this.isError(resp)) {
        throw new Error(
          `error in voyage multimodal post: [code]: ${res.status}; [text]: ${resp.detail}`
        );
      } else {
        return resp;
      }
    } else {
      throw new Error(
        `something went wrong with the embedChunksMultimodal method: [code]: ${res.status} [text]: ${res.statusText}`
      );
    }
  }

  private isError(
    response:
      | Voyage.Contextual.Output<Voyage.InputType>
      | Voyage.Embeddings.Output<Voyage.Embeddings.Model>
      | Voyage.Multimodal.Output
  ) {
    return "detail" in response;
  }

  private get tokenizerUrl() {
    return this.absPath([import.meta.dirname, "../tokenizers/tokenizer.json"]);
  }

  private get clientConfigUrl() {
    return this.absPath([import.meta.dirname, "../tokenizers/client_config.json"]);
  }

  private loadTokenizer() {
    return (this.#voyageDown ??= this.fileToBufferAsync(this.tokenizerUrl).then(
      buffer => VoyageDown.openAsync(Buffer.from(buffer))
    ));
  }

  private loadImageLimits() {
    return (this.#imageLimits ??= this.fileToBufferAsync(
      this.clientConfigUrl,
      "utf-8"
    ).then(raw => {
      const config = JSON.parse<Voyage.CountUsage.ClientConfig>(
        typeof raw === "string" ? raw : raw.toString("utf-8")
      );
      return {
        pixelsMin: config.multimodal_image_pixels_min,
        pixelsMax: config.multimodal_image_pixels_max,
        pixelsPerToken: config.multimodal_image_to_tokens_ratio
      } satisfies VoyageImageLimits;
    }));
  }

  /**
   * Voyage's own count, from its tokenizer loaded in-process. The one
   * tokenizer file serves the contextual models and voyage-multimodal-3.5.
   */
  public async countTokens(
    texts: readonly string[],
    model: Voyage.Tokenize.Model = "voyage-context-4"
  ) {
    const tokenizer = await this.loadTokenizer();
    const { counts, total } = await tokenizer.countTokensAsync([...texts]);
    return { counts, total, model } satisfies Voyage.Tokenize.Result;
  }

  /**
   * What Voyage's client calls `count_usage`, for images whose pixel size is
   * already known: each input's text is counted as one string, and each image
   * by its pixels held within the model's bounds.
   */
  public async countUsage(
    inputs: readonly (readonly Voyage.CountUsage.Segment[])[],
    model: Voyage.CountUsage.Model = "voyage-multimodal-3.5"
  ) {
    const [tokenizer, limits] = await Promise.all([
      this.loadTokenizer(),
      this.loadImageLimits()
    ]);
    const texts = Array.of<string>();
    let image_pixels = 0;
    let image_tokens = 0;
    for (const input of inputs) {
      let text = "";
      for (const segment of input) {
        if ("t" in segment) {
          text += segment.t;
        } else {
          const usage = imageUsage(segment.w, segment.h, limits);
          image_pixels += usage.pixels;
          image_tokens += usage.tokens;
        }
      }
      texts.push(text);
    }
    const { total: text_tokens } = await tokenizer.countTokensAsync(texts);
    return {
      text_tokens,
      image_pixels,
      video_pixels: 0,
      total_tokens: text_tokens + image_tokens,
      model
    };
  }

  // TODO
  // ADD VIDEO COVERAGE HERE ONCE USERSTORE IS FULLY UP AND RUNNING FOR IMAGES/PDFS
  /**
   * `countUsage` for images still on disk: each `f` is a path, and the image's
   * pixel size is read from its header.
   */
  public async countUsageFromPaths(
    inputs: readonly (readonly ({ t: string } | { f: string })[])[],
    model: Voyage.CountUsage.Model = "voyage-multimodal-3.5"
  ) {
    const sized = await Promise.all(
      inputs.map(input =>
        Promise.all(
          input.map(async item => {
            if ("t" in item) return item;
            const { facts } = await specsAsync(Buffer.from(await this.fileToBufferAsync(item.f)));
            if (facts.type !== "image") {
              throw new Error(`countUsageFromPaths: not an image: ${item.f}`);
            }
            return { w: facts.image.width, h: facts.image.height };
          })
        )
      )
    );
    return await this.countUsage(sized, model);
  }
}
