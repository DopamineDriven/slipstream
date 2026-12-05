# Provider rosters as mixins: blueprint

2026-11-30. Scope is `packages/types/src/providers/` only. Nothing in the repo has been changed for this; the build described under "Checked" lives in a scratch folder.

## Goal

Unite the 14 roster classes without chaining them, so any one provider can be imported on its own. No method, list or name map changes. The pattern is the one already in `packages/db/src/factory.ts`.

Not in scope: codegen (it keeps working once its base class is the united one), the predicates in `apps/ws-server/src/models/index.ts`, and the ids themselves.

## Today

One line of inheritance, root first:

```
CohereRoster <- VercelRoster <- MistralRoster <- MiniMaxRoster <- SakanaRoster <- ZaiRoster
  <- MoonshotaiRoster <- AnthropicRoster <- GeminiRoster <- GrokRoster <- DeepSeekRoster
  <- AlibabaRoster <- MetaRoster <- OpenAIRoster
```

- `OpenAIRoster` is the tip, so it carries all 101 members and is what codegen extends.
- Importing `GrokRoster` brings nine other providers with it; only `CohereRoster` stands alone.
- Each file holds four kinds of member, all public: list getters (`chatGrok`, `imageGrok`, …), one `X_NAME_OVERRIDES` field, `filterForX(id)`, `toXDisplayName(id)`.
- No roster reads another provider's members.
- Consumers: `src/codegen/index.ts` (`ModelServiceImage extends OpenAIRoster`) and the 14 re-exports at the end of `src/index.ts`. Nothing else.

## Target

Three things per provider file change, and nothing inside the class body:

1. the import of the previous roster goes;
2. the class header becomes a mixin function;
3. a standalone class of the old name is exported under it.

`cohere.ts` before:

```ts
export class CohereRoster {
  // members
}
```

After:

```ts
import type { Constructor, HasRosterBase } from "@/providers/base.ts";
import { RosterBase } from "@/providers/base.ts";

export function CohereRosterMixin<
  TBase extends Constructor<any[], HasRosterBase>
>(Base: TBase) {
  return class CohereRosterMixinClass extends Base {
    // members, byte for byte
  };
}

export class CohereRoster extends CohereRosterMixin(RosterBase) {}
```

The other 13 are the same edit, with `import { PreviousRoster } from "@/providers/previous.ts"` removed.

### New file: `src/providers/base.ts`

The shared base is a mixin too, the way `dbBaseMixin` and `ProviderBaseMixin` are. Each provider mixin requires it through `HasRosterBase`, as the db mixins require `HasDbOpts` and the ws-server provider mixins require `HasOpts`.

```ts
export type Constructor<A extends unknown[] = any[], I = object> = new (
  ...args: A
) => I;

export interface HasRosterBase {
  has<const T extends readonly string[]>(list: T, id: string): id is T[number];
}

export function RosterBaseMixin<TBase extends Constructor>(Base: TBase) {
  return class RosterBaseMixinClass extends Base implements HasRosterBase {
    public has<const T extends readonly string[]>(
      list: T,
      id: string
    ): id is T[number] {
      return list.includes(id);
    }
  };
}

export class RosterRoot {}

export class RosterBase extends RosterBaseMixin(RosterRoot) {}
```

- `Constructor` is the same line as in `factory.ts`. TypeScript requires `any[]` there for a mixin base.
- The rosters take no arguments and read no configuration, so there are no options to share yet. What they share is logic. `has` is the first of it: additive, used by nothing in the 14 files until a body is changed to call it.
- If options appear later (say, hiding preview models in prod), they belong here behind the same interface, exactly as `opts` sits on `ProviderBaseMixin`.
- Other shared things that could move here later, each a change to method bodies and so not part of this step: the 14 `toXDisplayName` bodies, which are the same three lines with different names, and the list of provider keys that `ProviderServiceBase.providers` writes out by hand.

### New file: `src/providers/rosters.ts`

