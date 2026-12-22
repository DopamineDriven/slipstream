import type {
  AnthropicResponse,
  GeminiResponse,
  ModeUnion,
  OmniMapperRT
} from "@/codegen-types.ts";
import { OpenAIRoster } from "@/providers/openai.ts";
import { Fs } from "@d0paminedriven/fs";
import * as dotenv from "dotenv";

dotenv.config({ quiet: true });

export class ModelServiceImage extends OpenAIRoster {
  public get providerModelImageApi() {
    return {
      openai: this.imageOpenAI,
      gemini: this.imageGemini,
      grok: this.imageGrok,
      meta: this.imageMeta
    } as const;
  }
}

export class ModelServiceVideo extends ModelServiceImage {
  public get providerModelVideoApi() {
    return {
      gemini: this.videoGemini,
      grok: this.videoGrok,
      meta: this.videoPureMeta
    } as const;
  }
}

export class ModelServiceAudio extends ModelServiceVideo {
  public get providerModelAudioApi() {
    return {
      gemini: this.audioGemini
    } as const;
  }
}

export class ModelServiceChat extends ModelServiceAudio {
  public get providerModelChatApi() {
    return {
      openai: this.chatOpenAI,
      gemini: this.chatGemini,
      grok: this.chatGrok,
      anthropic: this.chatAnthropic,
      meta: this.chatMeta,
      vercel: this.chatVercel,
      mistral: this.chatMistral,
      cohere: this.chatCohere,
      moonshotai: this.chatMoonshotAI,
      deepseek: this.chatDeepSeek,
      zai: this.chatZai,
      alibaba: this.chatAlibaba,
      minimax: this.chatMiniMax,
      sakana: this.chatSakana
    } as const;
  }
}

export class ModelServiceFetch extends ModelServiceChat {
  protected readonly anthropicKey = process.env.ANTHROPIC_API_KEY ?? "";
  protected readonly geminiKey = process.env.GOOGLE_API_KEY ?? "";

  public async getGemini() {
    const { default: gem } = await import("./__out__/gemini-results.json");
    return gem.models;
  }

  public async getAnthropic() {
    const { default: anthr } = await import("./__out__/anthropic-results.json");
    return anthr.data;
  }

  public async getAnthropicAndGemini() {
    const [anthropicData, geminiData] = await Promise.all([
      this.getAnthropic(),
      this.getGemini()
    ]);
    return {
      anthropicData,
      geminiData
    };
  }
}

