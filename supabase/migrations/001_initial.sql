-- ScamHarbor — Supabase / PostgreSQL schema
-- Run via: supabase db push  OR paste into the Supabase SQL editor

-- ── Categories ────────────────────────────────────────────────────────────────

CREATE TABLE categories (
  id   SERIAL PRIMARY KEY,
  name TEXT NOT NULL UNIQUE,
  slug TEXT NOT NULL UNIQUE
);

INSERT INTO categories (name, slug) VALUES
  ('Account takeover',         'account-takeover'),
  ('Fake business outreach',   'fake-business-outreach'),
  ('Payment fraud',            'payment-fraud'),
  ('Support impersonation',    'support-impersonation'),
  ('Relationship manipulation','relationship-manipulation'),
  ('Crypto giveaway scam',     'crypto-giveaway-scam');

-- ── Profiles (extends auth.users with a role) ─────────────────────────────────

CREATE TABLE profiles (
  id   UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  role TEXT NOT NULL DEFAULT 'contributor'
            CHECK (role IN ('contributor', 'moderator', 'admin'))
);

-- Auto-create a profile row whenever a new user signs up
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO profiles (id) VALUES (NEW.id);
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- ── Reports ───────────────────────────────────────────────────────────────────

CREATE TABLE reports (
  id              SERIAL PRIMARY KEY,
  title           TEXT NOT NULL,
  message_text    TEXT,
  platform        TEXT,
  category_id     INTEGER REFERENCES categories(id),
  confidence      TEXT NOT NULL DEFAULT 'unreviewed'
                    CHECK (confidence IN ('unreviewed', 'community_confirmed', 'moderator_confirmed')),
  severity        TEXT NOT NULL DEFAULT 'medium'
                    CHECK (severity IN ('low', 'medium', 'high')),
  share_community BOOLEAN      DEFAULT FALSE,
  share_misp      BOOLEAN      DEFAULT FALSE,
  consent_at      TIMESTAMPTZ,
  submitted_at    TIMESTAMPTZ  DEFAULT NOW(),
  reviewed_at     TIMESTAMPTZ,
  reviewed_by     UUID         REFERENCES auth.users(id)
);

-- Full-text search index across title and message body
CREATE INDEX reports_fts_idx ON reports
  USING GIN (to_tsvector('english', title || ' ' || COALESCE(message_text, '')));

-- ── Screenshots (stored in Supabase Storage) ──────────────────────────────────

CREATE TABLE report_media (
  id           SERIAL PRIMARY KEY,
  report_id    INTEGER      NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  storage_path TEXT         NOT NULL,  -- path inside the 'screenshots' bucket
  redacted     BOOLEAN      DEFAULT FALSE,
  uploaded_at  TIMESTAMPTZ  DEFAULT NOW()
);

-- ── MISP-style extracted indicators ──────────────────────────────────────────

CREATE TABLE attributes (
  id        SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  type      TEXT    NOT NULL
              CHECK (type IN ('url','username','phone','email','phrase','domain','hashtag')),
  value     TEXT    NOT NULL,
  context   TEXT
);

-- ── Red flag signals ──────────────────────────────────────────────────────────

CREATE TABLE signals (
  id        SERIAL PRIMARY KEY,
  report_id INTEGER NOT NULL REFERENCES reports(id) ON DELETE CASCADE,
  label     TEXT    NOT NULL
);

-- ── Row Level Security ────────────────────────────────────────────────────────

ALTER TABLE reports      ENABLE ROW LEVEL SECURITY;
ALTER TABLE report_media ENABLE ROW LEVEL SECURITY;
ALTER TABLE attributes   ENABLE ROW LEVEL SECURITY;
ALTER TABLE signals      ENABLE ROW LEVEL SECURITY;
ALTER TABLE profiles     ENABLE ROW LEVEL SECURITY;

-- Helper: returns the current user's role (NULL for anonymous)
CREATE OR REPLACE FUNCTION current_user_role()
RETURNS TEXT AS $$
  SELECT role FROM profiles WHERE id = auth.uid();
$$ LANGUAGE SQL SECURITY DEFINER STABLE;

-- Reports ─────────────────────────────────────────────────────────────────────

-- Public: read confirmed community reports
CREATE POLICY "reports_public_read"
  ON reports FOR SELECT TO anon, authenticated
  USING (confidence = 'moderator_confirmed' AND share_community = TRUE);

-- Anyone can submit a report
CREATE POLICY "reports_anyone_insert"
  ON reports FOR INSERT TO anon, authenticated
  WITH CHECK (TRUE);

-- Moderators/admins: read everything in the queue
CREATE POLICY "reports_mod_read_all"
  ON reports FOR SELECT TO authenticated
  USING (current_user_role() IN ('moderator', 'admin'));

-- Moderators/admins: update confidence, severity, reviewed fields
CREATE POLICY "reports_mod_update"
  ON reports FOR UPDATE TO authenticated
  USING (current_user_role() IN ('moderator', 'admin'));

-- Signals ─────────────────────────────────────────────────────────────────────

CREATE POLICY "signals_public_read"
  ON signals FOR SELECT TO anon, authenticated
  USING (
    report_id IN (
      SELECT id FROM reports WHERE confidence = 'moderator_confirmed' AND share_community = TRUE
    )
    OR current_user_role() IN ('moderator', 'admin')
  );

CREATE POLICY "signals_anyone_insert"
  ON signals FOR INSERT TO anon, authenticated WITH CHECK (TRUE);

-- Attributes ──────────────────────────────────────────────────────────────────

CREATE POLICY "attributes_public_read"
  ON attributes FOR SELECT TO anon, authenticated
  USING (
    report_id IN (
      SELECT id FROM reports WHERE confidence = 'moderator_confirmed' AND share_community = TRUE
    )
    OR current_user_role() IN ('moderator', 'admin')
  );

CREATE POLICY "attributes_anyone_insert"
  ON attributes FOR INSERT TO anon, authenticated WITH CHECK (TRUE);

-- Report media ─────────────────────────────────────────────────────────────────

CREATE POLICY "media_public_read"
  ON report_media FOR SELECT TO anon, authenticated
  USING (
    report_id IN (
      SELECT id FROM reports WHERE confidence = 'moderator_confirmed' AND share_community = TRUE
    )
    OR current_user_role() IN ('moderator', 'admin')
  );

CREATE POLICY "media_anyone_insert"
  ON report_media FOR INSERT TO anon, authenticated WITH CHECK (TRUE);

-- Profiles ────────────────────────────────────────────────────────────────────

CREATE POLICY "profiles_own_read"
  ON profiles FOR SELECT TO authenticated
  USING (id = auth.uid());
