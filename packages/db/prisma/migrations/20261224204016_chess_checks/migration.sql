-- This is an empty migration.
ALTER TABLE "ChessEngineConfig"
  ADD CONSTRAINT "ChessEngineConfig_moveTimeMs_check" CHECK ("moveTimeMs" >= 0 AND "moveTimeMs" < 'Infinity'::float8);

ALTER TABLE "ChessTurn"
  ADD CONSTRAINT "ChessTurn_durations_check" CHECK (
    "elapsedMs" >= 0 AND "elapsedMs" < 'Infinity'::float8
    AND "activeMs" >= 0 AND "activeMs" < 'Infinity'::float8
    AND "hintElapsedMs" >= 0 AND "hintElapsedMs" < 'Infinity'::float8
  );

ALTER TABLE "ChessTurnAttempt"
  ADD CONSTRAINT "ChessTurnAttempt_elapsedMs_check" CHECK ("elapsedMs" >= 0 AND "elapsedMs" < 'Infinity'::float8);

ALTER TABLE "ChessTurnRound"
  ADD CONSTRAINT "ChessTurnRound_elapsedMs_check" CHECK ("elapsedMs" >= 0 AND "elapsedMs" < 'Infinity'::float8);

ALTER TABLE "ChessTurnBlock"
  ADD CONSTRAINT "ChessTurnBlock_durationMs_check" CHECK ("durationMs" >= 0 AND "durationMs" < 'Infinity'::float8);

ALTER TABLE "ChessEngineSearch"
  ADD CONSTRAINT "ChessEngineSearch_elapsedMs_check" CHECK ("elapsedMs" >= 0 AND "elapsedMs" < 'Infinity'::float8),
  ADD CONSTRAINT "ChessEngineSearch_nodesPerSec_check" CHECK ("nodesPerSec" >= 0 AND "nodesPerSec" < 'Infinity'::float8),
  ADD CONSTRAINT "ChessEngineSearch_hashFull_check" CHECK ("hashFull" BETWEEN 0 AND 1000),
  ADD CONSTRAINT "ChessEngineSearch_scoreCp_check" CHECK (abs("scoreCp") < 'Infinity'::float8),
  ADD CONSTRAINT "ChessEngineSearch_wdl_check" CHECK (
    num_nonnulls("wdlWin", "wdlDraw", "wdlLoss") = 0 OR (
      num_nonnulls("wdlWin", "wdlDraw", "wdlLoss") = 3
      AND "wdlWin" BETWEEN 0 AND 1000 AND "wdlDraw" BETWEEN 0 AND 1000
      AND "wdlLoss" BETWEEN 0 AND 1000
      AND abs(("wdlWin" + "wdlDraw" + "wdlLoss") - 1000.0) <= 1e-9
    )
  );

ALTER TABLE "ChessPositionAnalysis"
  ADD CONSTRAINT "ChessPositionAnalysis_elapsedMs_check" CHECK ("elapsedMs" >= 0 AND "elapsedMs" < 'Infinity'::float8),
  ADD CONSTRAINT "ChessPositionAnalysis_scoreCp_check" CHECK (abs("scoreCp") < 'Infinity'::float8),
  ADD CONSTRAINT "ChessPositionAnalysis_wdl_check" CHECK (
    num_nonnulls("wdlWin", "wdlDraw", "wdlLoss") = 0 OR (
      num_nonnulls("wdlWin", "wdlDraw", "wdlLoss") = 3
      AND "wdlWin" BETWEEN 0 AND 1000 AND "wdlDraw" BETWEEN 0 AND 1000
      AND "wdlLoss" BETWEEN 0 AND 1000
      AND abs(("wdlWin" + "wdlDraw" + "wdlLoss") - 1000.0) <= 1e-9
    )
  );
