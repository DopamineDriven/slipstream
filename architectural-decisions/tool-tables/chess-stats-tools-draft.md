# Chess stats tools for chat models: draft

2027-01-02, Claude Fable 5.2. A draft at Andrew's word ("draft up code blocks of how the tools we discussed
earlier will look"). Nothing here is built. His notes and the four queries he runs by hand today are in
[chess-stats-tool.md](./chess-stats-tool.md). The tool-table rules this follows are in [plan.md](./plan.md).

## 1. What was settled, and what is open

Settled in discussion (his words where quoted):

- **Several single-purpose tools**, not one: "doesn't need to be one multitool".
- **Records and standings count finished matches only.**
- **Time control is an input on search, record and standings**, taking the database enum's five values or
  `ALL`: "or they can input all instead to get the records of all matches of mixed time controls".
- **Standings are per provider and model**, with a **top rival**: "model they've played against most, if any".
- **No handling for mirror matches or effort yet**: he has no mirror matches and effort has been consistent.

Mine, not yet confirmed by him:

- Only the owner's matches, from the session's user, never from a parameter.
- Never offered to a chess seat. These are chat tools.
- Fixed queries with parameters. No model-written SQL.
- Reasoning a provider kept to itself is never returned.
- Attached to a chat request only when the owner has at least one match (`ChessMatchContext` exists).
- A top rival tie goes to whoever was played most recently.
- Providers are named as the contract names them, lowercase (`openai`, `grok`).

Open, his to decide:

1. **Default scope for search:** this conversation's matches, or all of the owner's.
2. **The trace:** whether a chat model may read both seats' reasoning at all, and whether one turn a call is
   the right grain.
3. **Result rows:** copy every returned field, or point at the match. See section 6.

## 2. The tools

1. `chess_match_search`: which matches. Filters in, one short summary a match out.
2. `chess_match_summary`: one match. His query 1, with the PGN.
3. `chess_match_seats`: how each side played. His query 2.
4. `chess_match_moves`: the game move by move, with the evaluation. His query 3.
5. `chess_turn_trace`: one turn's reasoning and tool use, block by block. His query 4.
6. `chess_record`: one model's record, opponent by opponent.
7. `chess_standings`: every model's record, with its top rival.

## 3. Definitions

In the form of `apps/ws-server/src/models/tool-defs.ts`. Each is shown as its Responses-shaped method; the
chat-completions twin (`chessMatchSearchTool()` and so on) carries the same name, description and
parameters under `function`, as the existing tools do.

This block and the types in section 4 were compiled as written in a throwaway file on 2027-01-02: no
errors, and each definition satisfies `OpenAI.Responses.FunctionTool`.

