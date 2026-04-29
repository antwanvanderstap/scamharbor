-- ─────────────────────────────────────────────────────────────────────────────
-- 003  Curated observables and regex signal patterns
-- ─────────────────────────────────────────────────────────────────────────────

-- Known observables ────────────────────────────────────────────────────────────
-- Exact-match indicators: phone numbers, domains, email addresses, usernames,
-- URLs, etc.  A hit on any of these forces risk = 'high'.

CREATE TABLE known_observables (
  id          SERIAL PRIMARY KEY,
  type        TEXT        NOT NULL
                CHECK (type IN ('phone','domain','email','url','username','phrase')),
  value       TEXT        NOT NULL,
  label       TEXT        NOT NULL,          -- human-readable reason, e.g. "Known smishing number"
  source      TEXT,                          -- e.g. 'manual', 'urlhaus', 'community'
  added_by    UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE (type, value)
);

CREATE INDEX known_observables_type_value ON known_observables (type, value);

ALTER TABLE known_observables ENABLE ROW LEVEL SECURITY;

-- Public read so the edge function (anon key) can query it
CREATE POLICY "observables_public_read"
  ON known_observables FOR SELECT TO anon, authenticated
  USING (TRUE);

-- Only moderators/admins may insert/update/delete
CREATE POLICY "observables_admin_write"
  ON known_observables FOR ALL TO authenticated
  USING     (current_user_role() IN ('moderator', 'admin'))
  WITH CHECK (current_user_role() IN ('moderator', 'admin'));


-- Signal patterns ──────────────────────────────────────────────────────────────
-- Regex rules evaluated against message text before (and fed into) the Claude
-- call.  Each match injects the signal_label and adds risk_weight to the score.

CREATE TABLE signal_patterns (
  id            SERIAL PRIMARY KEY,
  regex         TEXT        NOT NULL UNIQUE,
  signal_label  TEXT        NOT NULL,        -- must match a label in SIGNAL_LABELS
  risk_weight   INTEGER     NOT NULL DEFAULT 1
                  CHECK (risk_weight BETWEEN 1 AND 5),
  description   TEXT,                        -- why this pattern exists
  enabled       BOOLEAN     NOT NULL DEFAULT TRUE,
  added_by      UUID        REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at    TIMESTAMPTZ DEFAULT NOW()
);

ALTER TABLE signal_patterns ENABLE ROW LEVEL SECURITY;

CREATE POLICY "patterns_public_read"
  ON signal_patterns FOR SELECT TO anon, authenticated
  USING (TRUE);

CREATE POLICY "patterns_admin_write"
  ON signal_patterns FOR ALL TO authenticated
  USING     (current_user_role() IN ('moderator', 'admin'))
  WITH CHECK (current_user_role() IN ('moderator', 'admin'));


-- Seed: starter regex patterns ─────────────────────────────────────────────────

INSERT INTO signal_patterns (regex, signal_label, risk_weight, description) VALUES
  -- Urgency
  ('\y(act now|limited time|expires? (today|in \d+ hours?|tonight)|last chance|respond immediately)\y',
   'Urgency', 3,
   'Phrases that manufacture time pressure'),

  -- Gift card payment requests
  ('\y(itunes|google play|amazon|steam|vanilla) (gift )?card\y',
   'Money request', 5,
   'Gift card payment requests — near-universal scam signal'),

  -- Credential harvesting
  ('\bverif(y|ication)\b.{0,60}\b(password|pin|code|credential)\b',
   'Credential theft', 4,
   'Requests to verify a credential'),

  -- Crypto wallet addresses (BTC / ETH rough pattern)
  ('(^|\s)(1[a-km-zA-HJ-NP-Z1-9]{25,34}|0x[a-fA-F0-9]{40})(\s|$)',
   'Money request', 4,
   'Cryptocurrency wallet address in message body'),

  -- Arrest / legal threat
  ('\b(arrest warrant|legal action|court summons|bailiff|sheriff|constable).{0,80}\b(pay|fine|fee|settle)',
   'Urgency', 5,
   'Fake legal threat combined with payment demand'),

  -- Safe account transfer
  ('\b(safe|holding|protected|temporary) account\b',
   'Money request', 5,
   '"Safe account" — hallmark of authorised push payment fraud'),

  -- OTP / 2FA request
  ('\b(one.time|OTP|verification|2fa|two.factor).{0,40}\b(code|pin|number)\b',
   'Credential theft', 5,
   'Request for a one-time code — legitimate services never ask for these'),

  -- Off-platform pressure
  ('\b(whatsapp|telegram|signal|move|continue).{0,40}\b(off|outside|private(ly)?|direct)\b',
   'Off-platform pressure', 3,
   'Attempt to move conversation off a monitored platform'),

  -- Delivery / customs fee
  ('\b(parcel|package|delivery|customs|courier).{0,60}\b(fee|charge|payment|release)\b',
   'Money request', 3,
   'Fake delivery fee request'),

  -- Unsolicited prize / lottery
  ('\b(congratulations|you have (won|been selected)|winner|prize|reward|lucky draw)\b',
   'Too good to be true', 3,
   'Unsolicited prize or lottery notification'),

  -- HMRC / IRS / tax authority impersonation
  ('\b(HMRC|HM Revenue|IRS|tax authority|belastingdienst)\b',
   'Impersonation', 4,
   'Tax authority name — common impersonation target'),

  -- Remote access request
  ('\b(teamviewer|anydesk|remote access|screen.share|take control)\b',
   'Credential theft', 5,
   'Remote access tool request — enables full account takeover');
