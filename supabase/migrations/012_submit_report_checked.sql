-- ─────────────────────────────────────────────────────────────────────────────
-- 012  submit_report_checked(): the way in for the submit-report Edge Function
--
-- The function has already checked the visitor's Turnstile token. It passes on
-- the visitor's address, because the request itself now comes from Supabase.
-- The limits and the insert stay in submit_report() (migration 011).
--
-- Run this before deploying the function. The old way in keeps working until
-- migration 013 closes it. Safe to run more than once.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

CREATE OR REPLACE FUNCTION public.submit_report_checked(
  p_visitor_ip   TEXT,
  p_title        TEXT,
  p_message_text TEXT,
  p_platform     TEXT,
  p_category_id  INTEGER,
  p_share_misp   BOOLEAN,
  p_signals      TEXT[]
)
RETURNS INTEGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
  -- private.visitor_hash() reads the address from the request headers
  PERFORM set_config('request.headers',
                     json_build_object('cf-connecting-ip', COALESCE(p_visitor_ip, ''))::text, TRUE);
  -- Submitting means agreeing to publication, so share_community is always true
  RETURN submit_report(p_title, p_message_text, p_platform, p_category_id,
                       TRUE, p_share_misp, NOW(), p_signals);
END;
$$;

REVOKE ALL ON FUNCTION public.submit_report_checked(TEXT, TEXT, TEXT, TEXT, INTEGER, BOOLEAN, TEXT[])
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.submit_report_checked(TEXT, TEXT, TEXT, TEXT, INTEGER, BOOLEAN, TEXT[])
  TO service_role;
GRANT EXECUTE ON FUNCTION public.submit_report(TEXT, TEXT, TEXT, INTEGER, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TEXT[])
  TO service_role;

COMMIT;