```ts
  public chessMatchSearchToolOpenAI() {
    return {
      type: "function",
      name: "chess_match_search",
      description:
        "Find Chess960 matches the user has had models play. Returns one short summary a match, newest " +
        "first: its id and number, how it ended, who won, the time control, and each side's provider, " +
        "model and effort. Read one match with chess_match_summary, chess_match_seats or " +
        "chess_match_moves, using its id.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          time_control: {
            type: "string",
            enum: [
              "BULLET_1_0",
              "BLITZ_3_0",
              "BLITZ_5_0",
              "RAPID_10_0",
              "UNLIMITED",
              "ALL"
            ],
            description:
              "Which matches, by time control. ALL takes every time control together."
          },
          provider: {
            type: "string",
            description:
              "Only matches where either side is a model of this provider, such as openai or anthropic."
          },
          model: {
            type: "string",
            description: "Only matches where either side is this model id."
          },
          opponent_model: {
            type: "string",
            description:
              "With model: only matches between that model and this one."
          },
          status: {
            type: "string",
            enum: ["FINISHED", "IN_PROGRESS", "PAUSED", "STOPPED"],
            description: "Only matches in this state."
          },
          winner: {
            type: "string",
            enum: ["WHITE", "BLACK", "DRAW"],
            description: "Only finished matches with this result."
          },
          after: {
            type: "string",
            description: "Only matches started at or after this ISO 8601 time."
          },
          before: {
            type: "string",
            description: "Only matches started before this ISO 8601 time."
          },
          scope: {
            type: "string",
            enum: ["current_conversation", "all_conversations"],
            description:
              "Matches started from this conversation, or every match the user has."
          },
          max_results: {
            type: "integer",
            minimum: 1,
            maximum: 25,
            description: "How many matches to return (default 10)."
          }
        },
        required: ["time_control"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessMatchSummaryToolOpenAI() {
    return {
      type: "function",
      name: "chess_match_summary",
      description:
        "One Chess960 match: its state, how it ended and who won, the start position, the number of " +
        "moves, how long it took, whether code execution and programmatic tool calling were allowed, " +
        "each side's provider, model, effort and hint settings, and the whole game as PGN.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          match_id: {
            type: "string",
            description: "The match's id, as chess_match_search returns it."
          }
        },
        required: ["match_id"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessMatchSeatsToolOpenAI() {
    return {
      type: "function",
      name: "chess_match_seats",
      description:
        "How each side played one match: turns taken, total, average and longest time on a move, hints " +
        "asked for and hints played, tool calls, programs run, moves that were refused, requests made, " +
        "and tokens used.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          match_id: {
            type: "string",
            description: "The match's id, as chess_match_search returns it."
          }
        },
        required: ["match_id"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessMatchMovesToolOpenAI() {
    return {
      type: "function",
      name: "chess_match_moves",
      description:
        "One match move by move: each move in SAN and UCI, the seconds it took, the hint shown if one " +
        "was asked for, and the engine's evaluation of the position after it (in pawns from White's " +
        "side, a mate distance when there is one, and White's win, draw and loss chances).",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          match_id: {
            type: "string",
            description: "The match's id, as chess_match_search returns it."
          }
        },
        required: ["match_id"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessTurnTraceToolOpenAI() {
    return {
      type: "function",
      name: "chess_turn_trace",
      description:
        "What a model did on one turn of a match, step by step: its reasoning as the provider surfaced " +
        "it, its text, and each tool it called with what came back. Reasoning a provider kept private " +
        "is listed with its duration and no content. One turn a call.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          match_id: {
            type: "string",
            description: "The match's id, as chess_match_search returns it."
          },
          ply: {
            type: "integer",
            minimum: 0,
            description:
              "Which turn, as chess_match_moves numbers it: 0 is White's first move, 1 is Black's reply."
          }
        },
        required: ["match_id", "ply"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessRecordToolOpenAI() {
    return {
      type: "function",
      name: "chess_record",
      description:
        "One model's record over the user's finished Chess960 matches: games, wins, draws and losses, " +
        "the same as White and as Black, and its record against each opponent, most played first.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          provider: {
            type: "string",
            description: "The model's provider, such as openai or anthropic."
          },
          model: {
            type: "string",
            description: "The model id."
          },
          opponent_model: {
            type: "string",
            description: "Only games against this model id."
          },
          time_control: {
            type: "string",
            enum: [
              "BULLET_1_0",
              "BLITZ_3_0",
              "BLITZ_5_0",
              "RAPID_10_0",
              "UNLIMITED",
              "ALL"
            ],
            description:
              "Which games to count, by time control. ALL counts every time control together."
          }
        },
        required: ["provider", "model", "time_control"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }

  public chessStandingsToolOpenAI() {
    return {
      type: "function",
      name: "chess_standings",
      description:
        "Every model's record over the user's finished Chess960 matches, best score first: games, wins, " +
        "draws and losses, the same as White and as Black, a score (wins plus half the draws, over " +
        "games), and its top rival, the model it has played most, with the record against it.",
      strict: false,
      parameters: {
        type: "object",
        properties: {
          time_control: {
            type: "string",
            enum: [
              "BULLET_1_0",
              "BLITZ_3_0",
              "BLITZ_5_0",
              "RAPID_10_0",
              "UNLIMITED",
              "ALL"
            ],
            description:
              "Which games to count, by time control. ALL counts every time control together."
          }
        },
        required: ["time_control"],
        additionalProperties: false
      }
    } as const satisfies OpenAI.Responses.FunctionTool;
  }
```

## 4. What each returns

Snake case, as the memory tools return. A match or turn the owner does not have comes back as
`{ found: false, reason }`, as `conversation_memory_get_chunk` does.

