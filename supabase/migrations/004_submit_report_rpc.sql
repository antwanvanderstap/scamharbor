-- ─────────────────────────────────────────────────────────────────────────────
-- 004  submit_report() RPC
--      Called by the browser client (anon key) to atomically insert a report
--      and its signals in one transaction, returning the new report ID.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION submit_report(
  p_title           TEXT,
  p_message_text    TEXT,
  p_platform        TEXT,
  p_category_id     INTEGER,
  p_share_community BOOLEAN,
  p_share_misp      BOOLEAN,
  p_consent_at      TIMESTAMPTZ,
  p_signals         TEXT[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SECURITY DEFINER
AS $$
DECLARE
  v_report_id INTEGER;
  v_signal    TEXT;
BEGIN
  INSERT INTO reports (
    title, message_text, platform, category_id,
    share_community, share_misp, consent_at
  )
  VALUES (
    p_title, p_message_text, p_platform, p_category_id,
    p_share_community, p_share_misp, p_consent_at
  )
  RETURNING id INTO v_report_id;

  FOREACH v_signal IN ARRAY COALESCE(p_signals, '{}')
  LOOP
    INSERT INTO signals (report_id, label) VALUES (v_report_id, v_signal);
  END LOOP;

  RETURN v_report_id;
END;
$$;

-- Allow anonymous and authenticated callers to invoke this function
GRANT EXECUTE ON FUNCTION submit_report(
  TEXT, TEXT, TEXT, INTEGER, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TEXT[]
) TO anon, authenticated;
