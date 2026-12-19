# AI second opinion: setup and deploy

The message checker runs its pattern rules in the browser first. When the rules can't call a message **high risk** on their own, `check.js` redacts personal details and asks the `analyse-message` Supabase Edge Function for a second opinion from Claude Haiku 5.5.

```
check.js rules ──high──▶ show result (no AI call)
     │
     └─ low / medium ─▶ redact in browser ─▶ analyse-message (Supabase)
                                              ├─ re-redact, run signal_patterns + known_observables
                                              ├─ known indicator hit ─▶ high risk, no AI call
                                              ├─ rate limit (per visitor + daily cap)
                                              ├─ Claude Haiku 5.5, structured JSON output
                                              └─ validate, apply hard overrides ─▶ check.js shows it
```

## Deploy (one time)

Run these from the repo root. You need the Supabase CLI, run through `npx`.

1. **Create an Anthropic API key** in the Claude Console (platform.claude.com). Add a little prepaid credit and **set a monthly spend limit**. That limit is your hard cost ceiling.
2. **Store it as a Supabase secret.** Never commit it.
   ```sh
   npx supabase secrets set ANTHROPIC_API_KEY=sk-ant-... --project-ref fahdvfrhwgyymmzhrmay
   ```
3. **Apply the rate-limit migration.**
   ```sh
   npx supabase db push --project-ref fahdvfrhwgyymmzhrmay
   ```
   Or paste `supabase/migrations/007_ai_rate_limit.sql` into the Supabase SQL editor.
4. **Deploy the functions.** Deploy `enrich-iocs` too, so the URLhaus check also comes online.
   ```sh
   npx supabase functions deploy analyse-message --no-verify-jwt --project-ref fahdvfrhwgyymmzhrmay
   npx supabase functions deploy enrich-iocs --project-ref fahdvfrhwgyymmzhrmay
   ```
5. **Push to GitHub.** Netlify redeploys the site with the updated `check.js`, `check.html` and `styles.css`.

## Optional secrets

| Secret | Default | Purpose |
|---|---|---|
| `ANTHROPIC_MODEL` | `claude-haiku-5-5` | Switch models without a code change |
| `ALLOWED_ORIGINS` | scamharbor.com, www.scamharbor.com, scamharbor.netlify.app plus localhost ports | Sites allowed to call the function |
| `AI_PER_VISITOR_LIMIT` | `10` | AI checks per visitor per 10 minutes |
| `AI_DAILY_LIMIT` | `2000` | AI checks per day across the whole site |
| `RATE_LIMIT_SALT` | built-in | Salt for hashing visitor IPs. Set any random string. |

## Safety measures built in

- **Redaction before anything leaves the browser.** Names in greetings, emails, phone numbers, one-time codes, card and Social Security numbers, and link query strings are replaced with placeholders. The function redacts again in case someone calls it directly.
- **Indicators are kept apart from the AI.** Phone numbers, emails, domains and URLs, plus the sender field, go to the function only for matching against `known_observables`. They are never sent to Claude.
- **Prompt injection.** The message is wrapped in random boundary tags and treated as evidence only. Text addressed to an AI is flagged as "AI manipulation attempt" and forced to high risk in code.
- **Known indicators skip the AI.** A `known_observables` hit returns a high-risk verdict straight from the list: Claude is not called and no rate limit is spent. Moderators manage the list under **Known bad indicators** on the admin page.
- **Code-level overrides.** The AI can only raise the banner's risk, never lower it.
- **Escaped output.** All AI and URLhaus text is HTML-escaped before display, so a crafted message can't inject script through the AI's reply. This matters most for logged-in moderators.
- **No content logging.** The function logs only error status codes. Visitor IPs are stored only as salted hashes in `ai_rate_limits`.
- **Rate limit can't be dodged with a made-up address.** Visitors are counted by the address Supabase's proxy reports (`cf-connecting-ip`), not by the part of `x-forwarded-for` that the caller can fill in. An IPv6 network (/64) counts as one visitor.
- **Generic errors.** API error details are no longer sent back to the browser.

## Fixed along the way

- **`signal_patterns` regexes.** The seeded rules use Postgres-style `\y` word boundaries, which JavaScript reads as a literal "y". The function now converts `\y` to `\b`, so rules like "act now" and the gift-card pattern actually match.
- **Model.** Upgraded from Claude Haiku 4.5 to Claude Haiku 5.5, with structured outputs. The JSON always matches the schema, so no more parse failures.

## Turning AI findings into rules

Every AI verdict includes `pattern_description`: one generic sentence with no personal details, describing the scam pattern. A natural next step is to store it, along with `signals`, when a report is submitted. Moderators can then turn repeated patterns into new `signal_patterns` rows, so next time the rules catch them without an AI call.
