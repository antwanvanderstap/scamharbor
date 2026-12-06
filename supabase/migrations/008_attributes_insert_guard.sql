-- ─────────────────────────────────────────────────────────────────────────────
-- 008  Only allow indicators to be attached to reports that are still unreviewed
--
-- Until now anyone with the public anon key could insert an attributes row for
-- any report ID, including reports a moderator had already approved. With the
-- public indicator page and ioc-feed function, that would let a stranger put
-- arbitrary values (for example a legitimate domain) straight into the
-- published list without review.
--
-- After this migration, visitors can only add indicators while a report is
-- still waiting in the moderation queue, which is when check.js adds them.
-- Moderators and admins can still add indicators to any report.
-- ─────────────────────────────────────────────────────────────────────────────

-- Anonymous visitors can't read unreviewed reports, so the check runs as the
-- function owner. It only reveals whether a report ID is still pending.
CREATE OR REPLACE FUNCTION report_is_unreviewed(p_report_id INTEGER)
RETURNS BOOLEAN
LANGUAGE sql
SECURITY DEFINER
STABLE
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM reports WHERE id = p_report_id AND confidence = 'unreviewed'
  );
$$;

GRANT EXECUTE ON FUNCTION report_is_unreviewed(INTEGER) TO anon, authenticated;

DROP POLICY IF EXISTS "attributes_anyone_insert" ON attributes;
DROP POLICY IF EXISTS "attributes_insert_unreviewed_only" ON attributes;

CREATE POLICY "attributes_insert_unreviewed_only"
  ON attributes FOR INSERT TO anon, authenticated
  WITH CHECK (
    report_is_unreviewed(report_id)
    OR current_user_role() IN ('moderator', 'admin')
  );
