# Video prompts for the scam guides

Nine ready-to-paste prompts, one per guide on https://scamharbor.com/guides.html.

## How to use one

1. Open the Claude desktop app and start a **new chat** (one chat per video).
2. Open the prompt file, for example `01-one-time-codes.md`, and copy everything below the line.
3. Paste it and send. Claude replies with:
   an angle, a 60-second script, a storyboard table, an SRT captions file,
   one image/video prompt per shot, post copy, and a fact check against the guide.
4. Read the fact check. Anything marked "not in the guide" should be fixed or removed before posting.
5. Ask for changes in the same chat ("make the hook shorter", "use a grandmother instead of Dana").

## Making the actual video

Claude writes the script, storyboard, captions and the prompts. It does not render video itself.
Use the storyboard with whichever tool you like:

- **Slides or Canva / CapCut:** one slide per shot, paste the caption, add the voiceover.
- **An AI image or video generator:** paste the "visual prompt" for each shot, then assemble the clips.
- **Your own voice:** read the voiceover column. A real, warm voice works well for this audience.

Always add the captions (SRT). Most people watch with the sound off.

## Files

| File | Guide |
|---|---|
| 01-one-time-codes.md | Your one-time code is your front door key (has a ready-made story, Dana) |
| 02-caller-id-spoofing.md | Caller ID is trivially faked |
| 03-domain-tricks.md | The real domain hides in plain sight |
| 04-advance-fee-fraud.md | Pay to receive is always fraud |
| 05-impersonation.md | Impersonation |
| 06-urgency.md | Urgency and panic |
| 07-relationship-grooming.md | Relationship grooming |
| 08-padlock-myth.md | The padlock means nothing |
| 09-emotion-attack-surface.md | Emotion is the attack surface |

## Changing the tone or look of all videos

Edit `_style.md` (voice, palette, rules), then rebuild the nine files:

    cd /srv/sites/scamharbor
    python3 scripts/build-video-prompts.py .

If a guide on the site changes, the same command refreshes the prompt.

## Making a video from real reports

`scripts/misp-video-prompt.py` pairs reports from MISP with one of the guides above. The reports give the
story, the guide gives the facts. Run it from the project folder, on a computer that can `ssh` to the server:

    python3 scripts/misp-video-prompt.py --list
    python3 scripts/misp-video-prompt.py --events 4,6 --guide 07 --name stranger-texts

The prompt is saved in `video-prompts/from-misp/`. It removes links, addresses, numbers and the names listed in
`video-prompts/private-names.txt`, but it can miss things. **Read every prompt before you paste it.**
Both are left out of git, because the prompts come from real messages and this repository is public.
