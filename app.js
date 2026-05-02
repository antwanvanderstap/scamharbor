// ── Supabase ──────────────────────────────────────────────────────────────────
// Replace these two values after creating your Supabase project.
// Settings → API → Project URL and anon/public key.
// The anon key is safe to expose here — Row Level Security enforces access.
const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';
let _db = null;
function getDb() {
  if (!_db) _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return _db;
}

const PLATFORMS = [
  'Instagram', 'Facebook', 'WhatsApp', 'TikTok', 'X (Twitter)',
  'Discord', 'Telegram', 'Signal', 'LinkedIn', 'Snapchat',
  'YouTube', 'Reddit', 'Email', 'SMS', 'Multiple', 'Other'
];

const SUBMIT_CATEGORIES = [
  { name: 'Account takeover',          slug: 'account-takeover' },
  { name: 'Fake business outreach',    slug: 'fake-business-outreach' },
  { name: 'Payment fraud',             slug: 'payment-fraud' },
  { name: 'Support impersonation',     slug: 'support-impersonation' },
  { name: 'Relationship manipulation', slug: 'relationship-manipulation' },
  { name: 'Crypto giveaway scam',      slug: 'crypto-giveaway-scam' }
];

// ── Static seed data (shown until live moderated reports exist in Supabase) ────
let reports = [
  {
    title: "Instagram 'support' account asks for a verification code",
    platform: "Instagram",
    category: "Account takeover",
    severity: "High risk",
    confidence: "Moderator confirmed",
    summary:
      "A fake support profile DM'd users saying their account would be suspended unless they replied with a code sent to their phone.",
    signals: ["Urgency", "Impersonation", "Credential theft"],
    iocs: [
      { type: "username", value: "@instagram.support.help" },
      { type: "username", value: "@ig_security_team" }
    ],
    response:
      "Never share a two-factor code. Go directly to the platform app, change your password, and report the account through the official support flow."
  },
  {
    title: "TikTok creator outreach offering brand deals through Gmail",
    platform: "TikTok",
    category: "Fake business outreach",
    severity: "Watch closely",
    confidence: "Community confirmed",
    summary:
      "Messages promised paid collaborations but pushed recipients to open a fake contract link asking for login credentials and payment information.",
    signals: ["Too good to be true", "Off-platform pressure", "Link manipulation"],
    iocs: [
      { type: "domain", value: "brandcollab-portal.com" },
      { type: "email",  value: "partnerships@tiktok-brands.net" }
    ],
    response:
      "Verify brand partnerships through official company domains and never log in through a link sent in a cold message."
  },
  {
    title: "Facebook Marketplace buyer sends a fake payment screenshot",
    platform: "Facebook",
    category: "Payment fraud",
    severity: "High risk",
    confidence: "Community confirmed",
    summary:
      "Scammers claimed funds were pending and pressured sellers to ship items before the payment had actually cleared.",
    signals: ["Proof screenshot only", "Pressure to move fast", "No verified payment"],
    iocs: [],
    response:
      "Trust your payment platform, not screenshots. Do not ship or transfer anything until the money is visible in your account."
  },
  {
    title: "Discord message claims a friend accidentally reported your account",
    platform: "Discord",
    category: "Support impersonation",
    severity: "Watch closely",
    confidence: "Unreviewed",
    summary:
      "Users were told to contact a fake staff member to avoid a ban, then pushed into handing over account details and backup email access.",
    signals: ["Authority pressure", "Third-party contact", "Panic language"],
    iocs: [
      { type: "username", value: "Discord-Safety#0001" }
    ],
    response:
      "Pause and verify in the app itself. Official account issues should appear in your real account settings or support center."
  },
  {
    title: "Romance scam migrates from social app to encrypted chat",
    platform: "Multiple",
    category: "Relationship manipulation",
    severity: "High risk",
    confidence: "Moderator confirmed",
    summary:
      "The attacker built trust over time, then asked for emergency financial help and discouraged the victim from talking to family or friends.",
    signals: ["Isolation", "Emotional leverage", "Money request"],
    iocs: [],
    response:
      "Slow the conversation down, talk to someone you trust, and do not send money or identity documents to someone you have never verified offline."
  },
  {
    title: "X giveaway post asks users to connect a wallet or pay a 'release fee'",
    platform: "X",
    category: "Crypto giveaway scam",
    severity: "High risk",
    confidence: "Community confirmed",
    summary:
      "The post used copied branding and fake urgency to promise prize claims while redirecting victims to wallet-draining pages.",
    signals: ["Prize bait", "Brand impersonation", "Wallet request"],
    iocs: [
      { type: "url",    value: "https://elonmusk-giveaway.io/claim" },
      { type: "domain", value: "elonmusk-giveaway.io" }
    ],
    response:
      "Do not connect wallets or pay fees to claim rewards. Check the official account directly and assume surprise giveaways are unsafe until verified."
  }
];