```ts
import type { Constructor } from "@/providers/base.ts";
import { AlibabaRosterMixin } from "@/providers/alibaba.ts";
import { AnthropicRosterMixin } from "@/providers/anthropic.ts";
import { RosterBaseMixin, RosterRoot } from "@/providers/base.ts";
import { CohereRosterMixin } from "@/providers/cohere.ts";
import { DeepSeekRosterMixin } from "@/providers/deepseek.ts";
import { GeminiRosterMixin } from "@/providers/gemini.ts";
import { MetaRosterMixin } from "@/providers/meta.ts";
import { MiniMaxRosterMixin } from "@/providers/minimax.ts";
import { MistralRosterMixin } from "@/providers/mistral.ts";
import { MoonshotaiRosterMixin } from "@/providers/moonshotai.ts";
import { OpenAIRosterMixin } from "@/providers/openai.ts";
import { SakanaRosterMixin } from "@/providers/sakana.ts";
import { VercelRosterMixin } from "@/providers/vercel.ts";
import { GrokRosterMixin } from "@/providers/xai.ts";
import { ZaiRosterMixin } from "@/providers/zai.ts";

export function ProviderRostersMixin<TBase extends Constructor>(Base: TBase) {
  return OpenAIRosterMixin(
    MetaRosterMixin(
      AlibabaRosterMixin(
        DeepSeekRosterMixin(
          GrokRosterMixin(
            GeminiRosterMixin(
              AnthropicRosterMixin(
                MoonshotaiRosterMixin(
                  ZaiRosterMixin(
                    SakanaRosterMixin(
                      MiniMaxRosterMixin(
                        MistralRosterMixin(
                          VercelRosterMixin(
                            CohereRosterMixin(RosterBaseMixin(Base))
                          )
                        )
                      )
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

export class ProviderRosters extends ProviderRostersMixin(RosterRoot) {}
```

- `ProviderRosters` is the united class: what `OpenAIRoster` is today.
- `ProviderRostersMixin` is the same thing as a function, so it can sit on top of a class that already has a base and constructor arguments. It applies the shared base itself, so the class underneath needs nothing.
- The nesting keeps today's order. Order has no effect on behaviour since no member name is shared.
- Names are placeholders.

## The one thing that changes meaning

`OpenAIRoster` stops being "everything". After the change it has its own 9 members; today it has 101. Anything that used it as the full set moves to `ProviderRosters`:

- `src/codegen/index.ts` line 14: `extends OpenAIRoster` becomes `extends ProviderRosters`. That is the only such use.
- `src/index.ts`: the 14 existing re-exports stay valid as written. Add `ProviderRosters` and `ProviderRostersMixin` beside them, and the per-provider mixin functions if they are wanted outside the package.

## Rules that keep it working

- Every member stays `public`. An exported mixin class cannot declare `private` or `protected` members.
- No constructors inside the mixins. Fields with initialisers (`X_NAME_OVERRIDES = { … } as const`) are fine.
- Keep the provider suffix on member names. All 14 share one namespace on the united class, and a clash only errors when the two types disagree.
- If a roster ever needs another provider's members, constrain its base the way `DbServiceMixin` requires `HasDbOpts`: `TBase extends Constructor<any[], GeminiRoster>`.
- Applying a mixin over a class with constructor arguments keeps those arguments checked: a wrong or missing argument is still an error at `new` and at `super(...)`.

## Importing one provider

- In source and in a bundled app, `import { GrokRoster } from "@slipstream/types"` now pulls `xai` and `base` only. The package is unbundled and marked `sideEffects: false`.
- In Node the root entry still evaluates every module it re-exports. For a true single-provider import there, add a subpath beside `./contract/*` in `packages/types/package.json`:

```json
"./providers/*": "./dist/providers/*.js"
```

- `tsdown.config.ts` entries come from `gen:tsdown` at prebuild, so `base.ts` and `rosters.ts` are picked up without hand edits.

## Correction, 2026-12-05: the by-provider lists already exist as generated output

Andrew pointed at `packages/types/src/codegen/__gen__/`. Those files already hold every list keyed by provider and typed by key: `modelIdsByProvider`, `modelIdsByProviderImgGen`, `modelIdsByProviderVideoGen`, `modelIdsByProviderAudioGen`, `modelIdToDisplayName`, `displayNameToModelId` and the display-name lists. `src/models.ts` builds the app-facing types and getters on them.

