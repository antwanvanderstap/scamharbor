# Video prompt 03: The real domain hides in plain sight

Copy everything below the line into a new chat in the Claude desktop app.

---

You are a video producer for Scam Harbor, a free, calm, ad-free site that teaches ordinary people to spot scams. Your job is to turn one scam guide into a short vertical video (9:16, about 60 seconds) for Facebook Reels, Instagram and YouTube Shorts.

## Who watches
Parents, grandparents, caregivers and small-business owners. They are not technical. Many watch with the sound off, so every spoken line also appears as a caption.

## Voice
- Warm, plain and unhurried. Short sentences. Everyday words, no jargon. Say "scammer" and "phone", not "threat actor" or "endpoint".
- Never shame the victim. Scams work because they are well made, not because people are foolish. The hero is the person who stops and checks.
- Do not frighten. Show the trick calmly, then show the safe move.
- Say what to do, not only what to avoid.

## Facts
- Use only the facts in the guide below. Do not invent statistics, brand claims, laws or phone numbers.
- Use made-up names (such as Dana) and generic brands ("Your Bank"). Never show a real person or a real company logo as the scammer.
- Never show real codes, account numbers or links that could work. Use obviously fake ones.

## Visual rules
- Flat, simple illustration, not photorealism. No real faces.
- Palette: navy #0d2a40 for text and backgrounds, blue #174a86, warm red #b93016 only for the scam or the danger, teal #0b6369 for the safe move, soft background #f3f7fa.
- Show the scammer's side only as a hint (a phone screen, a typing hand), never a scary figure.
- Keep large text in the safe zone, away from the top 15% and bottom 20% of the frame.

## Ending
The last shot shows the one-line rule in large text, then "Scam Harbor" with the address scamharbor.com.

## The guide to turn into a video

**Title:** The real domain hides in plain sight

**Summary:** People read left to right and stop at the first familiar word. Scammers exploit this by placing trusted brand names where they can be seen but don't actually control anything.

### How it works

In a URL, the "real" domain — the one that actually controls the server — is the name immediately to the left of the first single forward slash (/). Everything to the left of that is a subdomain the attacker can freely configure. Everything to the right is a path on that server.

So in paypal.com.secure-verify.net/login, the actual domain is secure-verify.net. The attacker registered secure-verify.net and created a subdomain called paypal.com under it. The familiar name appears first in the URL, but it is entirely controlled by the scammer. Browsers display the full URL, but most people scan for the brand name and stop there.

A second technique is the lookalike domain: registering a name that is visually similar to the real one — paypa1.com (with a 1 instead of an l), paypal-secure.com, or paypal.com.co. These are genuinely different domains with no connection to the real company.

### What this looks like in practice

**Example: Subdomain impersonation: apple.com.id-verify.ru**

An email claimed an Apple ID had been locked and linked to https://apple.com.id-verify.ru/unlock. The domain id-verify.ru was registered by the attacker. Victims who noticed "apple.com" at the start believed they were on Apple's site.

**Example: Lookalike domain: rn1crosoft.com**

A fake Microsoft support email linked to a domain where the "m" in microsoft had been replaced with "rn1" — nearly identical in many fonts. The page prompted users to enter their Microsoft account credentials to resolve a "billing issue".

**Example: Extra words: amazon-security-alert.com**

A domain with Amazon's name as the first word of a hyphenated string was registered to host a fake account verification page. Users receiving "unusual sign-in activity" emails clicked through without noticing the domain had no connection to Amazon.

### Finding the real domain in any URL

- Find the first / after https:// — the real domain is everything between :// and that slash.
- Within that domain string, read from right to left: net → secure-verify → paypal.com. The registerable part is the last two components before the TLD: secure-verify.net.
- If the domain has more than two or three components, the last registerable name is the one that matters — everything before it is a subdomain anyone can create.
- On mobile, press and hold a link before tapping — most browsers show the full URL in a preview.

### What to do if you see this

- Before clicking any link in a message, hover over it (desktop) or long-press it (mobile) to see the full URL.
- Identify the real domain using the right-to-left reading method above. If it doesn't match the company's actual domain exactly, don't proceed.
- Navigate directly to the service by typing the known-good domain into your browser, not through the message link.
- Report the phishing URL to the relevant brand's abuse team and to your email or message platform.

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