// ── Live feed from Supabase (replaces seed data when moderated reports exist) ──
async function loadLiveFeed() {
  const { data, error } = await getDb()
    .from('reports')
    .select(`
      id, title, platform, severity, submitted_at, message_text,
      categories ( name ),
      signals    ( label ),
      attributes ( type, value )
    `)
    .eq('confidence', 'moderator_confirmed')
    .eq('share_community', true)
    .order('submitted_at', { ascending: false })
    .limit(30);

  if (error || !data?.length) return;

  reports = data.map(r => ({
    title:      r.title,
    platform:   r.platform ?? 'Unknown',
    category:   r.categories?.name ?? 'Other',
    severity:   r.severity ?? 'medium',
    confidence: 'Moderator confirmed',
    summary:    r.message_text ?? '',
    signals:    (r.signals ?? []).map(s => s.label),
    iocs:       (r.attributes ?? [])
  }));

  renderFilters();
  renderReports();
}

const patterns = [
  {
    slug: "impersonation",
    title: "Impersonation",
    meta: "Looks official, but isn't",
    description:
      "Scammers borrow platform logos, support language, or creator branding to look trustworthy. The goal is to make people obey before they verify.",
    tips: [
      "Check whether the message came from the official in-app support channel.",
      "Look for slight spelling changes in usernames, domains, or email addresses.",
      "Treat any request for codes, passwords, or wallet access as a stop sign."
    ]
  },
  {
    slug: "urgency",
    title: "Urgency and panic",
    meta: "Act now or lose access",
    description:
      "A rushed victim is easier to manipulate. Messages often claim an account ban, package issue, emergency, or limited-time reward.",
    tips: [
      "Pause before clicking anything.",
      "Open the service yourself instead of using the message link.",
      "If the warning is real, it should still exist inside your actual account."
    ]
  },
  {
    slug: "relationship-grooming",
    title: "Relationship grooming",
    meta: "Trust first, request later",
    description:
      "Some social engineering attempts take days or weeks. The attacker slowly builds a sense of familiarity before asking for favors, money, or private information.",
    tips: [
      "Be cautious when someone tries to isolate you from outside advice.",
      "Repeated emotional pressure is a red flag.",
      "Talk to a trusted person before sending money or personal documents."
    ]
  },
  {
    slug: "padlock-myth",
    title: "The padlock means nothing",
    meta: "Secure connection ≠ safe site",
    description:
      "Most people were taught to look for the padlock before trusting a site. But HTTPS only encrypts the connection between your browser and the server — it says nothing about who owns that server. Scam sites get certificates for free in minutes.",
    tips: [
      "A padlock on a login page does not mean the site is legitimate.",
      "Check the full domain name, not just the icon in the address bar.",
      "When in doubt, navigate to the site yourself instead of clicking a link."
    ]
  },
  {
    slug: "domain-tricks",
    title: "The real domain hides in plain sight",
    meta: "paypal.com.evil.net is not PayPal",
    description:
      "People read left to right and stop at the first familiar word. In a URL like paypal.com.secure-verify.net, the actual domain is secure-verify.net — the attacker just added paypal.com as a subdomain prefix they control.",
    tips: [
      "The real domain is always the part immediately before the first single slash.",
      "Ignore everything to the left of the last dot-separated name before that slash.",
      "On mobile, press and hold a link to preview the full URL before opening it."
    ]
  },
  {
    slug: "one-time-codes",
    title: "Your one-time code is your front door key",
    meta: "No legitimate service will ever ask for it",
    description:
      "A verification code sent to your phone is designed to be entered by you, on the real site, to prove it is you. The moment someone asks you to read it back — by call, chat, or DM — they are using it to log in as you right now.",
    tips: [
      "Never read a one-time code aloud or forward it to anyone, ever.",
      "The request itself is the attack — hang up or close the chat immediately.",
      "Real support staff have other ways to verify your identity without needing your code."
    ]
  },
  {
    slug: "caller-id-spoofing",
    title: "Caller ID is trivially faked",
    meta: "That number on your screen proves nothing",
    description:
      "Displaying any phone number — including your bank's exact helpline — costs an attacker a few dollars and takes minutes to set up. A call appearing to come from a trusted number is not evidence that the caller is who they claim to be.",
    tips: [
      "Never share PINs, codes, or passwords with someone who called you, regardless of the number shown.",
      "Hang up and call back using the number printed on your card or the official website.",
      "Your bank will never call and ask you to confirm your full card number or move money to a 'safe account'."
    ]
  },
  {
    slug: "advance-fee-fraud",
    title: "Pay to receive is always fraud",
    meta: "Legitimate prizes never need a release fee",
    description:
      "Any situation where you must pay an upfront fee — taxes, processing, customs, insurance, legal clearance — to unlock money, a prize, a job offer, or a loan is a single scam wearing hundreds of different costumes. The fee is the product. There is no prize.",
    tips: [
      "Legitimate lottery wins, inheritances, and job offers do not require payment to release.",
      "Each fee payment is followed by another reason a further fee is needed.",
      "Once money is sent via wire transfer, gift card, or crypto, it cannot be recovered."
    ]
  },
  {
    slug: "emotion-attack-surface",
    title: "Emotion is the attack surface",
    meta: "Fear, excitement, and urgency impair judgment by design",
    description:
      "Scammers deliberately engineer emotional states — account suspension panic, prize excitement, romantic interest, investment envy — because strong emotion compresses the gap between seeing a message and acting on it. The feeling of urgency is not accidental; it is the mechanism.",
    tips: [
      "Notice when a message is making you feel rushed, scared, flattered, or excited.",
      "That emotional reaction is itself a warning sign worth pausing on.",
      "Any decision involving money or personal data deserves at least one slow breath and a second opinion."
    ]
  }
];

