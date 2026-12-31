-- @param {String} $1:userId
-- @param {String} $2:phrase
-- @param {Boolean} $3:caseSensitive
-- @param {Int} $4:limit
-- @param {Boolean} $5:wholeWord

WITH needle AS (
  SELECT
    CASE WHEN $3::boolean THEN '' ELSE '(?i)' END
    || CASE WHEN $2::text ~ '^\w' THEN '\m' ELSE '' END
    || regexp_replace($2::text, '([[:punct:]])', '\\\1', 'g')
    || CASE WHEN $2::text ~ '\w$' THEN '\M' ELSE '' END AS pattern
)
SELECT
  m."createdAt" AS "firstUsedAt",
  m."senderType"::text AS "senderType",
  CASE
    WHEN m."senderType" = 'AI' THEN coalesce(m.model, '[unknown model]')
    WHEN m."senderType" = 'USER' THEN coalesce(u.name, m."userId")
    ELSE 'SYSTEM'
  END AS speaker,
  m.model,
  m."conversationId",
  m.ordinal AS "messageOrdinal",
  m.id AS "messageId",
  hit.ordinal AS "messageBlockOrdinal",
  (
    SELECT string_agg(tb.content, E'\n\n' ORDER BY tb.ordinal)
    FROM "MessageBlock" tb
    WHERE tb."messageId" = m.id
      AND tb.type = 'TEXT'::"MessageBlockType"
  ) AS "messageText"
FROM "Message" m
JOIN "Conversation" c ON c.id = m."conversationId"
LEFT JOIN "User" u ON u.id = m."userId"
JOIN LATERAL (
  SELECT b.ordinal
  FROM "MessageBlock" b
  WHERE b."messageId" = m.id
    AND b.type = 'TEXT'::"MessageBlockType"
    AND CASE
          WHEN $5::boolean THEN b.content ~ (SELECT pattern FROM needle)
          WHEN $3::boolean THEN strpos(b.content, $2) > 0
          ELSE strpos(lower(b.content), lower($2)) > 0
        END
  ORDER BY b.ordinal ASC
  LIMIT 1
) hit ON true
WHERE c."userId" = $1
ORDER BY m."createdAt" ASC, m.id ASC
LIMIT $4;
