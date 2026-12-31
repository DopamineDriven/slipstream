Ha! I love that we independently reproduced the exact same numbers across two different machines using your own package. That's a nice little validation of chessdown itself. :3

Given Fable's benchmarks on your Mac, my recommendation is considerably simpler now.

| Proposal | Recommendation |
|---|---|
| Depth 20 default evaluation | **Yes** |
| Progressive evaluation over WS | **Yes** |
| WDL-derived normalized advantage | **Yes, computed** |
| `staticScoreCp` column | Defer |
| Static evaluation support in chessdown-stocked | Eventually |
| Artificial centipawn values for mates | Absolutely not |

### I'd decouple move acceptance from evaluation entirely

With a median of 700 ms and a maximum of 3.9 seconds, you have ample opportunity to overlap evaluation with inference.

I'd have the following event order.

```mermaid
flowchart TD
    A[Move accepted] --> B[Persist and broadcast move]
    B --> C[Start depth 20 search]
    B --> D[Begin next turn if independent]
    C --> E[Depth 12 provisional evaluation]
    E --> F[Broadcast over WS]
    C --> G[Depth 20 final evaluation]
    G --> H[Persist and broadcast evaluation]
```

Keep the evaluation associated with its `matchId` and `ply` so a late evaluation can update historical analysis without overwriting the current board's advantage.

One important caveat for your model benchmarking is that if you're providing the evaluation to the next model as part of its turn context, I'd standardize which depth it receives. Otherwise, inference timing could inadvertently influence the quality of information each model receives.

### The static evaluation is actually interesting for another reason

Consider this particular move again.

| Measurement after 10.Nd5 | Value |
|---|---:|
| Static evaluation | −0.37 |
| Depth 20 evaluation | −6.82 |
| Absolute difference | **6.45** |

For Slipstream specifically, I'd be interested in collecting that discrepancy as an experimental metric.

You could investigate whether certain models disproportionately miss tactical consequences in positions that appear innocuous to a static evaluator. You could correlate that with reasoning duration, reasoning tokens, model identity, and hint usage.

It wouldn't independently establish tactical complexity, but it could be an interesting research signal across thousands of games.

**That's the reason I'd eventually implement static evaluation in chessdown-stocked.** Its analytical value potentially extends well beyond filling empty cells in a SQL query.

For now, I'd tell Fable to proceed with depth 20, progressive evaluation, and the computed WDL advantage. Leave the schema untouched.