export class ModelServiceMapper extends ModelServiceFetch {
  private async modelAudioMapper(modelKeys = true) {
    const geminiData = await this.getGemini();
    return Array.from(Object.entries(this.providerModelAudioApi)).map(
      ([provider, models]) => {
        const p = provider as keyof typeof this.providerModelAudioApi;
        switch (p) {
          case "gemini":
          default: {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name =
                geminiData.find(t => t.name === `models/${model}`)
                  ?.displayName ?? model;
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
        }
      }
    );
  }

  private async modelChatMapper(modelKeys = true) {
    const { anthropicData, geminiData } = await this.getAnthropicAndGemini();

    return Array.from(Object.entries(this.providerModelChatApi)).map(
      ([provider, models]) => {
        const p = provider as keyof typeof this.providerModelChatApi;
        switch (p) {
          case "alibaba": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toAlibabaDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "anthropic": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name =
                anthropicData.find(t => t.id === model)?.display_name ?? model;
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "cohere": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toCohereDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "deepseek": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toDeepseekDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "gemini": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name =
                geminiData.find(t => t.name === `models/${model}`)
                  ?.displayName ?? model;
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "grok": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toGrokDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "meta": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMetaDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "minimax": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMinimaxDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "mistral": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMistralDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "moonshotai": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMoonshotAIDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "openai": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toOpenAIDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "sakana": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toSakanaDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "vercel": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toVercelDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "zai":
          default: {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toZaiDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
        }
      }
    );
  }

  private async modelImageMapper(modelKeys = true) {
    const geminiData = await this.getGemini();
    return Array.from(Object.entries(this.providerModelImageApi)).map(
      ([provider, models]) => {
        const p = provider as keyof typeof this.providerModelImageApi;
        switch (p) {
          case "gemini": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name =
                geminiData.find(t => t.name === `models/${model}`)
                  ?.displayName ?? model;
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "grok": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toGrokDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "meta": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMetaDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "openai":
          default: {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toOpenAIDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
        }
      }
    );
  }

  private async modelVideoMapper(modelKeys = true) {
    const geminiData = await this.getGemini();
    return Array.from(Object.entries(this.providerModelVideoApi)).map(
      ([provider, models]) => {
        const p = provider as keyof typeof this.providerModelVideoApi;
        switch (p) {
          case "gemini": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name =
                geminiData.find(t => t.name === `models/${model}`)
                  ?.displayName ?? model;
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "meta": {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toMetaDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
          case "grok":
          default: {
            const helper = Array.of<[string, string]>();
            for (const model of models) {
              const name = this.toGrokDisplayName(model);
              if (modelKeys === true) {
                helper.push([model, name]);
              } else {
                helper.push([name, model]);
              }
            }
            return helper;
          }
        }
      }
    );
  }

  public async modelMapper<
    const T extends "audio" | "chat" | "image" | "video" = "chat"
  >(t: T, modelKeys = true) {
    if (t === "audio") {
      return await this.modelAudioMapper(modelKeys);
    } else if (t === "chat") {
      return await this.modelChatMapper(modelKeys);
    } else if (t === "image") {
      return await this.modelImageMapper(modelKeys);
    } else {
      return await this.modelVideoMapper(modelKeys);
    }
  }
}

export class ModelServiceDisplayNameModelId extends ModelServiceMapper {
  private async displayNameModelIdGenAudio<
    const T extends "keys=model-id" | "keys=display-name",
    const V extends "model-id-only" | "display-name-only"
  >(target: T, arrayOnly?: V) {
    const mapper = await this.modelMapper(
      "audio",
      target === "keys=display-name" ? false : true
    );
    const gemini = mapper[0];
    if (!gemini) {
      throw new Error("empty data in displayNameModelIdGenAudio");
    }
    if (typeof arrayOnly !== "undefined") {
      if (arrayOnly === "display-name-only") {
        if (target === "keys=display-name") {
          return {
            gemini: gemini.map(([keys, _v]) => keys)
          };
        } else {
          return { gemini: gemini.map(([_, vals]) => vals) };
        }
      } else {
        if (target === "keys=display-name") {
          return { gemini: gemini.map(([_, vals]) => vals) };
        } else {
          return {
            gemini: gemini.map(([keys, _v]) => keys)
          };
        }
      }
    }
    return {
      gemini: Object.fromEntries(gemini)
    };
  }
  private async displayNameModelIdGenChat<
    const T extends "keys=model-id" | "keys=display-name",
    const V extends "model-id-only" | "display-name-only"
  >(target: T, arrayOnly?: V) {
    const mapper = await this.modelMapper(
      "chat",
      target === "keys=display-name" ? false : true
    );

    const openai = mapper[0];
    const gemini = mapper[1];
    const meta = mapper[4];
    const vercel = mapper[5];
    const grok = mapper[2];
    const anthropic = mapper[3];
    const mistral = mapper[6];
    const cohere = mapper[7];
    const moonshotai = mapper[8];
    const deepseek = mapper[9];
    const zai = mapper[10];
    const alibaba = mapper[11];
    const minimax = mapper[12];
    const sakana = mapper[13];

    if (
      !openai ||
      !gemini ||
      !grok ||
      !anthropic ||
      !meta ||
      !vercel ||
      !mistral ||
      !cohere ||
      !moonshotai ||
      !deepseek ||
      !zai ||
      !alibaba ||
      !minimax ||
      !sakana
    ) {
      throw new Error("empty data in displayNameModelIdGen");
    }
    if (typeof arrayOnly !== "undefined") {
      if (arrayOnly === "display-name-only") {
        if (target === "keys=display-name") {
          return {
            openai: openai.map(([keys, _v]) => keys),
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _]) => keys),
            anthropic: anthropic.map(([keys, _]) => keys),
            meta: meta.map(([keys, _v]) => keys),
            vercel: vercel.map(([keys, _v]) => keys),
            mistral: mistral.map(([keys, _v]) => keys),
            cohere: cohere.map(([keys, _v]) => keys),
            moonshotai: moonshotai.map(([keys, _v]) => keys),
            deepseek: deepseek.map(([keys, _v]) => keys),
            zai: zai.map(([keys, _v]) => keys),
            alibaba: alibaba.map(([keys, _v]) => keys),
            minimax: minimax.map(([keys, _v]) => keys),
            sakana: sakana.map(([keys, _v]) => keys)
          };
        } else {
          return {
            openai: openai.map(([_, vals]) => vals),
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            anthropic: anthropic.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals),
            vercel: vercel.map(([_, vals]) => vals),
            mistral: mistral.map(([_, vals]) => vals),
            cohere: cohere.map(([_, vals]) => vals),
            moonshotai: moonshotai.map(([_, vals]) => vals),
            deepseek: deepseek.map(([_, vals]) => vals),
            zai: zai.map(([_, vals]) => vals),
            alibaba: alibaba.map(([_, vals]) => vals),
            minimax: minimax.map(([_, vals]) => vals),
            sakana: sakana.map(([_, vals]) => vals)
          };
        }
      } else {
        if (target === "keys=display-name") {
          return {
            openai: openai.map(([_, vals]) => vals),
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            anthropic: anthropic.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals),
            vercel: vercel.map(([_, vals]) => vals),
            mistral: mistral.map(([_, vals]) => vals),
            cohere: cohere.map(([_, vals]) => vals),
            moonshotai: moonshotai.map(([_, vals]) => vals),
            deepseek: deepseek.map(([_, vals]) => vals),
            zai: zai.map(([_, vals]) => vals),
            alibaba: alibaba.map(([_, vals]) => vals),
            minimax: minimax.map(([_, vals]) => vals),
            sakana: sakana.map(([_, vals]) => vals)
          };
        } else {
          return {
            openai: openai.map(([keys, _v]) => keys),
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _]) => keys),
            anthropic: anthropic.map(([keys, _]) => keys),
            meta: meta.map(([keys, _v]) => keys),
            vercel: vercel.map(([keys, _v]) => keys),
            mistral: mistral.map(([keys, _v]) => keys),
            cohere: cohere.map(([keys, _v]) => keys),
            moonshotai: moonshotai.map(([keys, _v]) => keys),
            deepseek: deepseek.map(([keys, _v]) => keys),
            zai: zai.map(([keys, _v]) => keys),
            alibaba: alibaba.map(([keys, _v]) => keys),
            minimax: minimax.map(([keys, _v]) => keys),
            sakana: sakana.map(([keys, _v]) => keys)
          };
        }
      }
    }
    return {
      openai: Object.fromEntries(openai),
      gemini: Object.fromEntries(gemini),
      grok: Object.fromEntries(grok),
      anthropic: Object.fromEntries(anthropic),
      meta: Object.fromEntries(meta),
      vercel: Object.fromEntries(vercel),
      mistral: Object.fromEntries(mistral),
      cohere: Object.fromEntries(cohere),
      moonshotai: Object.fromEntries(moonshotai),
      deepseek: Object.fromEntries(deepseek),
      zai: Object.fromEntries(zai),
      alibaba: Object.fromEntries(alibaba),
      minimax: Object.fromEntries(minimax),
      sakana: Object.fromEntries(sakana)
    };
  }

  private async displayNameModelIdGenImage<
    const T extends "keys=model-id" | "keys=display-name",
    const V extends "model-id-only" | "display-name-only"
  >(target: T, arrayOnly?: V) {
    const mapper = await this.modelMapper(
      "image",
      target === "keys=display-name" ? false : true
    );
    const openai = mapper[0];
    const gemini = mapper[1];
    const grok = mapper[2];
    const meta = mapper[3];

    if (!openai || !gemini || !grok || !meta)
      throw new Error("empty data in displayNameModelIdGen");

    if (typeof arrayOnly !== "undefined") {
      if (arrayOnly === "display-name-only") {
        if (target === "keys=display-name") {
          return {
            openai: openai.map(([keys, _v]) => keys),
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _]) => keys),
            meta: meta.map(([keys, _v]) => keys)
          };
        } else {
          return {
            openai: openai.map(([_, vals]) => vals),
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals)
          };
        }
      } else {
        if (target === "keys=display-name") {
          return {
            openai: openai.map(([_, vals]) => vals),
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals)
          };
        } else {
          return {
            openai: openai.map(([keys, _v]) => keys),
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _]) => keys),
            meta: meta.map(([keys, _v]) => keys)
          };
        }
      }
    }
    return {
      openai: Object.fromEntries(openai),
      gemini: Object.fromEntries(gemini),
      grok: Object.fromEntries(grok),
      meta: Object.fromEntries(meta)
    };
  }

  private async displayNameModelIdGenVideo<
    const T extends "keys=model-id" | "keys=display-name",
    const V extends "model-id-only" | "display-name-only"
  >(target: T, arrayOnly?: V) {
    const mapper = await this.modelMapper(
      "video",
      target === "keys=display-name" ? false : true
    );
    const gemini = mapper[0];
    const grok = mapper[1];
    const meta = mapper[2];
    if (!gemini || !grok || !meta)
      throw new Error("empty data in displayNameModelIdGen");

    if (typeof arrayOnly !== "undefined") {
      if (arrayOnly === "display-name-only") {
        if (target === "keys=display-name") {
          return {
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _v]) => keys),
            meta: meta.map(([keys, _id]) => keys)
          };
        } else {
          return {
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals)
          };
        }
      } else {
        if (target === "keys=display-name") {
          return {
            gemini: gemini.map(([_, vals]) => vals),
            grok: grok.map(([_, vals]) => vals),
            meta: meta.map(([_, vals]) => vals)
          };
        } else {
          return {
            gemini: gemini.map(([keys, _v]) => keys),
            grok: grok.map(([keys, _v]) => keys),
            meta: meta.map(([keys, _id]) => keys)
          };
        }
      }
    }
    return {
      gemini: Object.fromEntries(gemini),
      grok: Object.fromEntries(grok),
      meta: Object.fromEntries(meta)
    };
  }

  public async omniMapper<
    const S extends ModeUnion,
    const T extends "keys=model-id" | "keys=display-name",
    const V extends "model-id-only" | "display-name-only"
  >(mode: S, target: T, arrayOnly?: V): Promise<OmniMapperRT> {
    switch (mode) {
      case "audio": {
        return await (arrayOnly
          ? this.displayNameModelIdGenAudio(target, arrayOnly)
          : this.displayNameModelIdGenAudio(target));
      }
      case "default": {
        return await (arrayOnly
          ? this.displayNameModelIdGenChat(target, arrayOnly)
          : this.displayNameModelIdGenChat(target));
      }
      case "img": {
        return await (arrayOnly
          ? this.displayNameModelIdGenImage(target, arrayOnly)
          : this.displayNameModelIdGenImage(target));
      }
      case "video": {
        return await (arrayOnly
          ? this.displayNameModelIdGenVideo(target, arrayOnly)
          : this.displayNameModelIdGenVideo(target));
      }
      default: {
        throw new Error(`error in omniMapper `);
      }
    }
  }
}

