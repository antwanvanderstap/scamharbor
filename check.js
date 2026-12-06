// ── Supabase ──────────────────────────────────────────────────────────────────
// Replace these after creating your Supabase project (Settings → API).
const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';

// Lazy init — keeps the form working even if credentials aren't set yet
let _db = null;
function getDb() {
  if (!_db) _db = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
  return _db;
}

// ── Message types ─────────────────────────────────────────────────────────────
const MESSAGE_TYPES = [
  {
    id:    'sms',
    label: 'Text / SMS',
    icon:  '💬',
    senderLabel: 'Phone number the message came from',
    senderPlaceholder: '+1 555 000 1234',
    senderType: 'tel',
    acceptFiles: 'image/*',
    fileHint: 'Screenshot (JPG, PNG, WEBP)',
    uploadGuide: null
  },
  {
    id:    'email',
    label: 'Email',
    icon:  '📧',
    senderLabel: 'Email address it came from',
    senderPlaceholder: 'sender@example.com',
    senderType: 'email',
    acceptFiles: 'image/*,.eml,.html,.htm',
    fileHint: 'Screenshot, or export the email as .eml / .html',
    uploadGuide: {
      title: 'How to export your email as a file',
      steps: [
        { app: 'Gmail',       instruction: 'Open the email → click ⋮ (More options) → <strong>Download message</strong> → upload the .eml file' },
        { app: 'Outlook',     instruction: 'Open the email → File → <strong>Save As</strong> → save as <em>Outlook Template (.oft)</em> or drag the email to your desktop to get a .msg file' },
        { app: 'Apple Mail',  instruction: 'Select the email → File → <strong>Save As</strong> → Format: Raw Message Source → saves as .eml' },
        { app: 'Thunderbird', instruction: 'Right-click the email → <strong>Save As</strong> → saves as .eml' }
      ]
    }
  },
  {
    id:    'dm',
    label: 'Social media DM',
    icon:  '📱',
    senderLabel: 'Username or handle',
    senderPlaceholder: '@username',
    senderType: 'text',
    acceptFiles: 'image/*',
    fileHint: 'Screenshot (JPG, PNG, WEBP)',
    uploadGuide: null,
    platformSelect: ['Instagram', 'Facebook', 'TikTok', 'X (Twitter)', 'LinkedIn', 'Snapchat', 'YouTube', 'Reddit', 'Other']
  },
  {
    id:    'chat',
    label: 'WhatsApp / Telegram / Signal',
    icon:  '🔒',
    senderLabel: 'Phone number or username',
    senderPlaceholder: '+1 555 000 1234 or @username',
    senderType: 'text',
    acceptFiles: 'image/*',
    fileHint: 'Screenshot (JPG, PNG, WEBP)',
    uploadGuide: null,
    platformSelect: ['WhatsApp', 'Telegram', 'Signal', 'iMessage', 'Other']
  },
  {
    id:    'dating',
    label: 'Dating app',
    icon:  '💝',
    senderLabel: 'Profile name',
    senderPlaceholder: 'Elena, Tony, etc.',
    senderType: 'text',
    acceptFiles: 'image/*',
    fileHint: 'Screenshot (JPG, PNG, WEBP)',
    uploadGuide: null,
    platformSelect: ['Tinder', 'Bumble', 'Hinge', 'Grindr', 'OkCupid', 'Plenty of Fish', 'Other']
  },
  {
    id:    'other',
    label: 'Other',
    icon:  '❓',
    senderLabel: 'Where did this come from?',
    senderPlaceholder: 'e.g. phone call, voicemail, post, flyer…',
    senderType: 'text',
    acceptFiles: 'image/*',
    fileHint: 'Screenshot or photo (JPG, PNG, WEBP)',
    uploadGuide: null
  }
];

const PLATFORMS = ['Instagram','Facebook','WhatsApp','TikTok','X (Twitter)','Discord','Telegram','Signal','LinkedIn','Snapchat','YouTube','Reddit','Email','SMS','Multiple','Other'];

const SUBMIT_CATEGORIES = [
  { name: 'Account takeover',          slug: 'account-takeover' },
  { name: 'Fake business outreach',    slug: 'fake-business-outreach' },
  { name: 'Payment fraud',             slug: 'payment-fraud' },
  { name: 'Support impersonation',     slug: 'support-impersonation' },
  { name: 'Relationship manipulation', slug: 'relationship-manipulation' },
  { name: 'Crypto giveaway scam',      slug: 'crypto-giveaway-scam' }
];