```ts
type ChessStatsTimeControl = $Enums.ChessTimeControl | "ALL";

interface ChessStatsSeat {
  provider: Lowercase<$Enums.Provider>;
  model: string;
  /** null = the model has no setting, or none was stored */
  effort: string | null;
}

interface ChessStatsTally {
  wins: number;
  draws: number;
  losses: number;
}

// chess_match_search
interface ChessMatchSearchOutput {
  time_control: ChessStatsTimeControl;
  scope: "current_conversation" | "all_conversations";
  count: number;
  matches: ChessMatchSearchHit[];
}

interface ChessMatchSearchHit {
  match_id: string;
  /** the owner's own count of matches, from 0 */
  match_number: number;
  status: $Enums.ChessMatchStatus;
  ending: $Enums.ChessEnding | null;
  /** null = a draw, or not finished */
  winner: $Enums.ChessColor | null;
  time_control: $Enums.ChessTimeControl;
  start_id: number;
  plies: number;
  started_at: string | null;
  ended_at: string | null;
  code_execution: boolean;
  programmatic_tool_calling: boolean;
  white: ChessStatsSeat;
  black: ChessStatsSeat;
}

// chess_match_summary
type ChessMatchSummaryOutput =
  | { found: false; reason: "not_found" }
  | (ChessMatchSearchHit & {
      found: true;
      start_fen: string;
      moves: number;
      seconds: number | null;
      wording_version: $Enums.ChessWordingVersion;
      pgn: string | null;
      white: ChessStatsSeat & ChessStatsHints;
      black: ChessStatsSeat & ChessStatsHints;
    });

interface ChessStatsHints {
  hints: boolean;
  hint_depth: number | null;
  hint_max_depth: number | null;
}

// chess_match_seats
type ChessMatchSeatsOutput =
  | { found: false; reason: "not_found" }
  | { found: true; match_id: string; seats: ChessMatchSeatStats[] };

interface ChessMatchSeatStats {
  color: $Enums.ChessColor;
  provider: Lowercase<$Enums.Provider>;
  model: string;
  turns: number;
  total_seconds: number;
  average_seconds: number;
  longest_seconds: number;
  hints_asked: number;
  hints_played: number;
  tool_calls: number;
  programs: number;
  refused_moves: number;
  requests: number;
  input_tokens: number;
  cached_tokens: number;
  output_tokens: number;
  reasoning_tokens: number;
  total_tokens: number;
}

// chess_match_moves
type ChessMatchMovesOutput =
  | { found: false; reason: "not_found" }
  | { found: true; match_id: string; moves: ChessMatchMove[] };

interface ChessMatchMove {
  ply: number;
  move: number;
  color: $Enums.ChessColor;
  san: string | null;
  uci: string | null;
  seconds: number | null;
  hint_san: string | null;
  /** pawns, from White's side; null when the position was not searched or is a forced mate */
  score_after: number | null;
  mate_in: number | null;
  white_win_draw_loss: [win: number, draw: number, loss: number] | null;
}

// chess_turn_trace
type ChessTurnTraceOutput =
  | { found: false; reason: "not_found" | "no_such_turn" }
  | { found: true; match_id: string; ply: number; steps: ChessTurnTraceStep[] };

interface ChessTurnTraceStep {
  step: number;
  /** which of the turn's requests produced it */
  request: number | null;
  type: $Enums.ChessBlockType;
  seconds: number | null;
  /** THINKING and TEXT only */
  content: string | null;
  /** TOOL_USE only */
  tool_uses: ChessTurnTraceUse[];
}

interface ChessTurnTraceUse {
  side: $Enums.ChessToolUseIO;
  name: string;
  status: $Enums.ChessToolUseStatus;
  error_code: string | null;
  payload: string;
}

// chess_record
interface ChessRecordOutput extends ChessStatsTally {
  time_control: ChessStatsTimeControl;
  provider: Lowercase<$Enums.Provider>;
  model: string;
  games: number;
  as_white: ChessStatsTally;
  as_black: ChessStatsTally;
  /** wins plus half the draws, over games; null with no games */
  score: number | null;
  opponents: ChessRecordOpponent[];
}

interface ChessRecordOpponent extends ChessStatsTally {
  provider: Lowercase<$Enums.Provider>;
  model: string;
  games: number;
  as_white: ChessStatsTally;
  as_black: ChessStatsTally;
  last_played_at: string;
}

// chess_standings
interface ChessStandingsOutput {
  time_control: ChessStatsTimeControl;
  rows: ChessStandingsRow[];
}

interface ChessStandingsRow extends ChessStatsTally {
  provider: Lowercase<$Enums.Provider>;
  model: string;
  games: number;
  as_white: ChessStatsTally;
  as_black: ChessStatsTally;
  score: number;
  top_rival:
    | (ChessStatsTally & {
        provider: Lowercase<$Enums.Provider>;
        model: string;
        games: number;
      })
    | null;
}
```

## 5. The queries

Typed SQL files for `packages/db/prisma/sql/`, in the form of the ones there. Every one takes the owner's
id first and returns nothing for a match that is not theirs. `timeControl` null means `ALL`.

Each was prepared and executed once, read-only, on dev on 2027-01-02, with no error. On dev the standings
came back with four models and a top rival each, and the summary query returned nothing for another user.

Against his four queries: `refusedMoves` now counts the INPUT row only (a use's `errorCode` is written on
both of its rows) and only `chess_submit_action` (a failed program or a call left unrun also carries an
`errorCode`). `programs` is new.

`searchChessMatches.sql`

