import { alibabaMixin } from "@/providers/alibaba.ts";
import { anthropicMixin } from "@/providers/anthropic.ts";
import { cohereMixin } from "@/providers/cohere.ts";
import { deepSeekMixin } from "@/providers/deepseek.ts";
import { geminiMixin } from "@/providers/gemini.ts";
import { metaMixin } from "@/providers/meta.ts";
import { miniMaxMixin } from "@/providers/minimax.ts";
import { mistralMixin } from "@/providers/mistral.ts";
import { moonshotaiMixin } from "@/providers/moonshotai.ts";
import { openaiMixin } from "@/providers/openai.ts";
import { sakanaMixin } from "@/providers/sakana.ts";
import { vercelMixin } from "@/providers/vercel.ts";
import { grokMixin } from "@/providers/xai.ts";
import { zaiMixin } from "@/providers/zai.ts";
import { Fs } from "@d0paminedriven/fs";
import { Constructor } from "./types.ts";

const fs = new Fs(process.cwd());

const d = fs
  .readDir("src/providers")
  .filter(t => t.lastIndexOf(".") !== -1)
  .map(v => `import { } from "@/providers/${v}";`);

console.log(d.join("\n"));

export function ProviderRoutesMixin<Base extends Constructor>(base: Base) {
  return openaiMixin(
    metaMixin(
      alibabaMixin(
        deepSeekMixin(
          grokMixin(
            geminiMixin(
              anthropicMixin(
                moonshotaiMixin(
                  zaiMixin(
                    sakanaMixin(
                      miniMaxMixin(mistralMixin(vercelMixin(cohereMixin(base))))
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  );
}