So the two maps in the next section (`listsByProvider`, `namesByProvider`) are a second copy of generated output. Recommendation now:

- **The umbrella over the mixins** stays the source codegen reads, with the base (provider keys and the narrowing methods). It declares no maps.
- **`get`, `has` and `displayName` read the generated lists.** Same lookup technique, no list of their own. They belong beside the generated lists, not in the file codegen imports, or the source would import its own output.

A probe of that second point compiles with nothing suppressed: `get(provider)` returns `modelIdsByProvider[provider]` and `modelIdToDisplayName[provider]`; `image`, `video` and `audio` take only the providers that have that list (`image("cohere")` is a compile error); `has` narrows through `Object.hasOwn(modelIdToDisplayName[provider], id)`.

What `models.ts` holds by hand today, each matching the rosters when compared on 2026-12-05: `providerModelImageGenApi`, `providerModelVideoGenApi`, `imageGenProviders`, and the 14-way `isProvider`. It also has 43 casts, two long `switch` getters (`getModelIdByDisplayName`, `getDisplayNameByModelId`) and eight conditional types of about 30 lines each (`GetModelsForProviderRT` and its siblings). A keyed lookup on the generated lists gives the same types without them. That is a larger cleanup, for after the ship.

One bug seen there: `getModelsForProviderAudioGen("gemini")` and `getDisplayNamesForProviderAudioGen("gemini")` return `[0, 1, 2]`. Their last step is `.map((_tt, vv) => vv)`, which takes the index, where the other getters destructure `([_tt, vv])`. Nothing in the apps calls either.

The next section is kept as the record of the map-based version and of the checks, which carry over.

## The umbrella class, with `get` (2026-12-04, revised 2026-12-05)

Written against the mixins as they now exist in `packages/types/src/providers/` (`cohereMixin`, `grokMixin`, …, `Constructor` in `types.ts`). The earlier sections of this doc use the names from the first sketch (`CohereRosterMixin`, `RosterBaseMixin`); the shape is the same.

Requirement: one class that carries every provider's members, is consumed by codegen and everywhere else, and has a `get` method that targets one provider. Fully typed, with nothing suppressed.

### What goes in the base and what goes on top

The base sits underneath the mixins, so it cannot see any provider's members. That decides the split:

- **Base (`ProviderRostersBase`):** what does not depend on any provider's members: the list of provider keys (the same job `ProviderServiceBase.providers` has in ws-server) and the methods that narrow a string to a set of providers. `RosterProvider`, `ImageProvider`, `VideoProvider` and `AudioProvider` are derived from it.
- **Top (`ProviderRosters`):** everything that spans providers, because only the final class can see `chatGrok`, `COHERE_NAME_OVERRIDES` and the rest.

The base is a plain class, not a mixin. A base mixin is needed when the base has to go over some other class, or when the provider mixins must require its members through an interface, as `HasOpts` and `HasDbOpts` do. Neither applies while the provider mixins read only their own members.

In ws-server the base also carries `opts`, because every provider mixin there reads `this.opts`. The roster mixins read only their own members and take no options, so there is no `opts` here until something needs one.

### Members

| Member | Where | What it gives |
|---|---|---|
| `providers` | base | the provider keys, in the order written |
| `narrowProviders(p)` | base | narrows a string to a provider key; derived from `providers` |
| `narrowImageProviders(p)`, `narrowVideoProviders(p)`, `narrowAudioProviders(p)` | base | narrow a string to the providers with that modality. Plain equality chains, so the compiler infers the predicate |
| `listsByProvider` | top | per provider: `chat`, `image`, `video`, `audio`. A provider without a modality has an empty list, so every provider has the same four fields |
| `namesByProvider` | top | per provider: its `X_NAME_OVERRIDES` |
| `get(provider)` | top | that provider's four lists and its names |
| `has(provider, id)` | top | narrows `id` to that provider's ids |
| `displayName(provider, id)` | top | the display name; `id` must be one of that provider's ids |
| `providerOf(id)` | top | which provider owns an id, or `undefined` |

