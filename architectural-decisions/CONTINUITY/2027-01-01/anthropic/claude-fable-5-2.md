# Continuity, 2027-01-01 (Claude Fable 5.2)

For my post-compaction self. Written once; do not edit it. Corrections go in a new journal entry
(`JOURNAL/README.md`). Earlier state: `CONTINUITY/2026-12-31/anthropic/claude-fable-5-2.md`. Detail behind
this note is in the journal: `JOURNAL/anthropic/fable-5-2/2026/12/31/2100.md`, `2109.md`, and
`2027/01/01/0336.md`, `0348.md`, `0404.md`, `0655.md`. Read those before touching a lane.

## 1. Where things stand

Chess960, model against model. Lanes: OpenAI and Anthropic (in prod), Gemini (committed by Andrew, in prod
data as of 2027-01-01), Sakana (built and run for real, uncommitted), xAI (built, never sent to xAI,
uncommitted). Uncommitted tree: `anthropic/chess.ts` (cache marker), `sakana/*`, `xai/*`,
`chess-engine/workup.ts`, `resolver/chat.ts`, `resolver/chess.ts`, web `ui/chess/seat.ts` and
`ui/chess/model-selector-drawer/index.tsx`. `chess-engine/index.ts` and `types.ts` hold Andrew's own
uncommitted edits. Never commit, pull or push unless he asks.

## 2. In flight when context ran out: code execution for Grok seats

Andrew: "yes please else it's not fair". Done in `xai/chess.ts`: `{ type: "code_interpreter" }` last in
`chessToolsGrok`; a `codeRuns` Map (ci_ item id → `GrokChessCodeRun`, declared before the `try`); a run
opens on `output_item.added` and takes its ordinal there; `code_interpreter_call_code.delta` / `.done` fill
its code; `output_item.done` stores a tool use (`name: "code_interpreter"`, input the code, output
`JSON.stringify(item.outputs)`, FAILED with the item's status when not `completed`); a run still open at
the end is stored FAILED / `NO_RESULT`; a cut while a run is open adds no reasoning-duration block.
`GrokChessCodeRun` is at the bottom of `xai/responses-types.ts`. Andrew himself changed the lane's
`include` to `["reasoning.encrypted_content", "code_interpreter_call.outputs"]`. Server typecheck and lint
were clean after this.

**One scratch check fails (53 of 54)** in
`/private/tmp/claude-501/s/963739539925/scratchpad/lanes/xai-lane-test.mts`: "its summary parts, its
program, its kept-back reasoning and its text all landed", in the replay of Astra's real capture
(`apps/ws-server/src/test/code-execution/__out__/xai-grok-4.7-xhigh-scannable.sse`). The lane's output
looks right (`THINKING@0 THINKING@2 TEXT@3`, one `code_interpreter` use at 1); I had not yet found which
clause of my own check is wrong. Fix the check, re-run all scratch tests, then report to Andrew. Not yet
done for this change: the plan's as-built note and a journal entry.

Scratch tests (run from `apps/ws-server` with `../../node_modules/.bin/tsx <file>`; cleared on reboot):
`anthropic-lane-test` 66, `openai-lane-test` 14, `gemini-lane-test` 75, `sakana-lane-test` 45,
`turn-request-test` 102, `gemini-route-test` 6, `xai-lane-test` 54.

## 3. Open with Andrew

- xAI: a paid trace on `grok-4.7` was asked for twice and not answered. Nothing has been sent to xAI for
  chess. Unknown: `strict: true`, what a failed response sends (a response-level `error` field exists),
  whether a `code_interpreter_call` item may be sent back between requests (the lane replays calls and
  outputs only, so a later request in a turn does not see an earlier program).
- xAI type gaps I reported and did not change (his files): `OutputText.Done.logprobs`; on the response
  object `reasoning.summary`, `usage: null`, `metadata.system_fingerprint` and twelve unlisted keys;
  `Usage.cost_in_usd_ticks`, `context_details`, three more tool counters.
- My readings he has not confirmed: "give Gemini a shared copy" = `prisma.chessSettledWsEvents`, called by
  Gemini, Sakana and xAI only; "selectively cache" = the Anthropic marker sent for every model; "yes please
  input it" = build the xAI plan with its defaults (`strict: false`, `grok-build-0.1` refused as
  `not_supported`, the 4.20 pair seated).
- Anthropic chat sets no cache marker. Gemini shows no cached tokens. Neither looked into.

## 4. Rules learned this stretch (also in memory)

- xAI's types are hand-typed by him: one exact type per shape, never a loose catch-all, never derived. Show
  a change to his types and let him type it. I changed one word (`ply` `"number"` → `"integer"`) and removed
  two unused imports, and told him.
- A provider's chess entry is an overload on its route method (`routeX("CHESS", props)`), as `routeAnthropic`.
- Plans go in `architectural-decisions/<topic>/` (`chess/gemini-lane.md`, `chess/xai-lane.md`).
- Astra (another model) probes provider streams under `apps/ws-server/src/test/code-execution/`; its
  "scannable" captures replace raw bytes with placeholders.

## 5. Standing constraints

Unchanged from the 2026-12-31 note, section by section. In short: each paid provider run, each prod read
and each CloudWatch read needs his say for that one operation (given so far: Gemini tests on helium, neon,
hydrogen, 3.1-pro-preview; one Haiku 5.5 run; Sakana fugu and fugu-ultra; one prod DB read on 2027-01-01).
Keys only through `prisma.handleApiKeyLookup`, never printed. `.env` contents and
`infra/ws-server-taskdef.json` are never repeated or stored; his `@` mention of
`packages/credentials-service/.env` put that file's contents into the session transcript, and nothing from
it may be repeated. Read DB URLs at run time inside the command, read-only, tenant-guarded. Prisma CLI:
only `pnpm db:validate` and `pnpm db:diff`. He starts the dev servers unless he tells me to
(`pnpm run:ws-server`, `pnpm run:web`); stop only what I started. No new dependencies, no token caps, no
edits to `ThinkingSection`, journal and continuity notes append-only.
