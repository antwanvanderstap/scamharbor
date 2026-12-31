// ── Supabase ──────────────────────────────────────────────────────────────────
// Replace these after creating your Supabase project (Settings → API).
const SUPABASE_URL      = 'https://fahdvfrhwgyymmzhrmay.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZhaGR2ZnJod2d5eW1temhybWF5Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzU1OTcwMjcsImV4cCI6MjA5MTE3MzAyN30.69apD0eJ4Yw6hD925kLWL_V1MRSr6JdslYy05bj9GeE';

// Cloudflare Turnstile, the "I'm a human" check on the report form. This key is
// public; its secret half lives in Supabase as TURNSTILE_SECRET_KEY.
const TURNSTILE_SITE_KEY = '0x4AAAAAAHC7qvEMO2VcjZ6A';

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
    icon:  '<path d="M4 5h16v11H9l-5 4z"/>',
    senderLabel: 'Phone number the message came from',
    senderPlaceholder: '+1 555 000 1234',
    senderType: 'tel',
    acceptFiles: 'image/*,application/pdf,.pdf',
    fileHint: 'Screenshot (JPG, PNG, WEBP) or PDF',
    uploadGuide: null
  },
  {
    id:    'email',
    label: 'Email',
    icon:  '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/>',
    senderLabel: 'Email address it came from',
    senderPlaceholder: 'sender@example.com',
    senderType: 'email',
    acceptFiles: 'image/*,application/pdf,.pdf,.eml,.html,.htm',
    fileHint: 'Screenshot, PDF, or export the email as .eml / .html',
    uploadGuide: {
      title: 'How to export your email as a file',
      steps: [
        { app: 'Gmail',       instruction: 'Open the email → click ⋮ (More options) → <strong>Download message</strong> → upload the .eml file' },
        { app: 'Outlook (new version or website)', instruction: 'Open the email → click ⋯ (More actions) → <strong>Save as</strong> → if asked, choose <em>EML</em> → upload the .eml file' },
        { app: 'Outlook (classic, with a File menu)', instruction: 'Open the email → File → <strong>Save As</strong> → set “Save as type” to <em>HTML</em> → upload the .htm file. Outlook Template (.oft) and Outlook Message (.msg) files won’t work here' },
        { app: 'Apple Mail',  instruction: 'Select the email → File → <strong>Save As</strong> → Format: Raw Message Source → saves as .eml' },
        { app: 'Thunderbird', instruction: 'Right-click the email → <strong>Save As</strong> → saves as .eml' }
      ]
    }
  },
  {
    id:    'dm',
    label: 'Social media DM',
    icon:  '<rect x="7" y="2.5" width="10" height="19" rx="2"/><path d="M11 18h2"/>',
    senderLabel: 'Username or handle',
    senderPlaceholder: '@username',
    senderType: 'text',
    acceptFiles: 'image/*,application/pdf,.pdf',
    fileHint: 'Screenshot (JPG, PNG, WEBP) or PDF',
    uploadGuide: null,
    platformSelect: ['Instagram', 'Facebook', 'TikTok', 'X (Twitter)', 'LinkedIn', 'Snapchat', 'YouTube', 'Reddit', 'Other']
  },
  {
    id:    'chat',
    label: 'WhatsApp / Telegram / Signal',
    icon:  '<path d="M3 5h12v8H8l-5 4z"/><path d="M18 9h3v11l-4-3h-6v-1"/>',
    senderLabel: 'Phone number or username',
    senderPlaceholder: '+1 555 000 1234 or @username',
    senderType: 'text',
    acceptFiles: 'image/*,application/pdf,.pdf',
    fileHint: 'Screenshot (JPG, PNG, WEBP) or PDF',
    uploadGuide: null,
    platformSelect: ['WhatsApp', 'Telegram', 'Signal', 'iMessage', 'Other']
  },
  {
    id:    'dating',
    label: 'Dating app',
    icon:  '<path d="M12 20 4.5 12.5a4.6 4.6 0 0 1 6.5-6.5l1 1 1-1a4.6 4.6 0 0 1 6.5 6.5z"/>',
    senderLabel: 'Profile name',
    senderPlaceholder: 'Elena, Tony, etc.',
    senderType: 'text',
    acceptFiles: 'image/*,application/pdf,.pdf',
    fileHint: 'Screenshot (JPG, PNG, WEBP) or PDF',
    uploadGuide: null,
    platformSelect: ['Tinder', 'Bumble', 'Hinge', 'Grindr', 'OkCupid', 'Plenty of Fish', 'Other']
  },
  {
    id:    'other',
    label: 'Other',
    icon:  '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.3-1 .8-1 1.7"/><path d="M12 16.5v.1"/>',
    senderLabel: 'Where did this come from?',
    senderPlaceholder: 'e.g. phone call, voicemail, post, flyer…',
    senderType: 'text',
    acceptFiles: 'image/*,application/pdf,.pdf',
    fileHint: 'Screenshot, photo (JPG, PNG, WEBP) or PDF',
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
  'Misrepresented attachment': 6,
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
// A bare run of digits can be a phone number, but also a tracking number, an
// order reference or a code. The words just before it decide: after "call",
// "text", "WhatsApp" and the like any plausible length counts; with no such
// word only 10 or 11 digits do, and never straight after "tracking", "order",
// "code" and similar. Whichever kind of word sits closest to the number wins.
const PHONE_CUE     = /\b(?:call|text|txt|sms|phone|tel|telephone|mobile|cell|whats\s?app|telegram|signal|viber|dial|ring|contact|reach|msg|message)\b/gi;
const NOT_PHONE_CUE = /\b(?:track\w*|order|parcel|package|shipment|invoice|ref|reference|account|acct|case|ticket|confirmation|transaction|code|pin|otp|id|member|membership|policy|customer)\b/gi;

function bareDigitPhones(text) {
  // Digits inside links and email addresses are not phone numbers
  const prose = text
    .replace(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi, ' ')
    .replace(/(?<![\w@/.-])www\.(?:[a-z0-9-]+\.)+[a-z]{2,}\S*/gi, ' ')
    .replace(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g, ' ');
  const lastCue = (rx, str) => [...str.matchAll(rx)].pop()?.index ?? -1;
  const found = [];
  for (const m of prose.matchAll(/(?<![\w.,\/#$£€+=-])\d{7,15}(?!\w|[.,:\/-]\d)/g)) {
    const before = prose.slice(Math.max(0, m.index - 40), m.index);
    const phoneCue = lastCue(PHONE_CUE, before);
    const otherCue = lastCue(NOT_PHONE_CUE, before);
    const usualLength = m[0].length === 10 || m[0].length === 11;
    if (phoneCue > otherCue || (usualLength && otherCue === -1)) found.push(m[0]);
  }
  return found;
}

function extractIOCs(text) {
  const urls    = [...new Set([...text.matchAll(/https?:\/\/[^\s<>"{}|\\^`[\]]+/gi)].map(m => m[0].replace(/[.,;:!?)#]+$/, '')))];
  const emails  = [...new Set([...text.matchAll(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g)].map(m => m[0]))];
  const ips     = [...new Set([...text.matchAll(/\b(?:\d{1,3}\.){3}\d{1,3}\b/g)].map(m => m[0]))];
  // North American layout, any international number written with a leading +,
  // and numbers typed as one unbroken run of digits ("text 3392412295")
  const phoneHits = [
    ...text.matchAll(/(?:\+\d{1,3}[-.\s]?)?\(?\d{3}\)?[-.\s]\d{3}[-.\s]\d{4}/g),
    ...text.matchAll(/\+\d[\d\s().-]{6,18}\d/g)
  ].map(m => m[0].trim()).concat(bareDigitPhones(text)).sort((a, b) => b.length - a.length);
  const phones = [];
  for (const hit of phoneHits) {
    const d = hit.replace(/\D/g, '');
    if (d.length >= 7 && d.length <= 15 && !phones.some(p => p.replace(/\D/g, '').includes(d))) phones.push(hit);
  }
  // Hosts from full links, plus addresses written without http:// (www.example.com)
  const bareHosts = [...text.matchAll(/(?<![\w@/.-])www\.(?:[a-z0-9-]+\.)+[a-z]{2,}/gi)].map(m => m[0].toLowerCase());
  const domains = [...new Set([
    ...urls.map(u => { try { return new URL(u).hostname; } catch { return null; } }).filter(Boolean),
    ...bareHosts
  ])];
  return { urls, emails, ips, phones, domains };
}

async function enrichIOCs(iocs, resultEl) {
  if (!iocs.urls.length && !iocs.domains.length) return;

  const enrichSection = resultEl.querySelector('#ioc-enrich');
  if (!enrichSection) return;
  enrichSection.innerHTML = `<p class="enrich-loading">Looking up the links in this message…</p>`;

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
        <p class="enrich-label">Link check</p>
        <p class="enrich-clean">None of the links are on URLhaus's list of known dangerous websites. New scam sites appear every day, so this doesn't prove a link is safe.</p>`;
      return;
    }

    enrichSection.innerHTML = `
      <p class="enrich-label">Link check</p>
      <p class="enrich-warn">${threats.length === 1 ? 'One link or website' : `${threats.length} links or websites`} in this message ${threats.length === 1 ? 'is' : 'are'} on URLhaus's list of dangerous websites:</p>
      <ul class="enrich-list">
        ${threats.map(t => `
          <li>
            <code class="enrich-ioc">${escapeHtml('url' in t ? t.url : t.host)}</code>
            <span class="badge high">${escapeHtml(t.threat || 'threat')}</span>
            ${safeHttpUrl(t.reference) ? `<a href="${escapeHtml(safeHttpUrl(t.reference))}" target="_blank" rel="noopener" class="enrich-ref">URLhaus ↗</a>` : ''}
          </li>`).join('')}
      </ul>`;
  } catch {
    enrichSection.innerHTML = `<p class="enrich-clean">We couldn't look up the links this time. Don't open them.</p>`;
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
  const headerAll = (name) => [...head.matchAll(new RegExp(`^${name}:[ \\t]*(.*)$`, 'gim'))].map(m => m[1]).join(', ');
  return { header, headerAll, body };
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

  const encoding = header('Content-Transfer-Encoding').toLowerCase();
  const disposition = header('Content-Disposition');
  const fileName = attachmentName(disposition, contentType);
  const isAttachment = /^attachment/i.test(disposition) || !!fileName || !/^text\/(plain|html)$/.test(type);
  if (isAttachment) {
    if (out.attachments) out.attachments.push(describeAttachment(fileName, type, encoding, body));
    return;
  }

  const charset = param('charset');
  let text = encoding === 'base64' ? decodeBase64(body, charset)
           : encoding === 'quoted-printable' ? decodeQuotedPrintable(body, charset)
           : body;
  if (type === 'text/html') text = htmlToText(text);
  text = text.trim();
  if (text) out[type === 'text/html' ? 'html' : 'plain'].push(text);
}

// ── Attachment checks ─────────────────────────────────────────────────────────
// Scam emails often claim to attach a video, photo or invoice and attach
// something else: a PDF made to look like a video player, a web page, a
// zip. We compare what the email says with the name, the declared type and
// the first bytes of the file itself, which the sender cannot disguise.

const EXT_KINDS = {
  video: ['mp4', 'mov', 'avi', 'mkv', 'webm', 'm4v', '3gp', 'wmv', 'flv', 'mpeg', 'mpg'],
  image: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'heic', 'bmp', 'tif', 'tiff'],
  audio: ['mp3', 'm4a', 'wav', 'aac', 'ogg', 'opus', 'amr'],
  pdf: ['pdf'],
  office: ['doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'rtf', 'odt', 'docm', 'xlsm'],
  archive: ['zip', 'rar', '7z', 'iso', 'img', 'gz', 'tar', 'cab'],
  web: ['html', 'htm', 'xhtml', 'shtml', 'svg', 'mht', 'mhtml'],
  program: ['exe', 'scr', 'bat', 'cmd', 'com', 'js', 'jse', 'vbs', 'vbe', 'wsf', 'lnk', 'jar', 'msi', 'ps1', 'hta', 'apk', 'dmg', 'pkg']
};
const MEDIA_KINDS = ['video', 'image', 'audio'];
const KIND_LABEL = { video: 'a video', image: 'a photo', audio: 'an audio file', pdf: 'a PDF document', office: 'an Office document', archive: 'a compressed archive', web: 'a web page', program: 'a program or script', unknown: 'an unknown file type' };

function kindFromExtension(name) {
  const ext = (String(name).toLowerCase().match(/\.([a-z0-9]{1,5})$/) ?? [])[1];
  return Object.keys(EXT_KINDS).find(k => EXT_KINDS[k].includes(ext)) ?? null;
}

function kindFromMime(mime) {
  if (/^(video)\//.test(mime)) return 'video';
  if (/^image\//.test(mime)) return 'image';
  if (/^audio\//.test(mime)) return 'audio';
  if (mime === 'application/pdf') return 'pdf';
  if (/^text\/html|^image\/svg|xhtml/.test(mime)) return 'web';
  if (/zip|rar|7z|x-tar|gzip|x-iso|x-msdownload|x-msdos|x-dosexec|x-sh|javascript|vnd.microsoft.portable-executable/.test(mime)) {
    return /zip|rar|7z|tar|gzip|iso/.test(mime) ? 'archive' : 'program';
  }
  if (/msword|officedocument|ms-excel|ms-powerpoint|rtf|opendocument/.test(mime)) return 'office';
  return null;
}

// What the file really is, from its first bytes
function kindFromBytes(b) {
  if (!b || b.length < 4) return null;
  const ascii = (from, to) => String.fromCharCode(...b.slice(from, to));
  if (ascii(0, 5) === '%PDF-') return 'pdf';
  if (b[0] === 0xFF && b[1] === 0xD8 && b[2] === 0xFF) return 'image';
  if (ascii(1, 4) === 'PNG' || ascii(0, 3) === 'GIF' || (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP')) return 'image';
  if (ascii(4, 8) === 'ftyp') return /^(heic|heix|mif1|avif)/.test(ascii(8, 12)) ? 'image' : 'video';
  if (ascii(0, 4) === 'RIFF' && /^(AVI |WAVE)/.test(ascii(8, 12))) return ascii(8, 12) === 'WAVE' ? 'audio' : 'video';
  if (ascii(0, 3) === 'ID3' || (b[0] === 0xFF && (b[1] & 0xE0) === 0xE0)) return 'audio';
  if (b[0] === 0x1A && b[1] === 0x45 && b[2] === 0xDF && b[3] === 0xA3) return 'video';   // mkv / webm
  if (ascii(0, 2) === 'MZ') return 'program';
  if (ascii(0, 4) === 'Rar!' || ascii(0, 4) === '7z\xBC\xAF') return 'archive';
  if (ascii(0, 2) === 'PK') return 'archive';   // zip, and docx/xlsx too: treated as "document or archive" below
  if (ascii(0, 4) === '\xD0\xCF\x11\xE0') return 'office';
  const start = ascii(0, Math.min(b.length, 64)).trimStart().toLowerCase();
  if (/^(<!doctype html|<html|<head|<body|<script|<svg|<\?xml)/.test(start)) return 'web';
  return null;
}

function attachmentName(disposition, contentType) {
  const star = (disposition + ';' + contentType).match(/(?:file)?name\*\s*=\s*[^']*'[^']*'([^;\s]+)/i);
  if (star) { try { return decodeURIComponent(star[1]); } catch { /* fall through */ } }
  const m = (disposition + ';' + contentType).match(/(?:file)?name\s*=\s*(?:"([^"]*)"|([^;\s]+))/i);
  return m ? decodeHeaderValue(m[1] ?? m[2]) : '';
}

function describeAttachment(name, mime, encoding, body) {
  let bytes = null;
  if (encoding === 'base64') {
    try {
      const bin = atob(body.replace(/[^A-Za-z0-9+/]/g, '').slice(0, 2048));
      bytes = Uint8Array.from(bin, c => c.charCodeAt(0));
    } catch { /* unreadable: no byte check */ }
  } else if (!encoding || encoding === '7bit' || encoding === '8bit') {
    bytes = Uint8Array.from(body.slice(0, 2048), c => c.charCodeAt(0) & 0xFF);
  }
  // Links hidden inside a PDF's clickable areas: /URI(https://...)
  let links = [];
  if (encoding === 'base64' && kindFromBytes(bytes) === 'pdf') {
    try {
      const all = atob(body.replace(/[^A-Za-z0-9+/]/g, ''));
      links = [...new Set([...all.matchAll(/\/URI\s*\(\s*(https?:\/\/[^)\s]{4,300})\s*\)/gi)].map(m => m[1]))].slice(0, 10);
    } catch { /* ignore */ }
  }
  return { name, mime, extKind: kindFromExtension(name), mimeKind: kindFromMime(mime), realKind: kindFromBytes(bytes), links };
}

// "I have attached a video", "see the attached photo", "recording attached"
function claimedMedia(text) {
  const claims = new Set();
  const media = '(video|mp4|mov|recording|recorded|footage|clip|photos?|pictures?|images?|screenshots?|voice (?:note|message)|audio)';
  const rx = [
    new RegExp(`\\b(?:attach(?:ed|ing|ment)?|enclosed|included|find|see|watch|view|open)\\b[^.\\n]{0,60}\\b${media}\\b`, 'gi'),
    new RegExp(`\\b${media}\\b[^.\\n]{0,40}\\b(?:attached|enclosed|below|included)\\b`, 'gi')
  ];
  for (const r of rx) for (const m of text.matchAll(r)) {
    const w = m.slice(1).find(Boolean)?.toLowerCase() ?? '';
    claims.add(/photo|picture|image|screenshot/.test(w) ? 'image' : /audio|voice/.test(w) ? 'audio' : 'video');
  }
  return [...claims];
}

function checkAttachments(attachments, bodyText) {
  const findings = [];
  const names = (a) => a.name ? `"${a.name}"` : 'an unnamed attachment';
  // A zip signature also covers docx/xlsx, so only call it a mismatch against media or PDF
  const real = (a) => a.realKind === 'archive' && a.extKind === 'office' ? 'office' : a.realKind;

  for (const a of attachments) {
    const actual = real(a) ?? a.mimeKind ?? a.extKind;
    if (a.extKind && a.realKind && real(a) !== a.extKind && !(a.extKind === 'archive' && real(a) === 'office')) {
      findings.push(`${names(a)} is named like ${KIND_LABEL[a.extKind]} but the file is really ${KIND_LABEL[real(a)]}.`);
    } else if (a.extKind && a.mimeKind && a.mimeKind !== a.extKind) {
      findings.push(`${names(a)} is named like ${KIND_LABEL[a.extKind]} but the email labels it as ${KIND_LABEL[a.mimeKind]}.`);
    } else if (a.name && MEDIA_KINDS.includes(a.extKind) === false && actual !== 'unknown' &&
               /\b(video|vid|recorded?|recording|footage|clip|photo|pic|image|img|voice|screenshot|screen[ _-]?rec)/i.test(a.name.replace(/\.[a-z0-9]{1,5}$/i, '').replace(/[_.-]+/g, ' ')) &&
               !MEDIA_KINDS.includes(actual)) {
      findings.push(`${names(a)} is presented as a video or photo, but it is ${KIND_LABEL[actual] ?? 'not a media file'}. It will not play, and anything you click inside it is the scam.`);
    }
    if (/\.[a-z0-9]{2,4}\.(exe|scr|bat|cmd|com|js|jse|vbs|lnk|hta|html?|jar|msi|ps1)$/i.test(a.name)) {
      findings.push(`${names(a)} has a double file extension, a common trick to hide what a file is.`);
    } else if (actual === 'program') {
      findings.push(`${names(a)} is a program or script. Never open one that arrived by email.`);
    }
    if (a.links.length) {
      findings.push(`${names(a)} has hidden clickable links: ${a.links.join(', ')}`);
    }
  }

  const claims = claimedMedia(bodyText || '');
  if (claims.length) {
    const have = attachments.map(a => real(a) ?? a.mimeKind ?? a.extKind);
    if (!claims.some(c => have.includes(c))) {
      const said = claims.map(c => KIND_LABEL[c]).join(' / ');
      const f = (attachments.length
        ? `The email says it includes ${said}, but the only attachment${attachments.length > 1 ? 's are' : ' is'} ${[...new Set(have.map(k => KIND_LABEL[k] ?? KIND_LABEL.unknown))].join(' and ')}.`
        : /attach|enclosed/i.test(bodyText) ? `The email says it includes ${said}, but nothing is attached. Any "view it here" link is the scam.` : null);
      if (f) findings.push(f);
    }
  }
  return [...new Set(findings)];
}

const RECIPIENT_HEADERS = ['To', 'Cc', 'Bcc', 'Delivered-To', 'X-Original-To', 'X-Delivered-To', 'Envelope-To', 'X-Envelope-To', 'X-Apparently-To', 'X-Forwarded-To'];

function addressesIn(value) {
  return (String(value ?? '').match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/g) ?? []).map(a => a.toLowerCase());
}

function parseEml(content) {
  const raw = content.replace(/\r\n?/g, '\n');
  const { header, headerAll } = splitEntity(raw);
  const from = decodeHeaderValue(header('From'));
  const fromAddress = addressesIn(from)[0] ?? '';
  const replyTo = addressesIn(header('Reply-To'))[0] ?? '';
  // Whoever received the email is the person reporting it. Their address must
  // never be stored or published as if it were an indicator.
  const recipients = [...new Set(RECIPIENT_HEADERS.flatMap(h => addressesIn(headerAll(h))))]
    .filter(a => a !== fromAddress && a !== replyTo);
  const out = { plain: [], html: [], attachments: [] };
  collectEmailText(raw, out, 0);

  // Many emails carry a near-empty plain part ("view this in a browser") next
  // to the real HTML body, so only prefer plain text when it has substance.
  const plain = out.plain.join('\n\n');
  const html  = out.html.join('\n\n');
  const chosenBody = plain.length >= 40 || plain.length >= html.length ? plain : html;
  return {
    attachmentFindings: checkAttachments(out.attachments, chosenBody),
    attachmentLinks: out.attachments.flatMap(a => a.links),
    from,
    fromAddress,
    replyTo: replyTo && replyTo !== fromAddress ? replyTo : '',
    recipients,
    subject: decodeHeaderValue(header('Subject')),
    body:    chosenBody
  };
}

// ── Reading text out of PDFs and screenshots ──────────────────────────────────
// All of this runs in the visitor's browser. The two libraries are fetched from
// jsDelivr the first time a file needs them; the file itself is never sent
// anywhere. Versions are pinned so a new release can't change behaviour unseen.
const PDFJS_BASE    = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@6.5.438';
const TESSERACT_SRC = 'https://cdn.jsdelivr.net/npm/tesseract.js@7.0.0/dist/tesseract.min.js';
const MAX_READ_BYTES = 25 * 1024 * 1024;
const MAX_PDF_PAGES  = 20;   // pages read from a PDF
const MAX_OCR_PAGES  = 5;    // scanned pages put through text recognition
const SCAN_TEXT_MIN  = 20;   // fewer characters than this and a page may be a scan

let _pdfjs = null;
function loadPdfJs() {
  if (!_pdfjs) {
    _pdfjs = import(`${PDFJS_BASE}/legacy/build/pdf.min.mjs`).then(lib => {
      lib.GlobalWorkerOptions.workerSrc = `${PDFJS_BASE}/legacy/build/pdf.worker.min.mjs`;
      return lib;
    });
    _pdfjs.catch(() => { _pdfjs = null; });   // offline now? let a later file retry
  }
  return _pdfjs;
}

let _tesseract = null;
function loadTesseract() {
  if (!_tesseract) {
    _tesseract = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = TESSERACT_SRC;
      script.onload  = () => window.Tesseract ? resolve(window.Tesseract) : reject(new Error('ocr_unavailable'));
      script.onerror = () => { script.remove(); reject(new Error('ocr_unavailable')); };
      document.head.append(script);
    });
    _tesseract.catch(() => { _tesseract = null; });
  }
  return _tesseract;
}

// Runs `job` with a recognise(image) function, then shuts the OCR worker down.
async function withOcr(onStatus, job) {
  onStatus('Getting the text reader ready (a one-time download)…');
  const Tesseract = await loadTesseract();
  const worker = await Tesseract.createWorker('eng');
  try {
    return await job(async (image) => {
      const { data } = await worker.recognize(image, {}, { blocks: true });
      const lines = (data.blocks ?? [])
        .flatMap(block => block.paragraphs ?? [])
        .flatMap(para => para.lines ?? [])
        .map(line => ({
          text: line.text,
          top:  line.bbox.y0,
          h:    line.rowAttributes?.rowHeight || (line.bbox.y1 - line.bbox.y0)
        }));
      return lines.length ? linesToText(lines, 0.25) : (data.text ?? '');
    });
  } finally {
    worker.terminate();
  }
}

// Lines come in with a position and a text size. Put a blank line wherever the
// gap or the size says a new block starts (a new chat bubble, a heading, the
// app's own footer); lines that simply wrapped stay together.
function linesToText(lines, sizeTolerance) {
  let out = '';
  let prev = null;
  for (const line of lines) {
    const text = line.text.replace(/\s+/g, ' ').trim();
    if (!text) continue;
    if (prev) {
      const gap = line.top - prev.top;
      const tallest = Math.max(prev.h, line.h);
      const sameBlock = gap > 0 && gap < 1.6 * tallest && Math.abs(prev.h - line.h) < sizeTolerance * tallest;
      out += sameBlock ? '\n' : '\n\n';
    }
    out += text;
    prev = line;
  }
  return out;
}

// pdf.js hands back loose text fragments with positions; rebuild the lines.
// PDF coordinates run upwards, so `top` is the negated baseline.
function pdfItemsToText(items) {
  const lines = [];
  let cur = null;
  const flush = () => { if (cur) { lines.push(cur); cur = null; } };
  for (const item of items) {
    if (item.str) {
      const top = -item.transform[5];
      if (cur && cur.h && item.height && Math.abs(top - cur.top) > 0.8 * cur.h) flush();
      if (!cur) cur = { text: '', top, h: 0 };
      cur.text += item.str;
      if (item.height > cur.h) { cur.h = item.height; cur.top = top; }
    }
    if (item.hasEOL) flush();
  }
  flush();
  return linesToText(lines, 0.12);
}

// A page with next to no text but a sizeable picture on it is a scan.
async function pdfPageIsScan(page, OPS) {
  const ops = await page.getOperatorList();
  return ops.fnArray.some((fn, i) => {
    if (fn === OPS.paintInlineImageXObject) return true;
    if (fn !== OPS.paintImageXObject) return false;
    const [, w, h] = ops.argsArray[i] ?? [];
    return !(w * h < 40000);   // unknown size counts as a scan
  });
}

async function renderPdfPage(page) {
  const base = page.getViewport({ scale: 1 });
  const viewport = page.getViewport({ scale: Math.min(3, 2000 / Math.max(base.width, 1)) });
  const canvas = document.createElement('canvas');
  canvas.width  = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  await page.render({ canvas, canvasContext: canvas.getContext('2d'), viewport }).promise;
  return canvas;
}

async function readPdf(file, onStatus) {
  onStatus('Opening the PDF…');
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({
    data: new Uint8Array(await file.arrayBuffer()),
    isEvalSupported: false,
    cMapUrl: `${PDFJS_BASE}/cmaps/`,
    standardFontDataUrl: `${PDFJS_BASE}/standard_fonts/`,
    wasmUrl: `${PDFJS_BASE}/wasm/`,
    iccUrl: `${PDFJS_BASE}/iccs/`
  });
  try {
    const doc = await task.promise;
    const readPages = Math.min(doc.numPages, MAX_PDF_PAGES);
    const pages = [];
    const scans = [];
    for (let n = 1; n <= readPages; n++) {
      if (readPages > 1) onStatus(`Reading page ${n} of ${readPages}…`);
      const page = await doc.getPage(n);
      const text = pdfItemsToText((await page.getTextContent()).items);
      pages.push(text);
      if (text.replace(/\s/g, '').length < SCAN_TEXT_MIN && scans.length < MAX_OCR_PAGES && await pdfPageIsScan(page, pdfjs.OPS)) scans.push(n);
    }

    let ocrFailed = false;
    if (scans.length) {
      try {
        await withOcr(onStatus, async (recognise) => {
          for (const [i, n] of scans.entries()) {
            onStatus(scans.length > 1 ? `Reading the text in scanned page ${i + 1} of ${scans.length}…` : 'Reading the text in the scanned page…');
            const canvas = await renderPdfPage(await doc.getPage(n));
            pages[n - 1] = await recognise(canvas);
            canvas.width = canvas.height = 0;   // free the bitmap
          }
        });
      } catch (err) {
        console.error('OCR error:', err);
        ocrFailed = true;
      }
    }

    return {
      raw: pages.filter(p => p.trim()).join('\n\n'),
      totalPages: doc.numPages,
      readPages,
      ocrPages: ocrFailed ? 0 : scans.length,
      ocrFailed
    };
  } finally {
    task.destroy();
  }
}

async function readImage(file, onStatus) {
  const raw = await withOcr(onStatus, (recognise) => {
    onStatus('Reading the text in the screenshot…');
    return recognise(file);
  });
  return { raw, ocrPages: 1 };
}

// Lines the messaging app prints around a conversation. They are not part of
// what the sender wrote, and "it may be spam" would colour the analysis.
const MESSAGE_APP_CHROME = [
  /^(iMessage|Text Message)(\s*[•·]\s*(SMS|RCS))?(\s+\S{0,2}\s*Encrypted)?$/i,
  /^\S{0,2}\s*Encrypted$/i,
  /^(Today|Yesterday)\s+(at\s+)?\d{1,2}[:.]\d{2}(\s*[ap]\.?m\.?)?$/i,
  /^If you did not expect this message from an unknown sender, it may be spam\.?$/i,
  /^((Delete and Report Junk|Report Junk|Mark as Known|Delete)\s*)+$/i,
  /^Delivered$/i
];

// A PDF of a printed email shows who it was sent to near the top. That is the
// reporter, so those addresses get the same treatment as an .eml recipient.
function recipientsInPrintedHeader(raw) {
  const head = raw.split('\n').filter(l => l.trim()).slice(0, 15);
  const sender = addressesIn(head.find(l => /^\s*From\s*:/i.test(l)))[0];
  return [...new Set(head.filter(l => /^\s*(To|Cc|Bcc|Delivered-To)\s*:/i.test(l)).flatMap(addressesIn))]
    .filter(a => a !== sender);
}

// Pasted text has no reliable headers, but a scam aimed at someone tends to
// carry their address in the greeting ("Hello you@example.com,") or inside the
// link, so the fake page can fill it in. Those are the reporter's, never an
// indicator, and must not be stored or published.
function recipientsInText(raw, senderValue = '') {
  const text = String(raw ?? '');
  const decode = (v) => { try { return decodeURIComponent(v); } catch { return v; } };
  const greeted = [...text.matchAll(/\b(?:hi|hello|hey|dear|greetings|attention|attn)\b[\s,:!]{1,3}(\S+@\S+)/gi)].map(m => m[1]);
  // Everything after the host: path, query string and fragment
  const inLinks = [...text.matchAll(/https?:\/\/[^\s<>"\/?#]+([\/?#][^\s<>")\]]*)/gi)].map(m => decode(m[1]));
  const sender = addressesIn(senderValue);
  return [...new Set([...recipientsInPrintedHeader(text), ...[...greeted, ...inLinks].flatMap(addressesIn)])]
    .filter(a => !sender.includes(a));
}

// Text from a PDF or screenshot arrives hard-wrapped at the width of the page.
// Join each block back into one line so the pattern rules can match phrases
// that were split across two lines, and drop the app's own labels.
function tidyExtractedText(raw) {
  return raw.replace(/\r\n?/g, '\n')
    .split(/\n[ \t]*\n/)
    .map(block => block.split('\n').map(l => l.trim()).filter(Boolean).reduce((joined, line) => {
      // A link cut off at the edge of the page carries on at the start of the next line
      const midLink = /(?:https?:\/\/|www\.)\S*[?&=%_-]$/i.test(joined);
      return joined ? joined + (midLink ? '' : ' ') + line : line;
    }, '').replace(/[ \t]+/g, ' '))
    .filter(block => block && !MESSAGE_APP_CHROME.some(rx => rx.test(block)))
    .join('\n\n');
}

// Messages on a Mac names a saved conversation after the other person, so the
// file name is often the sender's address or number.
function senderFromFileName(fileName, type) {
  const base = fileName.replace(/\.pdf$/i, '').trim();
  if (/^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/.test(base)) return base;
  const digits = base.replace(/\D/g, '').length;
  const phoneLike = /^\+?[\d\s().-]+$/.test(base) && (base.startsWith('+') ? digits >= 8 && digits <= 15 : digits === 10 || digits === 11);
  return phoneLike && ['sms', 'chat'].includes(type?.id) ? base : '';
}

// ── State ─────────────────────────────────────────────────────────────────────
let selectedType  = null;
let uploadedFile  = null;
let parsedEmlData = null;
let ownAddresses  = [];   // the reporter's own email addresses, read from an uploaded email
let fileLoadId    = 0;    // bumped on every load/clear so a slow read can't land on the wrong file
let readingFile   = false;
let aiRunning     = false;
let autoFilledText = '';  // what a file put in the message box, so the next file may replace it

// Replaces the reporter's own address wherever it appears, including inside links
function hideOwnAddresses(text) {
  let out = String(text ?? '');
  const sender = document.getElementById('sender-value')?.value;
  for (const addr of new Set([...ownAddresses, ...recipientsInText(out, sender)])) {
    for (const form of [addr, encodeURIComponent(addr)]) {
      out = out.replace(new RegExp(form.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'gi'), '[recipient email]');
    }
  }
  return out;
}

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
const checkForm       = document.getElementById('check-form');
const resultView      = document.getElementById('result-view');
const resultHeading   = document.getElementById('result-heading');
const editBtn         = document.getElementById('edit-btn');
const newCheckBtn     = document.getElementById('new-check-btn');

// ── Step 1: Render type cards ─────────────────────────────────────────────────
// Text typed into the homepage box is handed over in this tab's storage, never
// in the address bar, and removed as soon as it has been read.
const PREFILL_KEY = 'sh-prefill';
let prefilledText = '';
try {
  prefilledText = sessionStorage.getItem(PREFILL_KEY) ?? '';
  sessionStorage.removeItem(PREFILL_KEY);
} catch { /* storage blocked: the visitor can paste it again */ }
if (prefilledText) document.getElementById('prefill-note').classList.remove('hidden');

const typeGrid = document.getElementById('type-grid');
typeGrid.innerHTML = MESSAGE_TYPES.map(t => `
  <label class="type-card" data-type="${t.id}">
    <input type="radio" name="message-type" value="${t.id}" class="sr-only" />
    <svg class="type-icon" viewBox="0 0 24 24" aria-hidden="true">${t.icon}</svg>
    <span class="type-name">${t.label}</span>
  </label>
`).join('');

// Shown until a type is chosen: any sender, any kind of message
const ANY_TYPE = {
  id: null,
  senderLabel: 'Who it came from',
  senderPlaceholder: 'Email address, phone number or username',
  senderType: 'text'
};

// Choosing a type never touches the message or the uploaded file; it only
// changes which sender fields are offered. Anything already typed is kept.
function selectType(type, { scroll = false } = {}) {
  selectedType = type;
  typeGrid.querySelectorAll('.type-card').forEach(c => c.classList.remove('selected'));
  typeGrid.querySelectorAll('input[type="radio"]').forEach(r => { r.checked = !!type && r.value === type.id; });
  if (type) typeGrid.querySelector(`[data-type="${type.id}"]`).classList.add('selected');
  renderSenderFields(type ?? ANY_TYPE);
  if (scroll) stepSender.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

typeGrid.addEventListener('change', (e) => {
  const type = MESSAGE_TYPES.find(t => t.id === e.target.value);
  if (type) selectType(type, { scroll: true });
});

// ── Step 2: Sender fields ─────────────────────────────────────────────────────
function renderSenderFields(type) {
  const kept = {
    platform: document.getElementById('sender-platform')?.value ?? '',
    value:    document.getElementById('sender-value')?.value ?? '',
    subject:  document.getElementById('sender-subject')?.value ?? ''
  };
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
  const restore = (id, v) => { const el = document.getElementById(id); if (el && v) el.value = v; };
  restore('sender-platform', kept.platform);
  restore('sender-value', kept.value);
  restore('sender-subject', kept.subject);
}

// ── Step 1: Content / file upload ─────────────────────────────────────────────
// One drop zone takes every kind of file. The export guide for emails sits
// under it, because a real email is the hardest thing to get hold of.
fileInput.accept = 'image/*,application/pdf,.pdf,.eml,.html,.htm';
const emailGuide = MESSAGE_TYPES.find(t => t.id === 'email').uploadGuide;
uploadGuide.classList.remove('hidden');
uploadGuide.innerHTML = `
  <details>
    <summary class="upload-guide-title">${emailGuide.title}</summary>
    <ul class="upload-guide-list">
      ${emailGuide.steps.map(st => `<li><strong>${st.app}:</strong> ${st.instruction}</li>`).join('')}
    </ul>
  </details>`;
messageInput.value = prefilledText;
renderSenderFields(ANY_TYPE);

// ── File handling ─────────────────────────────────────────────────────────────
function syncAnalyseBtn() {
  analyseBtn.disabled = readingFile || aiRunning;
  analyseBtn.textContent = readingFile ? 'Reading file…' : 'Check this message';
}

function setFileNote(message, warn = false) {
  filePrivacyNote.textContent = message;
  filePrivacyNote.classList.toggle('privacy-note--warn', warn);
}

// Puts text read from a file into the message box, unless the visitor has
// typed something of their own there.
function fillMessage(text) {
  if (messageInput.value.trim() && messageInput.value !== autoFilledText) return false;
  messageInput.value = text;
  autoFilledText = text;
  return true;
}

const IMAGE_TIP = 'The screenshot itself is never uploaded. If the text includes your own name, phone number or email address, take it out before submitting.';
const NO_TEXT_NOTE = "We couldn't read any text from this file. Please copy the words of the message and paste them into the box below.";

function loadFile(file) {
  if (!file) return;
  const loadId = ++fileLoadId;
  readingFile   = false;   // a read still running for an earlier file no longer counts
  syncAnalyseBtn();
  uploadedFile  = file;
  parsedEmlData = null;
  ownAddresses  = [];

  const isImage = file.type.startsWith('image/');
  const fileName = file.name.toLowerCase();
  const isPdf   = file.type === 'application/pdf' || fileName.endsWith('.pdf');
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
  } else {
    filePreviewImg.classList.add('hidden');
    filePreviewName.classList.remove('hidden');
    filePreviewName.textContent = file.name;
  }

  if (isImage || isPdf) {
    readVisualFile(file, isPdf, loadId);
    return;
  }

  const reader = new FileReader();
  reader.onload = (e) => {
    if (loadId !== fileLoadId) return;
    const content = e.target.result;
    let text = '';
    let source = 'File';
    if (isEml || isHtml) { if (!selectedType) selectType(MESSAGE_TYPES.find(t => t.id === 'email')); }
    if (isEml) {
      parsedEmlData = parseEml(content);
      ownAddresses  = parsedEmlData.recipients;
      source = `Email from ${parsedEmlData.from || 'an unknown sender'}`;
      text = [
        parsedEmlData.subject ? `Subject: ${parsedEmlData.subject}` : '',
        parsedEmlData.body
      ].filter(Boolean).join('\n\n');
      if (!parsedEmlData.body) text = '';
      text = hideOwnAddresses(text);

      const senderEl  = document.getElementById('sender-value');
      const subjectEl = document.getElementById('sender-subject');
      if (senderEl && !senderEl.value.trim() && parsedEmlData.fromAddress) senderEl.value = parsedEmlData.fromAddress;
      if (subjectEl && !subjectEl.value.trim() && parsedEmlData.subject) subjectEl.value = hideOwnAddresses(parsedEmlData.subject);
    } else if (isHtml) {
      source = 'HTML email';
      text = htmlToText(content);
    }

    if (!text) {
      setFileNote(NO_TEXT_NOTE, true);
    } else {
      const filled = fillMessage(text);
      setFileNote((filled
        ? `${source} read. The text is in the box below, ready to check.`
        : `${source} read, but the box below already had your own text in it, so we left that alone.`)
        + (ownAddresses.length ? ' Your own email address has been replaced with [recipient email].' : ''));
    }
  };
  reader.readAsText(file);
}

// PDFs and screenshots: pull the words out so nobody has to retype them.
async function readVisualFile(file, isPdf, loadId) {
  const current = () => loadId === fileLoadId;
  const kind = isPdf ? 'PDF' : 'screenshot';
  const tip  = isPdf ? '' : ` ${IMAGE_TIP}`;

  if (file.size > MAX_READ_BYTES) {
    setFileNote(`This ${kind} is too large for us to read. Please copy the words of the message and paste them into the box below.${tip}`, true);
    return;
  }

  readingFile = true;
  syncAnalyseBtn();
  const onStatus = (message) => { if (current()) setFileNote(message); };

  try {
    const result = isPdf ? await readPdf(file, onStatus) : await readImage(file, onStatus);
    if (!current()) return;

    ownAddresses = recipientsInPrintedHeader(result.raw);
    const text = hideOwnAddresses(tidyExtractedText(result.raw));

    if (!text) {
      setFileNote((result.ocrFailed
        ? "This PDF is a scan and we couldn't load the text reader to read it. Please copy the words of the message and paste them into the box below."
        : NO_TEXT_NOTE) + tip, true);
      return;
    }

    const notes = [];
    if (!fillMessage(text)) {
      notes.push(`We read the ${kind}, but the box below already had your own text in it, so we left that alone.`);
    } else if (isPdf) {
      const pages = result.readPages === 1 ? '1 page' : `${result.readPages} pages`;
      notes.push(`PDF read (${pages}${result.readPages < result.totalPages ? ` of ${result.totalPages}` : ''}). The text is in the box below, ready to check.`);
      if (result.ocrPages) notes.push('Some of it was read from a scanned image, which can go wrong, so check it against the original.');
      if (result.ocrFailed) notes.push("Scanned pages were skipped because the text reader couldn't be loaded.");
      notes.push('The PDF itself is never uploaded, only the text if you choose to submit a report.');
    } else {
      notes.push('We read the text from your screenshot and put it in the box below. Screenshots can be misread, so check it matches the message.');
    }

    if (isPdf) {
      const senderEl = document.getElementById('sender-value');
      const sender = senderFromFileName(file.name, selectedType);
      if (sender && senderEl && !senderEl.value.trim() && !ownAddresses.includes(sender.toLowerCase())) {
        senderEl.value = sender;
        notes.push(`We filled in the sender from the file name (${sender}). Change it above if that isn't who sent the message.`);
      }
    }
    if (ownAddresses.length) notes.push('Your own email address has been replaced with [recipient email].');

    setFileNote(notes.join(' ') + tip);
  } catch (err) {
    if (!current()) return;
    console.error('File read error:', err);
    const reason = err?.name === 'PasswordException' ? 'This PDF is locked with a password, so we can\'t read it.'
                 : err?.name === 'InvalidPDFException' ? 'This file doesn\'t look like a PDF we can read.'
                 : `We couldn't read this ${kind} (the reader may not have loaded if you're offline).`;
    setFileNote(`${reason} Please copy the words of the message and paste them into the box below.${tip}`, true);
  } finally {
    if (current()) {
      readingFile = false;
      syncAnalyseBtn();
    }
  }
}

function clearFile() {
  fileLoadId++;
  readingFile   = false;
  syncAnalyseBtn();
  uploadedFile  = null;
  parsedEmlData = null;
  ownAddresses  = [];
  // Text that came from the file goes with it; anything the visitor typed stays.
  if (autoFilledText && messageInput.value === autoFilledText) messageInput.value = '';
  autoFilledText = '';
  fileInput.value = '';
  filePreviewImg.src = '';
  filePreviewImg.classList.remove('hidden');
  filePreviewName.classList.add('hidden');
  filePreviewName.textContent = '';
  dropPrompt.classList.remove('hidden');
  filePreviewWrap.classList.add('hidden');
  dropZone.classList.remove('has-image', 'drag-over');
  setFileNote('');
}

dropZone.addEventListener('click', (e) => { if (e.target !== removeFileBtn) fileInput.click(); });
dropZone.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); fileInput.click(); } });
fileInput.addEventListener('change', () => loadFile(fileInput.files[0]));
dropZone.addEventListener('dragover', (e) => { e.preventDefault(); dropZone.classList.add('drag-over'); });
dropZone.addEventListener('dragleave', (e) => { if (!dropZone.contains(e.relatedTarget)) dropZone.classList.remove('drag-over'); });
dropZone.addEventListener('drop', (e) => { e.preventDefault(); dropZone.classList.remove('drag-over'); loadFile(e.dataTransfer.files[0]); });
removeFileBtn.addEventListener('click', (e) => { e.stopPropagation(); clearFile(); });

// ── Items from the phone's Share menu ─────────────────────────────────────────
// sw.js keeps a shared message or file on the device and opens this page with
// ?shared=1. It is deleted from there before it is used.
const SHARE_CACHE = 'sh-shared';   // same name in sw.js

async function loadSharedItem() {
  const shared = new URLSearchParams(location.search).get('shared');
  if (!shared) return;
  history.replaceState(history.state, '', location.pathname);   // a reload shouldn't look for it again

  let file = null;
  let text = '';
  try {
    const cache = await caches.open(SHARE_CACHE);
    const fileRes = await cache.match('/shared-file');
    const textRes = await cache.match('/shared-text');
    if (fileRes) {
      const blob = await fileRes.blob();
      file = new File([blob], decodeURIComponent(fileRes.headers.get('X-File-Name')), { type: fileRes.headers.get('Content-Type') });
    }
    if (textRes) text = await textRes.text();
  } catch (err) {
    console.error('Shared item error:', err);
  }
  try { await caches.delete(SHARE_CACHE); } catch { /* storage blocked: nothing was kept */ }

  if (file) {
    loadFile(file);   // says in its own note what it read
  } else {
    if (text) fillMessage(text);
    const note = document.getElementById('prefill-note');
    note.textContent = text
      ? 'We’ve added the message you shared.'
      : 'We couldn’t open what you shared. Please paste the message or add a screenshot here.';
    note.classList.remove('hidden');
  }
}
loadSharedItem();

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
  // Domains of addresses in the text count too, so a known-bad domain is
  // caught whether it shows up in a link or in an email address.
  const domains = [...iocs.domains, ...iocs.emails.map(e => e.split('@').pop())];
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
  const raw = JSON.stringify([payload.messageType, payload.platform, payload.text.toLowerCase().replace(/\s+/g, ' '), payload.observables]);
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  return 'sh-ai-' + Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
}

async function analyseWithClaude(text, messageType) {
  const senderValue = document.getElementById('sender-value')?.value ?? '';
  const payload = {
    text: redactForAi(text),
    messageType,
    platform: document.getElementById('sender-platform')?.value || null,
    observables: observablesFor(hideOwnAddresses(text), senderValue)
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

// ── Form view / result view ───────────────────────────────────────────────────
// The result takes over the page instead of appearing under a long form. It is
// a history entry of its own, so the browser's Back button returns to the form
// with everything still filled in rather than leaving the checker.
function showResultView() {
  checkForm.classList.add('hidden');
  resultView.classList.remove('hidden');
  document.body.classList.add('showing-result');
  if (history.state?.view !== 'result') history.pushState({ view: 'result' }, '');
  window.scrollTo({ top: 0, behavior: 'instant' });
  resultHeading.focus({ preventScroll: true });
}

function showFormView() {
  resultView.classList.add('hidden');
  checkForm.classList.remove('hidden');
  document.body.classList.remove('showing-result');
  // Back to the message itself when there is one to edit
  stepContent.scrollIntoView({ behavior: 'instant', block: 'start' });
}

function leaveResultView() {
  if (history.state?.view === 'result') history.back();   // popstate shows the form
  else showFormView();
}

window.addEventListener('popstate', (e) => {
  if (e.state?.view === 'result' && checkResult.innerHTML) showResultView();
  else showFormView();
});

// A reload keeps the history entry but not the result
if (history.state?.view === 'result') history.replaceState(null, '');

// ── Visitor counter ───────────────────────────────────────────────────────────
// Counts that something was done, never what was in it: no message text, result
// or sender may be passed here. privacy.html promises this.
function countVisitAction(name) {
  try { window.countAction?.(name); } catch { /* the counter must never get in the way */ }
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

  // Attachments that are not what the email says they are
  const attachmentFindings = parsedEmlData?.attachmentFindings ?? [];
  if (attachmentFindings.length) {
    regexResult.signals = [...regexResult.signals, 'Misrepresented attachment'];
    regexResult.score += SIGNAL_WEIGHTS['Misrepresented attachment'];
    regexResult.risk = regexResult.score >= 6 ? 'high' : 'medium';
  }

  // Ask the AI only when the local rules can't call it high risk on their own
  const askAi = !imageOnly && shouldAskAi(regexResult, text);

  // Show what the rules found straight away so there's no blank wait
  renderResult(regexResult.risk, regexResult.signals, regexResult.category, text, imageOnly, askAi);
  clearBtn.classList.remove('hidden');
  showResultView();
  countVisitAction('message-checked');

  if (askAi) {
    showAiPending();
    aiRunning = true;
    syncAnalyseBtn();
    try {
      const aiResult = await analyseWithClaude(text, selectedType?.id ?? null);
      updateResultWithAi(aiResult);
    } catch (err) {
      showAiFailed(err?.message);
    } finally {
      aiRunning = false;
      syncAnalyseBtn();
    }
  }
});

function startOver() {
  prefilledText = '';
  document.getElementById('prefill-note').classList.add('hidden');
  messageInput.value = '';
  clearFile();
  checkResult.innerHTML = '';
  clearBtn.classList.add('hidden');
  senderFields.querySelectorAll('input, select').forEach(el => { el.value = ''; });
  selectType(null);
  leaveResultView();
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

clearBtn.addEventListener('click', startOver);
newCheckBtn.addEventListener('click', startOver);
editBtn.addEventListener('click', leaveResultView);

// ── AI result helpers ─────────────────────────────────────────────────────────
function showAiPending() {
  const el = document.getElementById('ai-analysis');
  if (el) el.innerHTML = `<p class="ai-pending">Running a deeper check <span class="ai-dots">…</span></p>`;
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
  settlePendingBanner('Quick assessment');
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

  // A match on the curated known-indicator list is answered without the AI
  const known = ai.source === 'known_indicator';
  const typeLabels = { domain: 'Domain', email: 'Email', phone: 'Phone', url: 'Link' };

  el.innerHTML = known ? `
    <div class="ai-result">
      <p class="eyebrow">Known scam indicator</p>
      <p class="ai-risk ${riskClass}">High risk</p>
      <p class="ai-reasoning">${escapeHtml(ai.reasoning)}</p>
      <ul class="enrich-list">
        ${(ai.known_matches ?? []).map(m => `
          <li>
            <span class="badge high">${escapeHtml(typeLabels[m.type] ?? 'Indicator')}</span>
            <code class="enrich-ioc">${escapeHtml(m.value)}</code>
            ${escapeHtml(m.label)}
          </li>`).join('')}
      </ul>
      ${ai.signals?.length ? `<div class="report-tags" style="margin-top:0.5rem">${signalHTML}</div>` : ''}
      <p class="ai-disclaimer">Matched against Scam Harbor's moderator-maintained list. No AI was used for this result.</p>
    </div>` : `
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
  const banner = checkResult.querySelector('.result-risk');
  const currentRisk = banner?.dataset.risk ?? 'low';
  if (banner && (riskOrder[ai.risk] ?? 0) > (riskOrder[currentRisk] ?? 0)) {
    setBanner(banner, ai.risk, {
      eyebrow: 'Risk assessment',
      summary: known
        ? 'This message contains a sender, link or number already known to be used in scams. Do not act on it, click any links, or share personal information.'
        : undefined
    });
    // The rules said "low", so the page offered a "still feels off?" prompt.
    // After an AI upgrade that wording contradicts the result.
    const override = checkResult.querySelector('.result-override');
    if (override) {
      override.querySelector('p').textContent = 'Help warn others by reporting this message.';
      override.querySelector('#override-btn').textContent = 'Report it';
    }
  } else {
    settlePendingBanner('Risk assessment');
  }

  reportFindings = {
    category: ai.category || reportFindings.category,
    signals:  ai.signals?.length ? ai.signals : reportFindings.signals
  };
  prefillReport();
}

// ── Verdict banner ────────────────────────────────────────────────────────────
const RISK_LABELS  = { high: 'High risk', medium: 'Watch closely', low: 'Looks okay', inconclusive: 'Cannot assess yet', pending: 'Still checking…' };
const RISK_CLASSES = { high: 'risk-high', medium: 'risk-medium', low: 'risk-low', inconclusive: 'risk-inconclusive', pending: 'risk-pending' };
const RISK_ICONS   = { high: '!', medium: '!', low: '✓', inconclusive: '?', pending: '…' };
const RISK_SUMMARIES = {
  high:         'This message contains several warning signs common in scams. Do not act on it, click any links, or share personal information.',
  medium:       'This message shows patterns that scammers commonly use. Pause and verify independently before responding.',
  low:          'No clear scam signals were detected, but always stay cautious with unexpected messages.',
  inconclusive: 'We have no message text to check. Go back and type or paste the words of the message to get an assessment.',
  pending:      'Our quick pattern check found nothing obvious. A deeper check is running, so please wait for it before deciding anything.'
};

function bannerInnerHTML(state, eyebrow) {
  return `
      <span class="result-risk-icon" aria-hidden="true">${RISK_ICONS[state]}</span>
      <div class="result-risk-body">
        <p class="eyebrow">${eyebrow}</p>
        <p class="result-risk-label">${RISK_LABELS[state]}</p>
        <p class="result-summary">${RISK_SUMMARIES[state]}</p>
      </div>`;
}

function setBanner(banner, risk, { eyebrow, summary } = {}) {
  banner.className = `result-risk ${RISK_CLASSES[risk]}`;
  banner.dataset.risk = risk;
  delete banner.dataset.pending;
  banner.querySelector('.result-risk-icon').textContent  = RISK_ICONS[risk];
  banner.querySelector('.result-risk-label').textContent = RISK_LABELS[risk];
  banner.querySelector('.result-summary').textContent    = summary ?? RISK_SUMMARIES[risk];
  if (eyebrow) banner.querySelector('.eyebrow').textContent = eyebrow;
}

// While the AI check runs, a "low" from the rules is held back: a big green
// "Looks okay" that turns red a few seconds later is worse than a short wait.
function settlePendingBanner(eyebrow) {
  const banner = checkResult.querySelector('.result-risk');
  if (banner?.dataset.pending) setBanner(banner, banner.dataset.risk, { eyebrow });
}

// ── Report form ───────────────────────────────────────────────────────────────
// What the check found, used to fill in the report form for the visitor
let reportFindings = { category: null, signals: [] };

function submitFormHTML() {
  const options = (items) => items.map(([value, name]) => `<option value="${value}">${name}</option>`).join('');
  return `
      <p class="eyebrow">Report to community</p>
      <p class="result-row-label">Help warn others by submitting this. We filled in what we could from the check above, so change anything that isn’t right.</p>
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
              ${options(PLATFORMS.map(p => [p, p]))}
            </select>
          </label>
          <label class="submit-label">
            Category
            <select id="submit-category" class="submit-select">
              <option value="">Select category</option>
              ${options(SUBMIT_CATEGORIES.map(c => [c.slug, c.name]))}
            </select>
          </label>
        </div>
      </div>
      <div class="consent-block">
        <div class="consent-option">
          <label class="consent-label">
            <input type="checkbox" id="share-misp" aria-describedby="share-misp-info" />
            <span>Also share the full report with security teams (optional)</span>
          </label>
          <div class="consent-info" id="share-misp-info">
            <p>Security teams use shared threat feeds to recognize and block scams. If you tick this, the approved report is also added to our public feed in MISP format, a common standard for sharing threats.</p>
            <p>It includes the title, the full message, where you received it, the type of scam, the warning signs, and the links, addresses and numbers in it. Once others have copied it from the feed, we can’t take those copies back.</p>
          </div>
        </div>
        <div class="consent-terms" id="submit-terms">
          <p><strong>By submitting, you agree</strong> that we publish this report on Scam Harbor after a moderator has reviewed it. The message is shown as you entered it. The links, addresses and numbers in it also appear in our public <a href="./iocs.html" target="_blank" rel="noopener">indicator list and feed</a>.</p>
          <p>Remove your own name, email and phone number first: choose “Edit message” at the top of this page. <a href="./privacy.html#reports" target="_blank" rel="noopener">How we handle reports</a></p>
        </div>
      </div>
      <div id="human-check" class="human-check"></div>
      <button id="submit-report-btn" class="button button-primary" type="button" aria-describedby="submit-terms">Submit report</button>
      <div id="submit-status" aria-live="polite"></div>`;
}

// The "I'm a human" check. Cloudflare's script is only loaded once its
// place in the form scrolls into view, so checking a message never contacts them.
const TURNSTILE_SRC = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
let _turnstile = null;
let humanWidget = null;
let humanToken = '';

function loadTurnstile() {
  _turnstile ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = TURNSTILE_SRC;
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => { _turnstile = null; script.remove(); reject(new Error('turnstile_load')); };
    document.head.append(script);
  });
  return _turnstile;
}

function setUpHumanCheck() {
  humanToken = '';
  if (humanWidget !== null) { window.turnstile?.remove(humanWidget); humanWidget = null; }
  const box = document.getElementById('human-check');
  const observer = new IntersectionObserver((entries) => {
    if (!entries.some(e => e.isIntersecting)) return;
    observer.disconnect();
    showHumanCheck(box);
  });
  observer.observe(box);
}

async function showHumanCheck(box) {
  try {
    const turnstile = await loadTurnstile();
    if (!box.isConnected) return;   // another message was checked meanwhile
    box.replaceChildren();
    humanWidget = turnstile.render(box, {
      sitekey: TURNSTILE_SITE_KEY,
      theme: 'light',
      callback: (token) => { humanToken = token; document.getElementById('human-check-missing')?.remove(); },
      'expired-callback': () => { humanToken = ''; },
      'error-callback': () => { humanToken = ''; }
    });
  } catch (err) {
    console.error('Human check error:', err);
    if (!box.isConnected) return;
    box.innerHTML = `<p class="submit-error">The “I’m a human” check didn’t load. An ad blocker or your connection may be stopping it. <button type="button" class="button button-secondary">Try again</button></p>`;
    box.querySelector('button').addEventListener('click', () => showHumanCheck(box));
  }
}

// A token works once, so a failed attempt needs a new one
function resetHumanCheck() {
  humanToken = '';
  if (humanWidget !== null) window.turnstile?.reset(humanWidget);
}

// "Payment fraud: urgency, money request". Built only from our own labels, so
// nothing personal from the message can end up in a published title.
function suggestedTitle({ category, signals }) {
  const signs = signals.slice(0, 3).map(s => /^[A-Z]{2}/.test(s) ? s : s[0].toLowerCase() + s.slice(1)).join(', ');
  if (category) return signs ? `${category}: ${signs}` : category;
  return signs && signs[0].toUpperCase() + signs.slice(1);
}

function suggestedPlatform() {
  const chosen = document.getElementById('sender-platform')?.value;
  return chosen || { email: 'Email', sms: 'SMS', other: 'Other' }[selectedType?.id] || '';
}

// Runs when the form appears and again when the AI check finishes. A field the
// visitor has changed is left alone.
function prefillReport() {
  if (!document.getElementById('submit-section')) return;
  if (document.getElementById('submit-report-btn').disabled) return;   // already sent, or on its way

  const fill = (id, value) => {
    const el = document.getElementById(id);
    if (!value || el.value !== (el.dataset.suggested ?? '')) return;
    // Step 2 offers a few apps that are not in this list, such as Tinder
    if (el.options && ![...el.options].some(o => o.value === value)) el.add(new Option(value, value));
    el.value = value;
    el.dataset.suggested = value;
  };
  fill('submit-title', suggestedTitle(reportFindings));
  fill('submit-platform', suggestedPlatform());
  fill('submit-category', SUBMIT_CATEGORIES.find(c => c.name === reportFindings.category)?.slug);
}

// ── Render result ─────────────────────────────────────────────────────────────
function renderResult(risk, signals, category, text, imageOnly, aiPending) {
  // data-risk always holds what the rules found; "pending" is only how it looks
  const shown = aiPending && risk === 'low' ? 'pending' : risk;

  const signalHTML = signals.length
    ? signals.map(s => `<span class="badge">${s}</span>`).join('')
    : `<span class="badge">None detected</span>`;

  const imageNote = imageOnly ? `
    <div class="result-row result-row--prompt">
      <p class="result-row-label">Next step</p>
      <p class="result-summary" style="margin:0">We couldn't read the words in your screenshot. Choose "Edit message" and type what it says into the message box. Even a few lines is enough for the checker to identify red flags.</p>
    </div>` : '';

  const submitSection = risk === 'low' ? '' : `<div class="submit-section" id="submit-section">${submitFormHTML()}</div>`;

  const checkedText = hideOwnAddresses(text).trim();
  const attachmentNote = parsedEmlData?.attachmentFindings?.length ? `
    <div class="result-row result-row--prompt">
      <p class="result-row-label">Attachment is not what it claims to be</p>
      <ul class="result-summary" style="margin:0;padding-left:1.2rem">
        ${parsedEmlData.attachmentFindings.map(f => `<li>${escapeHtml(f)}</li>`).join('')}
      </ul>
      <p class="result-summary" style="margin:0.5rem 0 0">Do not open the attachment or click anything inside it.</p>
    </div>` : '';

  checkResult.innerHTML = `
    <div class="result-risk ${RISK_CLASSES[shown]}" data-risk="${risk}"${shown === 'pending' ? ' data-pending="1"' : ''}>${bannerInnerHTML(shown, 'Quick assessment')}
    </div>
    <div id="ai-analysis" class="ai-analysis"></div>
    ${imageNote}
    ${attachmentNote}
    ${category ? `<div class="result-row"><p class="result-row-label">Possible type</p><span class="pill">${category}</span></div>` : ''}
    <div class="result-row">
      <p class="result-row-label">Signs our own rules found</p>
      <div class="report-tags">${signalHTML}</div>
    </div>
    <div class="result-action">
      <strong>What to do next</strong>
      <p>Stop responding. Do not click any links or share codes. Verify through the official platform or organization directly. If money or personal data was already shared, contact your bank and report the incident.</p>
    </div>
    <div id="ioc-enrich" class="ioc-enrich"></div>
    ${checkedText ? `
      <details class="result-checked">
        <summary>The message we checked</summary>
        <pre>${escapeHtml(checkedText)}</pre>
      </details>` : ''}
    ${submitSection}
    ${risk === 'low' ? `
      <div class="result-override">
        <p>Something still feels off even though no signals were detected?</p>
        <button id="override-btn" class="button button-secondary" type="button">Report it anyway</button>
      </div>` : ''}
  `;

  if (text.trim()) {
    const iocs = extractIOCs(hideOwnAddresses(text));
    enrichIOCs(iocs, checkResult);
  }

  reportFindings = { category, signals };
  if (risk !== 'low') {
    prefillReport();
    setUpHumanCheck();
    document.getElementById('submit-report-btn')
      .addEventListener('click', () => handleSubmit(text, signals));
  } else {
    document.getElementById('override-btn').addEventListener('click', () => {
      document.getElementById('override-btn').closest('.result-override').remove();
      const section = document.createElement('div');
      section.className = 'submit-section';
      section.id = 'submit-section';
      section.innerHTML = submitFormHTML();
      checkResult.appendChild(section);
      prefillReport();
      setUpHumanCheck();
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
  const shareMisp      = document.getElementById('share-misp').checked;

  if (!title) {
    statusEl.innerHTML = `<p class="submit-error">Please add a title before submitting.</p>`;
    document.getElementById('submit-title').focus();
    return;
  }

  if (!humanToken) {
    statusEl.innerHTML = `<p class="submit-error" id="human-check-missing">Please complete the “I’m a human” check above the button first.</p>`;
    return;
  }

  // Determine platform from sender selection if not overridden
  const senderPlatform = document.getElementById('sender-platform')?.value;
  const effectivePlatform = platform || senderPlatform || selectedType?.label || null;

  // The text was captured when the message was analysed; make sure the
  // reporter's own address is out of it before anything is stored.
  // Addresses found in the message are remembered first, so the title is
  // cleaned of them too.
  const senderValue = document.getElementById('sender-value')?.value;
  ownAddresses = [...new Set([...ownAddresses, ...recipientsInText(messageText, senderValue)])];
  messageText = hideOwnAddresses(messageText);

  submitBtn.disabled = true;
  submitBtn.textContent = 'Submitting…';
  statusEl.innerHTML = '';

  try {
    const categoryId = await categoryIdFromSlug(categorySlug);
    const { data, error } = await getDb().functions.invoke('submit-report', {
      body: {
        token: humanToken,
        // Publication is agreed to by submitting, see submitFormHTML()
        report: {
          title:        hideOwnAddresses(title),
          message_text: messageText || null,
          platform:     effectivePlatform,
          category_id:  categoryId,
          share_misp:   shareMisp,
          signals:      detectedSignals
        }
      }
    });
    if (error) {
      let code = 'failed';
      try { code = (await error.context?.json())?.error ?? code; } catch { /* keep default */ }
      throw new Error(code);
    }
    const reportId = data.id;

    // Store indicators: everything found in the text, plus who sent it
    const rows = indicatorRows(messageText).map(r => ({ ...r, report_id: reportId }));
    let indicatorsFailed = false;
    if (rows.length) {
      const { error: attrError } = await getDb().from('attributes').insert(rows);
      if (attrError) { console.error('Indicator save error:', attrError); indicatorsFailed = true; }
    }

    statusEl.innerHTML = `<p class="submit-success">Thank you — your report is in the moderation queue and will be reviewed before being published.${indicatorsFailed ? ' The links and addresses from the message could not be saved with it.' : ''}</p>`;
    submitBtn.textContent = 'Submitted';
    countVisitAction('report-sent');

  } catch (err) {
    console.error('Submit error:', err);
    statusEl.innerHTML = `<p class="submit-error">${submitErrorText(err)}</p>`;
    resetHumanCheck();
    submitBtn.disabled = false;
    submitBtn.textContent = 'Submit report';
  }
}

// Error codes come from the submit-report function
function submitErrorText(err) {
  const messages = {
    not_verified: 'Your report was not sent. We couldn’t confirm that you’re a human. Please do the check again and resubmit.',
    daily_limit:  'Your report was not sent. We have received more reports today than we can review. Please try again tomorrow.',
    rate_limited: 'Your report was not sent. We have received several reports from your connection in the past hour. Please try again in an hour.'
  };
  return messages[err?.message] ?? 'Something went wrong. Please try again.';
}

// The sender typed in step 2 (or read from an uploaded email)
function senderIndicator() {
  const value = (document.getElementById('sender-value')?.value ?? '').trim();
  if (!value || value.length > 200) return null;
  const email = addressesIn(value)[0];
  if (email) return { type: 'email', value: email };
  if (/^\+?[\d\s().-]{7,24}$/.test(value) && value.replace(/\D/g, '').length >= 7) return { type: 'phone', value };
  if (['dm', 'chat', 'dating'].includes(selectedType?.id)) return { type: 'username', value };
  return null;
}

function indicatorRows(messageText) {
  const iocs = extractIOCs(messageText || '');
  const candidates = [
    ...iocs.urls.map(value    => ({ type: 'url',    value, context: 'auto-extracted' })),
    ...iocs.domains.map(value => ({ type: 'domain', value, context: 'auto-extracted' })),
    ...iocs.emails.map(value  => ({ type: 'email',  value: value.toLowerCase(), context: 'auto-extracted' })),
    ...iocs.phones.map(value  => ({ type: 'phone',  value, context: 'auto-extracted' })),
    ...iocs.ips.map(value     => ({ type: 'ip',     value, context: 'auto-extracted' }))
  ];
  for (const value of parsedEmlData?.attachmentLinks ?? []) candidates.push({ type: 'url', value, context: 'attachment-link' });
  if (parsedEmlData?.replyTo) candidates.unshift({ type: 'email', value: parsedEmlData.replyTo, context: 'reply-to' });
  const sender = senderIndicator();
  if (sender) candidates.unshift({ ...sender, context: 'sender' });

  const seen = new Set();
  return candidates.filter(({ type, value }) => {
    const key = `${type}|${type === 'phone' ? value.replace(/\D/g, '') : value.toLowerCase()}`;
    if (seen.has(key) || (type === 'email' && ownAddresses.includes(value.toLowerCase()))) return false;
    seen.add(key);
    return true;
  });
}

async function categoryIdFromSlug(slug) {
  if (!slug) return null;
  const { data } = await getDb().from('categories').select('id').eq('slug', slug).single();
  return data?.id ?? null;
}