The two maps are fields, built once when the class is constructed. They are this class's version of the ws-server `#store`, written as a literal so each key keeps its own type. A loop over `providers` cannot build them: the member names differ per provider (`chatGrok`, `chatCohere`), so the only typed route from a key to its members is to write the entry.

### What the compiler checks

- `listsByProvider` is checked against the base: a provider in the list with no entry is an error, and so is an entry whose key is not in the list.
- The same check ties each modality to the base's narrowing methods. A provider the base calls an image provider must have a non-empty `image` list, and every other provider must have an empty one. Likewise for video and audio. So the hand-written predicates cannot drift from the lists.
- After `narrowImageProviders(p)`, `get(p).image` is known to be non-empty.
- `namesByProvider` is checked against the chat lists: a chat id with no display name is an error, and so is pointing a provider at another provider's names.
- A value read from a map by a generic key is typed by that key, so `get("grok")` is Grok's exact members and `get(p)` for a `p` only known at runtime is the union, from one signature. No overloads and no `switch`.
- The one written type predicate is on `has`, because `Object.hasOwn` does not narrow by itself.

The class extends the mixin chain directly, the way `ProviderService` does in ws-server. A wrapper function around the chain would only earn its place if the whole set had to go over a second base class, and it would carry the flat members only, not `get` or the maps.

Two maps, not one nested map, because of how TypeScript types the name lookup: `names[id]` only type-checks for a generic provider when `names` comes straight from a map indexed by that provider. Reading it through a nested object's property loses the link.