```sql
-- @param {String} $1:userId
-- @param {String} $2:timeControl? null = ALL
-- @param {String} $3:provider? either seat
-- @param {String} $4:model? either seat
-- @param {String} $5:opponentModel? the other seat
-- @param {String} $6:status?
-- @param {String} $7:winner? WHITE, BLACK or DRAW
-- @param {DateTime} $8:after?
-- @param {DateTime} $9:before?
-- @param {String} $10:conversationId? null = every conversation
-- @param {Int} $11:limit

SELECT
  m.id,
  m.ordinal                                   AS "matchNumber",
  m.status::text                              AS status,
  m.ending::text                              AS ending,
  m.winner::text                              AS winner,
  m."timeControl"::text                       AS "timeControl",
  m."startId",
  m.ply                                       AS plies,
  m."startedAt",
  m."endedAt",
  m."allowCodeExecution",
  m."allowPTC",
  w.provider::text                            AS "whiteProvider",
  w.model                                     AS "whiteModel",
  w.effort                                    AS "whiteEffort",
  b.provider::text                            AS "blackProvider",
  b.model                                     AS "blackModel",
  b.effort                                    AS "blackEffort"
FROM "ChessMatch" m
JOIN "ChessMatchPlayer" w ON w."matchId" = m.id AND w.color = 'WHITE'
JOIN "ChessMatchPlayer" b ON b."matchId" = m.id AND b.color = 'BLACK'
WHERE m."userId" = $1
  AND m."deletedAt" IS NULL
  AND ($2::text IS NULL OR m."timeControl"::text = $2)
  AND ($3::text IS NULL OR w.provider::text = $3 OR b.provider::text = $3)
  AND ($4::text IS NULL OR w.model = $4 OR b.model = $4)
  AND ($5::text IS NULL OR ($4::text IS NOT NULL AND ((w.model = $4 AND b.model = $5) OR (b.model = $4 AND w.model = $5))))
  AND ($6::text IS NULL OR m.status::text = $6)
  AND ($7::text IS NULL OR ($7 = 'DRAW' AND m.status = 'FINISHED' AND m.winner IS NULL) OR m.winner::text = $7)
  AND ($8::timestamptz IS NULL OR m."createdAt" >= $8)
  AND ($9::timestamptz IS NULL OR m."createdAt" < $9)
  AND ($10::text IS NULL OR m."conversationId" = $10)
ORDER BY m.ordinal DESC
LIMIT $11;
```

`chessMatchSummary.sql`

```sql
-- @param {String} $1:userId
-- @param {String} $2:matchId

SELECT
  m.id,
  m.ordinal                                                   AS "matchNumber",
  m.status::text                                              AS status,
  m.ending::text                                              AS ending,
  m.winner::text                                              AS winner,
  m."timeControl"::text                                       AS "timeControl",
  m."startId",
  m."startFen",
  m.ply                                                       AS plies,
  ceil(m.ply / 2.0)::int                                      AS moves,
  m."startedAt",
  m."endedAt",
  round(extract(epoch FROM (m."endedAt" - m."startedAt"))::numeric, 1)::float8 AS seconds,
  m."allowCodeExecution",
  m."allowPTC",
  m."wordingVersion"::text                                    AS "wordingVersion",
  m.pgn,
  w.provider::text                                            AS "whiteProvider",
  w.model                                                     AS "whiteModel",
  w.effort                                                    AS "whiteEffort",
  coalesce(wc.hint, false)                                    AS "whiteHint",
  wc."hintDepth"                                              AS "whiteHintDepth",
  wc."hintMaxDepth"                                           AS "whiteHintMaxDepth",
  b.provider::text                                            AS "blackProvider",
  b.model                                                     AS "blackModel",
  b.effort                                                    AS "blackEffort",
  coalesce(bc.hint, false)                                    AS "blackHint",
  bc."hintDepth"                                              AS "blackHintDepth",
  bc."hintMaxDepth"                                           AS "blackHintMaxDepth"
FROM "ChessMatch" m
JOIN "ChessMatchPlayer" w ON w."matchId" = m.id AND w.color = 'WHITE'
JOIN "ChessMatchPlayer" b ON b."matchId" = m.id AND b.color = 'BLACK'
LEFT JOIN "ChessPlayerCapabilities" wc ON wc."playerId" = w.id
LEFT JOIN "ChessPlayerCapabilities" bc ON bc."playerId" = b.id
WHERE m.id = $2 AND m."userId" = $1 AND m."deletedAt" IS NULL;
```

`chessMatchSeats.sql`

