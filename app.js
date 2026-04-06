const reports = [
  {
    title: "Instagram 'support' account asks for a verification code",
    platform: "Instagram",
    category: "Account takeover",
    severity: "High risk",
    confidence: "Moderator confirmed",
    summary:
      "A fake support profile DM'd users saying their account would be suspended unless they replied with a code sent to their phone.",
    signals: ["Urgency", "Impersonation", "Credential theft"],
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
    response:
      "Do not connect wallets or pay fees to claim rewards. Check the official account directly and assume surprise giveaways are unsafe until verified."
  }
];

const patterns = [
  {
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
    title: "Relationship grooming",
    meta: "Trust first, request later",
    description:
      "Some social engineering attempts take days or weeks. The attacker slowly builds a sense of familiarity before asking for favors, money, or private information.",
    tips: [
      "Be cautious when someone tries to isolate you from outside advice.",
      "Repeated emotional pressure is a red flag.",
      "Talk to a trusted person before sending money or personal documents."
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
    .map(
      (report) => `
        <article class="report-card">
          <div class="report-top">
            <span class="pill">${report.platform}</span>
            <span class="badge ${badgeClass(report.severity, report.confidence)}">${report.confidence}</span>
          </div>
          <div>
            <p class="report-meta">${report.category}</p>
            <h3 class="report-title">${report.title}</h3>
          </div>
          <p class="report-text">${report.summary}</p>
          <div class="report-tags">
            ${report.signals.map((signal) => `<span class="badge">${signal}</span>`).join("")}
          </div>
          <div class="report-footer">
            <div>
              <strong>Recommended response</strong>
              <span class="report-text">${report.response}</span>
            </div>
          </div>
        </article>
      `
    )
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

renderFilters();
renderReports();
renderPatterns();
renderResponseSteps();
renderRoadmap();