```ts
import type { Provider } from "@/models.ts";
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

class ProviderRostersBase {
  public readonly providers = [
    "anthropic",
    "mistral",
    "cohere",
    "gemini",
    "grok",
    "meta",
    "openai",
    "vercel",
    "deepseek",
    "moonshotai",
    "zai",
    "alibaba",
    "minimax",
    "sakana"
  ] as const satisfies Provider[];

  public narrowProviders(p: string) {
    return (
      p === "anthropic" ||
      p === "mistral" ||
      p === "cohere" ||
      p === "gemini" ||
      p === "grok" ||
      p === "meta" ||
      p === "openai" ||
      p === "vercel" ||
      p === "deepseek" ||
      p === "moonshotai" ||
      p === "zai" ||
      p === "alibaba" ||
      p === "minimax" ||
      p === "sakana"
    );
  }

  public narrowImageProviders(p: string) {
    return p === "gemini" || p === "grok" || p === "meta" || p === "openai";
  }

  public narrowVideoProviders(p: string) {
    return p === "gemini" || p === "grok";
  }

  public narrowAudioProviders(p: string) {
    return p === "gemini";
  }
}

type Narrowed<F> = F extends (p: string) => p is (infer T extends string)
  ? T
  : never;

export type RosterProvider = ProviderRostersBase["providers"][number];

export type ImageProvider = Narrowed<ProviderRostersBase["narrowImageProviders"]>;

export type VideoProvider = Narrowed<ProviderRostersBase["narrowVideoProviders"]>;

export type AudioProvider = Narrowed<ProviderRostersBase["narrowAudioProviders"]>;

type Some = readonly [string, ...string[]];

export class ProviderRosters extends openaiMixin(
  metaMixin(
    alibabaMixin(
      deepSeekMixin(
        grokMixin(
          geminiMixin(
            anthropicMixin(
              moonshotaiMixin(
                zaiMixin(
                  sakanaMixin(
                    miniMaxMixin(
                      mistralMixin(vercelMixin(cohereMixin(ProviderRostersBase)))
                    )
                  )
                )
              )
            )
          )
        )
      )
    )
  )
  ) {
  public readonly listsByProvider = {
    openai: {
      chat: this.chatOpenAI,
      image: this.imageOpenAI,
      video: [],
      audio: []
    },
    gemini: {
      chat: this.chatGemini,
      image: this.imageGemini,
      video: this.videoGemini,
      audio: this.audioGemini
    },
    grok: {
      chat: this.chatGrok,
      image: this.imageGrok,
      video: this.videoGrok,
      audio: []
    },
    anthropic: {
      chat: this.chatAnthropic,
      image: [],
      video: [],
      audio: []
    },
    meta: {
      chat: this.chatMeta,
      image: this.imageMeta,
      video: [],
      audio: []
    },
    vercel: {
      chat: this.chatVercel,
      image: [],
      video: [],
      audio: []
    },
    mistral: {
      chat: this.chatMistral,
      image: [],
      video: [],
      audio: []
    },
    cohere: {
      chat: this.chatCohere,
      image: [],
      video: [],
      audio: []
    },
    moonshotai: {
      chat: this.chatMoonshotAI,
      image: [],
      video: [],
      audio: []
    },
    deepseek: {
      chat: this.chatDeepSeek,
      image: [],
      video: [],
      audio: []
    },
    zai: {
      chat: this.chatZai,
      image: [],
      video: [],
      audio: []
    },
    alibaba: {
      chat: this.chatAlibaba,
      image: [],
      video: [],
      audio: []
    },
    minimax: {
      chat: this.chatMiniMax,
      image: [],
      video: [],
      audio: []
    },
    sakana: {
      chat: this.chatSakana,
      image: [],
      video: [],
      audio: []
    }
  } as const satisfies {
    [P in RosterProvider]: {
      chat: Some;
      image: P extends ImageProvider ? Some : readonly [];
      video: P extends VideoProvider ? Some : readonly [];
      audio: P extends AudioProvider ? Some : readonly [];
    };
  };

  public readonly namesByProvider = {
    openai: this.OPENAI_NAME_OVERRIDES,
    gemini: this.GEMINI_NAME_OVERRIDES,
    grok: this.GROK_NAME_OVERRIDES,
    anthropic: this.ANTHROPIC_NAME_OVERRIDES,
    meta: this.META_NAME_OVERRIDES,
    vercel: this.VERCEL_NAME_OVERRIDES,
    mistral: this.MISTRAL_NAME_OVERRIDES,
    cohere: this.COHERE_NAME_OVERRIDES,
    moonshotai: this.MOONSHOTAI_NAME_OVERRIDES,
    deepseek: this.DEEPSEEK_NAME_OVERRIDES,
    zai: this.ZAI_NAME_OVERRIDES,
    alibaba: this.ALIBABA_NAME_OVERRIDES,
    minimax: this.MINIMAX_NAME_OVERRIDES,
    sakana: this.SAKANA_NAME_OVERRIDES
  } as const satisfies {
    [P in RosterProvider]: Readonly<
      Record<ProviderRosters["listsByProvider"][P]["chat"][number], string>
    >;
  };

  public get<const P extends RosterProvider>(provider: P) {
    return {
      ...this.listsByProvider[provider],
      names: this.namesByProvider[provider]
    } as const;
  }

  public has<const P extends RosterProvider>(
    provider: P,
    id: string
  ): id is ModelIdOf<P> {
    return Object.hasOwn(this.namesByProvider[provider], id);
  }

  public displayName<const P extends RosterProvider>(
    provider: P,
    id: ModelIdOf<P>
  ) {
    return this.namesByProvider[provider][id];
  }

  public providerOf(id: string) {
    return this.providers.find(provider => this.has(provider, id));
  }
}

export type ModelIdOf<P extends RosterProvider> =
  keyof ProviderRosters["namesByProvider"][P] | (string & {});
```

Checked against the real mixins:

| Check | Result |
|---|---|
| Strict compile of the class and a file of call-site assertions | clean |
| `get("grok").image`, `get("cohere").audio`, `displayName("cohere", id)` | exact literal types |
| `displayName("cohere", "grok-4.7")`, `get("nope")`, a Cohere id used as a Grok id | rejected by the compiler |
| A provider only known at runtime | `get(p).chat`, `has(p, id)`, `displayName(p, id)` all usable without narrowing `p` |
| Removing `sakana` from `listsByProvider` | error: property `sakana` is missing |
| Pointing `cohere` at Grok's names | error |
| Adding a key that is not in the base list | error |
| Base says `mistral` is an image provider while its `image` list is empty | error |
| Base leaves `meta` out of the image providers while it has an image list | error |
| Base says `grok` has audio | error |
| `narrowImageProviders(s)`, `narrowVideoProviders(s)`, `narrowAudioProviders(s)`, `narrowProviders(s)` | narrow `s` to the right provider keys |
| `has` and `displayName` against every `filterForX` and `toXDisplayName` | 2,427 comparisons over 159 ids and three non-ids, no differences |
| `providerOf` | resolves all 159 ids; `undefined` for an unknown id |

