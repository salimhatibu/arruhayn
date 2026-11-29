# Matchmaking

Supervised matchmaking for people who passed the readiness programme. It follows
`Project Ruhayn (Clean)/Platform/Matchmaking platform spec.md` and these fixed rules:

- Only members whose readiness status is **Passed** can join.
- Consent comes first. Nothing is collected until every box is ticked, and a change of
  `termsVersion` asks everyone again.
- There are **no photos at any stage**. Nobody can browse or search other people.
- Each person sees **at most five** suggestions at a time, ranked by a mutual score, and the
  facilitator approves every suggestion before anyone sees it.
- Each side answers privately. Neither ever learns the other's answer.
- When both say Interested, both leave the pool and all their other suggestions are withdrawn.
- Every profile needs a home address, a masjid and a masjid contact, three referrals, and an ID.
  Women also need a wali, or an imam or qadi acting for them.
- The ID is uploaded with the face covered, seen only by the facilitator, and deleted as soon as
  it is checked.
- Friction questions and the meeting agenda are shown only once the match is active.
- The facilitator is the only one who signs off the content, and the only one who makes a
  profile active. The co-facilitator sees women's profiles and concerns raised on the woman's side.
- The site is international: currencies are converted with rates the facilitator sets, and
  different countries are fine when one side will move.

## How it fits the site

| Part | Where |
| --- | --- |
| Questions, consent and terms, standard agenda | `src/matchmaking/bank.ts` (questions shared with readiness reuse its ids and wording, and are prefilled from readiness answers) |
| Matching engine (pure, tested) | `src/matchmaking/engine.ts` |
| Wali, masjid and referral checks | `src/matchmaking/people.ts` |
| Database steps, jobs and mail | `src/matchmaking/server.ts`, `src/matchmaking/room.ts` |
| Collections | `MatchProfiles`, `MatchSuggestions`, `Matches`, `MatchMessages`, `MatchReports` |
| Settings | global `matchmaking-settings` |
| Member pages | `/[locale]/guides/matchmaking` (dashboard, `start`, `profile/[section]`, `match`) |
| Wali and representative page | `/[locale]/guides/matchmaking/wali?t=…` (private link, no account) |
| Member endpoints | `/svc/matchmaking/profile`, `id`, `respond`, `room`, `wali` |
| Facilitator ID view | `/svc/staff/matchmaking/id?profile=…` (admin Worker only) |

Members sign in with their readiness account.

## Turning it on

1. Deploy the database change, then the code:
   `CLOUDFLARE_ENV=admin pnpm run deploy:database`, then `pnpm run deploy:all`.
2. In the staff desk, open **Matchmaking › Matchmaking settings**:
   - read the questions, terms, consent wording and agenda, and tick the sign-off box;
   - check the threshold (0.6), suggestions per person (5), reply days (7), pause days (14),
     the area weights and the exchange rates;
   - tick **Open to members** and save.

Every change to the matchmaking questions or wording changes `MM_VERSION` in `bank.ts` and needs
a new sign-off before matchmaking reopens.

## Running it

1. **Verify each profile.** Under **Match profiles**, a submitted profile shows as *Pending
   verification*.
   - Open its ID image from the sidebar. Reject it if the face is visible.
   - Call the masjid contact, the three referrals and, for a woman, her wali.
   - Record each outcome. Setting the ID to verified or rejected deletes the image.
   - Set the status to **Active in pool**. This is refused until the ID is verified, the masjid
     is confirmed, two referrals are positive, any referral concern is marked resolved, and a
     woman's wali is confirmed.
2. **Matching.** It runs every 7 days from the admin cron, or straight away when you tick
   *Run matching now* in the settings and save. New pairs appear under **Suggestions** as
   *Proposed*, with the score by area and the likely differences.
   - To approve, set them to **Released**. You can select several and release them together.
   - To refuse, set **Removed by facilitator** and give a reason.
   - Members are emailed when a suggestion is released. Unanswered ones expire after the reply
     days.
3. **A match.** When both say Interested, a match appears under **Matches** in *Facilitator
   review*.
   - Set it to **With the wali**. This creates the wali's and the representative's private
     links. Copy them from the sidebar; the wali's is also emailed if he gave an email address.
   - The wali agrees or declines on his page. When he agrees, the match becomes active: the
     room opens, and the agenda (their differences, then the standard questions for meetings
     1 to 3) is shown. You can edit the agenda.
   - Post in the room by creating a **Match room message** for that match.
   - Concerns arrive under **Concerns**. To pause the match while you look into one, set it to
     **Paused (concern)**.
   - Record the outcome:
     - **Nikah** closes both profiles.
     - **Did not proceed** puts both into a pause for the set number of days, after which they
       return to the pool on their own. The two are never suggested to each other again.

Either member, or the wali, can also end the match from the room.

## The ID image

The browser draws the ID onto a canvas. The member drags black boxes over their face, and only
the re-encoded copy is uploaded, which also drops any location data in the photo. Automatic face
detection is not used, so the facilitator must reject any image where a face is visible.

Images are stored in R2 under `private/id/`. The public `/media` route refuses that prefix; only
the facilitator's staff route serves them, uncached. An image is deleted when it is checked,
when the profile is deleted, or after 30 days unchecked.

## Data

- **Before both accept**, a suggested person sees a summary card: age, place, nationality,
  education, work, marital status and children, manhaj, practice, languages, life plans,
  polygyny, and why they were suggested. They never see the name, address, masjid, referrals,
  wali, health, the reasons behind answers, or any other free text.
- **After the wali agrees**, the woman and her wali see the man's name, masjid, representative,
  marriage status and a summary of his checks. The man sees the wali's contact. Addresses are
  never shared.
- **Download.** "Download my data" on the readiness page includes the matchmaking profile.
- **Deletion.** Deleting the readiness account deletes the matchmaking profile. Deleting a
  profile also removes its suggestions, matches, room messages and concerns.
