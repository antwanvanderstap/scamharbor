// Homepage and reported-scams page: the quick-check box and the report feed.

// The anon key is safe to expose here: Row Level Security only lets it read
// reports a moderator has approved for publication.
const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';

// ── Quick check (homepage) ───────────────────────────────────────────────────
// Hands the text to check.html through this tab's storage, so it never appears
// in the address bar, browser history or server logs.
const quickCheck = document.getElementById('quick-check');
quickCheck?.addEventListener('submit', (e) => {
  e.preventDefault();
  const text = document.getElementById('quick-message').value;
  try { if (text.trim()) sessionStorage.setItem('sh-prefill', text); } catch { /* they can paste it again */ }
  location.href = './check.html';
});

// ── Report feed ──────────────────────────────────────────────────────────────
const reportFeed  = document.getElementById('report-feed');
const filterBar   = document.getElementById('category-filters'); // reports.html only
const searchInput = document.getElementById('search-input');     // reports.html only
const feedLimit   = Number(reportFeed.dataset.limit) || 60;
const PREVIEW_CHARS = 150;

const PLATFORM_LABELS = { SMS: 'Text message', 'Text / SMS': 'Text message' };
const INDICATOR_LABELS = { url: 'Link', domain: 'Website', email: 'Email', ip: 'IP address', phone: 'Phone', username: 'Username' };
const GUIDE_FOR_CATEGORY = {
  'Account takeover':          ['one-time-codes', 'Your one-time code'],
  'Fake business outreach':    ['impersonation', 'Impersonation'],
  'Payment fraud':             ['advance-fee-fraud', 'Pay to receive is always fraud'],
  'Support impersonation':     ['impersonation', 'Impersonation'],
  'Relationship manipulation': ['relationship-grooming', 'Relationship grooming'],
  'Crypto giveaway scam':      ['advance-fee-fraud', 'Pay to receive is always fraud']
};

let reports = [];
let feedState = 'loading'; // 'loading' | 'ready' | 'error'
let activeCategory = 'All';

async function fetchApprovedReports() {
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const { data, error } = await db
    .from('reports')
    .select('id, title, platform, submitted_at, message_text, categories ( name ), attributes ( type, value )')
    .eq('confidence', 'moderator_confirmed')
    .eq('share_community', true)
    .order('submitted_at', { ascending: false })
    .limit(feedLimit);
  if (error) throw error;
  return (data ?? []).map(r => ({
    title:      r.title ?? '',
    platform:   PLATFORM_LABELS[r.platform] ?? r.platform ?? 'Unknown source',
    category:   r.categories?.name ?? 'Other',
    date:       new Date(r.submitted_at).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' }),
    message:    r.message_text ?? '',
    indicators: r.attributes ?? []
  }));
}

function renderFilters() {
  if (!filterBar) return;
  const categories = ['All', ...new Set(reports.map(r => r.category))];
  filterBar.innerHTML = categories.map(c => `
    <button class="chip ${c === activeCategory ? 'active' : ''}" type="button" data-category="${escapeHtml(c)}" aria-pressed="${c === activeCategory}">${escapeHtml(c)}</button>`).join('');
}

function matchesFilters(report) {
  if (activeCategory !== 'All' && report.category !== activeCategory) return false;
  const query = (searchInput?.value ?? '').trim().toLowerCase();
  return !query || [report.title, report.platform, report.category, report.message, ...report.indicators.map(i => i.value)]
    .join(' ').toLowerCase().includes(query);
}

function messageHTML(message) {
  if (!message) return '';
  if (message.length <= PREVIEW_CHARS) return `<p class="report-bubble">${escapeHtml(message)}</p>`;
  // One paragraph, cut at a word
  const short = message.replace(/\s+/g, ' ').slice(0, PREVIEW_CHARS).replace(/\s\S*$/, '');
  const preview = `<p class="report-bubble">${escapeHtml(short)}…</p>`;
  return filterBar
    ? `${preview}<details><summary>Show the full message</summary><p class="report-bubble">${escapeHtml(message)}</p></details>`
    : preview;
}

function reportCard(report) {
  const guide = GUIDE_FOR_CATEGORY[report.category];
  const indicators = filterBar && report.indicators.length ? `
      <div class="report-iocs">
        <p class="ioc-label">Seen in this message</p>
        <ul>${report.indicators.map(i => `<li>${escapeHtml(INDICATOR_LABELS[i.type] ?? i.type)}: <code class="ioc-value">${escapeHtml(i.value)}</code></li>`).join('')}</ul>
      </div>` : '';
  return `
    <article class="report-card">
      <p class="report-meta">${escapeHtml(report.platform)}, ${escapeHtml(report.date)}</p>
      ${messageHTML(report.message)}
      <div>
        <h3 class="report-title">${escapeHtml(report.title)}</h3>
        <p class="report-meta">${escapeHtml(report.category)}</p>
      </div>
      ${indicators}
      ${guide ? `<p class="report-more">Guide: <a href="./patterns/${guide[0]}.html">${guide[1]}</a></p>` : ''}
    </article>`;
}

function renderReports() {
  const visible = reports.filter(matchesFilters);
  if (visible.length) {
    reportFeed.innerHTML = visible.map(reportCard).join('');
    return;
  }
  const message =
    feedState === 'loading' ? 'Loading reports…'
    : feedState === 'error' ? "We couldn't load the reports. Please refresh the page to try again."
    : !reports.length       ? 'No reports have been published yet.'
    : 'No reports match that. Try a different word or type of scam.';
  reportFeed.innerHTML = `<p class="report-text">${message}</p>`;
}

async function loadFeed() {
  try {
    reports = await fetchApprovedReports();
    feedState = 'ready';
  } catch (err) {
    console.error('Feed error:', err);
    feedState = 'error';
  }
  renderFilters();
  renderReports();
}

filterBar?.addEventListener('click', (e) => {
  const chip = e.target.closest('[data-category]');
  if (!chip) return;
  activeCategory = chip.dataset.category;
  renderFilters();
  renderReports();
});
searchInput?.addEventListener('input', renderReports);

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

loadFeed();
