#!/usr/bin/env python3
"""
ScamHarbor — Moderation CLI
Review and approve/dismiss pending submissions from the terminal.

Setup:
  Copy ../.env.example to ../.env and fill in SUPABASE_SERVICE_ROLE_KEY.
  Then run:  python3 scripts/review.py
"""

import os
import sys
import textwrap
from datetime import datetime, timezone

# ── Credential loading ────────────────────────────────────────────────────────

SUPABASE_URL = 'https://fahdvfrhwgyymmzhrmay.supabase.co'

def load_env():
    """Load .env from the project root (one level up from scripts/)."""
    env_path = os.path.join(os.path.dirname(__file__), '..', '.env')
    env_path = os.path.normpath(env_path)
    if os.path.exists(env_path):
        with open(env_path) as f:
            for line in f:
                line = line.strip()
                if line and not line.startswith('#') and '=' in line:
                    k, _, v = line.partition('=')
                    os.environ.setdefault(k.strip(), v.strip().strip('"').strip("'"))

load_env()

SERVICE_ROLE_KEY = os.environ.get('SUPABASE_SERVICE_ROLE_KEY', '')
if not SERVICE_ROLE_KEY:
    print('\033[31mError:\033[0m SUPABASE_SERVICE_ROLE_KEY is not set.')
    print('Copy .env.example to .env and add your service role key.')
    print('Find it at: Supabase Dashboard → Project Settings → API → service_role key')
    sys.exit(1)

# ── Supabase client ───────────────────────────────────────────────────────────

try:
    from supabase import create_client
except ImportError:
    print('\033[31mError:\033[0m supabase package not found. Run: pip install supabase')
    sys.exit(1)

db = create_client(SUPABASE_URL, SERVICE_ROLE_KEY)

# ── ANSI colours ──────────────────────────────────────────────────────────────

R  = '\033[31m'   # red
G  = '\033[32m'   # green
Y  = '\033[33m'   # yellow
B  = '\033[34m'   # blue
M  = '\033[35m'   # magenta
C  = '\033[36m'   # cyan
W  = '\033[37m'   # white
DIM = '\033[2m'
BOLD = '\033[1m'
RST = '\033[0m'

SEV_COLOR = {'low': G, 'medium': Y, 'high': R}
CONF_COLOR = {
    'unreviewed':          DIM + W,
    'community_confirmed': C,
    'moderator_confirmed': G,
    'dismissed':           DIM,
}

def hr(char='─', width=60):
    return DIM + char * width + RST

def wrap(text, width=58, indent='  '):
    if not text:
        return DIM + '  (no message text)' + RST
    lines = []
    for para in text.splitlines():
        if para.strip():
            lines.extend(textwrap.wrap(para, width=width, initial_indent=indent,
                                       subsequent_indent=indent))
        else:
            lines.append('')
    return '\n'.join(lines)

# ── Data fetching ─────────────────────────────────────────────────────────────

def fetch_queue(confidence):
    res = (db.table('reports')
             .select('id, title, platform, confidence, severity, '
                     'submitted_at, share_community, share_misp')
             .eq('confidence', confidence)
             .order('submitted_at')
             .execute())
    return res.data or []

def fetch_report(report_id):
    res = (db.table('reports')
             .select('*')
             .eq('id', report_id)
             .single()
             .execute())
    return res.data

def fetch_signals(report_id):
    res = (db.table('signals')
             .select('label')
             .eq('report_id', report_id)
             .execute())
    return [r['label'] for r in (res.data or [])]

def fetch_iocs(report_id):
    res = (db.table('attributes')
             .select('type, value')
             .eq('report_id', report_id)
             .execute())
    return res.data or []

def fetch_categories():
    res = db.table('categories').select('id, name').execute()
    return {r['id']: r['name'] for r in (res.data or [])}

# ── Actions ───────────────────────────────────────────────────────────────────

def approve(report_id, severity):
    db.table('reports').update({
        'confidence':  'moderator_confirmed',
        'severity':    severity,
        'reviewed_at': datetime.now(timezone.utc).isoformat(),
    }).eq('id', report_id).execute()

def dismiss(report_id):
    db.table('reports').update({
        'confidence':  'dismissed',
        'reviewed_at': datetime.now(timezone.utc).isoformat(),
    }).eq('id', report_id).execute()

# ── Display helpers ───────────────────────────────────────────────────────────

def fmt_date(iso):
    if not iso:
        return '—'
    try:
        dt = datetime.fromisoformat(iso.replace('Z', '+00:00'))
        return dt.strftime('%Y-%m-%d %H:%M UTC')
    except Exception:
        return iso

def print_queue(items, label):
    if not items:
        print(f'  {DIM}No {label} reports.{RST}')
        return
    print(f'\n  {BOLD}{label.upper()} ({len(items)}){RST}')
    print(f'  {"#":>5}  {"Title":<38}  {"Platform":<14}  {"Submitted"}')
    print(f'  {DIM}{"─"*5}  {"─"*38}  {"─"*14}  {"─"*20}{RST}')
    for r in items:
        title = (r['title'] or '')[:37]
        plat  = (r['platform'] or '—')[:13]
        date  = fmt_date(r['submitted_at'])[:19]
        print(f'  {C}{r["id"]:>5}{RST}  {title:<38}  {plat:<14}  {DIM}{date}{RST}')

