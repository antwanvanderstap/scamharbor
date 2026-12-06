// ── Indicator (IOC) list ──────────────────────────────────────────────────────
// Shows every indicator attached to a report that a moderator approved and the
// submitter agreed to share with the community. The same data is served for
// tools by the ioc-feed edge function (supabase/functions/ioc-feed).

const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';
const FEED_URL          = `${SUPABASE_URL}/functions/v1/ioc-feed`;

const TYPES = [
  { id: 'url',    label: 'URLs' },
  { id: 'domain', label: 'Domains' },
  { id: 'ip',     label: 'IP addresses' },
  { id: 'email',  label: 'Emails' },
  { id: 'phone',  label: 'Phone numbers' }
];
const TYPE_NAMES = { url: 'URL', domain: 'Domain', ip: 'IP', email: 'Email', phone: 'Phone' };
const SEVERITY_ORDER = { low: 0, medium: 1, high: 2 };
const PAGE_SIZE = 1000;
const MAX_PAGES = 5;

// ── Cleaning and grouping (kept in step with ioc-feed/index.ts) ───────────────

const IPV4_RX   = /^(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)$/;
const DOMAIN_RX = /^(?=.{4,253}$)(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z][a-z0-9-]{1,62}$/;
const EMAIL_RX  = /^[a-z0-9][a-z0-9._%+-]{0,63}@(?:[a-z0-9-]+\.)+[a-z]{2,63}$/;
const PHONE_RX  = /^\+?[\d\s().-]{7,24}$/;

function isPublicIp(ip) {
  const [a, b] = ip.split('.').map(Number);
  return !(a === 0 || a === 10 || a === 127 || a >= 224 ||
           (a === 169 && b === 254) || (a === 192 && b === 168) ||
           (a === 172 && b >= 16 && b <= 31));
}

/** Returns a tidy { type, value, key } or null when the stored value isn't a usable indicator. */
function cleanIndicator(type, raw) {
  const value = String(raw ?? '').trim();
  if (!value || value.length > 2000) return null;
  const lower = value.toLowerCase();

  switch (type) {
    case 'url': {
      let u;
      try { u = new URL(value); } catch { return null; }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') return null;
      return { type, value, key: `url|${value}` };
    }
    case 'domain':
      // Hostnames pulled out of links are sometimes bare IP addresses
      if (IPV4_RX.test(lower)) return cleanIndicator('ip', lower);
      return DOMAIN_RX.test(lower) ? { type, value: lower, key: `domain|${lower}` } : null;
    case 'ip':
      return IPV4_RX.test(lower) && isPublicIp(lower) ? { type, value: lower, key: `ip|${lower}` } : null;
    case 'email':
      return EMAIL_RX.test(lower) ? { type, value: lower, key: `email|${lower}` } : null;
    case 'phone': {
      const digits = value.replace(/\D/g, '');
      if (!PHONE_RX.test(value) || digits.length < 7 || digits.length > 15) return null;
      return { type, value, key: `phone|${digits}` };
    }
    default:
      return null;
  }
}

/** Collapses one-row-per-report data into one entry per distinct indicator. */
function groupIndicators(rows) {
  const byKey = new Map();
  for (const row of rows) {
    const clean = cleanIndicator(row.type, row.value);
    const report = row.reports;
    if (!clean || !report) continue;

    let entry = byKey.get(clean.key);
    if (!entry) {
      entry = { type: clean.type, value: clean.value, severity: 'low', categories: [], reportIds: new Set(), first_seen: null, last_seen: null };
      byKey.set(clean.key, entry);
    }
    if (entry.reportIds.has(report.id)) continue;
    entry.reportIds.add(report.id);

    const severity = report.severity in SEVERITY_ORDER ? report.severity : 'medium';
    if (SEVERITY_ORDER[severity] > SEVERITY_ORDER[entry.severity]) entry.severity = severity;
    const category = report.categories?.name;
    if (category && !entry.categories.includes(category)) entry.categories.push(category);
    const day = String(report.submitted_at ?? '').slice(0, 10);
    if (day) {
      if (!entry.first_seen || day < entry.first_seen) entry.first_seen = day;
      if (!entry.last_seen  || day > entry.last_seen)  entry.last_seen  = day;
    }
  }

  return [...byKey.values()]
    .map(({ reportIds, ...rest }) => ({ ...rest, report_count: reportIds.size }))
    .sort((a, b) => (b.last_seen ?? '').localeCompare(a.last_seen ?? '') || a.value.localeCompare(b.value));
}

function filterIndicators(list, type, query) {
  const q = query.trim().toLowerCase();
  return list.filter(i =>
    (type === 'all' || i.type === type) &&
    (!q || i.value.toLowerCase().includes(q) || i.categories.some(c => c.toLowerCase().includes(q))));
}

// ── Export formats ────────────────────────────────────────────────────────────

const CSV_COLUMNS = ['type', 'value', 'severity', 'categories', 'report_count', 'first_seen', 'last_seen'];

function toCsv(list) {
  const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const lines = list.map(i => CSV_COLUMNS.map(c => cell(c === 'categories' ? i.categories.join('; ') : i[c])).join(','));
  return [CSV_COLUMNS.join(','), ...lines].join('\r\n') + '\r\n';
}

function toJson(list) {
  return JSON.stringify({
    source: 'Scam Harbor community reports (moderator approved)',
    generated_at: new Date().toISOString(),
    count: list.length,
    indicators: list
  }, null, 2);
}

function toText(list) {
  return list.map(i => i.value).join('\n') + '\n';
}

// ── Page ──────────────────────────────────────────────────────────────────────

