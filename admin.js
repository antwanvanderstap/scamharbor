const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';

let _db = null;
function getDb() {
  if (!_db) _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return _db;
}

let currentUser = null;
let activeTab   = 'unreviewed';
let visitDays   = 30;
let reports     = [];       // everything still waiting for a decision

// ── Bootstrap ──────────────────────────────────────────────────────────────────

document.addEventListener('DOMContentLoaded', async () => {
  const { data: { session } } = await getDb().auth.getSession();

  getDb().auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN') {
      // Also fires when the browser tab regains focus; keep the open report open
      if (currentUser?.id === session.user.id) return;
      currentUser = session.user;
      await gateAndLoad();
    } else if (event === 'SIGNED_OUT') {
      currentUser = null;
      renderLogin();
    }
  });

  if (session?.user) {
    currentUser = session.user;
    await gateAndLoad();
  } else {
    renderLogin();
  }
});

// ── Auth gate ──────────────────────────────────────────────────────────────────

async function gateAndLoad() {
  const { data: profile } = await getDb()
    .from('profiles')
    .select('role')
    .eq('id', currentUser.id)
    .single();

  if (!profile || !['moderator', 'admin'].includes(profile.role)) {
    renderAccessDenied();
    return;
  }

  renderShell();
  await loadQueue();
}

// ── Page frame ─────────────────────────────────────────────────────────────────

const VIEWS = {
  unreviewed:          'Unreviewed reports',
  community_confirmed: 'Community confirmed',
  known:               'Known bad indicators',
  visits:              'Visits',
};

function renderShell() {
  document.getElementById('app').innerHTML = `
    <div class="layout">
      <aside class="sidebar">
        <p class="sidebar-title">Scam Harbor admin</p>
        <nav class="nav" aria-label="Sections">
          ${Object.entries(VIEWS).map(([id, name]) => `
            <button type="button" data-view="${id}">${name}<span class="nav-count" id="count-${id}"></span></button>`).join('')}
        </nav>
        <div class="account">
          <span>${esc(currentUser.email)}</span>
          <a href="./index.html">Open the website</a>
          <button type="button" class="btn" id="signout-btn">Sign out</button>
        </div>
      </aside>
      <main class="content">
        <div class="content-head">
          <h1 id="view-title"></h1>
          <div id="view-controls"></div>
        </div>
        <div id="view"></div>
      </main>
    </div>
  `;
  document.getElementById('signout-btn').addEventListener('click', () => getDb().auth.signOut());
  document.querySelectorAll('[data-view]').forEach(btn => {
    btn.addEventListener('click', () => { activeTab = btn.dataset.view; renderView(); });
  });
}

function renderView() {
  document.querySelectorAll('[data-view]').forEach(btn => {
    if (btn.dataset.view === activeTab) btn.setAttribute('aria-current', 'page');
    else btn.removeAttribute('aria-current');
  });
  document.getElementById('view-title').textContent = VIEWS[activeTab];
  document.getElementById('view-controls').innerHTML = '';

  if (activeTab === 'known') renderKnownPanel();
  else if (activeTab === 'visits') renderVisitsPanel();
  else renderReports();
}

// ── Login ──────────────────────────────────────────────────────────────────────

function renderLogin() {
  document.getElementById('app').innerHTML = `
    <main class="gate">
      <div class="panel">
        <h1>Scam Harbor admin</h1>
        <form id="login-form" novalidate>
          <label class="field">
            Email
            <input id="login-email" type="email" class="input" autocomplete="email" />
          </label>
          <label class="field">
            Password
            <input id="login-password" type="password" class="input" autocomplete="current-password" />
          </label>
          <p id="login-error" class="error" aria-live="polite"></p>
          <button type="submit" class="btn btn-primary" id="login-btn">Sign in</button>
        </form>
      </div>
    </main>
  `;

  document.getElementById('login-form').addEventListener('submit', async e => {
    e.preventDefault();
    const btn   = document.getElementById('login-btn');
    const errEl = document.getElementById('login-error');
    btn.disabled    = true;
    btn.textContent = 'Signing in…';
    errEl.textContent = '';

    const { error } = await getDb().auth.signInWithPassword({
      email:    document.getElementById('login-email').value.trim(),
      password: document.getElementById('login-password').value,
    });

    if (error) {
      errEl.textContent = error.message;
      btn.disabled    = false;
      btn.textContent = 'Sign in';
    }
    // Success handled by onAuthStateChange → gateAndLoad
  });
}