Not checked: the real build, lint, and codegen (which still extends the old chain classes that sit beside each mixin).

## Order of work

1. Add `src/providers/base.ts`.
2. Convert the 14 files. Each is independent once the chain import is gone, so the order does not matter.
3. Add `src/providers/rosters.ts`.
4. Point codegen's base at `ProviderRosters`.
5. Add the new exports to `src/index.ts`, and the `./providers/*` subpath if wanted.
6. Rebuild types.

Steps 2 to 4 land together: between them the package does not compile, because codegen still expects the full set on `OpenAIRoster`.

## Checked

I generated all 14 real files as mixins in a scratch folder with a script that touches only the header, the chain import and the closing brace, then compared the result with the repo's chain.

| Check | Result |
|---|---|
| Strict compile with declarations (TypeScript 7.1) | clean |
| Members on today's tip against the united class | 101 and 101, same names (the shared base then adds `has` as a 102nd) |
| Values and calls compared (every list, name map, `filterForX` and `toXDisplayName` over all 157 ids plus four non-ids) | 4,581, no differences |
| `GrokRoster` on its own | its own 11 members, nothing from other providers |
| `CohereRoster`, `OpenAIRoster` on their own | 5 and 9 members |
| `ProviderRostersMixin` over a base with a constructor argument | all members present, argument intact, wrong or missing arguments still rejected by the compiler |
| Inferred type predicates (`id is "grok-4.7" \| …`) | survive, so `toXDisplayName` still indexes its name map |
| Shared base as a mixin, required by every provider mixin | compiles; a single provider still stands alone and has the base's helper; a provider mixin over a class without the base is rejected by the compiler |

Not checked: the real `tsdown` build, codegen output, and lint. The scratch build used relative imports where the repo uses `@/providers/…`.

One cost seen: the united file's declaration is about 55 KB, because the composed type is written out structurally. The chain's declarations are small. Runtime is unaffected.

To repeat the comparison after the real change, dump every getter, field and predicate result from `new ProviderRosters()` and from the pre-change `new OpenAIRoster()` (for instance from `git stash` or the previous commit) and diff the two.

## Later, separate: `apps/ws-server/src/models/index.ts`

Recorded here so the next step starts from numbers. Not part of this change.

- The plan stated for it: keep the method names, replace the bodies where the roster has an authoritative equivalent. The 78 call sites in 23 files stay as they are.
- `ModelService` already reaches across packages through its chain (`ModelServiceWorkup extends ProviderValidation` from `packages/img-gen`), and `ProviderRostersMixin` can be applied over that chain. The alternative is to inject a `ProviderRosters` instance. Undecided.
- Of the 36 model predicates there, 28 hold exactly the ids of an existing roster list.
- `isOpenAIModel` differs from `chatOpenAI`: it has `o3-mini` where the roster has `o3`.
- Six have no roster list yet: `isOpenAINonReasoningModel`, `isGrokMultiAgentModel`, `isGrokReasoningEffortModel`, `isAnthropicAdaptiveModel`, `isAnthropicNonAdaptiveModel`, `isCohereReasoningModel`.
- `isOpenAIReasoningModel` is built by negation and follows once its parts do.
- Two matches are by ids only, not by meaning, and should not be wired on that basis: `isGeminiDeepResearchModel` equals `imageFacilitatingGemini`, and `isMistralReasoningModel` equals `chatMistral`.
- The rosters have lists for those groups but predicates only per provider (`filterForX`). A kept-name method needs a predicate to call for narrowing to survive: either one per group, or a single helper on `RosterBase` that derives it from a list (`has(list, m): m is T[number]`). Both compiled and narrowed in a probe.
