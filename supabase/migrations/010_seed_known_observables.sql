-- ─────────────────────────────────────────────────────────────────────────────
-- 010  Seed the curated known-bad indicator list
--
-- A message containing one of these is rated high risk straight away by the
-- analyse-message function, without an AI call. Moderators manage the list
-- from the "Known bad indicators" tab on the admin page; this only adds the
-- starting entries.
-- ─────────────────────────────────────────────────────────────────────────────

INSERT INTO known_observables (type, value, label, source) VALUES
  ('domain', 'sendgrit.com', 'Lookalike of sendgrid.com', 'manual')
ON CONFLICT (type, value) DO NOTHING;