function renderAccessDenied() {
  document.getElementById('app').innerHTML = `
    <main class="gate">
      <div class="panel">
        <h1>Access denied</h1>
        <p>Your account doesn't have moderator access. Ask an admin to change your role.</p>
        <button type="button" class="btn" id="denied-signout">Sign out</button>
      </div>
    </main>
  `;
  document.getElementById('denied-signout').addEventListener('click', () => getDb().auth.signOut());
}

// ── Queue ──────────────────────────────────────────────────────────────────────

async function loadQueue() {
  document.getElementById('view').innerHTML = '<p class="hint">Loading reports…</p>';

  const { data, error } = await getDb()
    .from('reports')
    .select(`
      id, title, message_text, platform, severity, confidence, submitted_at,
      categories ( name ),
      signals    ( label ),
      attributes ( id, type, value, context )
    `)
    .in('confidence', ['unreviewed', 'community_confirmed'])
    .order('submitted_at', { ascending: true });

  if (error) {
    document.getElementById('view').innerHTML = `
      <p class="error">Failed to load reports: ${esc(error.message)}</p>
      <p><button type="button" class="btn" onclick="loadQueue()">Retry</button></p>
    `;
    return;
  }

  reports = data || [];
  updateReportCounts();
  renderView();
  loadKnown().then(() => { if (activeTab === 'known') renderKnownPanel(); });
}

function updateReportCounts() {
  for (const queue of ['unreviewed', 'community_confirmed']) {
    const el = document.getElementById(`count-${queue}`);
    if (el) el.textContent = reports.filter(r => r.confidence === queue).length;
  }
}

function renderReports() {
  const list = reports.filter(r => r.confidence === activeTab);
  document.getElementById('view').innerHTML = `
    <p class="hint">Oldest first. Open a report to read it. Approving makes it public; dismissing keeps it off the site.</p>
    <div class="panel">
      ${list.length ? `<div class="table-wrap"><table>
        <thead><tr>
          <th scope="col" class="opt">ID</th>
          <th scope="col">Report</th>
          <th scope="col" class="opt">Category</th>
          <th scope="col" class="opt">Channel</th>
          <th scope="col" class="num opt">Indicators</th>
          <th scope="col">Submitted</th>
        </tr></thead>
        ${list.map(reportRows).join('')}
      </table></div>` : '<p class="empty">No reports waiting here.</p>'}
    </div>
  `;
  bindHandlers();
}

// ── Visits ─────────────────────────────────────────────────────────────────────
// Daily totals from netlify/functions/visits.mjs. Days are in UTC.