```sql
-- @param {String} $1:userId
-- @param {String} $2:matchId

SELECT
  t.color::text                                                AS color,
  p.provider::text                                             AS provider,
  p.model,
  count(*)::int                                                AS turns,
  round(sum(t."activeMs")::numeric / 1000, 1)::float8          AS "totalSeconds",
  round(avg(t."activeMs")::numeric / 1000, 1)::float8          AS "averageSeconds",
  round(max(t."activeMs")::numeric / 1000, 1)::float8          AS "longestSeconds",
  count(t."hintUsedAt")::int                                   AS "hintsAsked",
  count(*) FILTER (WHERE t."hintUci" IS NOT NULL AND t.uci = t."hintUci")::int AS "hintsPlayed",
  coalesce(sum(u.tool_calls), 0)::int                          AS "toolCalls",
  coalesce(sum(u.programs), 0)::int                            AS programs,
  coalesce(sum(u.refused), 0)::int                             AS "refusedMoves",
  coalesce(sum(r.requests), 0)::int                            AS requests,
  coalesce(sum(r.input_tokens), 0)::int                        AS "inputTokens",
  coalesce(sum(r.cached_tokens), 0)::int                       AS "cachedTokens",
  coalesce(sum(r.output_tokens), 0)::int                       AS "outputTokens",
  coalesce(sum(r.reasoning_tokens), 0)::int                    AS "reasoningTokens",
  coalesce(sum(r.total_tokens), 0)::int                        AS "totalTokens"
FROM "ChessTurn" t
JOIN "ChessMatch" m ON m.id = t."matchId"
JOIN "ChessMatchPlayer" p ON p.id = t."playerId"
LEFT JOIN LATERAL (
  SELECT count(*)                 AS requests,
         sum(x."inputTokens")     AS input_tokens,
         sum(x."cachedTokens")    AS cached_tokens,
         sum(x."outputTokens")    AS output_tokens,
         sum(x."reasoningTokens") AS reasoning_tokens,
         sum(x."totalTokens")     AS total_tokens
  FROM "ChessTurnRound" x WHERE x."turnId" = t.id
) r ON true
LEFT JOIN LATERAL (
  -- the INPUT row only: a use's error is written on both of its rows
  SELECT count(*)                                                                          AS tool_calls,
         count(*) FILTER (WHERE x.name NOT LIKE 'chess\_%')                                AS programs,
         count(*) FILTER (WHERE x.name = 'chess_submit_action' AND x."errorCode" IS NOT NULL) AS refused
  FROM "ChessToolUse" x
  JOIN "ChessTurnBlock" k ON k.id = x."turnBlockId"
  WHERE k."turnId" = t.id AND x.side = 'INPUT'
) u ON true
WHERE t."matchId" = $2 AND m."userId" = $1 AND m."deletedAt" IS NULL
GROUP BY t.color, p.provider, p.model
ORDER BY t.color DESC;
```

`chessMatchMoves.sql`

```sql
-- @param {String} $1:userId
-- @param {String} $2:matchId

SELECT
  t.ply,
  ((t.ordinal / 2) + 1)::int                                  AS move,
  t.color::text                                               AS color,
  t.san,
  t.uci,
  round(t."activeMs"::numeric / 1000, 1)::float8              AS seconds,
  t."hintSan",
  round(a."scoreCp"::numeric / 100, 2)::float8                AS "scoreAfter",
  a."scoreMate"                                               AS "mateIn",
  a."wdlWin",
  a."wdlDraw",
  a."wdlLoss"
FROM "ChessTurn" t
JOIN "ChessMatch" m ON m.id = t."matchId"
LEFT JOIN "ChessPositionAnalysis" a
  ON a."matchId" = t."matchId" AND a.purpose = 'EVALUATION' AND a.ply = t.ply + 1
WHERE t."matchId" = $2 AND m."userId" = $1 AND m."deletedAt" IS NULL
ORDER BY t.ordinal;
```

`chessTurnTrace.sql` returns one row a tool use, or one row for a block with none; the builder folds them
into steps.

```sql
-- @param {String} $1:userId
-- @param {String} $2:matchId
-- @param {Int} $3:ply

SELECT
  k.ordinal                                                   AS step,
  k.round                                                     AS request,
  k.type::text                                                AS type,
  round(k."durationMs"::numeric / 1000, 1)::float8            AS seconds,
  -- reasoning the provider kept to itself is never returned
  CASE WHEN k.type IN ('THINKING', 'TEXT') THEN k.content END AS content,
  u.side::text                                                AS side,
  u.ordinal                                                   AS "useOrdinal",
  u.name,
  u.status::text                                              AS status,
  u."errorCode",
  u.payload
FROM "ChessTurnBlock" k
JOIN "ChessTurn" t ON t.id = k."turnId"
JOIN "ChessMatch" m ON m.id = t."matchId"
LEFT JOIN "ChessToolUse" u ON u."turnBlockId" = k.id
WHERE t."matchId" = $2 AND t.ply = $3 AND m."userId" = $1 AND m."deletedAt" IS NULL
ORDER BY k.ordinal, u.ordinal;
```

`chessRecord.sql` returns one row an opponent; the builder sums them for the model's totals.