function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function fetchRows() {
  const db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  const rows = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    // The report filters are explicit so a signed-in moderator sees the same
    // public list as everyone else, never the unreviewed queue.
    const { data, error } = await db
      .from('attributes')
      .select('id, type, value, reports!inner ( id, severity, submitted_at, categories ( name ) )')
      .in('type', TYPES.map(t => t.id))
      .eq('reports.confidence', 'moderator_confirmed')
      .eq('reports.share_community', true)
      .order('id', { ascending: false })
      .range(page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE_SIZE) break;
  }
  return rows;
}

function initPage() {
  const chipsEl   = document.getElementById('ioc-type-filters');
  const searchEl  = document.getElementById('ioc-search');
  const statusEl  = document.getElementById('ioc-status');
  const tableWrap = document.getElementById('ioc-table-wrap');
  const bodyEl    = document.getElementById('ioc-body');
  const countEl   = document.getElementById('ioc-count');
  const exportEl  = document.getElementById('ioc-export');

  let all = [];
  let view = [];
  let activeType = 'all';

  function renderChips() {
    const counts = Object.fromEntries(TYPES.map(t => [t.id, all.filter(i => i.type === t.id).length]));
    const chips = [{ id: 'all', label: 'All', n: all.length }, ...TYPES.map(t => ({ ...t, n: counts[t.id] }))];
    chipsEl.innerHTML = chips.map(c => `
      <button class="chip ${c.id === activeType ? 'active' : ''}" type="button" data-type="${c.id}" aria-pressed="${c.id === activeType}">
        ${escapeHtml(c.label)} <span class="ioc-chip-count">${c.n}</span>
      </button>`).join('');
  }

  function renderTable() {
    view = filterIndicators(all, activeType, searchEl.value);
    countEl.textContent = `${view.length} of ${all.length} indicator${all.length === 1 ? '' : 's'}`;
    exportEl.querySelectorAll('button').forEach(b => { b.disabled = !view.length; });

    if (!view.length) {
      tableWrap.classList.add('hidden');
      statusEl.classList.remove('hidden');
      statusEl.textContent = all.length
        ? 'No indicators match that filter.'
        : 'No indicators have been published yet. They appear here once a moderator approves a community report.';
      return;
    }

    statusEl.classList.add('hidden');
    tableWrap.classList.remove('hidden');
    bodyEl.innerHTML = view.map((i, index) => `
      <tr>
        <td><span class="pill">${escapeHtml(TYPE_NAMES[i.type])}</span></td>
        <td class="ioc-cell-value">
          <code class="ioc-value">${escapeHtml(i.value)}</code>
          <button class="ioc-copy" type="button" data-index="${index}" aria-label="Copy ${escapeHtml(i.value)}">Copy</button>
        </td>
        <td>${escapeHtml(i.categories.join(', ') || '—')}</td>
        <td><span class="badge ${i.severity === 'high' ? 'high' : ''}">${escapeHtml(i.severity)}</span></td>
        <td class="ioc-cell-num">${i.report_count}</td>
        <td class="ioc-cell-date">${escapeHtml(i.last_seen ?? '—')}</td>
      </tr>`).join('');
  }

  chipsEl.addEventListener('click', (e) => {
    const chip = e.target.closest('[data-type]');
    if (!chip) return;
    activeType = chip.dataset.type;
    renderChips();
    renderTable();
  });

  searchEl.addEventListener('input', renderTable);

  bodyEl.addEventListener('click', async (e) => {
    const btn = e.target.closest('.ioc-copy');
    const item = btn && view[Number(btn.dataset.index)];
    if (!item) return;
    try {
      await navigator.clipboard.writeText(item.value);
      btn.textContent = 'Copied';
    } catch {
      btn.textContent = 'Copy failed';
    }
    setTimeout(() => { btn.textContent = 'Copy'; }, 1500);
  });

  exportEl.addEventListener('click', (e) => {
    const format = e.target.closest('[data-format]')?.dataset.format;
    if (!format || !view.length) return;
    const builders = {
      csv:  [toCsv,  'text/csv'],
      json: [toJson, 'application/json'],
      txt:  [toText, 'text/plain']
    };
    const [build, mime] = builders[format];
    const url = URL.createObjectURL(new Blob([build(view)], { type: `${mime};charset=utf-8` }));
    const a = document.createElement('a');
    a.href = url;
    a.download = `scamharbor-indicators-${new Date().toISOString().slice(0, 10)}.${format}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  });

  // Only advertise the machine-readable feed once the edge function is live
  fetch(`${FEED_URL}?format=txt`)
    .then((res) => {
      if (!res.ok) return;
      document.getElementById('ioc-feed-urls').innerHTML = ['json', 'csv', 'txt']
        .map(f => `<li><code class="ioc-value">${escapeHtml(`${FEED_URL}?format=${f}`)}</code></li>`).join('');
      document.getElementById('ioc-feed-block').classList.remove('hidden');
    })
    .catch(() => { /* feed not deployed — the downloads above still work */ });

  fetchRows()
    .then((rows) => {
      all = groupIndicators(rows);
      renderChips();
      renderTable();
    })
    .catch((err) => {
      console.error('Indicator load error:', err);
      countEl.textContent = '';
      statusEl.classList.remove('hidden');
      statusEl.textContent = "We couldn't load the indicator list. Please refresh the page to try again.";
    });
}

if (typeof document !== 'undefined') initPage();
if (typeof module !== 'undefined') module.exports = { cleanIndicator, groupIndicators, filterIndicators, toCsv, toJson, toText };
