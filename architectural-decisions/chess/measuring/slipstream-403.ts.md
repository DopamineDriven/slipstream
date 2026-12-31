```ts
/**
 * Reproduce the last five positions in the Slipstream game. No database access.
 * Run from a clean directory using Node 24+ with the following commands.
 *
 *   pnpm add @d0paminedriven/chessdown-stocked@0.3.0 stockfish@19.0.2
 *   node slipstream-403.mts
 *
 * Set CHESSDOWN_ENGINE to use another Stockfish binary or .js build.
 * The exact decimals, times and candidate ordering can vary by build.
 */
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createRequire } from "node:module";
import { createInterface } from "node:readline";
import { ChessDown, Engine, type Evaluation } from "@d0paminedriven/chessdown-stocked";

const stockfish = Engine.command(
  process.env.CHESSDOWN_ENGINE ||
    createRequire(import.meta.url).resolve("stockfish/bin/stockfish-19-single.js")
);

const game = ChessDown.start(403);
const moves = `
  e4 e5 Nf3 Nc6 d4 exd4 Nxd4 Nxd4 Qe3 Nxc2 Qc5+ d6 Qxc2 O-O
  Nc3 Nf6 O-O c6 Nd5 cxd5 exd5 Qxc2 Rfc1 Qf5 Rc7 Qxb1+ Rc1 Qxc1#
`.trim().split(/\s+/);

for (const [ply, san] of moves.entries()) {
  const move = game.inspect(ply)?.legalMoves.find(m => m.san === san);
  assert.ok(move, `Illegal move at ply ${ply + 1} (${san})`);
  assert.equal(game.play(move.uci).type, "played");
}
assert.deepEqual(game.snapshot().status, { type: "checkmate", winner: "black" });
const positions = [24, 25, 26, 27, 28].map(ply => {
  const position = game.inspect(ply);
  assert.ok(position);
  return position;
});

// Stockfish's diagnostic 'eval' command runs outside the UCI search.
// Keep its text separate from analysis.evaluation, including 'none (in check)'.
async function staticScores() {
  const child = spawn(stockfish.command, stockfish.args, {
    stdio: ["pipe", "pipe", "inherit"], timeout: 60_000
  });
  const lines = createInterface({ input: child.stdout, crlfDelay: Infinity });
  const scores: string[] = [];
  let ready = false;
  let failed: Error | undefined;
  child.on("error", error => { failed = error; });
  child.stdin.on("error", error => { failed = error; });
  try {
    child.stdin.write("uci\n");
    for await (const line of lines) {
      if (line === "uciok") {
        child.stdin.write("setoption name UCI_Chess960 value true\nisready\n");
      } else if (line === "readyok") {
        if (ready && scores.length === positions.length) break;
        if (ready) throw new Error("Expected one Final evaluation per FEN");
        ready = true;
        for (const { fen } of positions) child.stdin.write(`position fen ${fen}\neval\n`);
        child.stdin.write("isready\n");
      } else if (line.startsWith("Final evaluation")) {
        const value = /^Final evaluation:?\s+([+-]?\d+\.\d+|none \(in check\))/.exec(line);
        assert.ok(value, `Unexpected Stockfish output — ${line}`);
        scores.push(value[1]!);
      }
    }
    if (failed) throw failed;
    assert.equal(scores.length, positions.length, "Missing Stockfish eval results");
    return scores;
  } finally {
    lines.close();
    child.stdin.end("quit\n");
    if (child.exitCode === null) child.kill();
  }
}

function label(score: Evaluation | null) {
  if (!score) return "unscored";
  if (score.type === "centipawns") return (score.value / 100).toFixed(2);
  if (score.moves === 0) return score.winner === "white" ? "1-0" : "0-1";
  return `${score.winner === "white" ? "+" : "-"}M${score.moves}`;
}

const staticEval = await staticScores();
const engine = new Engine({ ...stockfish, silenceTimeoutMs: 120_000 });
const rows = [];
try {
  console.log((await engine.ready()).name, "• Chess960 #403 • White POV");
  for (const [index, { ply, lastMove }] of positions.entries()) {
    const iterations = new Map<number, Evaluation>();
    const result = await engine.ask(game, {
      gameId: "403", ply, fresh: true, limit: { depth: 20 }, options: { wdl: true }
    }, ({ rank, analysis }) => {
      if (rank === 1 && analysis.depth !== null && analysis.evaluation && analysis.bound === "exact") {
        iterations.set(analysis.depth, analysis.evaluation);
      }
    });
    assert.ok(result);
    const { answer } = result;
    if (answer.type === "failed") throw new Error(answer.message);
    if (answer.type === "cancelled") throw new Error("Search cancelled");
    const search = answer.type === "found" ? answer.analysis : null;
    const score = answer.type === "found" ? answer.analysis.evaluation : answer.evaluation;
    rows.push({
      ply, after: lastMove?.san, d12: iterations.has(12) ? label(iterations.get(12)!) : "—",
      final: label(score), depth: search?.depth ?? "over", staticEval: staticEval[index],
      cpIterations: [...iterations.values()].filter(s => s.type === "centipawns").length,
      iterations: iterations.size, ms: search?.elapsedMs ?? "—",
      best: search?.best?.san ?? "—"
    });
  }
  console.table(rows);
  console.log("Same position after 13.Rc7, different Black replies at depth 12");
  const candidates: { rank: number; move: string | undefined; score: string }[] = [];
  const multi = await engine.ask(game, {
    gameId: "403", ply: 25, fresh: true,
    limit: { depth: 12 }, options: { lines: 3, wdl: true }
  }, ({ rank, analysis }) => {
    if (analysis.depth === 12 && analysis.bound === "exact") {
      candidates.push({ rank, move: analysis.line[0]?.san, score: label(analysis.evaluation) });
    }
  });
  if (multi?.answer.type === "failed") throw new Error(multi.answer.message);
  assert.equal(multi?.answer.type, "found");
  assert.ok(candidates.length > 0);
  console.table(candidates);
} finally {
  engine.close();
}

```
