# Marriage readiness programme

A private programme at `/en/guides/readiness` (and `/ar/...`, shown in English with a note). It
follows the Project Ruhayn stages: ten modules, R1 to R10, with mirrored questions for women and
men. Passing it is the requirement for the matchmaking platform, which comes later.

## How it fits the site

| Part | Where |
| --- | --- |
| Question bank (every question, option, correction and source) | `src/readiness/bank.ts` |
| Rules: word minimums, filler checks, gating, scoring, the pass decision | `src/readiness/rules.ts` |
| Member accounts and sessions (own cookie, not Payload auth) | `src/readiness/auth.ts` |
| Terms, privacy notice and consent items | `src/readiness/consent.ts` |
| Pages | `src/app/(frontend)/[locale]/guides/readiness/` |
| Member actions (sign-up, sign-in, save, submit, export) | `src/app/svc/readiness/` |
| Staff desk: Readiness members, Readiness submissions, Readiness settings | `src/collections/Readiness*.ts`, `src/globals/ReadinessSettings.ts` |

The `/svc/readiness/*` routes run on the public Worker. Members never use the Payload admin.

## Turning it on

1. Deploy (database first, because of the new migration):

   ```bash
   CLOUDFLARE_ENV=admin pnpm run deploy:database
   pnpm run deploy:all
   ```

2. In the staff desk, **Settings → Staff**, give your own account the **facilitator** role.
   Only facilitators see the Readiness section.
3. Open **Readiness settings**:
   - Read through the questions (they are in `bank.ts`), then tick **Sign off this question bank**.
     Sign-off is tied to the bank's version, so any later change to the questions closes the
     programme until it is signed off again.
   - Choose the view the programme follows on the three questions where scholars differ
     (looking at the face and hands, conditions in the contract, marriage without a wali).
     Until you choose, the wali question follows the majority and the other two accept either view.
   - Optionally write a methodology note; it is shown on the terms page.
   - Check the pass marks (overall 85, every area 60, knowledge 80 by default) and weights.
   - Tick **Open**.

Until the programme is signed off and open, the page says it is not open yet.

## Running it

- **Reviews.** When a member submits a module with reflection questions, it appears in
  **Readiness submissions** as "Submitted". Score each answer from 0 to 4, add a note if useful,
  and save; the submission becomes "Reviewed" when every score is set. A co-facilitator sees only
  women's submissions.
- **Flags.** Answers that mention possible harm are flagged on the submission and the member.
  Read these first.
- **Decisions.** When everything is reviewed, the member shows "Awaiting decision". Only the
  facilitator can set **Passed** (allowed only when every requirement is met) or **Not yet**
  (with a retake date). The member sees the result and any facilitator note in their report.
- **Retakes.** After "Not yet", from the retake date, members can redo modules in order.
  Earlier attempts are kept in the submission's history.
- **Changing the terms.** Raise **Terms version** in settings; every member must accept again
  before continuing.

## Email and the bot check

Password reset emails need Resend (the same setup as newsletters). Without it, the "Forgot
password" tab is hidden. Sign-up and reset requests use Turnstile like the other public forms.

## Data

Members can download everything held about them as JSON and delete their account (which deletes
all their answers) from the programme page. Passwords are hashed with PBKDF2-SHA256.
