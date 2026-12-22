"""Rebuilds video-prompts/NN-*.md from the guides in patterns/ and video-prompts/_style.md.
Run from the project root:  python3 scripts/build-video-prompts.py .
"""
import re, html, sys, os
root = sys.argv[1]
guides = [
 ("one-time-codes","01"),("caller-id-spoofing","02"),("domain-tricks","03"),
 ("advance-fee-fraud","04"),("impersonation","05"),("urgency","06"),
 ("relationship-grooming","07"),("padlock-myth","08"),("emotion-attack-surface","09")]

def clean(x):
    x = re.sub(r'<svg.*?</svg>','',x,flags=re.S)
    x = re.sub(r'<button.*?</button>','',x,flags=re.S)
    x = re.sub(r'<li[^>]*>','\n- ',x)
    x = re.sub(r'<ol[^>]*>','\n',x)
    x = re.sub(r'<h2[^>]*>(.*?)</h2>',lambda m:'\n\n### '+re.sub('<[^>]+>','',m.group(1)).strip()+'\n',x,flags=re.S)
    x = re.sub(r'<p class="example-scenario">(.*?)</p>',r'\n\n**Example: \1**\n',x,flags=re.S)
    x = re.sub(r'</p>|</div>|</ul>|</figure>|</details>','\n',x)
    x = re.sub(r'<[^>]+>','',x)
    x = html.unescape(x)
    x = re.sub(r'[ \t]+',' ',x)
    x = re.sub(r'\n[ \t]+','\n',x)
    x = re.sub(r'(\n- [^\n]*)\n\n(?=- )',r'\1\n',x)
    while re.search(r'(\n- [^\n]*)\n\n- ',x): x = re.sub(r'(\n- [^\n]*)\n\n- ',r'\1\n- ',x)
    return re.sub(r'\n{3,}','\n\n',x).strip()

STYLE = open(os.path.join(root,'video-prompts','_style.md')).read().strip()

for slug,num in guides:
    s = open(f'{root}/patterns/{slug}.html').read()
    title = clean(re.search(r'<h1[^>]*>(.*?)</h1>',s,re.S).group(1))
    lede = clean(re.search(r'<p class="lede">(.*?)</p>',s,re.S).group(1))
    main = re.search(r'<main.*?</main>',s,re.S).group(0)
    body = main.split('<h2>Related patterns')[0]
    body = body[body.index('<section class="section"'):] if 'data-scene' not in body else body[body.index('<h2'):]
    body = re.sub(r'<p>Already read out a code\?.*?</p>','',body,flags=re.S)
    body = re.sub(r'<h2>Related patterns.*','',body,flags=re.S)
    text = clean(body)
    text = re.sub(r'^### Watch how it happens\n+(Watch \(.*?\)\n)?','### The scene already on the site (use it as the story)\n',text)
    text = re.sub(r'\n(Play|Back|Next|Read it as text)\n','\n',text)
    text = re.sub(r'\n?Already read out a code\?.*','',text)
    out = f"""# Video prompt {num}: {title}

Copy everything below the line into a new chat in the Claude desktop app.

---

{STYLE}

## The guide to turn into a video

**Title:** {title}

**Summary:** {lede}

{text}

## Your task

Make the video package for this guide, in this order:

1. **Angle.** One sentence: the single idea a viewer should remember.
2. **Script.** About 60 seconds (150 to 170 spoken words). Open with a hook in the first 3 seconds. Tell one short story with a named everyday person, then show the safe response. End with the one-line rule.
3. **Storyboard table.** Columns: Shot number, Seconds, What we see, Voiceover, On-screen caption. Six to ten shots.
4. **Captions file.** The full script as an SRT file I can paste into a text file.
5. **Visual prompts.** One short prompt per shot for an AI image or video tool, following the visual rules above.
6. **Post copy.** A title, a two-sentence description and five hashtags for Facebook and YouTube Shorts.
7. **Fact check.** List every claim in the script and mark the line of the guide it comes from. Flag anything that is not in the guide.

Ask me one question at the start only if something essential is missing. Otherwise begin straight away.
"""
    open(f'{root}/video-prompts/{num}-{slug}.md','w').write(out)
    print(num,slug,len(out.split()))