const responseSteps = [
  "Stop responding and do not click more links, send codes, or provide screenshots of your account settings.",
  "Capture evidence carefully. Save usernames, message text, dates, and URLs, but remove personal data before sharing publicly.",
  "Verify through the real platform or organization by opening the official app or website yourself.",
  "Secure the account if needed by changing passwords, reviewing recovery methods, and enabling two-factor authentication.",
  "Report the incident through the platform and, if there was financial loss, consider filing a report with your bank or local consumer protection resources."
];

const roadmapItems = [
  {
    step: "Phase 1",
    title: "Public education hub",
    text:
      "Plain-language articles, a searchable scam feed, and short safety checklists people can understand without a cyber background."
  },
  {
    step: "Phase 2",
    title: "Community submissions",
    text:
      "Structured report intake with platform, screenshot, tactic, and impact fields, plus a review queue so unverified claims stay clearly labeled."
  },
  {
    step: "Phase 3",
    title: "Trust and moderation",
    text:
      "Moderator workflows, duplicate detection, data redaction, and a reputation model that rewards helpful reports without turning the app into callout culture."
  }
];

const scamSignals = [
  {
    label: "Urgency",
    patterns: [/urgent/i, /act now/i, /immediately/i, /within \d+ hours?/i, /expires? (today|soon|tonight)/i, /limited time/i, /last chance/i, /don'?t delay/i, /respond (now|immediately|asap)/i, /time.sensitive/i, /deadline/i, /running out/i]
  },
  {
    label: "Credential theft",
    patterns: [/verification code/i, /one.time (code|password|pin)/i, /otp/i, /send (me |us )?(the )?code/i, /enter (your )?password/i, /confirm (your )?login/i, /share (your )?(code|password|pin)/i, /backup (code|email|phone)/i]
  },
  {
    label: "Account threat",
    patterns: [/account (will be |is |has been )?(suspended|banned|closed|deleted|terminated)/i, /violat(e|ed|ion)/i, /legal action/i, /unauthori[sz]ed access/i, /your account (is|has) been/i, /you have been reported/i]
  },
  {
    label: "Money request",
    patterns: [/send (money|funds|payment|cash)/i, /wire transfer/i, /gift card/i, /pay (a |the )?(small |processing |release |handling )?fee/i, /advance (fee|payment)/i, /investment opportunity/i, /cryptocurrency/i, /bitcoin/i, /zelle|cashapp|venmo|paypal/i]
  },
  {
    label: "Impersonation",
    patterns: [/support (team|agent|staff|representative)/i, /customer (care|service|support)/i, /official (account|team|page|representative)/i, /we are (from|contacting you from)/i, /on behalf of/i, /helpdesk/i, /technical (team|support|department)/i]
  },
  {
    label: "Off-platform pressure",
    patterns: [/move to (whatsapp|telegram|signal|email|text)/i, /contact (me|us) (on|via|at|through) (whatsapp|telegram|signal|gmail|yahoo)/i, /reply (to this email|off.platform)/i, /\btext me\b/i, /\bcall me\b/i, /message me on/i]
  },
  {
    label: "Too good to be true",
    patterns: [/you('ve| have) won/i, /congratulations/i, /you('ve| have) been selected/i, /claim (your )?(prize|reward|winnings|gift)/i, /free (money|iphone|gift|reward)/i, /lottery/i, /giveaway/i, /you are (a )?winner/i, /exclusive offer/i]
  },
  {
    label: "Link manipulation",
    patterns: [/click (here|this link|below)/i, /bit\.ly|tinyurl|t\.co\/|goo\.gl/i, /login (here|at this link)/i, /verify (here|your account) (at|via|through)/i, /open (this|the) link/i]
  },
  {
    label: "Personal data request",
    patterns: [/social security/i, /national insurance/i, /date of birth/i, /mother'?s maiden/i, /full name and address/i, /id (number|card)/i, /passport (number|details)/i, /bank (account|details|information)/i, /credit card (number|details)/i]
  },
  {
    label: "Isolation tactic",
    patterns: [/don'?t (tell|mention|share|discuss) (this|it) with/i, /keep this (private|between us|confidential|secret)/i, /don'?t contact (the |your )?(police|bank|family|friends)/i, /no one else should know/i]
  },
  {
    label: "Unsolicited contact",
    patterns: [/who (is this|are you)\?/i, /wrong number/i, /how did you get (my number|this)/i, /do i know you/i, /did you mean to (text|message)/i]
  },
  {
    label: "Appearance flattery",
    patterns: [/you (look|are|seem) (so |very |really )?(cute|beautiful|pretty|handsome|gorgeous|sexy|attractive)/i, /looking (good|great|beautiful|cute|hot|gorgeous)/i, /you'?re (so |very )?(cute|beautiful|pretty|gorgeous|attractive)/i, /beautiful (girl|woman|lady|profile|photo|pic)/i]
  },
  {
    label: "Predatory financial offer",
    patterns: [
      /no hard (check|pull|inquiry)/i,
      /no (credit|background) check/i,
      /no tax return/i,
      /bank statement only/i,
      /merchant cash advance/i,
      /\bcapital advance\b/i,
      /same.?day (funding|capital|cash|approval|advance)/i,
      /fast (funding|capital|cash|approval|advance)/i,
      /up to \$?\d{2,}k?\b/i,
      /\bworking capital\b/i,
      /\bmca\b/i,
      /unsecured (loan|funding|capital|advance)/i,
      /guaranteed (approval|funding|loan)/i
    ]
  }
];

const categoryGuess = [
  { category: "Account takeover",          signals: ["Credential theft", "Account threat", "Impersonation"] },
  { category: "Payment fraud",             signals: ["Money request", "Urgency", "Too good to be true", "Predatory financial offer"] },
  { category: "Impersonation",             signals: ["Impersonation", "Account threat"] },
  { category: "Crypto giveaway scam",      signals: ["Too good to be true", "Money request"] },
  { category: "Fake business outreach",    signals: ["Off-platform pressure", "Link manipulation", "Predatory financial offer"] },
  { category: "Relationship manipulation", signals: ["Isolation tactic", "Money request", "Appearance flattery", "Unsolicited contact"] }
];

const SIGNAL_WEIGHTS = {
  "Credential theft":          4,
  "Money request":             4,
  "Personal data request":     4,
  "Isolation tactic":          3,
  "Account threat":            3,
  "Predatory financial offer": 3,
  "Impersonation":             2,
  "Appearance flattery":       2,
  "Urgency":                   1,
  "Off-platform pressure":     1,
  "Too good to be true":       1,
  "Link manipulation":         1,
  "Unsolicited contact":       1
};

function analyseMessage(text) {
  const found = scamSignals
    .filter(({ patterns }) => patterns.some((rx) => rx.test(text)))
    .map(({ label }) => label);

  if (!found.length) return { risk: "low", signals: [], category: null, score: 0 };

  const score = found.reduce((sum, label) => sum + (SIGNAL_WEIGHTS[label] ?? 1), 0);
  const risk  = score >= 6 ? "high" : score >= 2 ? "medium" : "low";

  let category = null, bestScore = 0;
  for (const { category: cat, signals } of categoryGuess) {
    const s = signals.filter((sig) => found.includes(sig)).length;
    if (s > bestScore) { bestScore = s; category = cat; }
  }

  return { risk, signals: found, category, score };
}

// ── IOC extraction ────────────────────────────────────────────────────────────
function extractIOCs(text) {
  const urls     = [...new Set([...text.matchAll(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi)].map(m => m[0].replace(/[.,;:!?)]+$/, "")))];
  const emails   = [...new Set([...text.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map(m => m[0]))];
  const ips      = [...new Set([...text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)].map(m => m[0]))];
  const phones   = [...new Set([...text.matchAll(/(?:\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}/g)].map(m => m[0]))];
  const domains  = [...new Set(urls.map(u => { try { return new URL(u).hostname; } catch { return null; } }).filter(Boolean))];
  return { urls, emails, ips, phones, domains };
}

async function enrichIOCs(iocs, resultEl) {
  if (!iocs.urls.length && !iocs.domains.length) return;

  const enrichSection = resultEl.querySelector("#ioc-enrich");
  if (!enrichSection) return;
  enrichSection.innerHTML = `<p class="enrich-loading">Checking URLs against URLhaus threat database…</p>`;

  try {
    const { data, error } = await getDb().functions.invoke("enrich-iocs", {
      body: { urls: iocs.urls, hosts: iocs.domains }
    });
    if (error) throw error;

    const threats = [
      ...(data.urls  || []).filter(r => r.status === "threat"),
      ...(data.hosts || []).filter(r => r.status === "threat")
    ];

    if (!threats.length) {
      enrichSection.innerHTML = `
        <p class="enrich-label">IOC enrichment — URLhaus</p>
        <p class="enrich-clean">No matches found in URLhaus database for the URLs in this message.</p>`;
      return;
    }

    enrichSection.innerHTML = `
      <p class="enrich-label">IOC enrichment — URLhaus</p>
      <p class="enrich-warn">⚠ ${threats.length} indicator${threats.length > 1 ? "s" : ""} matched known threat database entries:</p>
      <ul class="enrich-list">
        ${threats.map(t => `
          <li>
            <code class="enrich-ioc">${("url" in t ? t.url : t.host)}</code>
            <span class="badge high">${t.threat || "threat"}</span>
            ${t.reference ? `<a href="${t.reference}" target="_blank" rel="noopener" class="enrich-ref">URLhaus ↗</a>` : ""}
          </li>`).join("")}
      </ul>`;
  } catch {
    enrichSection.innerHTML = `<p class="enrich-clean">URLhaus enrichment unavailable — deploy the enrich-iocs edge function to enable this.</p>`;
  }
}

function renderCheckerResult(text, hasImage = false) {
  const result = document.getElementById("checker-result");
  if (!text.trim() && !hasImage) {
    result.classList.add("hidden");
    return;
  }

  const imageOnly = hasImage && !text.trim();
  const { risk, signals, category } = imageOnly ? { risk: "inconclusive", signals: [], category: null } : analyseMessage(text);
  result.classList.remove("hidden");

  const riskLabels   = { high: "High risk", medium: "Watch closely", low: "Looks okay", inconclusive: "Cannot assess yet" };
  const riskClasses  = { high: "risk-high", medium: "risk-medium", low: "risk-low", inconclusive: "risk-inconclusive" };
  const riskSummaries = {
    high:         "This message contains several warning signs that are common in scams. Do not act on it, click any links, or share personal information.",
    medium:       "This message shows some patterns that scammers use. Pause and verify independently before responding.",
    low:          "No clear scam signals were detected, but always stay cautious with unexpected messages.",
    inconclusive: "A screenshot was uploaded but no message text was provided. The checker can only detect signals in text — paste the words from the conversation below to get a full assessment."
  };

  const signalHTML = signals.length
    ? signals.map((s) => `<span class="badge">${s}</span>`).join("")
    : `<span class="badge">None detected</span>`;

  const imageNote = imageOnly
    ? `<div class="result-row result-row--prompt">
        <p class="result-row-label">Next step</p>
        <p class="result-summary" style="margin:0">Paste the text from the screenshot into the text box — even a few lines is enough for the checker to identify red flags.</p>
       </div>`
    : "";

  const platformOptions = PLATFORMS
    .map((p) => `<option value="${p}">${p}</option>`)
    .join("");

  const categoryOptions = SUBMIT_CATEGORIES
    .map((c) => `<option value="${c.slug}" ${category === c.name ? "selected" : ""}>${c.name}</option>`)
    .join("");

  const submitSection = risk === "low" ? "" : `
    <div class="submit-section" id="submit-section">
      <p class="eyebrow">Report to community</p>
      <p class="result-row-label" style="margin:0 0 0.8rem">Help warn others by submitting this to ScamHarbor. It goes into a moderation queue and is only published after review.</p>

      <div class="submit-fields">
        <label class="submit-label">
          Title
          <input id="submit-title" class="submit-input" type="text" maxlength="255"
            placeholder="Brief description, e.g. 'Instagram support asking for 2FA code'" />
        </label>
        <div class="submit-row">
          <label class="submit-label">
            Platform
            <select id="submit-platform" class="submit-select">
              <option value="">Select platform</option>
              ${platformOptions}
            </select>
          </label>
          <label class="submit-label">
            Category
            <select id="submit-category" class="submit-select">
              <option value="">Select category</option>
              ${categoryOptions}
            </select>
          </label>
        </div>
      </div>

      <div class="consent-block">
        <label class="consent-label">
          <input type="checkbox" id="share-community" />
          <span>Share with the ScamHarbor community — published after moderator review, without your name or contact details</span>
        </label>
        <label class="consent-label">
          <input type="checkbox" id="share-misp" />
          <span>Share anonymised indicators with MISP threat intelligence feeds — personal data is removed before sharing</span>
        </label>
      </div>

      <button id="submit-report-btn" class="button button-primary" type="button">Submit report</button>
      <div id="submit-status" aria-live="polite"></div>
    </div>
  `;

  result.innerHTML = `
    <div class="result-risk ${riskClasses[risk]}">
      <p class="eyebrow">Risk assessment</p>
      <p class="result-risk-label">${riskLabels[risk]}</p>
      <p class="result-summary">${riskSummaries[risk]}</p>
    </div>
    ${imageNote}
    ${category ? `<div class="result-row"><p class="result-row-label">Possible type</p><span class="pill">${category}</span></div>` : ""}
    <div class="result-row">
      <p class="result-row-label">Warning signals found</p>
      <div class="report-tags">${signalHTML}</div>
    </div>
    <div class="result-action">
      <strong>What to do next</strong>
      <p>Stop responding. Do not click any links or share codes. Verify through the official platform or organisation directly. If money or personal data was already shared, contact your bank and report the incident.</p>
    </div>
    <div id="ioc-enrich" class="ioc-enrich"></div>
    ${submitSection}
    ${risk === "low" ? `
      <div class="result-override">
        <p>Something still feels off even though no signals were detected?</p>
        <button id="override-btn" class="button button-secondary" type="button">Report it anyway</button>
      </div>` : ""}
  `;

  if (risk !== "low") {
    document.getElementById("submit-report-btn")
      .addEventListener("click", () => handleSubmit(text, signals));
  } else {
    document.getElementById("override-btn")
      .addEventListener("click", () => {
        document.getElementById("override-btn").closest(".result-override").remove();
        const platformOptions = PLATFORMS.map(p => `<option value="${p}">${p}</option>`).join("");
        const categoryOptions = SUBMIT_CATEGORIES.map(c => `<option value="${c.slug}">${c.name}</option>`).join("");
        const section = document.createElement("div");
        section.className = "submit-section";
        section.id = "submit-section";
        section.innerHTML = `
          <p class="eyebrow">Report to community</p>
          <p class="result-row-label" style="margin:0 0 0.8rem">Help warn others by submitting this. It goes into a moderation queue and is only published after review.</p>
          <div class="submit-fields">
            <label class="submit-label">Title<input id="submit-title" class="submit-input" type="text" maxlength="255" placeholder="Brief description of the scam" /></label>
            <div class="submit-row">
              <label class="submit-label">Platform<select id="submit-platform" class="submit-select"><option value="">Select platform</option>${platformOptions}</select></label>
              <label class="submit-label">Category<select id="submit-category" class="submit-select"><option value="">Select category</option>${categoryOptions}</select></label>
            </div>
          </div>
          <div class="consent-block">
            <label class="consent-label"><input type="checkbox" id="share-community" /><span>Share with the ScamHarbor community — published after moderator review</span></label>
            <label class="consent-label"><input type="checkbox" id="share-misp" /><span>Share anonymised indicators with MISP threat intelligence feeds</span></label>
          </div>
          <button id="submit-report-btn" class="button button-primary" type="button">Submit report</button>
          <div id="submit-status" aria-live="polite"></div>
        `;
        result.appendChild(section);
        document.getElementById("submit-report-btn")
          .addEventListener("click", () => handleSubmit(text, []));
      });
  }
}

const analyseBtn = document.getElementById("analyse-btn");
const clearBtn = document.getElementById("clear-btn");
const messageInput = document.getElementById("message-input");
const dropZone = document.getElementById("drop-zone");
const imageInput = document.getElementById("image-input");
const dropPrompt = document.getElementById("drop-prompt");
const imagePreviewWrap = document.getElementById("image-preview-wrap");
const imagePreview = document.getElementById("image-preview");
const removeImageBtn = document.getElementById("remove-image-btn");
const privacyNote = document.getElementById("privacy-note");

const personalDataPatterns = [
  /\b\d{3}[-.\s]?\d{3}[-.\s]?\d{4}\b/,          // phone numbers
  /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i, // email addresses
  /\b\d{9,}\b/,                                   // long number sequences (account/SSN)
  /\b\d{1,5}\s+\w[\w\s]+(?:street|st|avenue|ave|road|rd|lane|ln|drive|dr|blvd)\b/i // addresses
];

function loadImage(file) {
  if (!file || !file.type.startsWith("image/")) return;

  const url = URL.createObjectURL(file);
  imagePreview.src = url;
  imagePreview.onload = () => URL.revokeObjectURL(url);

  dropPrompt.classList.add("hidden");
  imagePreviewWrap.classList.remove("hidden");
  dropZone.classList.add("has-image");

  checkImageForPersonalData(file);
}

function checkImageForPersonalData(file) {
  // Warn based on filename patterns; a real version would use OCR here
  const name = file.name.toLowerCase();
  const likelyScreenshot = /screenshot|screen.?shot|snap|capture|whatsapp|signal|imessage/i.test(name);

  if (likelyScreenshot) {
    privacyNote.textContent = "Heads up: screenshots sometimes contain your name, phone number, or account details. Before sharing this image publicly, crop or blur any personal information.";
    privacyNote.classList.add("privacy-note--warn");
  } else {
    privacyNote.textContent = "Image loaded. If it contains personal details (phone numbers, email addresses, full name), blur those before sharing anywhere publicly.";
    privacyNote.classList.remove("privacy-note--warn");
  }
}

function clearImage() {
  imageInput.value = "";
  imagePreview.src = "";
  dropPrompt.classList.remove("hidden");
  imagePreviewWrap.classList.add("hidden");
  dropZone.classList.remove("has-image", "drag-over");
  privacyNote.textContent = "";
  privacyNote.classList.remove("privacy-note--warn");
}

if (dropZone) {
  dropZone.addEventListener("click", (e) => {
    if (e.target === removeImageBtn) return;
    imageInput.click();
  });

  dropZone.addEventListener("keydown", (e) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      imageInput.click();
    }
  });

  imageInput.addEventListener("change", () => {
    loadImage(imageInput.files[0]);
  });

  dropZone.addEventListener("dragover", (e) => {
    e.preventDefault();
    dropZone.classList.add("drag-over");
  });

  dropZone.addEventListener("dragleave", (e) => {
    if (!dropZone.contains(e.relatedTarget)) {
      dropZone.classList.remove("drag-over");
    }
  });

  dropZone.addEventListener("drop", (e) => {
    e.preventDefault();
    dropZone.classList.remove("drag-over");
    const file = e.dataTransfer.files[0];
    if (file) loadImage(file);
  });

  removeImageBtn.addEventListener("click", (e) => {
    e.stopPropagation();
    clearImage();
  });

  analyseBtn.addEventListener("click", () => {
    const hasImage = !imagePreviewWrap.classList.contains("hidden");
    const hasText = messageInput.value.trim().length > 0;

    if (!hasImage && !hasText) {
      messageInput.focus();
      return;
    }

    const msgText = messageInput.value;
    renderCheckerResult(msgText, hasImage);
    if (msgText.trim()) {
      const iocs = extractIOCs(msgText);
      enrichIOCs(iocs, document.getElementById("checker-result"));
    }
    clearBtn.classList.remove("hidden");
  });

  clearBtn.addEventListener("click", () => {
    messageInput.value = "";
    clearImage();
    document.getElementById("checker-result").classList.add("hidden");
    clearBtn.classList.add("hidden");
  });
}

