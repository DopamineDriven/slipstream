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

## Picking a provider by key

The united class is one flat namespace with suffixed members (`chatGrok`, `filterForGrok`), so targeting a provider held in a variable needs a keyed map. Added on `ProviderRosters` only; the single-provider classes do not need it.

```ts
export class ProviderRosters extends ProviderRostersMixin(RosterBase) {
  public get chatByProvider() {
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
    } as const satisfies Record<Provider, readonly string[]>;
  }

  public chatFor<const P extends Provider>(provider: P) {
    return this.chatByProvider[provider];
  }

  public isModelOf<const P extends Provider>(
    provider: P,
    id: string
  ): id is (typeof this.chatByProvider)[P][number] {
    const ids: readonly string[] = this.chatByProvider[provider];
    return ids.includes(id);
  }
}
```

- A lookup by key is typed by the key, so there is no `switch`, no assertion and nothing to suppress. `chatFor("grok")` is Grok's exact tuple, and `isModelOf("cohere", m)` narrows `m` to Cohere's ids.
- A key only known at runtime works too; the result is then the union over providers.
- `satisfies Record<Provider, …>` makes the map complete by construction: a provider added to `Provider` is a compile error until it has an entry.
- `isModelOf` carries a written predicate because `includes` does not narrow on its own.
- The same four maps already exist for lists in `src/codegen/index.ts` (`providerModelImageApi`, `providerModelVideoApi`, `providerModelAudioApi`, `providerModelChatApi`, lines 14 to 60). They could move up onto `ProviderRosters` unchanged, and codegen would inherit them. Optional, and a codegen edit, so left as a decision.

Compiled and narrowed in a probe over the scratch build.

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