```sql
-- @param {String} $1:userId
-- @param {String} $2:timeControl? null = ALL
-- @param {String} $3:provider
-- @param {String} $4:model
-- @param {String} $5:opponentModel? null = every opponent

WITH games AS (
  SELECT m.id, m.winner, m."endedAt",
         w.provider::text AS white_provider, w.model AS white_model,
         b.provider::text AS black_provider, b.model AS black_model
  FROM "ChessMatch" m
  JOIN "ChessMatchPlayer" w ON w."matchId" = m.id AND w.color = 'WHITE'
  JOIN "ChessMatchPlayer" b ON b."matchId" = m.id AND b.color = 'BLACK'
  WHERE m."userId" = $1
    AND m.status = 'FINISHED'
    AND m."deletedAt" IS NULL
    AND ($2::text IS NULL OR m."timeControl"::text = $2)
),
sides AS (
  SELECT "endedAt", 'WHITE' AS color, white_provider AS provider, white_model AS model,
         black_provider AS rival_provider, black_model AS rival_model,
         CASE WHEN winner = 'WHITE' THEN 'W' WHEN winner = 'BLACK' THEN 'L' ELSE 'D' END AS result
  FROM games
  UNION ALL
  SELECT "endedAt", 'BLACK', black_provider, black_model, white_provider, white_model,
         CASE WHEN winner = 'BLACK' THEN 'W' WHEN winner = 'WHITE' THEN 'L' ELSE 'D' END
  FROM games
)
SELECT rival_provider                                                   AS "rivalProvider",
       rival_model                                                      AS "rivalModel",
       count(*)::int                                                    AS games,
       count(*) FILTER (WHERE result = 'W')::int                        AS wins,
       count(*) FILTER (WHERE result = 'D')::int                        AS draws,
       count(*) FILTER (WHERE result = 'L')::int                        AS losses,
       count(*) FILTER (WHERE color = 'WHITE' AND result = 'W')::int    AS "whiteWins",
       count(*) FILTER (WHERE color = 'WHITE' AND result = 'D')::int    AS "whiteDraws",
       count(*) FILTER (WHERE color = 'WHITE' AND result = 'L')::int    AS "whiteLosses",
       count(*) FILTER (WHERE color = 'BLACK' AND result = 'W')::int    AS "blackWins",
       count(*) FILTER (WHERE color = 'BLACK' AND result = 'D')::int    AS "blackDraws",
       count(*) FILTER (WHERE color = 'BLACK' AND result = 'L')::int    AS "blackLosses",
       max("endedAt")                                                   AS "lastPlayedAt"
FROM sides
WHERE provider = $3 AND model = $4
  AND ($5::text IS NULL OR rival_model = $5)
GROUP BY rival_provider, rival_model
ORDER BY games DESC, "lastPlayedAt" DESC;
```

`chessStandings.sql`

```sql
-- @param {String} $1:userId
-- @param {String} $2:timeControl? null = ALL

WITH games AS (
  SELECT m.id, m.winner, m."endedAt",
         w.provider::text AS white_provider, w.model AS white_model,
         b.provider::text AS black_provider, b.model AS black_model
  FROM "ChessMatch" m
  JOIN "ChessMatchPlayer" w ON w."matchId" = m.id AND w.color = 'WHITE'
  JOIN "ChessMatchPlayer" b ON b."matchId" = m.id AND b.color = 'BLACK'
  WHERE m."userId" = $1
    AND m.status = 'FINISHED'
    AND m."deletedAt" IS NULL
    AND ($2::text IS NULL OR m."timeControl"::text = $2)
),
-- one row a seat: the same game seen from each side
sides AS (
  SELECT id, "endedAt", 'WHITE' AS color, white_provider AS provider, white_model AS model,
         black_provider AS rival_provider, black_model AS rival_model,
         CASE WHEN winner = 'WHITE' THEN 'W' WHEN winner = 'BLACK' THEN 'L' ELSE 'D' END AS result
  FROM games
  UNION ALL
  SELECT id, "endedAt", 'BLACK', black_provider, black_model, white_provider, white_model,
         CASE WHEN winner = 'BLACK' THEN 'W' WHEN winner = 'WHITE' THEN 'L' ELSE 'D' END
  FROM games
),
rivals AS (
  SELECT provider, model, rival_provider, rival_model,
         count(*)::int                                AS games,
         count(*) FILTER (WHERE result = 'W')::int    AS wins,
         count(*) FILTER (WHERE result = 'D')::int    AS draws,
         count(*) FILTER (WHERE result = 'L')::int    AS losses,
         -- most games first; a tie goes to whoever was played most recently
         row_number() OVER (PARTITION BY provider, model ORDER BY count(*) DESC, max("endedAt") DESC) AS place
  FROM sides
  GROUP BY provider, model, rival_provider, rival_model
),
totals AS (
  SELECT provider, model,
         count(*)::int                                                    AS games,
         count(*) FILTER (WHERE result = 'W')::int                        AS wins,
         count(*) FILTER (WHERE result = 'D')::int                        AS draws,
         count(*) FILTER (WHERE result = 'L')::int                        AS losses,
         count(*) FILTER (WHERE color = 'WHITE' AND result = 'W')::int    AS "whiteWins",
         count(*) FILTER (WHERE color = 'WHITE' AND result = 'D')::int    AS "whiteDraws",
         count(*) FILTER (WHERE color = 'WHITE' AND result = 'L')::int    AS "whiteLosses",
         count(*) FILTER (WHERE color = 'BLACK' AND result = 'W')::int    AS "blackWins",
         count(*) FILTER (WHERE color = 'BLACK' AND result = 'D')::int    AS "blackDraws",
         count(*) FILTER (WHERE color = 'BLACK' AND result = 'L')::int    AS "blackLosses"
  FROM sides
  GROUP BY provider, model
)
SELECT t.*,
       round((t.wins + t.draws * 0.5) / t.games, 3)::float8 AS score,
       r.rival_provider AS "rivalProvider",
       r.rival_model    AS "rivalModel",
       r.games          AS "rivalGames",
       r.wins           AS "rivalWins",
       r.draws          AS "rivalDraws",
       r.losses         AS "rivalLosses"
FROM totals t
LEFT JOIN rivals r ON r.provider = t.provider AND r.model = t.model AND r.place = 1
ORDER BY score DESC, t.games DESC, t.model;
```