async function handleSubmit(messageText, detectedSignals) {
  const statusEl  = document.getElementById("submit-status");
  const submitBtn = document.getElementById("submit-report-btn");

  if (!window.supabase) {
    statusEl.innerHTML = `<p class="submit-error"><strong>Submission failed:</strong> Supabase failed to load. Check your internet connection and refresh the page.</p>`;
    return;
  }
  const title     = document.getElementById("submit-title").value.trim();
  const platform  = document.getElementById("submit-platform").value;
  const category  = document.getElementById("submit-category").value;
  const shareCommunity = document.getElementById("share-community").checked;
  const shareMisp      = document.getElementById("share-misp").checked;

  if (!title) {
    statusEl.innerHTML = `<p class="submit-error">Please add a title before submitting.</p>`;
    document.getElementById("submit-title").focus();
    return;
  }
  if (!shareCommunity && !shareMisp) {
    statusEl.innerHTML = `<p class="submit-error">Please select at least one sharing option.</p>`;
    return;
  }

  submitBtn.disabled = true;
  submitBtn.textContent = "Submitting…";
  statusEl.innerHTML = "";

  try {
    // 1. Insert report + signals via RPC (bypasses the SELECT-after-insert RLS issue)
    const categoryId = await categoryIdFromSlug(category);
    const { data: reportId, error: rpcError } = await getDb()
      .rpc("submit_report", {
        p_title:           title,
        p_message_text:    messageText || null,
        p_platform:        platform || null,
        p_category_id:     categoryId,
        p_share_community: shareCommunity,
        p_share_misp:      shareMisp,
        p_consent_at:      new Date().toISOString(),
        p_signals:         detectedSignals
      });

    if (rpcError) throw rpcError;

    // 2. Upload screenshot if one was provided
    const file = imageInput.files[0];
    if (file) {
      const ext  = file.name.split(".").pop();
      const path = `${reportId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await getDb().storage
        .from("screenshots")
        .upload(path, file, { cacheControl: "3600", upsert: false });

      if (uploadError) throw uploadError;

      await getDb().from("report_media").insert({ report_id: reportId, storage_path: path });
    }

    statusEl.innerHTML = `<p class="submit-success">Thank you — your report is in the moderation queue. It will be reviewed before being published.</p>`;
    submitBtn.textContent = "Submitted";

  } catch (err) {
    console.error("Submit error:", err);
    const message = err?.message || err?.details || err?.error_description || JSON.stringify(err) || "Unknown error";
    statusEl.innerHTML = `<p class="submit-error"><strong>Submission failed:</strong> ${message}<br><small>Check browser console (F12 → Console) for full details.</small></p>`;
    submitBtn.disabled = false;
    submitBtn.textContent = "Submit report";
  }
}

async function categoryIdFromSlug(slug) {
  if (!slug) return null;
  const { data } = await getDb().from("categories").select("id").eq("slug", slug).single();
  return data?.id ?? null;
}

const reportFeed = document.getElementById("report-feed");
const filterBar = document.getElementById("category-filters");
const searchInput = document.getElementById("search-input");
const patternGrid = document.getElementById("pattern-grid");
const responseList = document.getElementById("response-steps");
const roadmapGrid = document.getElementById("roadmap-grid");

const categories = ["All", ...new Set(reports.map((report) => report.category))];
let activeCategory = "All";
let searchTerm = "";

function renderFilters() {
  filterBar.innerHTML = categories
    .map(
      (category) => `
        <button
          class="chip ${category === activeCategory ? "active" : ""}"
          type="button"
          data-category="${category}"
        >
          ${category}
        </button>
      `
    )
    .join("");
}

function renderReports() {
  const query = searchTerm.trim().toLowerCase();

  const visibleReports = reports.filter((report) => {
    const matchesCategory =
      activeCategory === "All" || report.category === activeCategory;

    const haystack = [
      report.title,
      report.platform,
      report.category,
      report.summary,
      ...report.signals
    ]
      .join(" ")
      .toLowerCase();

    const matchesQuery = !query || haystack.includes(query);
    return matchesCategory && matchesQuery;
  });

  if (!visibleReports.length) {
    reportFeed.innerHTML = `
      <article class="report-card">
        <p class="eyebrow">No results</p>
        <h3 class="report-title">No reports matched that filter.</h3>
        <p class="report-text">
          Try a different platform, tactic, or keyword. In a real version,
          this would be a good place to suggest related safety articles.
        </p>
      </article>
    `;
    return;
  }

  reportFeed.innerHTML = visibleReports
    .map((report) => {
      const iocs        = report.iocs ?? [];
      const iocTypeIcon = { url: '🔗', domain: '🌐', email: '✉', ip: '📡', phone: '📞', username: '👤' };

      const senderIocs    = iocs.filter(i => i.type === 'username');
      const indicatorIocs = iocs.filter(i => i.type !== 'username');
      const visibleInds   = indicatorIocs.slice(0, 3);
      const extraCount    = indicatorIocs.length - visibleInds.length;

      const senderHTML = senderIocs.length ? `
        <div class="report-sender">
          <p class="ioc-label">From</p>
          <div class="ioc-list">
            ${senderIocs.slice(0, 3).map(i => `
              <span class="ioc-tag">
                <span class="ioc-type">👤 username</span>
                <code class="ioc-value">${escapeHtml(truncate(i.value, 40))}</code>
              </span>`).join('')}
          </div>
        </div>` : '';

      const messageHTML = report.summary ? `
        <div class="report-message">
          <p class="ioc-label">Message</p>
          <p class="report-text report-message-body">${escapeHtml(truncate(report.summary, 220))}</p>
        </div>` : '';

      const iocHTML = visibleInds.length ? `
        <div class="report-iocs">
          <p class="ioc-label">Indicators</p>
          <div class="ioc-list">
            ${visibleInds.map(i => `
              <span class="ioc-tag">
                <span class="ioc-type">${iocTypeIcon[i.type] ?? '⚑'} ${i.type}</span>
                <code class="ioc-value">${escapeHtml(truncate(i.value, 40))}</code>
              </span>`).join('')}
            ${extraCount > 0 ? `<span class="ioc-more">+${extraCount} more</span>` : ''}
          </div>
        </div>` : '';

      return `
        <article class="report-card">
          <div class="report-top">
            <span class="pill">${report.platform}</span>
            <span class="badge ${badgeClass(report.severity, report.confidence)}">${report.confidence}</span>
          </div>
          <div>
            <p class="report-meta">${report.category}</p>
            <h3 class="report-title">${report.title}</h3>
          </div>
          ${senderHTML}
          ${messageHTML}
          <div class="report-tags">
            ${report.signals.map((signal) => `<span class="badge">${signal}</span>`).join("")}
          </div>
          ${iocHTML}
          ${report.response ? `
          <div class="report-footer">
            <div>
              <strong>Recommended response</strong>
              <span class="report-text">${report.response}</span>
            </div>
          </div>` : ''}
        </article>`;
    })
    .join("");
}

function badgeClass(severity, confidence) {
  if (confidence.includes("Moderator")) {
    return "confirmed";
  }

  if (severity.includes("High")) {
    return "high";
  }

  return "";
}

function renderPatterns() {
  patternGrid.innerHTML = patterns
    .map(
      (pattern) => `
        <article class="pattern-card">
          <p class="pattern-meta">${pattern.meta}</p>
          <h3>${pattern.title}</h3>
          <p>${pattern.description}</p>
          <ul class="pattern-list">
            ${pattern.tips.map((tip) => `<li>${tip}</li>`).join("")}
          </ul>
          ${pattern.slug ? `<a class="pattern-learn-more" href="./patterns/${pattern.slug}.html">Full guide →</a>` : ""}
        </article>
      `
    )
    .join("");
}

function renderResponseSteps() {
  responseList.innerHTML = responseSteps
    .map((step) => `<li>${step}</li>`)
    .join("");
}

function renderRoadmap() {
  roadmapGrid.innerHTML = roadmapItems
    .map(
      (item) => `
        <article class="roadmap-card">
          <p class="roadmap-step">${item.step}</p>
          <h3>${item.title}</h3>
          <p>${item.text}</p>
        </article>
      `
    )
    .join("");
}

filterBar.addEventListener("click", (event) => {
  const target = event.target;

  if (!(target instanceof HTMLButtonElement)) {
    return;
  }

  activeCategory = target.dataset.category || "All";
  renderFilters();
  renderReports();
});

searchInput.addEventListener("input", (event) => {
  searchTerm = event.target.value;
  renderReports();
});

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function truncate(str, max) {
  return str.length > max ? str.slice(0, max) + '…' : str;
}

renderFilters();
renderReports();
renderPatterns();
renderResponseSteps();
renderRoadmap();
loadLiveFeed();