def print_report_detail(r, categories):
    signals = fetch_signals(r['id'])
    iocs    = fetch_iocs(r['id'])
    cat     = categories.get(r.get('category_id'), '—')
    sev_c   = SEV_COLOR.get(r['severity'], W)
    conf_c  = CONF_COLOR.get(r['confidence'], W)

    print()
    print(hr('═'))
    print(f'  {BOLD}Report #{r["id"]}{RST}   '
          f'{conf_c}{r["confidence"]}{RST}   '
          f'severity: {sev_c}{r["severity"]}{RST}')
    print(hr())
    print(f'  {BOLD}Title:{RST}     {r["title"]}')
    print(f'  {BOLD}Platform:{RST}  {r.get("platform") or "—"}')
    print(f'  {BOLD}Category:{RST}  {cat}')
    print(f'  {BOLD}Submitted:{RST} {fmt_date(r.get("submitted_at"))}')
    share = []
    if r.get('share_community'):
        share.append('community feed')
    if r.get('share_misp'):
        share.append('MISP export')
    print(f'  {BOLD}Sharing:{RST}   {", ".join(share) or "none"}')

    if signals:
        labels = '  '.join(f'{Y}⚑ {s}{RST}' for s in signals)
        print(f'\n  {BOLD}Signals:{RST}')
        print(f'    {labels}')

    if iocs:
        print(f'\n  {BOLD}IOCs:{RST}')
        for ioc in iocs:
            print(f'    {DIM}{ioc["type"]:>8}{RST}  {ioc["value"]}')

    if r.get('message_text'):
        print(f'\n  {BOLD}Message:{RST}')
        print(wrap(r['message_text']))

    print(hr('═'))

# ── Interactive review loop ───────────────────────────────────────────────────

def ask(prompt, valid_chars, default=None):
    hint = '/'.join(
        c.upper() if c == default else c
        for c in valid_chars
    )
    while True:
        try:
            raw = input(f'{prompt} [{hint}]: ').strip().lower()
        except (EOFError, KeyboardInterrupt):
            print()
            return 'q'
        if not raw and default:
            return default
        if raw in valid_chars:
            return raw
        print(f'  {DIM}Enter one of: {", ".join(valid_chars)}{RST}')

def review_report(r, categories):
    print_report_detail(r, categories)

    if r['confidence'] == 'moderator_confirmed':
        print(f'  {G}Already approved.{RST}')
        action = ask('Action', ['d', 's', 'q'], default='s')
    else:
        action = ask('Action  a=approve  d=dismiss  s=skip  q=quit',
                     ['a', 'd', 's', 'q'], default='s')

    if action == 'q':
        return False  # signal caller to stop

    if action == 'a':
        sev = ask('Severity  l=low  M=medium  h=high', ['l', 'm', 'h'], default='m')
        severity_map = {'l': 'low', 'm': 'medium', 'h': 'high'}
        severity = severity_map[sev]
        approve(r['id'], severity)
        sev_c = SEV_COLOR[severity]
        print(f'  {G}✓ Report #{r["id"]} approved — severity: {sev_c}{severity}{RST}')

    elif action == 'd':
        confirm = ask(f'Dismiss report #{r["id"]}? y/n', ['y', 'n'], default='n')
        if confirm == 'y':
            dismiss(r['id'])
            print(f'  {DIM}✓ Report #{r["id"]} dismissed.{RST}')
        else:
            print(f'  {DIM}Skipped.{RST}')

    return True  # continue

# ── Main ──────────────────────────────────────────────────────────────────────

def main():
    print()
    print(f'  {BOLD}ScamHarbor — Moderation CLI{RST}')
    print(f'  {DIM}Connected to {SUPABASE_URL}{RST}')

    categories = fetch_categories()
    unreviewed = fetch_queue('unreviewed')
    community  = fetch_queue('community_confirmed')

    total = len(unreviewed) + len(community)
    if total == 0:
        print(f'\n  {G}Queue is empty — nothing to review.{RST}\n')
        return

    print_queue(unreviewed, 'unreviewed')
    print_queue(community,  'community confirmed')

    print(f'\n  {DIM}Enter a report # to review, or q to quit.{RST}')

    all_ids = {r['id'] for r in unreviewed + community}

    while True:
        try:
            raw = input(f'\n  {BOLD}Report #:{RST} ').strip().lower()
        except (EOFError, KeyboardInterrupt):
            print()
            break

        if raw in ('q', 'quit', 'exit'):
            break

        if not raw:
            continue

        # "next" shortcut — pick first unreviewed
        if raw in ('n', 'next'):
            remaining = fetch_queue('unreviewed') + fetch_queue('community_confirmed')
            if not remaining:
                print(f'  {G}Queue is empty.{RST}')
                break
            r = fetch_report(remaining[0]['id'])
        else:
            try:
                rid = int(raw)
            except ValueError:
                print(f'  {DIM}Enter a report number (integer).{RST}')
                continue

            if rid not in all_ids:
                print(f'  {DIM}Report #{rid} not in the current queue.{RST}')
                continue
            r = fetch_report(rid)

        if not r:
            print(f'  {R}Could not load report.{RST}')
            continue

        if not review_report(r, categories):
            break

        # Refresh queue display after action
        unreviewed = fetch_queue('unreviewed')
        community  = fetch_queue('community_confirmed')
        remaining  = len(unreviewed) + len(community)
        if remaining == 0:
            print(f'\n  {G}Queue cleared — all reports reviewed.{RST}')
            break
        print(f'\n  {DIM}{remaining} report(s) remaining.{RST}')
        all_ids = {r['id'] for r in unreviewed + community}

    print(f'\n  {DIM}Done.{RST}\n')


if __name__ == '__main__':
    main()
