-- ─────────────────────────────────────────────────────────────────────────────
-- 009  Let moderators and admins remove individual indicators
--
-- Indicators are pulled out of the message automatically, so a report can
-- carry something that must not be published, such as the reporter's own
-- email address. The moderation queue has a remove button per indicator;
-- this policy is what allows it to delete the row.
-- ─────────────────────────────────────────────────────────────────────────────

DROP POLICY IF EXISTS "attributes_mod_delete" ON attributes;

CREATE POLICY "attributes_mod_delete"
  ON attributes FOR DELETE TO authenticated
  USING (current_user_role() IN ('moderator', 'admin'));