export class ModelServiceExe extends ModelServiceDisplayNameModelId {
  constructor(protected fs: Fs) {
    super();
  }
  private get format() {
    return {
      default: "",
      img: "ImgGen",
      video: "VideoGen",
      audio: "AudioGen"
    } as const;
  }

  private async displayNameToModelIdsScaffold(t: ModeUnion) {
    const displayNameToModelId = await this.omniMapper(t, "keys=display-name");
    // prettier-ignore
    return `export const displayNameToModelId${this.format[t]} = ${JSON.stringify(displayNameToModelId, null, 2)} as const;` as const;
  }

  private async displayNameOnlyScaffold(t: ModeUnion) {
    const displayNameOnly = await this.omniMapper(
      t,
      "keys=display-name",
      "display-name-only"
    );
    // prettier-ignore
    return `export const displayNameModelsByProvider${this.format[t]} = ${JSON.stringify(displayNameOnly, null, 2)} as const;` as const;
  }

  private async modelIdsOnlyScaffold(t: ModeUnion) {
    const modelIdsOnly = await this.omniMapper(
      t,
      "keys=model-id",
      "model-id-only"
    );
    // prettier-ignore
    return `export const modelIdsByProvider${this.format[t]} = ${JSON.stringify(modelIdsOnly, null, 2)} as const;` as const;
  }

