# How the numbers are calculated

These rules are decisions, not accidents. Some look like bugs. Change one only on purpose, and update its test.

## Data from BG Stats

- An ignored play never counts, except in the Ignored list.
- An expansion used in a play is not an extra play.
- A duration of 0 means "not recorded". A score of 0 is a real score. An empty score is unknown.
- Unknown is not zero. Show a dash, and show how many plays have the value.
- Times without an offset are local times. Do not convert them.
- A game rating is a whole number: 74 means 7.4.
- The main player is `userInfo.meRefId` in the export. Never guess it.

## Plays and time

- A play after midnight counts on the day it started.
- Mean duration uses only plays with a recorded duration.
- **H-index:** the largest number h for which h games have h or more plays each.
- **New games:** the first recorded play is in the period. Search the full history, not only the period.
- A comparison with last year uses the same days. February 29 becomes February 28.

## Win rate

Wins divided by competitive plays with a known result.

- A shared win counts as one win for each winner.
- Solo, team and cooperative plays, and plays with an NPC or an anonymous player, do not count. The page of one game is the exception: your record there includes solo, NPC and team plays.
- Conflicting results do not count, and the app shows the reason.
- A cooperative play is won when all people won and no NPC won. It is lost when each person is recorded as "not a winner". Other cases are unknown, and they end a streak.
- **Adjusted wins:** a win shared by k players gives 1/k. Subtract 1/n for each play with n sides.

## Rankings and head-to-head

- Ratings use TrueSkill (`ts-trueskill`) with the standard values and a 10% draw probability. The score is the mean minus 3 × the uncertainty.
- A player needs 5 rated plays by default. Players with fewer show as provisional.
- Ratings replay the full history up to the end date. Other filters do not apply, because a missing play changes every later rating.
- Scores give an order only when the direction is known and the winners agree with it. A manual winner proves who won, not who was second.
- Head-to-head compares places, not wins: ahead is 1, equal is 0.5, behind is 0. Teammates are never opponents.

## Sessions

- Plays belong to one session when they are at the same known location, share a known person, and the gap is 90 minutes or less.
- The gap starts at the latest end so far, so a short play inside a long one does not end the session.
- A manual split or join uses play UUIDs, so it survives an import. If the plays are no longer neighbors, it waits for review.

## Collection and costs

- Ownership belongs to a copy. A title counts once, even with several copies.
- **Utilization:** owned titles with a play, divided by owned titles. Use as an expansion counts.
- Never add different currencies. A missing price is unknown, and a price of 0 is free.
- Cost per play uses only plays linked to that copy, across all dates.
- **Inactive:** no play for 365 days, by default.
- **Underplayed:** the top quarter of your ratings, with ties, and at most 5 plays by default.

## Reports

- Files never contain notes, prices or internal IDs. Share-safe also replaces names and removes locations and player pictures.
- CSV files protect against spreadsheet formulas in text.
- Wrapped always shows one calendar year. It leaves out facts that have too little data.
