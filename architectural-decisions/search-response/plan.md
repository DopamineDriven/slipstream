# File search response: each chunk once

**2026-12-25 · claude-fable-5-2 · A plan. Nothing here is applied.**

Andrew's idea, from reading a real `file_search` result
([../tool-tables/reference/example.md](../tool-tables/reference/example.md)). Separate from the
tool tables ([../tool-tables/plan.md](../tool-tables/plan.md)), whose rows are already one per
chunk and do not change.

## The problem

A chunk both searches find is sent to the model three times: in `semantic_results`, in
`fulltext_results`, and in `overlap_results`, with its whole text each time. In the example that
is three chunks, and 42% of the 39,512 characters the model was sent.

## The change

Put `overlap_results` first, with each shared chunk in full, once. In the two lists, a chunk
already listed there becomes a ref.

```
{
  query, search_terms,
  overlap_results:  [ { id, filename, content, startOffset, endOffset, chunkIndex,
                        semantic_score, semantic_rank, fulltext_score, fulltext_rank,
                        matched_terms, matched_spans } ],
  semantic_results: [ { ref, rank, score },                              // listed above
                      { id, filename, content, startOffset, endOffset, chunkIndex, rank, score } ],
  fulltext_results: [ { ref, rank, score },
                      { id, …, rank, score, matched_terms, matched_spans } ],
  metadata
}
```

- **The ref is the chunk's own row id,** 24 characters. Every full entry carries it as `id`. It
  is the primary key, so it is unique by construction, and it is what the stored result row
  points at.
- **The two lists keep their rank order.** A ref keeps its own rank and score in that list.
- **`match_type` goes.** An entry is a ref, so it is in both, or a full hit, so it is in one.
  That also removes today's wrong value: a shared chunk says `fulltext` in the fulltext list,
  because the flag behind it is worked out per run and the merge can keep the wrong copy
  (`partitionHybridRows`). The new response is built from the overlap ids, which are right.

## What it saves

The example rebuilt in the new shape is about 23,200 characters where it was 39,512: about 41%
smaller.

An earlier draft of this plan used `chunkProvenanceId` as the ref. That was a misreading: Andrew
meant the provenance id for the stored result row, where it now replaces four columns
([../tool-tables/plan.md](../tool-tables/plan.md)). As a ref it would be poor. It is 103 to 212
characters on dev, and every chunk of one file repeats all but its last few characters.

## Where the code is

- **One builder:** `formatPartitionedResults` in `apps/ws-server/src/store/vector-store.ts`. It
  already has the overlap ids and both lists in hand.
- **Seven descriptions name the current shape** and need the same edit:
  `models/tool-defs.ts` (two), `anthropic/vector-store.ts`, `gemini/base.ts` (two),
  `xai/user-store.ts`, `vercel/index.ts`.
- **Memory search is already part of the way there.** Its `overlap_results` is a list of chunk
  ids with no text (`memory/workup.ts`), and its hits carry a `chunk_id`. A shared chunk still
  appears in both lists there. Bringing it to the same shape is a second step, not part of this.

## Not in this plan

- Any change to the search itself, or to `partitionHybridRows`.
- The tool tables.

## Order of work

1. Andrew agrees the shape and the ref.
2. The builder, with a test that feeds it the example's rows and checks each chunk's text appears
   once and every ref resolves to an entry in `overlap_results`.
3. The seven descriptions.
4. One real `file_search` turn on dev to read the result, on Andrew's say, since it spends on a
   provider key.
