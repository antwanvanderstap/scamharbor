"""Static analysis of a PDF inside the sandbox. Never executes anything in it.

Reads /in/sample.pdf (read-only), writes report.md, report.json, page PNGs and
the decompressed PDF to /out.
"""
import hashlib, json, re, subprocess, sys
from pathlib import Path
import pikepdf

SRC, OUT = Path('/in/sample.pdf'), Path('/out')
data = SRC.read_bytes()
rep = {
    'size': len(data),
    'sha256': hashlib.sha256(data).hexdigest(),
    'md5': hashlib.md5(data).hexdigest(),
    'header': data[:8].decode('latin1'),
    'file': subprocess.run(['file', '-b', str(SRC)], capture_output=True, text=True).stdout.strip(),
    'trailing_bytes_after_eof': len(data) - (data.rfind(b'%%EOF') + 5) if b'%%EOF' in data else None,
}
RISKY = ['/JS', '/JavaScript', '/OpenAction', '/AA', '/Launch', '/EmbeddedFile', '/EmbeddedFiles',
         '/SubmitForm', '/ImportData', '/GoToR', '/GoToE', '/RichMedia', '/XFA', '/AcroForm', '/URI', '/Encrypt']
rep['keyword_counts'] = {k: len(re.findall(re.escape(k).encode() + rb'(?![A-Za-z])', data)) for k in RISKY}

pdf = pikepdf.open(SRC)
rep['pages'] = len(pdf.pages)
rep['metadata'] = {str(k): str(v) for k, v in pdf.docinfo.items()}
try:
    with pdf.open_metadata() as m:
        rep['xmp'] = {k: str(v) for k, v in m.items()}
except Exception as e:
    rep['xmp'] = {'error': str(e)}

links, annots, fonts = [], [], set()
for n, page in enumerate(pdf.pages, 1):
    mb = [float(x) for x in page.MediaBox]
    for a in page.get('/Annots', []):
        rect = [round(float(x)) for x in a.get('/Rect', [])]
        action = a.get('/A')
        entry = {'page': n, 'subtype': str(a.get('/Subtype')), 'rect': rect,
                 'page_size': [round(mb[2] - mb[0]), round(mb[3] - mb[1])]}
        if action is not None:
            entry['action'] = {str(k): str(v) for k, v in action.items()}
            if '/URI' in action:
                links.append({'page': n, 'uri': str(action['/URI']), 'rect': rect})
        annots.append(entry)
    for _, f in page.get('/Resources', {}).get('/Font', {}).items():
        fonts.add(str(f.get('/BaseFont')))
rep['annotations'] = annots
rep['links'] = links
rep['fonts'] = sorted(fonts)
# Fraction of the page a link covers: a link over the whole "video" is a fake play button
for l in links:
    pw, ph = next((a['page_size'] for a in annots if a['rect'] == l['rect']), (1, 1))
    x0, y0, x1, y1 = l['rect']
    l['covers_page_pct'] = round(100 * max(0, x1 - x0) * max(0, y1 - y0) / (pw * ph))

embedded = []
for obj in pdf.objects:
    if isinstance(obj, pikepdf.Dictionary) and obj.get('/Type') == '/EmbeddedFile':
        embedded.append(str(obj.get('/Subtype')))
rep['embedded_files'] = embedded
rep['images'] = sum(1 for o in pdf.objects if isinstance(o, pikepdf.Stream) and o.get('/Subtype') == '/Image')

# Decompressed copy: hidden links and text become greppable
pdf.save(OUT / 'decompressed.pdf', stream_decode_level=pikepdf.StreamDecodeLevel.generalized,
         object_stream_mode=pikepdf.ObjectStreamMode.disable)
raw = (OUT / 'decompressed.pdf').read_bytes()
rep['all_urls_anywhere'] = sorted(set(m.decode('latin1') for m in re.findall(rb'https?://[^\s)<>"\'\\]+', raw)))

rep['text'] = subprocess.run(['mutool', 'draw', '-F', 'txt', '-o', '-', str(SRC)],
                             capture_output=True, text=True).stdout.strip()
subprocess.run(['mutool', 'draw', '-r', '110', '-o', str(OUT / 'page-%d.png'), str(SRC)], capture_output=True)

# Verdict hints
flags = []
if links: flags.append(f"{len(links)} clickable link(s): " + ', '.join(l['uri'] for l in links))
for l in links:
    if l['covers_page_pct'] >= 5: flags.append(f"link {l['uri']} covers {l['covers_page_pct']}% of the page: likely a fake play button")
if any(rep['keyword_counts'][k] for k in ('/JS', '/JavaScript', '/Launch', '/OpenAction', '/AA')): flags.append('contains script or auto-run actions')
if embedded: flags.append('contains embedded files')
if not rep['text']: flags.append('no extractable text: the page is probably an image')
if rep['images']: flags.append(f"{rep['images']} embedded image(s)")
rep['flags'] = flags

(OUT / 'report.json').write_text(json.dumps(rep, indent=2))
md = [f"# PDF sandbox report\n", f"- sha256: `{rep['sha256']}`", f"- size: {rep['size']} bytes, {rep['pages']} page(s)",
      f"- file: {rep['file']}", f"- bytes after last %%EOF: {rep['trailing_bytes_after_eof']}", '', '## Flags']
md += [f'- {f}' for f in flags] or ['- none']
md += ['', '## Risky keyword counts'] + [f'- {k}: {v}' for k, v in rep['keyword_counts'].items() if v]
md += ['', '## Links'] + [f"- p{l['page']} {l['uri']} rect={l['rect']} covers {l['covers_page_pct']}% of page" for l in links]
md += ['', '## All URLs in decompressed file'] + [f'- {u}' for u in rep['all_urls_anywhere']]
md += ['', '## Metadata'] + [f'- {k}: {v}' for k, v in {**rep['metadata'], **rep['xmp']}.items()]
md += ['', '## Fonts', ', '.join(rep['fonts']), '', '## Text on the page', '```', rep['text'] or '(none)', '```']
(OUT / 'report.md').write_text('\n'.join(md))
print('\n'.join(md))
