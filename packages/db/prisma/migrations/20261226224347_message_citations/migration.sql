ALTER TABLE "MessageCitation" ADD CONSTRAINT "MessageCitation_span_check" CHECK (
  ("offsetStart" IS NULL) = ("offsetEndExclusive" IS NULL)
  AND ("offsetStart" IS NULL OR ("offsetStart" >= 0 AND "offsetStart" <= "offsetEndExclusive"))
);
