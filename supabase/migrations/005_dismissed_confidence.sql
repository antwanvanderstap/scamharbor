-- ─────────────────────────────────────────────────────────────────────────────
-- 005  Add 'dismissed' confidence value and moderator delete policy
-- ─────────────────────────────────────────────────────────────────────────────

ALTER TABLE reports DROP CONSTRAINT reports_confidence_check;
ALTER TABLE reports ADD CONSTRAINT reports_confidence_check
  CHECK (confidence IN ('unreviewed', 'community_confirmed', 'moderator_confirmed', 'dismissed'));

CREATE POLICY "reports_mod_delete"
  ON reports FOR DELETE TO authenticated
  USING (current_user_role() IN ('moderator', 'admin'));