async function renderVisitsPanel() {
  const panel = document.getElementById('view');
  const range = visitDays;
  document.getElementById('view-controls').innerHTML = `
    <select id="visit-range" class="input" aria-label="Period">
      ${[7, 30, 90].map(n => `<option value="${n}"${n === range ? ' selected' : ''}>Last ${n} days</option>`).join('')}
    </select>`;
  document.getElementById('visit-range').addEventListener('change', e => {
    visitDays = Number(e.target.value);
    renderVisitsPanel();
  });
  panel.innerHTML = '<p class="hint">Loading visits…</p>';

  let days, message;
  try {
    const { data: { session } } = await getDb().auth.getSession();
    const res = await fetch(`/api/visits?days=${range}`, {
      headers: { Authorization: `Bearer ${session?.access_token}`, apikey: SUPABASE_ANON_KEY },
    });
    const body = await res.json();
    if (!res.ok) throw new Error(body.error);
    days = body.days;
  } catch (err) {
    message = err.message;
  }
  if (activeTab !== 'visits' || visitDays !== range) return;   // something else was chosen meanwhile
  if (!days) {
    panel.innerHTML = `<p class="error">Failed to load visits: ${esc(message)}</p>`;
    return;
  }

  const sum = (o) => Object.values(o ?? {}).reduce((a, b) => a + b, 0);
  const totals = (field) => {
    const all = {};
    for (const d of days) for (const [k, n] of Object.entries(d[field] ?? {})) all[k] = (all[k] ?? 0) + n;
    return Object.entries(all).sort((a, b) => b[1] - a[1]);
  };
  const visits = days.reduce((n, d) => n + (d.visits ?? 0), 0);
  const views  = days.reduce((n, d) => n + sum(d.pages), 0);
  const actions = Object.fromEntries(totals('actions'));
  const tile = (label, n) => `
    <div class="panel tile"><p class="tile-label">${label}</p><p class="tile-num">${n.toLocaleString()}</p></div>`;

  const table = (title, name, unit, rows) => {
    const all = rows.reduce((n, r) => n + r[1], 0);
    return `
    <section class="panel">
      <h2>${title}</h2>
      ${rows.length ? `<div class="scroll"><table>
        <thead><tr><th scope="col">${name}</th><th scope="col" class="num">${unit}</th><th scope="col" class="num">Share</th></tr></thead>
        <tbody>${rows.map(([k, n]) => `<tr><td>${esc(k)}</td><td class="num">${n}</td><td class="num">${Math.round(n / all * 100)}%</td></tr>`).join('')}</tbody>
      </table></div>` : '<p class="empty">Nothing counted yet.</p>'}
    </section>`;
  };

  panel.innerHTML = `
    <div class="tiles">
      ${tile('Visits', visits)}
      ${tile('Page views', views)}
      ${tile('Messages checked', actions['message-checked'] ?? 0)}
      ${tile('Reports sent', actions['report-sent'] ?? 0)}
    </div>
    <section class="panel">
      <h2>Page views per day</h2>
      <div class="panel-body">${viewsChart([...days].reverse().map(d => ({ date: d.date, visits: d.visits ?? 0, views: sum(d.pages) })))}</div>
    </section>
    <div class="two-col">
      ${table('Pages', 'Page', 'Views', totals('pages'))}
      ${table('Came from', 'Site', 'Visits', totals('referrers'))}
      ${table('Countries', 'Country', 'Visits', totals('countries').map(([c, n]) => [countryName(c), n]))}
      <section class="panel">
        <h2>Per day</h2>
        <div class="scroll"><table>
          <thead><tr><th scope="col">Date (UTC)</th><th scope="col" class="num">Visits</th><th scope="col" class="num">Page views</th></tr></thead>
          <tbody>${days.map(d => `<tr><td>${esc(d.date)}</td><td class="num">${d.visits ?? 0}</td><td class="num">${sum(d.pages)}</td></tr>`).join('')}</tbody>
        </table></div>
      </section>
    </div>
    <p class="hint">A visit is someone arriving from another site or directly. A page view is every page opened. These are totals, so they can't show how many different people visited.</p>
  `;
}

/** One bar per day. The "Per day" table holds the same numbers for screen readers. */
function viewsChart(days) {
  const most = Math.max(...days.map(d => d.views));
  const step = 10 ** Math.floor(Math.log10(Math.max(most, 1)));
  const top  = Math.max(2, [1, 2, 4, 6, 8, 10].map(n => n * step).find(n => n >= most));
  const day  = (date) => new Date(`${date}T00:00Z`).toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' });
  const third = days.length / 3;
  return `
    <div class="chart" role="img" aria-label="Page views per day, at most ${most}. The numbers are in the Per day table.">
      <div class="chart-scale"><span>${top}</span><span>${top / 2}</span><span>0</span></div>
      <div class="bars">
        ${days.map((d, i) => `<div class="bar${i < third ? ' early' : i >= third * 2 ? ' late' : ''}"><i style="height:${d.views / top * 100}%"></i><span>${day(d.date)}: ${d.views} page views, ${d.visits} visits</span></div>`).join('')}
      </div>
      <div class="chart-dates"><span>${day(days[0].date)}</span><span>${day(days.at(-1).date)}</span></div>
    </div>`;
}

