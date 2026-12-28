# Oxillion

A daily rare-answer trivia ride through Oxford, in the style of [Krillion](https://krillion.io) and
[Cantabrillion](https://www.cantabrillion.com). Seven prompts, 25 seconds each. The rarer your answer,
the further a student in a commoner's gown rides their red e-scooter past the dreaming spires.

Unofficial fan game. Not affiliated with the University of Oxford.

## Ranks

| Answer | Points | | Total for the day | Rank |
| --- | --- | --- | --- | --- |
| Fresher | 10 | | 0–150 | Fresher |
| Union Hack | 15 | | 151–250 | Undergrad |
| Undergrad | 30 | | 251–350 | DPhil |
| DPhil | 60 | | 351–449 | Tenured |
| Tenured | 85 | | 450+ | All Souls Alum |
| All Souls Alum | 100 | | | |

## Run it locally

```bash
npm install
```

```bash
echo 'REVIEW_TOKEN=choose-something' > .dev.vars
```

```bash
npm run db:local
```

```bash
npm run dev
```

The game is at <http://localhost:8787> and the review desk at <http://localhost:8787/review>.
`npm test` runs the tests.

## Put it online

It runs on Cloudflare Workers with a D1 database.

The live site is connected to GitHub through Cloudflare's Workers Builds: each push to the production branch
(set in the Worker under Settings → Build) deploys it. To deploy by hand instead:

1. `npx wrangler login`
2. `npx wrangler d1 create oxillion`, then put the `database_id` it prints in `wrangler.jsonc` (already set for the live site)
3. `npm run db:remote`
4. `npx wrangler secret put REVIEW_TOKEN` and enter a long random password: this is your key to the review desk
5. `npm run deploy`

## Reviewing questions

Open `/review` and enter the password. For each submission you can edit the prompt, fix answers, add other
spellings and set each answer's rank. **Approve** adds it to the pool from the next new day; **Reject + delete**
erases it. Nothing submitted is public until you approve it.

## Privacy

- Submissions store the prompt, answers, optional note and the date. No name, email, account or IP address.
- Text that looks like an email, link, social handle, phone or card number, postcode, National Insurance number or
  Oxford single sign-on is refused and not saved. This is pattern matching: it cannot spot a private person's
  name, so check for those when you review.
- IP addresses are used only for Cloudflare's in-memory rate limits. Request logging is off in `wrangler.jsonc`.
- Scores are kept as a count per total per day. If a player picks a college, that college's running total of riders
  and points for the day goes up too; the choice is never linked to a person. A college shows on the leaderboard
  only once three people have ridden for it, so one person's score is never shown on its own.

## Questions

The bank is in `src/questions.js`, with the format explained at the top and a Wikipedia link for each question.
Which rank an answer earns is an editorial judgement, not a measurement.

## Credits

Code and pixel art are original. The [VT323](https://fonts.google.com/specimen/VT323) typeface is by Peter Hull,
under the SIL Open Font License (`public/fonts/VT323-LICENSE.txt`).