  private async modelIdToDisplayNameScaffold(t: ModeUnion) {
    const modelIdToDisplayName = await this.omniMapper(t, "keys=model-id");
    // prettier-ignore
    return `export const modelIdToDisplayName${this.format[t]} = ${JSON.stringify(modelIdToDisplayName, null, 2)} as const;` as const;
  }

  private async displayNameToModelIdObj() {
    const prefix = `src/codegen/__gen__/display-name-to-model-id`;
    return {
      template: {
        default: await this.displayNameToModelIdsScaffold("default"),
        img: await this.displayNameToModelIdsScaffold("img"),
        video: await this.displayNameToModelIdsScaffold("video"),
        audio: await this.displayNameToModelIdsScaffold("audio")
      },
      path: {
        default: `${prefix}.ts`,
        img: `${prefix}-img-gen.ts`,
        video: `${prefix}-video-gen.ts`,
        audio: `${prefix}-audio-gen.ts`
      }
    } as const;
  }

  private async displayNameOnlyObj() {
    const prefix = `src/codegen/__gen__/display-names-by-provider`;
    return {
      template: {
        default: await this.displayNameOnlyScaffold("default"),
        img: await this.displayNameOnlyScaffold("img"),
        video: await this.displayNameOnlyScaffold("video"),
        audio: await this.displayNameOnlyScaffold("audio")
      },
      path: {
        default: `${prefix}.ts`,
        img: `${prefix}-img-gen.ts`,
        video: `${prefix}-video-gen.ts`,
        audio: `${prefix}-audio-gen.ts`
      }
    } as const;
  }