function countryName(code) {
  if (!/^[A-Z]{2}$/.test(code)) return 'Unknown';
  return new Intl.DisplayNames(['en'], { type: 'region' }).of(code) ?? code;
}

// ── Known bad indicators ───────────────────────────────────────────────────────
// Curated exact-match list (known_observables). A message containing one of
// these is rated high risk straight away, without an AI call.

const KNOWN_TYPES = { domain: 'Domain', email: 'Email', phone: 'Phone', url: 'Link' };
let knownItems = [];
let knownLoadError = null;

async function loadKnown() {
  const { data, error } = await getDb()
    .from('known_observables')
    .select('id, type, value, label, source, created_at')
    .order('created_at', { ascending: false });
  knownLoadError = error?.message ?? null;
  knownItems = data || [];
  updateKnownCount();
}

function updateKnownCount() {
  const el = document.getElementById('count-known');
  if (el) el.textContent = knownLoadError ? '!' : knownItems.length;
}

/** Puts a typed value into the exact form the checker matches against. */
function normaliseKnown(type, raw) {
  let v = String(raw).trim().toLowerCase();
  if (!v) return { error: 'Enter a value.' };

  if (type === 'domain') {
    v = v.replace(/^[a-z][a-z0-9+.-]*:\/\//, '').split(/[/?#]/)[0];
    v = v.split('@').pop().replace(/:\d+$/, '').replace(/^www\./, '').replace(/\.$/, '');
    if (!/^(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(v)) return { error: 'That is not a valid domain, e.g. example.com.' };
  } else if (type === 'email') {
    if (!/^[a-z0-9._%+-]+@(?:[a-z0-9-]+\.)+[a-z]{2,}$/.test(v)) return { error: 'That is not a valid email address.' };
  } else if (type === 'phone') {
    const digits = v.replace(/\D/g, '');
    if (digits.length < 7 || digits.length > 15) return { error: 'A phone number needs 7 to 15 digits.' };
    v = (v.startsWith('+') ? '+' : '') + digits;
  } else if (type === 'url') {
    let u;
    try { u = new URL(v); } catch { return { error: 'Enter a full link starting with http:// or https://.' }; }
    if (!['http:', 'https:'].includes(u.protocol)) return { error: 'Enter a full link starting with http:// or https://.' };
    if (u.pathname === '/' && !u.search) return { error: 'That link is just a site address. Add it as a Domain instead.' };
    v = v.split('#')[0];
  } else {
    return { error: 'Unknown type.' };
  }
  return { value: v };
}

function knownItemHTML(k) {
  const added = k.created_at ? new Date(k.created_at).toLocaleDateString() : '';
  return `
    <tr id="known-${k.id}">
      <td class="nowrap">${esc(KNOWN_TYPES[k.type] ?? k.type)}</td>
      <td class="mono">${esc(k.value)}</td>
      <td>${esc(k.label)}</td>
      <td class="opt">${esc(k.source)}</td>
      <td class="nowrap opt">${esc(added)}</td>
      <td class="num"><button class="remove" type="button" data-known="${k.id}" aria-label="Remove ${esc(k.value)}" title="Remove from the list">&#x2715;</button></td>
    </tr>`;
}

function renderKnownPanel() {
  const host = document.getElementById('view');
  if (!host) return;

  host.innerHTML = `
    <section class="panel">
      <h2>Add an indicator</h2>
      <div class="panel-body">
        <form id="known-form" class="known-form" novalidate>
          <label class="field">
            Type
            <select id="known-type" class="input">
              ${Object.entries(KNOWN_TYPES).map(([v, l]) => `<option value="${v}">${l}</option>`).join('')}
            </select>
          </label>
          <label class="field">
            Value
            <input id="known-value" type="text" class="input" placeholder="sendgrit.com" autocomplete="off" spellcheck="false" />
          </label>
          <label class="field">
            Reason shown to visitors
            <input id="known-label" type="text" class="input" maxlength="120" placeholder="Lookalike of sendgrid.com" />
          </label>
          <button type="submit" class="btn btn-primary" id="known-add-btn">Add</button>
        </form>
        <div class="known-foot">
          <p id="known-status" class="status" aria-live="polite"></p>
          <p class="hint">
            Any checked message containing one of these is rated high risk immediately, with no AI call.
            A domain also matches its subdomains and email addresses at that domain, so never add a shared
            provider such as gmail.com.
          </p>
        </div>
      </div>
    </section>
    ${knownLoadError
      ? `<p class="error">Failed to load the list: ${esc(knownLoadError)}</p>`
      : `<div class="panel table-wrap"><table>
          <thead><tr>
            <th scope="col">Type</th><th scope="col">Value</th><th scope="col">Reason</th>
            <th scope="col" class="opt">Source</th><th scope="col" class="opt">Added</th><th scope="col"><span aria-label="Remove"></span></th>
          </tr></thead>
          <tbody id="known-list">${knownItems.map(knownItemHTML).join('')}</tbody>
        </table>
        ${knownItems.length ? '' : '<p id="known-empty" class="empty">Nothing on the list yet.</p>'}</div>`}
  `;

  document.getElementById('known-form').addEventListener('submit', addKnown);
  host.querySelectorAll('[data-known]').forEach(bindKnownRemove);
}

function bindKnownRemove(btn) {
  btn.addEventListener('click', () => removeKnown(parseInt(btn.dataset.known)));
}

function setKnownStatus(msg, ok) {
  const el = document.getElementById('known-status');
  if (!el) return;
  el.textContent = msg;
  el.style.color = ok ? 'var(--green)' : 'var(--red)';
}

async function addKnown(e) {
  e.preventDefault();
  const type  = document.getElementById('known-type').value;
  const label = document.getElementById('known-label').value.trim();
  const { value, error: invalid } = normaliseKnown(type, document.getElementById('known-value').value);
  if (invalid) { setKnownStatus(invalid, false); return; }
  if (!label)  { setKnownStatus('Add a short reason. Visitors see it when this indicator matches.', false); return; }

  const btn = document.getElementById('known-add-btn');
  btn.disabled = true;
  const { data, error } = await getDb()
    .from('known_observables')
    .insert({ type, value, label, source: 'manual', added_by: currentUser.id })
    .select('id, type, value, label, source, created_at')
    .single();
  btn.disabled = false;

  if (error) {
    setKnownStatus(error.code === '23505' ? `${value} is already on the list.` : `Error: ${error.message}`, false);
    return;
  }

  knownItems.unshift(data);
  updateKnownCount();
  document.getElementById('known-empty')?.remove();
  const list = document.getElementById('known-list');
  if (!list) return;   // another section was opened meanwhile
  list.insertAdjacentHTML('afterbegin', knownItemHTML(data));
  bindKnownRemove(list.querySelector(`#known-${data.id} [data-known]`));
  document.getElementById('known-value').value = '';
  document.getElementById('known-label').value = '';
  setKnownStatus(`Added ${value}.`, true);
}

async function removeKnown(id) {
  const item = knownItems.find(k => k.id === id);
  if (!item || !confirm(`Remove ${item.value} from the known bad list?`)) return;

  const row = document.getElementById(`known-${id}`);
  const btn = row?.querySelector('button');
  if (btn) btn.disabled = true;

  const { data, error } = await getDb()
    .from('known_observables')
    .delete()
    .eq('id', id)
    .select('id');

  if (error || !data?.length) {
    if (btn) btn.disabled = false;
    setKnownStatus(error ? `Error: ${error.message}` : `Could not remove ${item.value}.`, false);
    return;
  }

  knownItems = knownItems.filter(k => k.id !== id);
  updateKnownCount();
  row?.remove();
  setKnownStatus(`Removed ${item.value}.`, true);
}

// ── Report rows ────────────────────────────────────────────────────────────────
// Each report is its own <tbody>: a summary row and a detail row that opens.

function reportRows(r) {
  // Every indicator is listed so nothing gets published unseen; each can be removed
  const iocsByType = {};
  for (const a of (r.attributes || [])) {
    (iocsByType[a.type] ??= []).push(a);
  }
  const iocRows = Object.entries(iocsByType).map(([type, items]) => `
    <div class="ioc-row">
      <span class="ioc-type">${esc(type)}</span>
      ${items.map(a => `
        <span class="ioc mono" id="ioc-${a.id}">
          ${esc(a.value)}${a.context && a.context !== 'auto-extracted' ? ` <span class="ioc-context">${esc(a.context)}</span>` : ''}
          <button class="remove" type="button" data-ioc="${a.id}" data-report="${r.id}" aria-label="Remove ${esc(a.value)}" title="Remove this indicator">&#x2715;</button>
        </span>`).join('')}
    </div>`).join('');

  const signals = (r.signals || []).map(s => esc(s.label)).join(', ');
  const sev     = r.severity || 'medium';
  const sevBtns = ['low', 'medium', 'high'].map(s =>
    `<button type="button" class="sev-btn sev-${s}${s === sev ? ' active' : ''}" aria-pressed="${s === sev}" data-sev="${s}" data-report="${r.id}">${s[0].toUpperCase() + s.slice(1)}</button>`).join('');

  return `
    <tbody id="card-${r.id}">
      <tr class="report-row">
        <td class="opt">${r.id}</td>
        <td><button type="button" class="report-toggle" aria-expanded="false" aria-controls="detail-${r.id}">${esc(r.title)}</button></td>
        <td class="opt">${esc(r.categories?.name ?? '–')}</td>
        <td class="opt">${esc(r.platform || '–')}</td>
        <td class="num opt" id="ioc-count-${r.id}">${(r.attributes || []).length}</td>
        <td class="nowrap">${timeAgo(r.submitted_at)}</td>
      </tr>
      <tr class="report-detail" id="detail-${r.id}" hidden>
        <td colspan="6">
          <dl class="details">
            <dt>Message</dt>
            <dd>${r.message_text ? `<div class="message" tabindex="0">${esc(r.message_text)}</div>` : 'No message text submitted'}</dd>
            <dt>Warning signs</dt><dd>${signals || 'None found'}</dd>
            <dt>Indicators</dt><dd>${iocRows || 'None found'}</dd>
            <dt>Severity</dt><dd><div class="sev-group" role="group" aria-label="Severity">${sevBtns}</div></dd>
          </dl>
          <div class="report-actions">
            <button type="button" class="btn btn-primary mod-approve-btn" data-id="${r.id}" data-sev="${sev}">Approve and publish</button>
            <button type="button" class="btn mod-dismiss-btn" data-id="${r.id}">Dismiss</button>
            <span class="status" id="status-${r.id}" aria-live="polite"></span>
          </div>
        </td>
      </tr>
    </tbody>
  `;
}

// ── Event binding ──────────────────────────────────────────────────────────────

function bindHandlers() {
  // The whole row is clickable; the title is a button so it works by keyboard too
  document.querySelectorAll('.report-row').forEach(row => {
    row.addEventListener('click', () => {
      const detail = row.nextElementSibling;
      detail.hidden = !detail.hidden;
      row.classList.toggle('open', !detail.hidden);
      row.querySelector('.report-toggle').setAttribute('aria-expanded', !detail.hidden);
    });
  });

  document.querySelectorAll('.sev-btn').forEach(btn => {
    btn.addEventListener('click', () => {
      const card = document.getElementById(`card-${btn.dataset.report}`);
      card.querySelectorAll('.sev-btn').forEach(b => {
        b.classList.toggle('active', b === btn);
        b.setAttribute('aria-pressed', b === btn);
      });
      const approveBtn = card.querySelector('.mod-approve-btn');
      if (approveBtn) approveBtn.dataset.sev = btn.dataset.sev;
    });
  });

  document.querySelectorAll('[data-ioc]').forEach(btn => {
    btn.addEventListener('click', () => removeIndicator(parseInt(btn.dataset.ioc), parseInt(btn.dataset.report)));
  });

  document.querySelectorAll('.mod-approve-btn').forEach(btn => {
    btn.addEventListener('click', () => approve(parseInt(btn.dataset.id), btn.dataset.sev));
  });

  document.querySelectorAll('.mod-dismiss-btn').forEach(btn => {
    btn.addEventListener('click', () => dismiss(parseInt(btn.dataset.id)));
  });
}

// ── Actions ────────────────────────────────────────────────────────────────────

async function approve(id, severity) {
  setCardBusy(id, true);

  const { error } = await getDb()
    .from('reports')
    .update({
      confidence:  'moderator_confirmed',
      severity,
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id,
    })
    .eq('id', id);

  if (error) {
    setCardStatus(id, `Error: ${error.message}`, false);
    setCardBusy(id, false);
    return;
  }

  finishReport(id, 'Approved. The report is now public.');
}

async function removeIndicator(attributeId, reportId) {
  const tag = document.getElementById(`ioc-${attributeId}`);
  if (!tag) return;
  tag.querySelector('button').disabled = true;

  const { data, error } = await getDb()
    .from('attributes')
    .delete()
    .eq('id', attributeId)
    .select('id');

  // Without a delete policy the database removes nothing and reports no error
  if (error || !data?.length) {
    tag.querySelector('button').disabled = false;
    setCardStatus(reportId, error
      ? `Error: ${error.message}`
      : 'Could not remove the indicator. Apply migration 009 (moderator delete policy) in Supabase.', false);
    return;
  }

  const row = tag.closest('.ioc-row');
  tag.remove();
  if (row && !row.querySelector('.ioc')) row.remove();

  const report = reports.find(r => r.id === reportId);
  if (!report) return;
  report.attributes = report.attributes.filter(a => a.id !== attributeId);
  const count = document.getElementById(`ioc-count-${reportId}`);
  if (count) count.textContent = report.attributes.length;
}

async function dismiss(id) {
  if (!confirm('Dismiss this report? It will not be published.')) return;
  setCardBusy(id, true);

  const { error } = await getDb()
    .from('reports')
    .update({
      confidence:  'dismissed',
      reviewed_at: new Date().toISOString(),
      reviewed_by: currentUser.id,
    })
    .eq('id', id);

  if (error) {
    setCardStatus(id, `Error: ${error.message}`, false);
    setCardBusy(id, false);
    return;
  }

  finishReport(id, 'Dismissed.');
}

// ── Report helpers ──────────────────────────────────────────────────────────────

function setCardBusy(id, busy) {
  document.getElementById(`card-${id}`)?.querySelectorAll('button').forEach(b => { b.disabled = busy; });
}

function setCardStatus(id, msg, ok) {
  const el = document.getElementById(`status-${id}`);
  if (!el) return;
  el.textContent = msg;
  el.style.color = ok ? 'var(--green)' : 'var(--red)';
}

/** Takes a decided report off the list, leaving the outcome readable for a moment. */
function finishReport(id, msg) {
  setCardStatus(id, msg, true);
  reports = reports.filter(r => r.id !== id);
  updateReportCounts();
  setTimeout(() => {
    const card = document.getElementById(`card-${id}`);
    if (!card) return;
    const table = card.closest('table');
    card.remove();
    if (!table.querySelector('tbody')) renderView();
  }, 1400);
}

// ── Utilities ──────────────────────────────────────────────────────────────────

function esc(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function timeAgo(iso) {
  const ms    = Date.now() - new Date(iso).getTime();
  const mins  = Math.floor(ms / 60_000);
  const hours = Math.floor(ms / 3_600_000);
  const days  = Math.floor(ms / 86_400_000);
  if (mins  <  1) return 'just now';
  if (mins  < 60) return `${mins}m ago`;
  if (hours < 24) return `${hours}h ago`;
  return `${days}d ago`;
}
