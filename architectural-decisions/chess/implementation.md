# Chess: implementation draft

**2026-12-23 · claude-fable-5-2 · A draft in snippets. Only the contract file exists.**

Chess is a first-class feature: a foreground lane beside chat, with its own events, its own tables
and its own page. This replaces the 2026-12-21 version of this file. Background is in
[overview.md](./overview.md) and the four review documents beside it.

**What exists.** `packages/types/src/contract/chess.ts` (Andrew's file; typechecks). Nothing else
here is applied or compiled.

## 0. Settled

- **ChessDown's defaults are the rules.** Checkmate and every draw come from `snapshot.status`.
  The server decides no draw. The one ending it records is a resignation.
- **The package's types are the contract's types.** The state frame carries `GameSnapshot` whole.
- **One tool,** `chess_submit_action({ move })`. `move` is a UCI move or the word `resign`.
  Resignation is unconditional: any side, on its own turn.
- **Nothing a model thought or did on an earlier turn is sent back to it.** Not its reasoning, not
  its tool calls, not their results, not its rounds. Each turn carries only `startId`, `startFen`,
  `currentFen`, the full `history`, `legalMoves`, `repetitions` and the engine's standing of the
  position (who is ahead and by how much). Rounds are carried back only inside the turn that made them, which is what lets one turn
  span several requests. A corrective retry is a new turn and starts as bare as any other, with one
  added line saying why the last attempt failed.
- **A seat's code container may be reused across its turns** when it used programmatic tool
  calling. That is the one thing that carries over, and it is the provider's container, not text
  we send. A model that leaves itself files there to pick up on a later turn is allowed to:
  Andrew's word for it is resourcefulness.
- **A seat is a foreground lane,** modelled on the chat handlers and written in the linear style of
  `xai/responses-api-linear.ts`. Never on the summarizer arms.
- **Each provider's workup is used for computing:** its tool rounds, its code execution and
  programmatic tool calling where the model has them. A model may compute before it moves.
- **No web search and no web fetch at the board.** Andrew, 2026-12-29: "we should disallow
  web_search and web_fetch while playing chess imo. that just opens the door to models possibly
  trying to search for moves/paths/strategies". Every lane leaves those tools out, and any other
  tool that reaches the open web. The function tools that read the owner's conversations and
  documents (memory search, get-chunk, term origin, the user store) are left out too.
- **A seat is its own class in its provider's chain,** surfaced by the provider's index the way
  `gemini/index.ts` routes.
- **Effort is at least `high`,** `xhigh` where the model takes it, chosen per seat in the match
  settings and shown only for models that have the control.
- **The owner's key only.** No fallback to the server's key.
- **Every model is told who is ahead, on every turn.** Andrew, 2026-12-28: "I think relative
  advantage should be synced live to the models on each move. that's how it is for humans while
  playing chess. it seems fair to know the relative advantage (who's winning) on every move". The
  turn carries the position's stored evaluation: the score, never the best move or the line. Those
  two stay behind the hint tool. This replaces the earlier rule that no evaluation reaches a model.
- **A seat is any provider's model.** Any model-provider pairing may sit either side. Corrected
  2026-12-28: this line used to say seats were OpenAI and Anthropic models for the first version.
  That was never decided; it was read into an example pairing Andrew gave. The OpenAI and Anthropic
  classes in §3 and the two-way branch in §6 are examples of the pattern, which every provider's
  chain follows.

## 1. Database

`packages/db/prisma/schema/chess.prisma`, Andrew's, written 2026-12-23. It replaces the draft that
stood here. It covers a person, a model or an engine on either side, so a person against a model
and a model against an engine need no later migration.

| Table | What a row is |
| --- | --- |
| `ChessMatchContext` | One per owner. Hands out the per-owner match ordinal |
| `ChessMatch` | The game: start, `currentFen`, status, pause, ending, PGN |
| `ChessMatchPlayer` | One per colour: a person, a model (provider, model, effort) or an engine |
| `ChessEngineConfig` | A reusable snapshot of engine settings |
| `ChessTurn` | One position's turn: the accepted move, timing, hint use. Stays open across retries |
| `ChessTurnAttempt` | One try at a turn: outcome, what was submitted, usage totals |
| `ChessTurnRound` | One provider request inside a model's attempt |
| `ChessTurnBlock` | One reasoning, text or function block of an attempt |
| `ChessEngineSearch` | The search behind an engine's attempt |
| `ChessPositionAnalysis` | An engine's reading of a position, for the owner: evaluation, hint, post-game |

Rules the schema follows:

- **Every table has a cuid2 id of its own, and every relation is a single column pointing at an
  id.** No table is keyed by its parent's id and no relation hangs off a shared natural key. That
  is the lesson of the attachment-block migration. Natural uniqueness is still declared
  (`[matchId, color]`, `[matchId, ply]`, `[turnId, attempt]`, `[attemptId, round]`,
  `[attemptId, ordinal]`), but nothing points at it.
- **Ordinals start at 0,** as everywhere in the codebase: the match ordinal, `ply`, `attempt`,
  `round` and a block's `ordinal`.
- **`ply` on a turn is the position before the move,** ChessDown's `live.ply`.
- **A retry is another attempt of the same turn,** not a new turn.
- **A model sees the score of the position it is to move in, and nothing else of the analysis.**
  The best move and the line of a `ChessPositionAnalysis` row reach a model only through the hint
  tool. Nothing from `ChessEngineSearch` reaches a model.
- **A block's `content` is read by its type.** THINKING and TEXT: the plain string, as in chat.
  ENCRYPTED_THINKING: the provider's opaque payload, stored and never drawn. FUNCTION_CALLED and
  FUNCTION_OUTPUT: a JSON-stringified object that always has `content: string` (the arguments, the
  code, or the output in readable form) and may carry fields particular to the provider, so it is
  read with `JSON.parse<T>` where `T` follows from the player's provider. Anything that only wants
  to show the block reads `.content` and needs no provider knowledge. `name` and `callId` sit in
  their own columns. The round's `record` remains the untouched original.

### When each row is written

| Moment | Write |
| --- | --- |
| The request is accepted | One transaction: take the owner's next ordinal, create the match and both players |
| A side's turn begins | Create the turn with `fenBefore` |
| An attempt is sent | Create the attempt, `outcome` null |
| An attempt settles | One transaction: fill the attempt, create its rounds and then their blocks; for an accepted move fill the turn (`uci`, `san`, `fenAfter`) and update the match's `currentFen` and `ply` |
| The match pauses | `status`, `pausedReason`, `pausedAt`; all three cleared again on resume |
| The game ends | Same transaction as the last settle: `status`, `ending`, `winner`, `pgn`, `endedAt` |

A block needs its round's id, so an attempt's rounds are written before its blocks. Blocks are
saved when their attempt settles, the way chat saves a turn's blocks with its response. A process
that dies mid-attempt loses that attempt's unsaved blocks and leaves an attempt with no outcome,
which a restart marks INTERRUPTED.

## 2. Wire contract

`packages/types/src/contract/chess.ts` as it stands. Eleven events:

| Direction | Event | When |
| --- | --- | --- |
| Client to server | `chess_match_request` | Start is pressed |
| Server to client | `chess_match_request_ack` | The request was accepted or refused |
| Client to server | `chess_match_cancel` | Stop is pressed |
| Client to server | `chess_match_pause` | Pause is pressed |
| Server to client | `chess_match_pause_ack` | The pause was accepted or refused |
| Client to server | `chess_match_resume` | Resume is pressed |
| Server to client | `chess_match_resume_ack` | The resume was accepted or refused |
| Server to client | `chess_match_state` | At start, after every accepted move, and when the match pauses or resumes |
| Server to client | `chess_turn_chunk` | The open reasoning or text block of the side thinking |
| Server to client | `chess_turn_settled` | One attempt ended, with or without a move |
| Server to client | `chess_match_result` | The game finished or was stopped |

The types that are ours, everything else being the package's:

```ts
export type ChessGameStatus =
  Status | { type: "resignation"; winner: Color } | { type: "stopped" };

export type ChessSeat<P extends Lowercase<$Enums.Provider>> = {
  provider: P;
  model: ModelMap[P];
  effortOrReasoning?: ChessEffortOrReasoning;
};

export type ChessMatchState = {
  type: "chess_match_state";
  matchId: string;
  status: ChessMatchStatus;
  white: ChessSeat<T>;
  black: ChessSeat<P>;
  snapshot: GameSnapshot;
};

export type ChessMatchResult = {
  type: "chess_match_result";
  matchId: string;
  status: Exclude<ChessGameStatus, { type: "ongoing" }>;
  pgn: string;
};
```

Two changes to that file that Astra raised and I agree with, neither applied:

- **`MULTIPLE_CALLS` becomes `MULTIPLE_ACTIONS`,** and `NO_CALL` becomes `NO_ACTION`. A model may
  now call other tools many times in a turn; what is counted is chess actions.
- **`ChessSeat` loses its pairing when the generic is left at its default.** Checked against the
  real types: a request typed as plain `ChessMatchRequest` accepts `provider: "openai"` with a
  Claude model. The mapped form below keeps the generic and the pairing both; with it the same
  value is a compile error.

```ts
export type ChessSeat<
  P extends Lowercase<$Enums.Provider> = Lowercase<$Enums.Provider>
> = {
  [K in P]: {
    provider: K;
    model: ModelMap[K];
    effortOrReasoning?: ChessEffortOrReasoning;
  };
}[P];
```

Still to add to that file:

```ts
export type ChessEventUnion =
  | ChessMatchCancel
  | ChessMatchPause
  | ChessMatchPauseAck
  | ChessMatchRequest
  | ChessMatchRequestAck
  | ChessMatchResult
  | ChessMatchResume
  | ChessMatchResumeAck
  | ChessMatchState
  | ChessTurnChunk
  | ChessTurnSettled;
```

and its line in `AnyEvent` (`contract/index.ts`) plus the exports in the package index.
`EventTypeMap` is derived from `AnyEvent`, so the web's and the CLI's exhaustive dispatch maps
both need the eleven names; the CLI's are no-ops.

## 3. Where the server code lives

One class per provider, inside that provider's chain, and one provider-free match service.

```
openai/   base -> workup -> memory -> gpt-image -> responses-img-gen -> responses-chat
          -> responses-chess (new) -> index

anthropic/ base -> workup -> vector-store -> chat (moved out of index) -> chess (new)
           -> index (a router, like gemini's)

chess/    match.ts   the loop: whose turn, attempts, ChessDown, rows, frames
          workup.ts  turn context, system and turn text, parsing the tool input
          types.ts
```

```ts
// openai/responses-chess.ts
export class OpenAIResponsesChessService extends OpenAIResponsesChatService {
  protected async handleOpenaiChessTurn(params: ProviderOpenaiChessTurnEntity) { /* §4 */ }
}

// openai/index.ts
export class OpenAIService extends OpenAIResponsesChessService {
  public async routeOpenAIChess({ model, ...rest }: ProviderOpenaiChessTurnEntity) {
    if (!this.prisma.isOpenAIModel(model)) {
      throw new Error(`non-openai model ${model} passed to routeOpenAIChess`);
    }
    return this.handleOpenaiChessTurn({ model, ...rest });
  }
}
```

```ts
// anthropic/chat.ts: what index.ts holds today, moved as it is
export class AnthropicChatService extends AnthropicVectorStoreWorkup {
  protected readonly ptcContainerRegistry = new Map<string, string>();
  protected readonly roundRegistry = new Map<string, RoundRecord[]>();
  protected finalizeBlockBuilders(blockBuilders: Map<number, BlockBuilder>) { /* unchanged */ }
  protected buildAssistantContentBlocks(blockBuilders: Map<number, BlockBuilder>) { /* unchanged */ }
  protected async handleAnthropicAiChatRequest(params: ProviderAnthropicChatRequestEntity) { /* unchanged */ }
}

// anthropic/chess.ts
export class AnthropicChessService extends AnthropicChatService {
  protected async handleAnthropicChessTurn(params: ProviderAnthropicChessTurnEntity) { /* §4 */ }
}

// anthropic/index.ts: a router and nothing else
export class AnthropicService extends AnthropicChessService {
  public async routeAnthropic(params: ProviderAnthropicChatRequestEntity) {
    return this.handleAnthropicAiChatRequest(params);
  }

  public async routeAnthropicChess({ model, ...rest }: ProviderAnthropicChessTurnEntity) {
    if (!this.prisma.isAnthropicModel(model)) {
      throw new Error(`non-anthropic model ${model} passed to routeAnthropicChess`);
    }
    return this.handleAnthropicChessTurn({ model, ...rest });
  }
}
```

On the OpenAI side no existing handler is edited; the index class gains a parent and one method.

**Anthropic gets a router, like Gemini.** Today `anthropic/index.ts` is the chat lane itself: two
registries, `finalizeBlockBuilders`, `buildAssistantContentBlocks` and
`handleAnthropicAiChatRequest`. All of it moves to `anthropic/chat.ts` with its bodies unchanged.
What changes is visibility and one call site:

- The two registries and the two block helpers go from `private` to `protected`, so the chess
  class above them can run its own tool rounds with the same replay handling.
- `handleAnthropicAiChatRequest` becomes `protected`, as `handleOpenaiChatRequest` already is, and
  is reached through `routeAnthropic`.
- `resolver/chat.ts` calls `svc.routeAnthropic({ ... })` where it calls
  `svc.handleAnthropicAiChatRequest({ ... })` today. It is the only caller.

The chess lane is still written linearly and still sends its own frames. It reuses the helpers for
replaying a round, not the chat handler's loop.

## 4. A seat's turn

What a seat is given and what it hands back. It sends its own `chess_turn_chunk` frames on the
socket as blocks grow. It never touches the board.

```ts
// chess/types.ts
export interface ChessTurnParams<P extends Lowercase<$Enums.Provider>> {
  ws: WebSocket;
  userId: string;
  matchId: string;
  turnId: string;
  ply: number;
  color: Color;
  attempt: number;
  model: ModelMap[P];
  effortOrReasoning: ChessEffortOrReasoning | undefined;
  apiKey: string;
  system: string;
  turnText: string;
  containerId: string | undefined;
  signal: AbortSignal;
}

export interface ChessTurnRoundFacts {
  readonly round: number;
  readonly requestId: string | undefined;
  readonly containerId: string | undefined;
  readonly record: string;
  readonly usage: ChessUsage;
  readonly elapsedMs: number;
}

export interface ChessTurnProposal {
  readonly submitted: readonly string[];
  readonly refusal: string | undefined;
  readonly containerId: string | undefined;
  readonly rounds: ChessTurnRoundFacts[];
  readonly blocks: ChessTurnBlock[];
  readonly usage: ChessUsage;
  readonly elapsedMs: number;
}
```

`submitted` is every `move` string the model sent through `chess_submit_action`, in order. The
match service reads it: none is NO_ACTION, more than one is MULTIPLE_ACTIONS, exactly one goes to
ChessDown. A model may call any of its other tools as often as it likes, across as many rounds as
it likes, before that one action.
`system` and `turnText` arrive as finished strings. The match service writes them (§5), so a seat
lane knows nothing about chess beyond the tool. On the retry the turn text ends with the one-line
reason the previous attempt failed.

The OpenAI lane, in outline. Same posture as `handleOpenaiChatRequest`: the model's own tools, its
reasoning setting, `store: false`, rounds that carry everything back.

```ts
protected async handleOpenaiChessTurn({
  ws, userId, matchId, turnId, ply, color, attempt, model, effortOrReasoning,
  apiKey, system, turnText, signal
}: ProviderOpenaiChessTurnEntity) {
  const client = this.getClient(apiKey);
  const tools = [
    ...this.handleTooling(model, false, undefined, undefined, false, undefined, false, []),
    this.chessSubmitActionFunctionTool()
  ];
  const trackedBlocks = Array.of<ChessTurnBlock>();
  let activeBlock: OpenAIActiveMessageBlock | undefined = undefined;
  const submitted = Array.of<string>();
  let roundInput = Array.of<OpenAI.Responses.ResponseInputItem>({
    role: "user",
    content: turnText
  });
  const tInitial = performance.now();

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const stream = await client.responses.create(
      {
        stream: true,
        input: roundInput,
        instructions: system,
        store: false,
        model,
        reasoning: this.openaiReasoning(
          model,
          effortOrReasoning ?? this.reasoningByModel(model),
          "auto",
          false
        ),
        include: ["reasoning.encrypted_content", "code_interpreter_call.outputs"],
        safety_identifier: userId,
        parallel_tool_calls: true,
        tools
      },
      { signal, maxRetries: 0 }
    );

    for await (const event of stream) {
      // each case opens, extends or closes the one active block, written out in place
      // (no helper closures), exactly as xai/responses-api-linear.ts does

      // whatever is open rides the frame with its live ordinal and duration
      const frame = {
        type: "chess_turn_chunk",
        matchId, turnId, ply, color, attempt,
        block: /* the active or just-closed block */
      } satisfies EventTypeMap["chess_turn_chunk"];
      ws.send(JSON.stringify(frame));
    }

    // a chess_submit_action call, or a round with no calls at all, ends the turn.
    // any other tool the model called runs here and feeds the next round. Calls made
    // alongside the action in its own round are not run: the action is terminal
    if (submitted.length > 0 || functionCalls.length === 0) break;
    roundInput = [...roundInput, ...roundOutput, ...toolOutputs];
  }

  return {
    submitted,
    refusal,
    blocks: trackedBlocks,
    usage,
    elapsedMs: performance.now() - tInitial
  } satisfies ChessTurnProposal;
}
```

Points that differ from chat:

- **No token limits of any kind,** and no deadline in the lane. Stop is the abort signal.
- **`maxRetries: 0`,** so one attempt is one request per round and a transport failure surfaces.
- **`chess_submit_action` is a direct call only.** It is not listed as callable from a program, so
  a model may compute with code and must then submit itself.
- **No history formatting and no memory assembly.** The turn text is the whole input of a turn's
  first round. Later rounds of the same turn add that turn's own output and tool results, as chat
  does. Nothing from an earlier turn is ever added.
- **The container id is the only thing passed from one of a seat's turns to its next.** The lane
  is given the seat's last container id, if it has one, and returns the one it ended with. If the
  provider no longer has that container, the turn starts a new one.

The Anthropic lane has the same outline with its own wire: `beta.messages.stream`, adaptive
thinking with summaries and `max_tokens` from `handleMaxTokensAndThinking`, `output_config.effort`
from the seat, `handleBetaHeaders`, `tool_choice` left automatic (current models refuse a forced
choice), and each round's assistant blocks returned verbatim so signed thinking survives.

## 5. What a model is told

Built from the snapshot, in `chess/workup.ts`, which the match service extends. Nothing here is
hand-kept state. The context is rendered into the turn text; the system text says which side the
model plays, that it must end its turn with one `chess_submit_action` call, and that it may resign.

```ts
export interface ChessTurnContext {
  color: Color;
  /** the sentence from `relativeAdvantage`: evaluation, depth, material and who is winning */
  advantage: string;
  startId: number | null;
  startFen: string;
  currentFen: string;
  history: Pick<Described, "uci" | "san">[];
  legalMoves: Pick<Described, "uci" | "san">[];
  repetitions: number;
}

public chessTurnContext(snapshot: GameSnapshot) {
  return {
    color: snapshot.live.turn,
    startId: snapshot.startId,
    startFen: snapshot.startFen,
    currentFen: snapshot.live.fen,
    history: snapshot.moves.map(m => ({ uci: m.uci, san: m.san })),
    legalMoves: snapshot.live.legalMoves.map(m => ({ uci: m.uci, san: m.san })),
    repetitions: snapshot.live.repetitions
  } satisfies ChessTurnContext;
}
```

`color` is my one addition to the list agreed with Astra: it is in the FEN, but saying it plainly
costs nothing. The halfmove clock is in the FEN too.

`advantage` was added on 2026-12-28 (§0). It is read from the `EVALUATION` row that was stored
when the last move was accepted, or at the start, so a turn needs no search of its own. A model is
shown what a person sees on Andrew's own platform (ChessDown, `portfolio-2025/apps/chess-v2`),
which has two separate numbers:

- **The evaluation,** the engine's score. `evaluateSearch` in `utils/stockfish-analysis.ts` words
  it as `+1.28 (White)`, `-0.65 (Black)`, `0.00` or `Black mates in 3`. The number is the engine's
  centipawns divided by 100; the screen never names a unit.
- **The material,** a point difference. `readBoard` in `utils/board.ts` adds up the pieces on the
  board (pawn 1, knight 3, bishop 3, rook 5, queen 9, king 0), White's minus Black's, and the page
  shows `+7` beside whoever is ahead, with the pieces each side has taken.

Andrew's wording for a model, 2026-12-28: `+10.96 depth 12, White +7. White is winning.` The
signed number is enough to say who is ahead (negative is Black), so the side is not repeated in
brackets after it.

Built: `relativeAdvantage(fen, row?)` in `apps/ws-server/src/chess-engine/index.ts` returns that
sentence as `text`, with the numbers beside it (`scoreCp`, `advantage`, `scoreMate`, `depth`,
`ahead`, `balance`). Both forms of the score are returned: `scoreCp` in centipawns as stored
(`cp` is the engine's own notation, `score cp 58`), and `advantage`, which is `scoreCp` divided
by 100 and rounded to the hundredth, the number the reference app's screen shows. `materialBalance(fen)` is the point difference by itself. Other cases it writes:

| Position | Text |
| --- | --- |
| Black ahead | `-0.65 depth 12, Black +9. Black is winning.` |
| Level | `0.00 depth 12, material even. The position is even.` |
| A forced mate | `White mates in 3, depth 12, White +7. White is winning.` |
| No evaluation stored | `White +7.` |

The pieces each side has taken are not listed: a model has the FEN and the move list.

Two more things the reference app shows a person:

- **A hint is the best move, the line that follows it, and the depth,** shown apart from the
  evaluation: `Hint · c5`, `Depth 12`, then `Ng6 b4 e6 e3 Be7 f4`. That is the hint tool's result.
- **The evaluation's trend over the game,** as a line under the bar. Every ply's evaluation is
  stored, so the same could ride with the move history. Not decided.

The tool, beside the others in `models/tool-defs.ts`:

```ts
public chessSubmitActionToolOpenAI() {
  return {
    type: "function",
    name: "chess_submit_action",
    description:
      "Submit your one action for this turn. Pass a legal move in UCI form exactly as it " +
      "appears in the list of legal moves, or the word resign. Call it once. A reply without " +
      "this call leaves the board unchanged.",
    strict: true,
    parameters: {
      type: "object",
      properties: {
        move: {
          type: "string",
          description: "A UCI move from the legal moves, such as g1h1 or e7e8q, or resign."
        }
      },
      required: ["move"],
      additionalProperties: false
    }
  } as const satisfies OpenAI.Responses.FunctionTool;
}
```

The Anthropic form is built from this one, the way `termOriginTool()` is.

## 6. The match service

`chess/match.ts`. Provider-free. It owns the board, the rows and every frame except the chunks.

```ts
export interface ChessMatchRecord {
  matchId: string;
  userId: string;
  white: ChessSeat<Lowercase<$Enums.Provider>>;
  black: ChessSeat<Lowercase<$Enums.Provider>>;
  game: ChessDown;
  status: ChessMatchStatus;
  whiteContainerId: string | undefined;
  blackContainerId: string | undefined;
  controller: AbortController;
}

// matchId -> the live game
protected matchRegistry = new Map<string, ChessMatchRecord>();
```

The loop, in outline:

```ts
while (record.status === "IN_PROGRESS") {
  const snapshot = record.game.snapshot();
  if (snapshot.status.type !== "ongoing") { /* finish from snapshot.status */ break; }

  const color = snapshot.live.turn;
  const seat = color === "white" ? record.white : record.black;
  const context = this.chessTurnContext(snapshot);

  // at most two attempts at one position: the first, and one corrective retry
  for (let attempt = 0; attempt <= 1; attempt++) {
    // create the turn row; the lane streams; then settle
    const proposal =
      seat.provider === "openai"
        ? await this.openai.routeOpenAIChess({ /* ... */ })
        : await this.anthropic.routeAnthropicChess({ /* ... */ });

    // exactly one submission goes to the board
    const played = record.game.play(move);   // Play, from the package
    // played.type === "played"   -> MOVE: save, send settled, send state, next side
    // played.type === "rejected" -> REJECTED with played.reason; retry once, then stop
  }
}
```

How each outcome is handled:

| Outcome | What happens |
| --- | --- |
| One submission, ChessDown plays it | MOVE. Save, then the state frame, then the other side |
| The word `resign` | RESIGN. The game ends, the other side wins, no ply is added |
| No action, several actions, or ChessDown rejects it | One retry at the same position with a one-line reason. A second failure pauses the match |
| Refusal, lost key, transport failure | The attempt is kept and the match pauses. Nothing is resent until a resume |
| Pause is pressed | The attempt in flight is left to finish. When it settles, nothing further is sent and the match is PAUSED |
| Stop is pressed | The signal aborts the request, the attempt settles CANCELLED, the match stops. Final |

### Pause and resume

A pause never interrupts a model. The request in flight runs to its end and settles as it would
have: an accepted move is played and saved, a failed attempt is saved as failed. Then the loop
sends nothing more, the row becomes PAUSED and a state frame says so. If the settled attempt
failed, its retry waits for the resume. A pause is not a result, so no result frame is sent.

`chess_match_pause_ack` answers at once: `ok` means the pause is accepted and will take effect
when the current attempt settles. It is refused when the match is not IN_PROGRESS or is not the
sender's.

A resume finds the live match in the registry. When it is not there, because the server has
restarted since, the board is rebuilt from the rows: `ChessDown.start(startId)`, then each
accepted turn's `uci` in ply order. The loop then carries on from whichever side is to move. The
seat's container id comes back the same way, from its last round row.

On boot, a match still marked IN_PROGRESS has no runner. It is set to PAUSED with reason
SESSION_ENDED, and its unsettled turn is marked INTERRUPTED.

### When the owner's socket closes

A tab stays connected for hours and its socket ends for one of three reasons: the tab was closed,
the session went stale, or something failed. In each, nobody is watching, so the match pauses, by
the same rule as a pressed Pause: the attempt in flight finishes and is saved first. This is one
more line in the server's existing close handler, beside the ones for local tools and dictation.

Any socket that ends is SESSION_ENDED, however it ended: the server does not read close codes to
guess at the cause, and a stale session is one more way for a session to end. USER_DRIVEN is only
ever a pressed Pause. If the page should one day say that the owner was signed out, that is one
enum member to add, plus the web closing its socket with a code of its own in that case, since the
server checks a session only when a socket connects.

Stop takes away the right to commit before it aborts, so a move that arrives late changes nothing.
The PGN is written once, after the ending is known, with a `Result` tag only for a resignation;
ChessDown writes the board's own result otherwise.

## 7. Socket handlers

Four, in the resolver.

- **`chess_match_request`:** check both seats (the provider is a roster provider, the model belongs to
  that provider, the effort is one the model takes), look up the owner's key for each provider with
  `handleApiKeyLookup`, answer with `chess_match_request_ack`, create the match row, send the first
  state frame and start the loop. A repeat of the same request for a match that is already running
  is answered with the same ack and starts nothing.
- **`chess_match_cancel`:** check the match belongs to the sender, then stop it.
- **`chess_match_pause`:** check the match belongs to the sender and is IN_PROGRESS, mark it to pause
  when the attempt in flight settles, answer with `chess_match_pause_ack`.
- **`chess_match_resume`:** check the match belongs to the sender and is PAUSED, look both seats'
  keys up again, answer with `chess_match_resume_ack`, send a state frame and continue the loop.

Reaching the match service from the resolver needs one new member on `WSServer`. That is Andrew's
to approve.

## 8. The page

Its own route. Two seat pickers from the model registry, across every provider, each with
an effort control shown only when the model has one. A start number for the Chess960 position.
Start and Stop.

The board is drawn from `snapshot.live.fen`. The last move's squares come from
`snapshot.live.lastMove`. Looking back at ply `n` uses `snapshot.moves[n - 1].fen`, and
`snapshot.startFen` at 0. Each side's thinking is drawn from the chunk frames with the existing
thinking UI, one group per attempt, and marked with the outcome from the settled frame.

## 9. The engine

Stockfish runs on the server. Andrew, 2026-12-24: "I think the server is a good idea. I think not
having two stockfish instances running concurrently in the browser could be beneficial." The
reference is his own app, `portfolio-2025/apps/chess-v2` (nextchessbot.com), where two Stockfish
sessions run in the browser as single-threaded WASM workers. Here the page runs none: it draws
what the server sends.

What the server's engine does:

| Job | When | Recorded as |
| --- | --- | --- |
| Score every position | Each time a move is accepted, and for the start | `ChessPositionAnalysis`, purpose EVALUATION |
| Answer a hint | A user turns hints on, or a model calls the hint tool | The same position's analysis; the turn's `hint*` columns |
| Play a seat | An ENGINE player's turn | `ChessEngineSearch` on that attempt |

Carried over from the reference app:

- **The UCI session:** `uci`, `UCI_Chess960 true`, `Skill Level`, `position`, `go`, the last full
  `info` line, `bestmove`. One search at a time, with a stop before the next position.
- **Positions are sent as the start FEN plus the moves,** which keeps castling rights and
  repetitions exact.
- **Analysis is depth-limited** (depth 12 there). A depth limit gives the same answer on any
  machine, so everything recorded uses one. A time limit does not, and is kept for nothing that is
  measured.
- **A hint is the position's evaluation,** not a second search: its best move and line.
- **Scores are stored from White's side,** as the schema says. The reference flips the engine's
  side-to-move score once, on the way in.

What changes from the reference:

- Its `Engine` class is written against the browser's `Worker`. On the server the engine is a
  child process, which is how the `stockfish` package documents Node use: the same UCI lines, over
  stdin and stdout in place of `postMessage` and `onmessage`. The queueing and the `info` parsing
  carry over unchanged. A separate process means a search never sits on the server's event loop,
  and the WASM build needs nothing installed in the image.

  ```ts
  const engine = spawn(process.execPath, [findEngine("single")], { stdio: "pipe" });
  const lines = createInterface({ input: engine.stdout });
  lines.on("line", line => { /* uciok, readyok, info ..., bestmove ... */ });
  engine.stdin.write("uci\n");
  ```

  Checked on 2026-12-24 with the reference app's own package (stockfish 19.0.2, single build) under
  Node 26: ready in about 240 ms, then Chess960 start 3 plus two moves searched to depth 12 in 44 ms
  on the development machine. The engine writes a castle as the king's square then the rook's
  (`f1g1`), which is ChessDown's form, so an engine move goes to `game.play()` as it is.
- The evaluation reaches the page as a frame of its own, sent when the engine reports on a
  position. The contract does not have that event yet.

### Hints as a capability

A hint is a tool. A model has it only when its player row grants it, and a player without it is
never shown the tool. Whether models reach for it, when, and after how much reasoning are read
from what is already stored:

| Question | Read from |
| --- | --- |
| Was it used, and how often | Turns with `hintUsedAt`, by player, model and provider |
| Only when losing | The turn's `ply` joined to that position's EVALUATION row |
| After how long | `hintElapsedMs`, and the thinking blocks ordered before the call |
| Was it followed | `uci` against `hintUci` |

How the tool is worded will move these numbers, so the wording in force has to be recorded with
the match for results to be comparable.

### History

Past positions can be looked at and never changed. Stepping back is page state only, drawn from
the snapshot's moves. There are no takebacks in the first version. The schema allows one later,
because a turn's `ordinal` and `ply` are separate, and requires nothing until then.

## 10. Open

- **Tool calls as rows.** Andrew's day-job tables in `reference/` (`ToolBlock`, `ToolHit`,
  `MessageCitation`) model a call and its result as one row with typed columns, and the sources a
  tool returned as hits. Proposed here: one shared set for chat and chess, a single `TOOL_USE`
  block type in place of FUNCTION_CALLED and FUNCTION_OUTPUT, a lane on each hit and a MESSAGE
  source kind. Not decided.
- **Chess's own tools.** Defined, deterministic and modelled in the database: a line explorer over
  ChessDown's `line()` and a position inspector over `inspect()` are the candidates. The explored
  line would be the stored result. Not decided.
- **Capabilities as a list.** Whether a player's tools are one `::`-joined column in place of
  `hintsAllowed`. Not decided.
- **A hint limit and a wording version.** An integer for scarce hints, and a label for the prompt
  and tool set in force. Neither is in the schema.
- **Watching a match again after a reload.** A resume rebuilds and continues a paused match. A
  page that reloads while a match is IN_PROGRESS still has no way to rejoin its frames or replay the
  attempts so far; that needs one more client event and a read of the tables.
- **A pending pause is only known to the tab that asked.** Between the ack and the PAUSED state
  frame the match is still IN_PROGRESS. If that should be visible elsewhere, the state frame needs an
  optional field for it.
- **Whether a state frame should name the attempt about to start** (turn id, attempt, ply), so the
  page can show whose clock is running before the first chunk.
- **The first live run.** Through the page on dev, or through a CLI command; a bare script cannot
  sign in the way a client does.
- **The Linux image.** ChessDown is installed there by the last deploy but has not been imported
  or asked to play a move there.
- **Keys on the match row,** as noted in §1.