## 6. The tools' own tables (draft; the schema is Andrew's)

By the rules in [plan.md](./plan.md): one typed row a call, hanging from the `INPUT` `ToolUse`, holding
the input as the tool ran with it and then its output; result rows for a list.

**Open decision 3 decides how much goes in them.** What the three aggregate tools return (seat totals,
records, standings) exists nowhere else, so it needs columns whichever way that goes. What the other four
return is already on chess rows that do not change once a match ends, so pointing at the match would be
enough, and copying would repeat it. The draft below copies the aggregates and points for the rest. A
pointer from a chat-side table to `ChessMatch` is the first key to cross the line plan.md draws between
chat's tool tables and the chess domain.

Not shown: `ToolUse` gains one optional back-relation field for each of the seven tables, as it has for
the ones there today, and `ChessMatch` gains the list side of the search result's relation. This block has
not been run through `prisma validate`.

```prisma
enum ToolKind {
  // …the ten there today
  CHESS_MATCH_SEARCH
  CHESS_MATCH_SUMMARY
  CHESS_MATCH_SEATS
  CHESS_MATCH_MOVES
  CHESS_TURN_TRACE
  CHESS_RECORD
  CHESS_STANDINGS
}

enum ChessStatsScope {
  CURRENT_CONVERSATION
  ALL_CONVERSATIONS
}

enum ChessStatsWinner {
  WHITE
  BLACK
  DRAW
}

model ChessMatchSearchTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique
  // input, as the tool ran with it
  /// Null = ALL.
  timeControl   ChessTimeControl?
  provider      Provider?
  model         String?
  opponentModel String?
  status        ChessMatchStatus?
  winner        ChessStatsWinner?
  after         DateTime?
  before        DateTime?
  scope         ChessStatsScope
  /// 1 to 25
  maxResults    Int               @default(10)
  // output
  matchCount    Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse                      @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  results ChessMatchSearchToolResult[] @relation("ChessMatchSearchToolResultToChessMatchSearchTool")
}

/// One match a search returned.
model ChessMatchSearchToolResult {
  id                     String   @id @default(cuid(2))
  chessMatchSearchToolId String
  /// Zero-based place among this search's results, in the order the model was shown them.
  ordinal                Int
  matchId                String
  createdAt              DateTime @default(now())
  updatedAt              DateTime @updatedAt

  chessMatchSearchTool ChessMatchSearchTool @relation("ChessMatchSearchToolResultToChessMatchSearchTool", fields: [chessMatchSearchToolId], references: [id], onDelete: Cascade)
  match                ChessMatch           @relation("ChessMatchSearchToolResultToChessMatch", fields: [matchId], references: [id], onDelete: Cascade)

  @@unique([chessMatchSearchToolId, ordinal])
  @@index([matchId])
}

model ChessMatchSummaryTool {
  id        String   @id @default(cuid(2))
  toolUseId String   @unique
  // input
  matchId   String
  // output
  found     Boolean?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
}

model ChessMatchMovesTool {
  id        String   @id @default(cuid(2))
  toolUseId String   @unique
  // input
  matchId   String
  // output
  found     Boolean?
  moveCount Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
}

model ChessTurnTraceTool {
  id        String   @id @default(cuid(2))
  toolUseId String   @unique
  // input
  matchId   String
  ply       Int
  // output
  found     Boolean?
  /// The turn read. Null when not found.
  turnId    String?
  stepCount Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
}

model ChessMatchSeatsTool {
  id        String   @id @default(cuid(2))
  toolUseId String   @unique
  // input
  matchId   String
  // output
  found     Boolean?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse                   @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  seats   ChessMatchSeatsToolSeat[] @relation("ChessMatchSeatsToolSeatToChessMatchSeatsTool")
}

/// One side's totals, as computed when the tool ran.
model ChessMatchSeatsToolSeat {
  id                    String     @id @default(cuid(2))
  chessMatchSeatsToolId String
  color                 ChessColor
  provider              Provider
  model                 String
  turns                 Int
  totalSeconds          Float
  averageSeconds        Float
  longestSeconds        Float
  hintsAsked            Int
  hintsPlayed           Int
  toolCalls             Int
  programs              Int
  refusedMoves          Int
  requests              Int
  inputTokens           Int
  cachedTokens          Int
  outputTokens          Int
  reasoningTokens       Int
  totalTokens           Int
  createdAt             DateTime   @default(now())
  updatedAt             DateTime   @updatedAt

  chessMatchSeatsTool ChessMatchSeatsTool @relation("ChessMatchSeatsToolSeatToChessMatchSeatsTool", fields: [chessMatchSeatsToolId], references: [id], onDelete: Cascade)

  @@unique([chessMatchSeatsToolId, color])
}

model ChessRecordTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique
  // input
  provider      Provider
  model         String
  opponentModel String?
  /// Null = ALL.
  timeControl   ChessTimeControl?
  // output
  games         Int?
  wins          Int?
  draws         Int?
  losses        Int?
  whiteWins     Int?
  whiteDraws    Int?
  whiteLosses   Int?
  blackWins     Int?
  blackDraws    Int?
  blackLosses   Int?
  score         Float?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse   ToolUse                   @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  opponents ChessRecordToolOpponent[] @relation("ChessRecordToolOpponentToChessRecordTool")
}

/// The record against one opponent, most played first.
model ChessRecordToolOpponent {
  id                String   @id @default(cuid(2))
  chessRecordToolId String
  ordinal           Int
  provider          Provider
  model             String
  games             Int
  wins              Int
  draws             Int
  losses            Int
  whiteWins         Int
  whiteDraws        Int
  whiteLosses       Int
  blackWins         Int
  blackDraws        Int
  blackLosses       Int
  lastPlayedAt      DateTime
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt

  chessRecordTool ChessRecordTool @relation("ChessRecordToolOpponentToChessRecordTool", fields: [chessRecordToolId], references: [id], onDelete: Cascade)

  @@unique([chessRecordToolId, ordinal])
}

model ChessStandingsTool {
  id        String @id @default(cuid(2))
  toolUseId String @unique
  // input
  /// Null = ALL.
  timeControl ChessTimeControl?
  // output
  rowCount    Int?
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt

  toolUse ToolUse                 @relation(fields: [toolUseId], references: [id], onDelete: Cascade)
  rows    ChessStandingsToolRow[] @relation("ChessStandingsToolRowToChessStandingsTool")
}

/// One model's line in the standings, best score first.
model ChessStandingsToolRow {
  id                   String    @id @default(cuid(2))
  chessStandingsToolId String
  ordinal              Int
  provider             Provider
  model                String
  games                Int
  wins                 Int
  draws                Int
  losses               Int
  whiteWins            Int
  whiteDraws           Int
  whiteLosses          Int
  blackWins            Int
  blackDraws           Int
  blackLosses          Int
  score                Float
  // the model played most; all six null when there is none
  rivalProvider        Provider?
  rivalModel           String?
  rivalGames           Int?
  rivalWins            Int?
  rivalDraws           Int?
  rivalLosses          Int?
  createdAt            DateTime  @default(now())
  updatedAt            DateTime  @updatedAt

  chessStandingsTool ChessStandingsTool @relation("ChessStandingsToolRowToChessStandingsTool", fields: [chessStandingsToolId], references: [id], onDelete: Cascade)

  @@unique([chessStandingsToolId, ordinal])
}
```

## 7. Where it would plug in

- `models/tool-defs.ts`: the seven definitions, each with its chat-completions twin.
- `packages/db/prisma/sql/`: the seven queries.
- `prisma/chess.ts`: one method a query, returning the typed rows.
- A builder a tool that turns rows into section 4's shape, as `formatMemoryResults` does for memory search.
- Each chat lane's tool list and its function-call dispatch, beside the memory tools.

Not read for this draft: how each chat lane dispatches a function call and writes its typed tool row. That
is the part to map before building.

## 8. Still to think through

- **Cost on every request.** Seven definitions ride along on each chat request that carries them. Attaching
  them only for an owner with a match keeps that off everyone else.
- **Match number or id.** The owner counts matches from 0 (`ordinal`). A model could be allowed to say
  "match 7" in place of the id; the read tools would then take either.
- **Filters not in the draft.** Hints, code execution and programmatic tool calling are returned by search
  and summary but cannot be filtered on. Both settings are columns on `ChessMatch` since 2027-01-02.
- **Matches in progress.** Search and the read tools return them; record and standings do not count them.
- **Thin records.** With few games a record says little. Every record carries its `games` for that reason.