// ── Scam signal detection (mirrors app.js) ────────────────────────────────────
const scamSignals = [
  { label: 'Urgency',             patterns: [/urgent/i, /act now/i, /immediately/i, /within \d+ hours?/i, /expires? (today|soon|tonight)/i, /limited time/i, /last chance/i, /respond (now|immediately|asap)/i, /deadline/i] },
  { label: 'Credential theft',    patterns: [/verification code/i, /one.time (code|password|pin)/i, /\botp\b/i, /send (me |us )?(the )?code/i, /enter (your )?password/i, /confirm (your )?login/i, /share (your )?(code|password|pin)/i] },
  { label: 'Account threat',      patterns: [/account (will be |is |has been )?(suspended|banned|closed|deleted|terminated)/i, /legal action/i, /unauthori[sz]ed access/i, /you have been reported/i] },
  { label: 'Money request',       patterns: [/send (money|funds|payment|cash)/i, /wire transfer/i, /gift card/i, /pay (a |the )?(small |processing |release |handling )?fee/i, /advance (fee|payment)/i, /cryptocurrency/i, /bitcoin/i, /zelle|cashapp|venmo/i] },
  { label: 'Impersonation',       patterns: [/support (team|agent|staff|representative)/i, /customer (care|service|support)/i, /official (account|team|page)/i, /on behalf of/i, /helpdesk/i, /technical (team|support)/i] },
  { label: 'Off-platform pressure', patterns: [/move to (whatsapp|telegram|signal|email)/i, /contact (me|us) (on|via|at|through) (whatsapp|telegram|gmail)/i, /\btext me\b/i, /\bcall me\b/i, /message me on/i] },
  { label: 'Too good to be true', patterns: [/you('ve| have) won/i, /congratulations/i, /you('ve| have) been selected/i, /claim (your )?(prize|reward|winnings|gift)/i, /lottery/i, /giveaway/i, /you are (a )?winner/i] },
  { label: 'Link manipulation',   patterns: [/click (here|this link|below)/i, /bit\.ly|tinyurl|t\.co\//i, /login (here|at this link)/i, /verify (here|your account)/i] },
  { label: 'Personal data request', patterns: [/social security/i, /national insurance/i, /date of birth/i, /mother'?s maiden/i, /bank (account|details|information)/i, /credit card (number|details)/i, /passport (number|details)/i] },
  { label: 'Isolation tactic',    patterns: [/don'?t (tell|mention|share) (this|it) with/i, /keep this (private|between us|confidential|secret)/i, /don'?t contact (the |your )?(police|bank|family|friends)/i] },
  { label: 'Unsolicited contact', patterns: [/who (is this|are you)\?/i, /wrong number/i, /how did you get (my number|this)/i] },
  { label: 'Delivery scam',      patterns: [/package (could not|couldn'?t) be delivered/i, /missed (delivery|package)/i, /reschedule (your |a )?delivery/i, /update (your )?(delivery|shipping) address/i, /redelivery fee/i, /parcel (is |has been )?(held|awaiting|on hold)/i, /\b(usps|fedex|ups|dhl|royal mail)\b.{0,60}(fee|click|link|verify|update|pay)/i, /customs (fee|charge|duty).{0,40}(pay|link|click)/i, /\btracking (number|id)\b.{0,80}(click|link|verify)/i] },
  { label: 'Appearance flattery', patterns: [/you (look|are|seem) (so |very |really )?(cute|beautiful|pretty|handsome|gorgeous|sexy|attractive)/i, /looking (good|great|beautiful|cute|hot|gorgeous)/i, /you'?re (so |very )?(cute|beautiful|pretty|gorgeous)/i, /beautiful (girl|woman|lady|profile|photo|pic)/i] },
  {
    label: 'Predatory financial offer',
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
  { category: 'Account takeover',          signals: ['Credential theft', 'Account threat', 'Impersonation'] },
  { category: 'Payment fraud',             signals: ['Money request', 'Urgency', 'Too good to be true', 'Predatory financial offer'] },
  { category: 'Support impersonation',     signals: ['Impersonation', 'Account threat', 'Delivery scam'] },
  { category: 'Crypto giveaway scam',      signals: ['Too good to be true', 'Money request'] },
  { category: 'Fake business outreach',    signals: ['Off-platform pressure', 'Link manipulation', 'Predatory financial offer'] },
  { category: 'Relationship manipulation', signals: ['Isolation tactic', 'Money request', 'Appearance flattery', 'Unsolicited contact'] }
];

const SIGNAL_WEIGHTS = {
  'Credential theft':          4,
  'Money request':             4,
  'Personal data request':     4,
  'Isolation tactic':          3,
  'Account threat':            3,
  'Predatory financial offer': 3,
  'Delivery scam':             3,
  'Impersonation':             2,
  'Appearance flattery':       2,
  'Urgency':                   1,
  'Off-platform pressure':     1,
  'Too good to be true':       1,
  'Link manipulation':         1,
  'Unsolicited contact':       1
};

function analyseMessage(text) {
  const found = scamSignals
    .filter(({ patterns }) => patterns.some((rx) => rx.test(text)))
    .map(({ label }) => label);

  if (!found.length) return { risk: 'low', signals: [], category: null, score: 0 };

  const score = found.reduce((sum, label) => sum + (SIGNAL_WEIGHTS[label] ?? 1), 0);
  const risk  = score >= 6 ? 'high' : score >= 2 ? 'medium' : 'low';

  let category = null, bestScore = 0;
  for (const { category: cat, signals } of categoryGuess) {
    const s = signals.filter(sig => found.includes(sig)).length;
    if (s > bestScore) { bestScore = s; category = cat; }
  }

  return { risk, signals: found, category, score };
}

// ── IOC extraction ─────────────────────────────────────────────────────────────
function extractIOCs(text) {
  const urls    = [...new Set([...text.matchAll(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi)].map(m => m[0].replace(/[.,;:!?)]+$/, '')))];
  const emails  = [...new Set([...text.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map(m => m[0]))];
  const ips     = [...new Set([...text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)].map(m => m[0]))];
  const phones  = [...new Set([...text.matchAll(/(?:\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}/g)].map(m => m[0]))];
  const domains = [...new Set(urls.map(u => { try { return new URL(u).hostname; } catch { return null; } }).filter(Boolean))];
  return { urls, emails, ips, phones, domains };
}

async function enrichIOCs(iocs, resultEl) {
  if (!iocs.urls.length && !iocs.domains.length) return;

  const enrichSection = resultEl.querySelector('#ioc-enrich');
  if (!enrichSection) return;
  enrichSection.innerHTML = `<p class="enrich-loading">Checking URLs against URLhaus threat database…</p>`;

  try {
    const { data, error } = await getDb().functions.invoke('enrich-iocs', {
      body: { urls: iocs.urls, hosts: iocs.domains }
    });
    if (error) throw error;

    const threats = [
      ...(data.urls  || []).filter(r => r.status === 'threat'),
      ...(data.hosts || []).filter(r => r.status === 'threat')
    ];

    if (!threats.length) {
      enrichSection.innerHTML = `
        <p class="enrich-label">IOC enrichment — URLhaus</p>
        <p class="enrich-clean">No matches found in URLhaus database for the URLs in this message.</p>`;
      return;
    }

    enrichSection.innerHTML = `
      <p class="enrich-label">IOC enrichment — URLhaus</p>
      <p class="enrich-warn">⚠ ${threats.length} indicator${threats.length > 1 ? 's' : ''} matched known threat database entries:</p>
      <ul class="enrich-list">
        ${threats.map(t => `
          <li>
            <code class="enrich-ioc">${escapeHtml('url' in t ? t.url : t.host)}</code>
            <span class="badge high">${escapeHtml(t.threat || 'threat')}</span>
            ${safeHttpUrl(t.reference) ? `<a href="${escapeHtml(safeHttpUrl(t.reference))}" target="_blank" rel="noopener" class="enrich-ref">URLhaus ↗</a>` : ''}
          </li>`).join('')}
      </ul>`;
  } catch {
    enrichSection.innerHTML = `<p class="enrich-clean">URLhaus enrichment unavailable — deploy the enrich-iocs edge function to enable this.</p>`;
  }
}

// ── .eml parser ───────────────────────────────────────────────────────────────
// Real emails are usually multipart, often nested, with bodies encoded as
// base64 or quoted-printable. Everything below turns that into readable text.

function decodeBytes(bytes, charset) {
  try { return new TextDecoder(charset || 'utf-8').decode(bytes); }
  catch { return new TextDecoder('utf-8').decode(bytes); }
}

function decodeBase64(str, charset) {
  try {
    const bin = atob(str.replace(/[^A-Za-z0-9+/]/g, ''));
    return decodeBytes(Uint8Array.from(bin, c => c.charCodeAt(0)), charset);
  } catch { return ''; }
}

function decodeQuotedPrintable(str, charset) {
  const s = str.replace(/=[ \t]*\n/g, '');
  const bytes = [];
  const encoder = new TextEncoder();
  for (let i = 0; i < s.length; i++) {
    const hex = s[i] === '=' ? s.slice(i + 1, i + 3) : '';
    if (/^[0-9A-Fa-f]{2}$/.test(hex)) { bytes.push(parseInt(hex, 16)); i += 2; }
    else if (s.charCodeAt(i) < 128) bytes.push(s.charCodeAt(i));
    else bytes.push(...encoder.encode(s[i]));
  }
  return decodeBytes(Uint8Array.from(bytes), charset);
}

// Header values like =?UTF-8?B?...?= (RFC 2047)
function decodeHeaderValue(value) {
  return value
    .replace(/(\?=)\s+(=\?)/g, '$1$2')
    .replace(/=\?([^?]+)\?([bBqQ])\?([^?]*)\?=/g, (_, charset, kind, text) =>
      kind.toLowerCase() === 'b'
        ? decodeBase64(text, charset)
        : decodeQuotedPrintable(text.replace(/_/g, ' '), charset));
}

// DOMParser builds an inert document: unlike innerHTML on a live element it
// never runs scripts or event handlers and never loads images from the email.
function htmlToText(html) {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  doc.querySelectorAll('script, style, head, noscript, template').forEach(el => el.remove());
  // Keep link targets: the visible text of a scam link rarely shows where it goes
  doc.querySelectorAll('a[href]').forEach(a => {
    const href = a.getAttribute('href').trim();
    if (/^https?:\/\//i.test(href) && !a.textContent.includes(href)) a.append(` (${href}) `);
  });
  doc.querySelectorAll('br, p, div, tr, li, h1, h2, h3, h4').forEach(el => el.append('\n'));
  return (doc.body?.textContent ?? '')
    .replace(/[ \t ​‌‍﻿]+/g, ' ')
    .replace(/ ?\n ?/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function splitEntity(raw) {
  let head = '', body = raw;
  if (raw.startsWith('\n')) {
    body = raw.slice(1);
  } else {
    const idx = raw.indexOf('\n\n');
    if (idx !== -1) { head = raw.slice(0, idx); body = raw.slice(idx + 2); }
    else if (/^[A-Za-z-]+:/.test(raw)) { head = raw; body = ''; }
  }
  head = head.replace(/\n[ \t]+/g, ' ');
  const header = (name) => head.match(new RegExp(`^${name}:[ \\t]*(.*)$`, 'im'))?.[1].trim() ?? '';
  return { header, body };
}

function collectEmailText(raw, out, depth) {
  const { header, body } = splitEntity(raw);
  const contentType = header('Content-Type') || 'text/plain';
  const type = contentType.split(';')[0].trim().toLowerCase();
  const param = (name) => {
    const m = contentType.match(new RegExp(`${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'i'));
    return m ? (m[1] ?? m[2]) : '';
  };

  if (type.startsWith('multipart/')) {
    const boundary = param('boundary');
    if (!boundary || depth > 5) return;
    for (const part of ('\n' + body).split('\n--' + boundary).slice(1)) {
      if (part.startsWith('--')) break;               // closing boundary
      const lineEnd = part.indexOf('\n');
      if (lineEnd !== -1) collectEmailText(part.slice(lineEnd + 1), out, depth + 1);
    }
    return;
  }

  if (type !== 'text/plain' && type !== 'text/html') return;
  if (/^attachment/i.test(header('Content-Disposition'))) return;

  const encoding = header('Content-Transfer-Encoding').toLowerCase();
  const charset = param('charset');
  let text = encoding === 'base64' ? decodeBase64(body, charset)
           : encoding === 'quoted-printable' ? decodeQuotedPrintable(body, charset)
           : body;
  if (type === 'text/html') text = htmlToText(text);
  text = text.trim();
  if (text) out[type === 'text/html' ? 'html' : 'plain'].push(text);
}

function parseEml(content) {
  const raw = content.replace(/\r\n?/g, '\n');
  const { header } = splitEntity(raw);
  const out = { plain: [], html: [] };
  collectEmailText(raw, out, 0);

  // Many emails carry a near-empty plain part ("view this in a browser") next
  // to the real HTML body, so only prefer plain text when it has substance.
  const plain = out.plain.join('\n\n');
  const html  = out.html.join('\n\n');
  return {
    from:    decodeHeaderValue(header('From')),
    subject: decodeHeaderValue(header('Subject')),
    body:    plain.length >= 40 || plain.length >= html.length ? plain : html
  };
}

// ── State ─────────────────────────────────────────────────────────────────────
let selectedType  = null;
let uploadedFile  = null;
let parsedEmlData = null;

// ── DOM refs ──────────────────────────────────────────────────────────────────
const stepSender      = document.getElementById('step-sender');
const stepContent     = document.getElementById('step-content');
const stepAction      = document.getElementById('step-action');
const senderFields    = document.getElementById('sender-fields');
const uploadGuide     = document.getElementById('upload-guide');
const dropZone        = document.getElementById('drop-zone');
const fileInput       = document.getElementById('file-input');
const dropPrompt      = document.getElementById('drop-prompt');
const dropHint        = document.getElementById('drop-hint');
const filePreviewWrap = document.getElementById('file-preview-wrap');
const filePreviewImg  = document.getElementById('file-preview-img');
const filePreviewName = document.getElementById('file-preview-name');
const removeFileBtn   = document.getElementById('remove-file-btn');
const filePrivacyNote = document.getElementById('file-privacy-note');
const messageInput    = document.getElementById('message-input');
const analyseBtn      = document.getElementById('analyse-btn');
const clearBtn        = document.getElementById('clear-btn');
const checkResult     = document.getElementById('check-result');

// ── Step 1: Render type cards ─────────────────────────────────────────────────
const typeGrid = document.getElementById('type-grid');
typeGrid.innerHTML = MESSAGE_TYPES.map(t => `
  <label class="type-card" data-type="${t.id}">
    <input type="radio" name="message-type" value="${t.id}" class="sr-only" />
    <span class="type-icon" aria-hidden="true">${t.icon}</span>
    <span class="type-name">${t.label}</span>
  </label>
`).join('');

typeGrid.addEventListener('change', (e) => {
  const type = MESSAGE_TYPES.find(t => t.id === e.target.value);
  if (!type) return;
  selectedType = type;

  // Highlight selected card
  typeGrid.querySelectorAll('.type-card').forEach(c => c.classList.remove('selected'));
  typeGrid.querySelector(`[data-type="${type.id}"]`).classList.add('selected');

  renderSenderFields(type);
  renderContentStep(type);
  [stepSender, stepContent, stepAction].forEach(s => s.classList.remove('hidden'));
  stepSender.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
});

// ── Step 2: Sender fields ─────────────────────────────────────────────────────
function renderSenderFields(type) {
  let html = '';

  if (type.platformSelect) {
    html += `
      <label class="submit-label">
        Platform
        <select id="sender-platform" class="submit-select">
          <option value="">Select platform</option>
          ${type.platformSelect.map(p => `<option value="${p}">${p}</option>`).join('')}
        </select>
      </label>`;
  }

  html += `
    <label class="submit-label" style="margin-top:${type.platformSelect ? '0.75rem' : '0'}">
      ${type.senderLabel}
      <input
        id="sender-value"
        class="submit-input"
        type="${type.senderType}"
        placeholder="${type.senderPlaceholder}"
      />
    </label>`;

  if (type.id === 'email') {
    html += `
      <label class="submit-label" style="margin-top:0.75rem">
        Subject line
        <input id="sender-subject" class="submit-input" type="text" placeholder="Email subject" />
      </label>`;
  }

  senderFields.innerHTML = html;
}

// ── Step 3: Content / file upload ─────────────────────────────────────────────
function renderContentStep(type) {
  fileInput.accept = type.acceptFiles;
  dropHint.textContent = type.fileHint + ' — stays in your browser, never uploaded until you submit';

  if (type.uploadGuide) {
    uploadGuide.classList.remove('hidden');
    uploadGuide.innerHTML = `
      <p class="upload-guide-title">${type.uploadGuide.title}</p>
      <ul class="upload-guide-list">
        ${type.uploadGuide.steps.map(s => `
          <li><strong>${s.app}:</strong> ${s.instruction}</li>
        `).join('')}
      </ul>
    `;
  } else {
    uploadGuide.classList.add('hidden');
  }

  clearFile();
  messageInput.value = '';
}

// ── File handling ─────────────────────────────────────────────────────────────
function loadFile(file) {
  if (!file) return;
  uploadedFile  = file;
  parsedEmlData = null;

  const isImage = file.type.startsWith('image/');
  const fileName = file.name.toLowerCase();
  const isEml   = fileName.endsWith('.eml');
  const isHtml  = fileName.endsWith('.html') || fileName.endsWith('.htm');

  dropPrompt.classList.add('hidden');
  filePreviewWrap.classList.remove('hidden');
  dropZone.classList.add('has-image');

  if (isImage) {
    const url = URL.createObjectURL(file);
    filePreviewImg.src = url;
    filePreviewImg.onload = () => URL.revokeObjectURL(url);
    filePreviewImg.classList.remove('hidden');
    filePreviewName.classList.add('hidden');
    filePrivacyNote.textContent = 'Tip: if the screenshot contains phone numbers, names, or email addresses, consider cropping those out before submitting.';
    filePrivacyNote.classList.remove('privacy-note--warn');
  } else {
    filePreviewImg.classList.add('hidden');
    filePreviewName.classList.remove('hidden');
    filePreviewName.textContent = `📄 ${file.name}`;

    const reader = new FileReader();
    reader.onload = (e) => {
      const content = e.target.result;
      let text = '';
      let source = 'File';
      if (isEml) {
        parsedEmlData = parseEml(content);
        source = `Email from ${parsedEmlData.from || 'an unknown sender'}`;
        text = [
          parsedEmlData.subject ? `Subject: ${parsedEmlData.subject}` : '',
          parsedEmlData.body
        ].filter(Boolean).join('\n\n');
        if (!parsedEmlData.body) text = '';
      } else if (isHtml) {
        source = 'HTML email';
        text = htmlToText(content);
      }

      if (!text) {
        filePrivacyNote.textContent = "We couldn't read any text from this file. Please copy the words of the message and paste them into the box below.";
        filePrivacyNote.classList.add('privacy-note--warn');
      } else {
        if (!messageInput.value.trim()) messageInput.value = text;
        filePrivacyNote.textContent = `${source} read. The text is in the box below, ready to analyse.`;
        filePrivacyNote.classList.remove('privacy-note--warn');
      }
    };
    reader.readAsText(file);
  }
}

function clearFile() {
  uploadedFile  = null;
  parsedEmlData = null;
  fileInput.value = '';
  filePreviewImg.src = '';
  filePreviewImg.classList.remove('hidden');
  filePreviewName.classList.add('hidden');
  filePreviewName.textContent = '';
  dropPrompt.classList.remove('hidden');
  filePreviewWrap.classList.add('hidden');
  dropZone.classList.remove('has-image', 'drag-over');
  filePrivacyNote.textContent = '';
  filePrivacyNote.classList.remove('privacy-note--warn');
}

dropZone.addEventListener('click', (e) => { if (e.target !== removeFileBtn) fileInput.click(); });
dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', (e) => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over'); });
dropZone.addEventListener('drop', (e) => { e.preventDefault(); dropZone.classList.remove('drag-over'); loadFile(e.dataTransfer.files[0]); });
removeFileBtn.addEventListener('click', (e) => { e.stopPropagation(); clearFile(); });

// ── HTML escaping ─────────────────────────────────────────────────────────────
// Anything derived from the pasted message — including the AI's reply, which a
// scammer can try to steer — must be escaped before it goes into innerHTML.
function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHttpUrl(value) {
  try {
    const u = new URL(value);
    return u.protocol === 'https:' || u.protocol === 'http:' ? u.href : null;
  } catch { return null; }
}

// ── AI escalation (analyse-message edge function) ─────────────────────────────
// The browser rules answer first. Only messages they can't call "high" are sent
// for an AI second opinion, after personal details are replaced with placeholders.

const AI_MIN_CHARS = 15;

function shouldAskAi(regexResult, text) {
  return text.trim().length >= AI_MIN_CHARS && regexResult.risk !== 'high';
}

function redactForAi(text) {
  return String(text)
    .slice(0, 4000)
    .replace(/(https?:\/\/[^\s?#]+)[?#][^\s]*/gi, '$1?[QUERY]')
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[EMAIL]')
    .replace(/\b\d{3}-\d{2}-\d{4}\b/g, '[SSN]')
    .replace(/\b\d(?:[ -]?\d){12,18}\b/g, '[CARD_NUMBER]')
    .replace(/(?:\+?\d{1,3}[\s.-]?)?(?:\(\d{3}\)|\b\d{3})[\s.-]?\d{3}[\s.-]?\d{4}\b/g, '[PHONE]')
    .replace(/\b(code|otp|pin|passcode)(\s*(?:is|:)?\s*)\d{4,8}\b/gi, '$1$2[CODE]')
    .replace(/(?<![$£€\d.,])\b\d{6,8}\b(?![.,]\d)/g, '[CODE]')
    .replace(/\b([Hh]i|[Hh]ello|[Hh]ey|[Dd]ear)\s+((?:Mr|Mrs|Ms|Dr)\.?\s+)?[A-Z][a-z]+(\s+[A-Z][a-z]+)?/g, '$1 [NAME]');
}

// Indicators are sent separately (never to the AI) so the server can match them
// against the curated known_observables list.
function observablesFor(text, senderValue) {
  const iocs = extractIOCs(text);
  const phones = [...iocs.phones];
  const emails = [...iocs.emails];
  const domains = [...iocs.domains];
  const sender = (senderValue || '').trim();
  if (sender.includes('@') && /\.[a-z]{2,}$/i.test(sender)) {
    emails.push(sender);
    domains.push(sender.split('@').pop());
  } else if (/\d{7,}/.test(sender.replace(/\D/g, ''))) {
    phones.push(sender);
  }
  const uniq = (a) => [...new Set(a.map(v => v.toLowerCase()))].slice(0, 10);
  return { phones: uniq(phones), emails: uniq(emails), domains: uniq(domains), urls: uniq(iocs.urls) };
}

async function cacheKeyFor(payload) {
  const raw = JSON.stringify([payload.messageType, payload.platform, payload.text.toLowerCase().replace(/\s+/g, ' ')]);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return 'sh-ai-' + Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}

async function analyseWithClaude(text, messageType) {
  const senderValue = document.getElementById('sender-value')?.value ?? '';
  const payload = {
    text: redactForAi(text),
    messageType,
    platform: document.getElementById('sender-platform')?.value || null,
    observables: observablesFor(text, senderValue)
  };

  let key = null;
  try {
    key = await cacheKeyFor(payload);
    const hit = sessionStorage.getItem(key);
    if (hit) return JSON.parse(hit);
  } catch { /* storage unavailable — continue without cache */ }

  const { data, error } = await getDb().functions.invoke('analyse-message', { body: payload });
  if (error) {
    let code = 'ai_unavailable';
    try { code = (await error.context?.json())?.error ?? code; } catch { /* keep default */ }
    throw new Error(code);
  }

  try { if (key) sessionStorage.setItem(key, JSON.stringify(data)); } catch { /* ignore */ }
  return data;
}

// ── Analyse ───────────────────────────────────────────────────────────────────
analyseBtn.addEventListener('click', async () => {
  const text      = messageInput.value;
  const hasFile   = !!uploadedFile;
  const imageOnly = hasFile && !text.trim() && uploadedFile?.type.startsWith('image/');

  // Nothing to check must never read as "Looks okay"
  if (!text.trim() && !hasFile) {
    messageInput.focus();
    return;
  }

  const regexResult = !text.trim()
    ? { risk: 'inconclusive', signals: [], category: null, score: 0 }
    : analyseMessage(text);

  // Show regex result immediately so there's no blank wait
  renderResult(regexResult.risk, regexResult.signals, regexResult.category, text, imageOnly, null);
  clearBtn.classList.remove('hidden');
  checkResult.scrollIntoView({ behavior: 'smooth', block: 'nearest' });

  // Ask the AI only when the local rules can't call it high risk on their own
  if (!imageOnly && shouldAskAi(regexResult, text)) {
    showAiPending();
    analyseBtn.disabled = true;
    try {
      const aiResult = await analyseWithClaude(text, selectedType?.id ?? null);
      updateResultWithAi(aiResult);
    } catch (err) {
      showAiFailed(err?.message);
    } finally {
      analyseBtn.disabled = false;
    }
  }
});

clearBtn.addEventListener('click', () => {
  messageInput.value = '';
  clearFile();
  checkResult.classList.add('hidden');
  checkResult.innerHTML = '';
  clearBtn.classList.add('hidden');
  // Reset type selection
  selectedType = null;
  typeGrid.querySelectorAll('.type-card').forEach(c => c.classList.remove('selected'));
  typeGrid.querySelectorAll('input[type="radio"]').forEach(r => r.checked = false);
  [stepSender, stepContent, stepAction].forEach(s => s.classList.add('hidden'));
  window.scrollTo({ top: 0, behavior: 'smooth' });
});

// ── AI result helpers ─────────────────────────────────────────────────────────
function showAiPending() {
  const el = document.getElementById('ai-analysis');
  if (el) el.innerHTML = `<p class="ai-pending">Analysing with AI <span class="ai-dots">…</span></p>`;
}

function showAiFailed(code) {
  const el = document.getElementById('ai-analysis');
  if (!el) return;
  const messages = {
    rate_limited: 'Lots of checks from your connection right now. Please try again in a few minutes.',
    daily_limit:  'Our deeper AI check is resting for today. The pattern check above still applies.'
  };
  const msg = messages[code] ?? "We couldn't run the deeper AI check this time, but the pattern check above still applies.";
  el.innerHTML = `<p class="ai-unavailable">${escapeHtml(msg)}</p>`;
}

function updateResultWithAi(ai) {
  const el = document.getElementById('ai-analysis');
  if (!el) return;

  const riskClass = { high: 'risk-high', medium: 'risk-medium', low: 'risk-low' }[ai.risk] ?? '';
  const confLabel = { high: 'High confidence', medium: 'Medium confidence', low: 'Low confidence' }[ai.confidence] ?? '';
  const signalHTML = ai.signals?.length
    ? ai.signals.map(s => `<span class="badge">${escapeHtml(s)}</span>`).join('')
    : `<span class="badge">None detected</span>`;
  const list = (items) => `<ul class="ai-list">${items.map(i => `<li>${escapeHtml(i)}</li>`).join('')}</ul>`;

  el.innerHTML = `
    <div class="ai-result">
      <p class="eyebrow">AI analysis <span class="ai-badge">Claude</span></p>
      <p class="ai-risk ${riskClass}">${escapeHtml({ high: 'High risk', medium: 'Watch closely', low: 'Looks okay' }[ai.risk] ?? ai.risk)}</p>
      <p class="ai-reasoning">${escapeHtml(ai.reasoning)}</p>
      ${ai.signals?.length ? `<div class="report-tags" style="margin-top:0.5rem">${signalHTML}</div>` : ''}
      ${ai.red_flags?.length ? `<p class="result-row-label" style="margin-top:0.75rem">Warning signs</p>${list(ai.red_flags)}` : ''}
      <p class="ai-confidence">${escapeHtml(confLabel)}</p>
      <p class="ai-disclaimer">AI can be wrong. When money or your accounts are involved, always check with the company directly using a number or app you trust.</p>
    </div>`;

  // Replace the generic advice with the AI's specific next steps
  if (ai.next_steps?.length) {
    const action = checkResult.querySelector('.result-action');
    if (action) action.innerHTML = `<strong>What to do next</strong>${list(ai.next_steps)}`;
  }

  // Upgrade the risk banner if Claude rates it higher than regex did
  const riskOrder = { low: 0, medium: 1, high: 2 };
  const currentRisk = checkResult.querySelector('.result-risk')?.dataset.risk ?? 'low';
  if ((riskOrder[ai.risk] ?? 0) > (riskOrder[currentRisk] ?? 0)) {
    const banner = checkResult.querySelector('.result-risk');
    if (banner) {
      banner.className = `result-risk ${riskClass}`;
      banner.dataset.risk = ai.risk;
      const labels    = { high: 'High risk', medium: 'Watch closely', low: 'Looks okay' };
      const summaries = {
        high:   'This message contains several warning signs common in scams. Do not act on it, click any links, or share personal information.',
        medium: 'This message shows patterns that scammers commonly use. Pause and verify independently before responding.',
        low:    'No clear scam signals were detected, but always stay cautious with unexpected messages.'
      };
      banner.querySelector('.result-risk-label').textContent  = labels[ai.risk];
      banner.querySelector('.result-summary').textContent     = summaries[ai.risk];
      banner.querySelector('.eyebrow').textContent            = 'Risk assessment';
    }
    // The rules said "low", so the page offered a "still feels off?" prompt.
    // After an AI upgrade that wording contradicts the result.
    const override = checkResult.querySelector('.result-override');
    if (override) {
      override.querySelector('p').textContent = 'Help warn others by reporting this message.';
      override.querySelector('#override-btn').textContent = 'Report it';
    }
  }
}

// ── Render result ─────────────────────────────────────────────────────────────
function renderResult(risk, signals, category, text, imageOnly, _unused) {
  const riskLabels = { high: 'High risk', medium: 'Watch closely', low: 'Looks okay', inconclusive: 'Cannot assess yet' };
  const riskClasses = { high: 'risk-high', medium: 'risk-medium', low: 'risk-low', inconclusive: 'risk-inconclusive' };
  const riskSummaries = {
    high:         'This message contains several warning signs common in scams. Do not act on it, click any links, or share personal information.',
    medium:       'This message shows patterns that scammers commonly use. Pause and verify independently before responding.',
    low:          'No clear scam signals were detected, but always stay cautious with unexpected messages.',
    inconclusive: 'A file was uploaded but there is no message text to check. Paste the words of the message into the text box to get an assessment.'
  };

  const signalHTML = signals.length
    ? signals.map(s => `<span class="badge">${s}</span>`).join('')
    : `<span class="badge">None detected</span>`;

  const imageNote = imageOnly ? `
    <div class="result-row result-row--prompt">
      <p class="result-row-label">Next step</p>
      <p class="result-summary" style="margin:0">Paste the text from the screenshot into the message box above — even a few lines is enough for the checker to identify red flags.</p>
    </div>` : '';

  const platformOptions = PLATFORMS.map(p => `<option value="${p}">${p}</option>`).join('');
  const categoryOptions = SUBMIT_CATEGORIES.map(c =>
    `<option value="${c.slug}" ${category === c.name ? 'selected' : ''}>${c.name}</option>`
  ).join('');

  const submitSection = risk === 'low' ? '' : `
    <div class="submit-section" id="submit-section">
      <p class="eyebrow">Report to community</p>
      <p class="result-row-label" style="margin:0 0 0.8rem">Help warn others by submitting this. It goes into a moderation queue and is only published after review.</p>
      <div class="submit-fields">
        <label class="submit-label">
          Title
          <input id="submit-title" class="submit-input" type="text" maxlength="255" placeholder="Brief description of the scam" />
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
          <span>Share anonymised indicators with MISP threat intelligence feeds — personal data removed before sharing</span>
        </label>
      </div>
      <button id="submit-report-btn" class="button button-primary" type="button">Submit report</button>
      <div id="submit-status" aria-live="polite"></div>
    </div>`;

  checkResult.classList.remove('hidden');
  checkResult.innerHTML = `
    <div class="result-risk ${riskClasses[risk]}" data-risk="${risk}">
      <p class="eyebrow">Quick assessment</p>
      <p class="result-risk-label">${riskLabels[risk]}</p>
      <p class="result-summary">${riskSummaries[risk]}</p>
    </div>
    <div id="ai-analysis" class="ai-analysis"></div>
    ${imageNote}
    ${category ? `<div class="result-row"><p class="result-row-label">Possible type</p><span class="pill">${category}</span></div>` : ''}
    <div class="result-row">
      <p class="result-row-label">Pattern signals found</p>
      <div class="report-tags">${signalHTML}</div>
    </div>
    <div class="result-action">
      <strong>What to do next</strong>
      <p>Stop responding. Do not click any links or share codes. Verify through the official platform or organisation directly. If money or personal data was already shared, contact your bank and report the incident.</p>
    </div>
    <div id="ioc-enrich" class="ioc-enrich"></div>
    ${submitSection}
    ${risk === 'low' ? `
      <div class="result-override">
        <p>Something still feels off even though no signals were detected?</p>
        <button id="override-btn" class="button button-secondary" type="button">Report it anyway</button>
      </div>` : ''}
  `;

  if (text.trim()) {
    const iocs = extractIOCs(text);
    enrichIOCs(iocs, checkResult);
  }

  if (risk !== 'low') {
    document.getElementById('submit-report-btn')
      .addEventListener('click', () => handleSubmit(text, signals));
  } else {
    document.getElementById('override-btn').addEventListener('click', () => {
      document.getElementById('override-btn').closest('.result-override').remove();
      const platformOptions = PLATFORMS.map(p => `<option value="${p}">${p}</option>`).join('');
      const categoryOptions = SUBMIT_CATEGORIES.map(c => `<option value="${c.slug}">${c.name}</option>`).join('');
      const section = document.createElement('div');
      section.className = 'submit-section';
      section.id = 'submit-section';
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
      checkResult.appendChild(section);
      document.getElementById('submit-report-btn')
        .addEventListener('click', () => handleSubmit(text, []));
    });
  }
}

// ── Submit to Supabase ────────────────────────────────────────────────────────
async function handleSubmit(messageText, detectedSignals) {
  const statusEl       = document.getElementById('submit-status');
  const submitBtn      = document.getElementById('submit-report-btn');
  const title          = document.getElementById('submit-title').value.trim();
  const platform       = document.getElementById('submit-platform').value;
  const categorySlug   = document.getElementById('submit-category').value;
  const shareCommunity = document.getElementById('share-community').checked;
  const shareMisp      = document.getElementById('share-misp').checked;

  if (!title) {
    statusEl.innerHTML = `<p class="submit-error">Please add a title before submitting.</p>`;
    document.getElementById('submit-title').focus();
    return;
  }
  if (!shareCommunity && !shareMisp) {
    statusEl.innerHTML = `<p class="submit-error">Please select at least one sharing option.</p>`;
    return;
  }

  // Determine platform from sender selection if not overridden
  const senderPlatform = document.getElementById('sender-platform')?.value;
  const effectivePlatform = platform || senderPlatform || selectedType?.label || null;

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting…';
  statusEl.innerHTML = '';

  try {
    const categoryId = await categoryIdFromSlug(categorySlug);
    const { data: reportId, error: rpcError } = await getDb()
      .rpc('submit_report', {
        p_title:           title,
        p_message_text:    messageText || null,
        p_platform:        effectivePlatform,
        p_category_id:     categoryId,
        p_share_community: shareCommunity,
        p_share_misp:      shareMisp,
        p_consent_at:      new Date().toISOString(),
        p_signals:         detectedSignals
      });

    if (rpcError) throw rpcError;

    // Extract and store atomic IOCs
    if (messageText) {
      const iocs = extractIOCs(messageText);
      const rows = [
        ...iocs.urls.map(v    => ({ report_id: reportId, type: 'url',    value: v, context: 'auto-extracted' })),
        ...iocs.domains.map(v => ({ report_id: reportId, type: 'domain', value: v, context: 'auto-extracted' })),
        ...iocs.emails.map(v  => ({ report_id: reportId, type: 'email',  value: v, context: 'auto-extracted' })),
        ...iocs.phones.map(v  => ({ report_id: reportId, type: 'phone',  value: v, context: 'auto-extracted' })),
        ...iocs.ips.map(v     => ({ report_id: reportId, type: 'ip',     value: v, context: 'auto-extracted' })),
      ];
      if (rows.length) await getDb().from('attributes').insert(rows);
    }

    if (uploadedFile && uploadedFile.type.startsWith('image/')) {
      const ext  = uploadedFile.name.split('.').pop();
      const path = `${reportId}/${crypto.randomUUID()}.${ext}`;
      const { error: uploadError } = await getDb().storage
        .from('screenshots')
        .upload(path, uploadedFile, { cacheControl: '3600', upsert: false });
      if (uploadError) throw uploadError;
      await getDb().from('report_media').insert({ report_id: reportId, storage_path: path });
    }

    statusEl.innerHTML = `<p class="submit-success">Thank you — your report is in the moderation queue and will be reviewed before being published.</p>`;
    submitBtn.textContent = 'Submitted';

  } catch (err) {
    console.error('Submit error:', err);
    statusEl.innerHTML = `<p class="submit-error">Something went wrong. Please try again.</p>`;
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit report';
  }
}

async function categoryIdFromSlug(slug) {
  if (!slug) return null;
  const { data } = await getDb().from('categories').select('id').eq('slug', slug).single();
  return data?.id ?? null;
}
