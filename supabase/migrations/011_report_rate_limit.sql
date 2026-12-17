-- ─────────────────────────────────────────────────────────────────────────────
-- 011  Limit report submissions, and make submit_report() the only way in
--
-- 1. submit_report() allows 5 reports an hour per visitor and 200 a day for
--    the whole site. Signed-in moderators are exempt.
-- 2. The "anyone can insert" policies on reports, signals and report_media are
--    removed. They let anyone holding the public anon key skip the function,
--    and even insert a report already marked as moderator_confirmed, which
--    published it without review.
-- 3. Indicators are still added by the browser right after submitting, so that
--    path stays open, but only briefly and up to a maximum per report.
--
-- Visitors are counted by a salted hash of their IP address. The address itself
-- is never stored. Safe to run more than once.
-- ─────────────────────────────────────────────────────────────────────────────

BEGIN;

-- Not exposed through the API
CREATE SCHEMA IF NOT EXISTS private;
REVOKE ALL ON SCHEMA private FROM PUBLIC, anon, authenticated;

CREATE TABLE IF NOT EXISTS private.rate_limit_salt (
  only_row BOOLEAN PRIMARY KEY DEFAULT TRUE CHECK (only_row),
  salt     TEXT    NOT NULL DEFAULT gen_random_uuid()::text || gen_random_uuid()::text
);
INSERT INTO private.rate_limit_salt DEFAULT VALUES ON CONFLICT DO NOTHING;

-- Salted hash of the caller's IP address, or NULL when it isn't known.
-- cf-connecting-ip is set by Supabase's proxy. The first x-forwarded-for entry
-- can be made up by the caller, so only the last one is used as a fallback.
CREATE OR REPLACE FUNCTION private.visitor_hash()
RETURNS TEXT
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
DECLARE
  v_headers JSON := NULLIF(current_setting('request.headers', TRUE), '')::json;
  v_ip      TEXT;
  v_salt    TEXT;
BEGIN
  v_ip := NULLIF(trim(COALESCE(
    v_headers ->> 'cf-connecting-ip',
    split_part(v_headers ->> 'x-forwarded-for', ',', -1)
  )), '');
  IF v_ip IS NULL THEN
    RETURN NULL;
  END IF;

  -- One IPv6 connection usually has a whole /64 to pick addresses from
  BEGIN
    IF family(v_ip::inet) = 6 THEN
      v_ip := host(network(set_masklen(v_ip::inet, 64)));
    END IF;
  EXCEPTION WHEN invalid_text_representation THEN
    NULL; -- not an address: hash it as it is
  END;

  SELECT s.salt INTO v_salt FROM private.rate_limit_salt s;
  RETURN encode(sha256(convert_to(v_salt || '|' || v_ip, 'UTF8')), 'hex');
END;
$$;
REVOKE ALL ON FUNCTION private.visitor_hash() FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.submit_report(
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
SET search_path = public
AS $$
DECLARE
  c_per_visitor CONSTANT INTEGER := 5;    -- per hour
  c_per_day     CONSTANT INTEGER := 200;  -- whole site
  v_report_id INTEGER;
  v_visitor   TEXT;
BEGIN
  IF COALESCE(current_user_role(), '') NOT IN ('moderator', 'admin') THEN
    -- ai_rate_limit_hit() is a general counter; the key prefix keeps these
    -- separate from the AI check. PT429 makes the API answer "429 Too Many
    -- Requests".
    v_visitor := private.visitor_hash();
    IF v_visitor IS NOT NULL
       AND NOT ai_rate_limit_hit('report:' || v_visitor, c_per_visitor, 3600) THEN
      RAISE EXCEPTION 'rate_limited' USING ERRCODE = 'PT429';
    END IF;
    IF NOT ai_rate_limit_hit('report-day:' || to_char(NOW() AT TIME ZONE 'UTC', 'YYYY-MM-DD'), c_per_day, 86400) THEN
      RAISE EXCEPTION 'daily_limit' USING ERRCODE = 'PT429';
    END IF;
  END IF;

  INSERT INTO reports (
    title, message_text, platform, category_id,
    share_community, share_misp, consent_at
  )
  VALUES (
    left(p_title, 255), left(p_message_text, 20000), left(p_platform, 100), p_category_id,
    p_share_community, p_share_misp, p_consent_at
  )
  RETURNING id INTO v_report_id;

  INSERT INTO signals (report_id, label)
  SELECT v_report_id, left(label, 100)
  FROM unnest(p_signals) AS label
  WHERE label IS NOT NULL
  LIMIT 30;

  RETURN v_report_id;
END;
$$;

DROP POLICY IF EXISTS "reports_anyone_insert" ON reports;
DROP POLICY IF EXISTS "signals_anyone_insert" ON signals;
DROP POLICY IF EXISTS "media_anyone_insert"   ON report_media;

-- Visitors may add indicators for 10 minutes after the report came in, up to
-- 60 of them. Anything beyond that is skipped, so a long message still goes
-- through. (attributes_insert_unreviewed_only from 008 also still applies.)
CREATE OR REPLACE FUNCTION private.limit_attributes()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF COALESCE(auth.role(), '') NOT IN ('anon', 'authenticated')
     OR current_user_role() IN ('moderator', 'admin') THEN
    RETURN NEW;
  END IF;
  IF length(NEW.value) > 2000
     OR NOT EXISTS (
       SELECT 1 FROM reports
       WHERE id = NEW.report_id AND submitted_at > NOW() - INTERVAL '10 minutes'
     )
     OR (SELECT count(*) FROM attributes WHERE report_id = NEW.report_id) >= 60 THEN
    RETURN NULL;
  END IF;
  NEW.context := left(NEW.context, 100);
  RETURN NEW;
END;
$$;
REVOKE ALL ON FUNCTION private.limit_attributes() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS attributes_limit ON attributes;
CREATE TRIGGER attributes_limit
  BEFORE INSERT ON attributes
  FOR EACH ROW EXECUTE FUNCTION private.limit_attributes();

COMMIT;
