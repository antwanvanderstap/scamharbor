-- ─────────────────────────────────────────────────────────────────────────────
-- 007  Rate limiting for the analyse-message edge function
--
-- Fixed-window counters keyed by a hashed visitor ID ("v:<sha256>") or a
-- site-wide day key ("day:YYYY-MM-DD"). Raw IP addresses are never stored.
-- Only the service role (used inside the edge function) can call this.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE TABLE IF NOT EXISTS ai_rate_limits (
  key           TEXT        PRIMARY KEY,
  window_start  TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  count         INTEGER     NOT NULL DEFAULT 0
);

-- RLS on with no policies: anon/authenticated can't read or write it at all.
ALTER TABLE ai_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION ai_rate_limit_hit(
  p_key            TEXT,
  p_limit          INTEGER,
  p_window_seconds INTEGER
) RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_count INTEGER;
BEGIN
  INSERT INTO ai_rate_limits AS r (key, window_start, count)
  VALUES (p_key, NOW(), 1)
  ON CONFLICT (key) DO UPDATE SET
    count = CASE
      WHEN r.window_start < NOW() - make_interval(secs => p_window_seconds) THEN 1
      ELSE r.count + 1
    END,
    window_start = CASE
      WHEN r.window_start < NOW() - make_interval(secs => p_window_seconds) THEN NOW()
      ELSE r.window_start
    END
  RETURNING count INTO v_count;

  -- Occasional housekeeping so the table stays small
  IF random() < 0.01 THEN
    DELETE FROM ai_rate_limits WHERE window_start < NOW() - INTERVAL '2 days';
  END IF;

  RETURN v_count <= p_limit;
END;
$$;

REVOKE ALL ON FUNCTION ai_rate_limit_hit(TEXT, INTEGER, INTEGER) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION ai_rate_limit_hit(TEXT, INTEGER, INTEGER) TO service_role;
