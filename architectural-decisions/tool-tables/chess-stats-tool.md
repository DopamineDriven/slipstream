### Models in conversations are consistently wanting to see receipts of matches played

Today I give them the results returned by all of these queries

```sql
with m as (
  select * from "ChessMatch"
  order by "createdAt" desc limit 1          -- or: where id = '<match id>'
)
select
  m.id,
  m.status,
  m.ending,
  m.winner,
  m."startId"                                              as start_id,
  m.ply                                                    as plies,
  ceil(m.ply / 2.0)                                        as moves,
  m."startedAt"                                            as started,
  m."endedAt"                                              as ended,
  round(extract(epoch from (m."endedAt" - m."startedAt"))::numeric, 1) as seconds,
  (select string_agg(
            p.color::text || ': ' || p.model
              || coalesce(' (' || p.effort || ')', '')
              || case when c.hint then ' hints ' || c."hintDepth" || '/' || c."hintMaxDepth" else ' no hints' end,
            '  vs  ' order by p.color desc)
     from "ChessMatchPlayer" p
     left join "ChessPlayerCapabilities" c on c."playerId" = p.id
    where p."matchId" = m.id)                              as players,
  m.pgn
from m;


with m as (
  select id from "ChessMatch"
  order by "createdAt" desc limit 1          -- or: where id = '<match id>'
)
select
  t.color,
  p.model,
  count(*)                                                 as turns,
  round(sum(t."activeMs")::numeric / 1000, 1)              as total_s,
  round(avg(t."activeMs")::numeric / 1000, 1)              as avg_s,
  round(max(t."activeMs")::numeric / 1000, 1)              as longest_s,
  count(t."hintUsedAt")                                    as hints_asked,
  count(*) filter (where t."hintUci" is not null and t.uci = t."hintUci") as hints_played,
  sum(u.tool_calls)                                        as tool_calls,
  sum(u.refused)                                           as refused_moves,
  sum(r.requests)                                          as requests,
  sum(r.input_tokens)                                      as input_tokens,
  sum(r.cached_tokens)                                     as cached_tokens,
  sum(r.output_tokens)                                     as output_tokens,
  sum(r.reasoning_tokens)                                  as reasoning_tokens,
  sum(r.total_tokens)                                      as total_tokens
from "ChessTurn" t
join "ChessMatchPlayer" p on p.id = t."playerId"
left join lateral (
  select count(*)                 as requests,
         sum(x."inputTokens")     as input_tokens,
         sum(x."cachedTokens")    as cached_tokens,
         sum(x."outputTokens")    as output_tokens,
         sum(x."reasoningTokens") as reasoning_tokens,
         sum(x."totalTokens")     as total_tokens
    from "ChessTurnRound" x where x."turnId" = t.id
) r on true
left join lateral (
  select count(*) filter (where x.side = 'INPUT')           as tool_calls,
         count(*) filter (where x."errorCode" is not null)  as refused
    from "ChessToolUse" x
    join "ChessTurnBlock" b on b.id = x."turnBlockId"
   where b."turnId" = t.id
) u on true
where t."matchId" in (select id from m)
group by t.color, p.model
order by t.color desc;


with m as (
  select id from "ChessMatch"
  order by "createdAt" desc limit 1          -- or: where id = '<match id>'
)
select
  (t.ordinal / 2) + 1                                      as move,
  t.color,
  t.san,
  round(t."activeMs"::numeric / 1000, 1)                   as seconds,
  t."hintSan"                                              as hint,
  round(a."scoreCp"::numeric / 100, 2)                     as score_after,
  a."scoreMate"                                            as mate_in,
  a."wdlWin" || '/' || a."wdlDraw" || '/' || a."wdlLoss"   as white_win_draw_loss
from "ChessTurn" t
left join "ChessPositionAnalysis" a
  on a."matchId" = t."matchId" and a.purpose = 'EVALUATION' and a.ply = t.ply + 1
where t."matchId" in (select id from m)
order by t.ordinal;


with m as (
  select id from "ChessMatch"
  order by "createdAt" desc limit 1          -- or: where id = '<match id>'
)
select
  (t.ordinal / 2) + 1                          as move,
  t.color,
  b.ordinal                                    as step,
  b.round                                      as request,
  b.type,
  round(b."durationMs"::numeric / 1000, 1)     as sec,
  case b.type
    when 'ENCRYPTED_THINKING' then '(kept private by the provider)'
    when 'TOOL_USE' then (
      select string_agg(
               case u.side when 'INPUT' then 'called ' || u.name || ' ' else '  -> ' || u.status::text || ' ' end || u.payload,
               E'\n' order by u.ordinal)
        from "ChessToolUse" u where u."turnBlockId" = b.id)
    else b.content
  end                                          as reasoningAndToolUse
from "ChessTurnBlock" b
join "ChessTurn" t on t.id = b."turnId"
where t."matchId" in (select id from m)
  -- and t.ordinal = 0                         -- one turn only: 0 is White's first move, 1 is Black's reply
order by t.ordinal, b.ordinal;
```

can we make a tool that allows models in conversations to search chess matches? we'll need to think this through. they'll likely want to filter by provider and/or model-id is my bet
