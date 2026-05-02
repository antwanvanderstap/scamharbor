-- ─────────────────────────────────────────────────────────────────────────────
-- 006  Fix handle_new_user trigger: add SET search_path = public so the
--      function reliably resolves the profiles table regardless of the calling
--      context's search_path. Supabase flags SECURITY DEFINER functions without
--      an explicit search_path as a security/reliability issue.
-- ─────────────────────────────────────────────────────────────────────────────

CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER SET search_path = public;