  private async modelIdToDisplayNameObj() {
    const prefix = `src/codegen/__gen__/model-id-to-display-name`;
    return {
      template: {
        default: await this.modelIdToDisplayNameScaffold("default"),
        img: await this.modelIdToDisplayNameScaffold("img"),
        video: await this.modelIdToDisplayNameScaffold("video"),
        audio: await this.modelIdToDisplayNameScaffold("audio")
      },
      path: {
        default: `${prefix}.ts`,
        img: `${prefix}-img-gen.ts`,
        video: `${prefix}-video-gen.ts`,
        audio: `${prefix}-audio-gen.ts`
      }
    } as const;
  }

  private async modelIdsOnlyObj() {
    const prefix = `src/codegen/__gen__/model-ids-by-provider`;
    return {
      template: {
        default: await this.modelIdsOnlyScaffold("default"),
        img: await this.modelIdsOnlyScaffold("img"),
        video: await this.modelIdsOnlyScaffold("video"),
        audio: await this.modelIdsOnlyScaffold("audio")
      },
      path: {
        default: `${prefix}.ts`,
        img: `${prefix}-img-gen.ts`,
        video: `${prefix}-video-gen.ts`,
        audio: `${prefix}-audio-gen.ts`
      }
    } as const;
  }

  public async preExe() {
    const providers = {
      anthropic: {
        url: "https://api.anthropic.com/v1/models?limit=100",
        headers: {
          "x-api-key": this.anthropicKey,
          "anthropic-version": "2023-06-01"
        }
      },
      gemini: {
        url: `https://generativelanguage.googleapis.com/v1alpha/models?key=${this.geminiKey}&pageSize=1000`,
        headers: { "Content-Type": "application/json" }
      }
    } as const;

    (async () => {
      for (const [u, k] of Object.entries(providers)) {
        const data = await fetch(k.url, { headers: k.headers }).then(
          async v => await v.text()
        );
        const parsed = JSON.parse<GeminiResponse | AnthropicResponse>(data);
        const path = `src/codegen/__out__/${u}-results.json`;
        this.fs.withWs(path, JSON.stringify(parsed, null, 2));
      }
    })().catch(e => e);
  }

  public async exe(target: ModeUnion) {
    const [
      displayNameToModelIdObj,
      displayNameOnlyObj,
      modelIdToDisplayNameObj,
      modelIdsOnlyObj
    ] = await Promise.all([
      this.displayNameToModelIdObj(),
      this.displayNameOnlyObj(),
      this.modelIdToDisplayNameObj(),
      this.modelIdsOnlyObj()
    ]);

    this.fs.withWs(
      displayNameToModelIdObj.path[target],
      displayNameToModelIdObj.template[target]
    );
    this.fs.withWs(
      displayNameOnlyObj.path[target],
      displayNameOnlyObj.template[target]
    );
    this.fs.withWs(
      modelIdToDisplayNameObj.path[target],
      modelIdToDisplayNameObj.template[target]
    );
    this.fs.withWs(
      modelIdsOnlyObj.path[target],
      modelIdsOnlyObj.template[target]
    );
  }
}

if (process.argv[3] === "pregen") {
  const fs = new Fs(process.cwd());
  const codegen = new ModelServiceExe(fs);
  codegen.preExe().catch(t => console.error(t));
}

if (
  process.argv[3] === "img" ||
  process.argv[3] === "default" ||
  process.argv[3] === "video" ||
  process.argv[3] === "audio"
) {
  const fs = new Fs(process.cwd());
  const codegen = new ModelServiceExe(fs);
  codegen.exe(process.argv[3]).catch(err => console.error(err));
}
