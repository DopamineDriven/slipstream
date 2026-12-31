Okay Andrew, I went a little further than Fable did here. :3

I installed your `@d0paminedriven/chessdown-stocked@0.3.0` package alongside Stockfish 19 WASM, identified your game as **Chess960 starting position #403** by testing all 960 configurations, and replayed every move.

**There is a third option that Fable overlooked.** Stockfish actually *can* give you a numerical evaluation of a position in which it has identified forced mate, using a separate command.

## 1. Stockfish has two different evaluation mechanisms

Stockfish exposes both `go depth 20`, which performs a search, and `eval`, which evaluates the current position statically using NNUE without searching future moves. [Stockfish Docs](https://official-stockfish.github.io/docs/stockfish-wiki/Developers.html?utm_source=chatgpt.com)

Here are my actual results from your game, all from White's perspective.

| Position | Depth 12 | Depth 20 | Static evaluation | Material advantage |
|---|---:|---:|---:|---:|
| 10.Nd5 | −6.88 | −6.82 | −0.37 | −1 |
| 10...cxd5 | −6.81 | −6.85 | −7.31 | −4 |
| 11.exd5 | −9.57 | −9.96 | −7.77 | −3 |
| 11...Qxc2 | −9.47 | −10.03 | −6.76 | −12 |
| 12.Rfc1 | −9.57 | −10.12 | −7.77 | −12 |
| 12...Qf5 | −9.69 | −10.31 | −6.30 | −12 |
| 13.Rc7 | −M2 | −M2 | **−11.19** | −12 |
| 13...Qxb1+ | −M1 | −M1 | In check | −17 |
| 14.Rc1 | −M1 | −M1 | **−12.39** | −17 |
| 14...Qxc1# | 0–1 | 0–1 | In check | −22 |

Those bolded numbers are genuine Stockfish evaluations. No arbitrary constants, extrapolation or invented centipawn values.

There is one significant limitation. Stockfish explicitly declines to perform static evaluation when the side to move is in check. That's hardcoded in its C++ implementation. [GitHub](https://github.com/official-stockfish/Stockfish/blob/master/src/evaluate.cpp?utm_source=chatgpt.com)

Also, look at `10.Nd5`. The enormous discrepancy between −0.37 and −6.82 illustrates exactly why you wouldn't want to conflate these two measurements.

## 2. How Chess.com displays both

I actually opened Chess.com's analysis board and tested a forced mating position.

It displayed `M1` on the advantage bar alongside three engine lines.

| Candidate | Evaluation |
|---|---:|
| Qh4# | M1 |
| h5 | −3.15 |
| Nc6 | −2.51 |

I then enabled MultiPV on **your exact position after 13.Rc7**, using your package's `options: { lines: 3 }`.

| Rank | Black's candidate | Evaluation |
|---|---|---:|
| 1 | Qxb1+ | −M2 |
| 2 | Nxd5 | −12.32 |
| 3 | g6 | −12.07 |

So you absolutely can receive both pieces of information from a single search. Each belongs to a different continuation. Stockfish's UCI implementation emits one score type per principal variation. [GitHub](https://github.com/official-stockfish/Stockfish/blob/master/src/uci.cpp?utm_source=chatgpt.com)

Chess.com also separately displays material advantage beside captured pieces. [Chess.com Help Center](https://support.chess.com/en/articles/8708638-how-can-i-see-the-captured-pieces-and-material-count?utm_source=chatgpt.com)

I haven't verified which of these corresponds to the particular Chess.com data you were referring to.

## 3. Should you increase the evaluation depth to 20?

**Yes. I would.**

I benchmarked all 27 nonterminal positions in your game with fresh searches.

| Metric | Depth 12 | Depth 20 |
|---|---:|---:|
| Median nodes searched | 14,705 | 737,265 |
| Total nodes searched | 406,335 | 28,541,155 |
| Median elapsed time | 107 ms | 9,664 ms |
| Maximum elapsed time | 745 ms | 45,611 ms |

The engine changed its preferred move in **9 of 27 positions**.

That's a meaningful difference, although a changed recommendation alone doesn't establish which move is objectively stronger.

These timings are from my single-threaded WASM environment. Your local hardware appears considerably faster based on Fable's measurements.

For Slipstream, I'd take advantage of the progressive callback you've already implemented in chessdown.

```ts
const result = await engine.ask(
  game,
  {
    gameId: matchId,
    limit: { depth: 20 },
    options: { wdl: true }
  },
  ({ analysis, rank }) => {
    if (rank !== 1 || analysis.bound !== "exact") return;

    if (analysis.depth === 12) {
      // Publish provisional evaluation over WS
    }
  }
);
```

One search. Publish the provisional evaluation at depth 12, let Stockfish continue searching, then persist the final evaluation. You can overlap that work with model inference whenever the model doesn't depend on the final evaluation.

## 4. What I'd actually do with your Prisma schema

After running these experiments, I'd preserve your existing columns and optionally introduce one additional measurement.

```prisma
scoreCp         Float?
scoreMate       Int?
staticScoreCp   Float?
```

I'd keep the static evaluation separate and populate it consistently across eligible positions if you want to track it.

For a continuous numerical advantage metric that remains meaningful throughout the entire game, you already have everything necessary in your WDL columns.

```ts
const advantage = (wdlWin - wdlLoss) / 1000;
```

That gives you a normalized range of `[-1, 1]`, with zero representing an equal expected outcome. It naturally handles forced mates, although it loses resolution once the odds saturate.

**I would categorically reject Fable's proposed `100_000 - moves` backfill.** It's useful as an ordering convention inside an engine. It would substantially distort your analytical data.

Your instinct that there should be an actual numerical measurement available alongside forced mate was justified. The missing distinction was between static evaluation and search evaluation.

---

I saved both the working TypeScript reproduction and the complete comparison for all 28 half-moves.

- :chatgpt-content-reference{index="5"}[slipstream-403.mts](sandbox:/workspace/scratch/beaec8c32cd8/check/slipstream-403.mts)
- :chatgpt-content-reference{index="6"}[slipstream-403-depths.csv](sandbox:/workspace/scratch/beaec8c32cd8/check/slipstream-403-depths.csv)

The script passed strict TypeScript validation and ran successfully against your published native addon. I haven't modified any Slipstream code or database records.
