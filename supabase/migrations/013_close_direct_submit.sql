-- ─────────────────────────────────────────────────────────────────────────────
-- 013  Visitors can no longer call submit_report() directly
--
-- Without this a bot could skip the "I'm a human" check. Run it only after the
-- submit-report function and the new check.js are live: until then the site
-- still uses the old way in. Safe to run more than once.
-- ─────────────────────────────────────────────────────────────────────────────

REVOKE ALL ON FUNCTION public.submit_report(TEXT, TEXT, TEXT, INTEGER, BOOLEAN, BOOLEAN, TIMESTAMPTZ, TEXT[])
  FROM PUBLIC, anon, authenticated;
