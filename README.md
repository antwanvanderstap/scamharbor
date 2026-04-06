# Scam Harbor MVP

This folder contains a lightweight prototype for Scam Harbor, a community-serving scam
awareness application. It is designed to educate people who are not deeply
involved in cyber threat intelligence, while still giving them a useful way to
share warnings and learn safe response habits.

## Product direction

The strongest version of this app is not just a feed of scary stories. It
should combine:

- trusted community reporting
- short educational explanations in plain language
- response checklists that tell people what to do next
- moderation and verification signals so rumors do not spread as facts

## Intended audience

- everyday social media users
- parents and caregivers
- small community groups
- creators, sellers, and side-hustle workers
- people who need practical guidance without security jargon

## Good MVP features

- searchable feed of scam reports
- categories like impersonation, account takeover, fake jobs, romance scams,
  payment fraud, and giveaway scams
- confidence labels such as `Unreviewed`, `Community confirmed`, and
  `Moderator confirmed`
- platform-specific response guides
- safe submission flow that removes or warns about personal data in screenshots
- educational pattern cards that teach users how scams work

## Suggested next build

If you want to turn this into a full application, a strong next stack would be:

- frontend: React or Vue
- backend: FastAPI, Laravel, or Node/Express
- database: PostgreSQL
- auth: email magic link or social login
- moderation: queue for report review and screenshot redaction

## Important design principle

Keep the experience community-centered and calm. The app should help people
recognize scams early, avoid shame, and feel supported after an incident.

## Running the prototype

No build tooling is required. Open `index.html` in a browser.
