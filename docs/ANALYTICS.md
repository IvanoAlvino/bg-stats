# Analytics rules and test cases

[Product requirements](PRODUCT_REQUIREMENTS.md) · [Import contract](IMPORT_FORMAT.md) · [Design system](DESIGN_SYSTEM.md)

The feature set is agreed. The definitions and thresholds below are proposed defaults for reproducible implementation. They are independent of undocumented BG Stats calculations. All examples are synthetic.

## Population and periods

Start with distinct plays in the filter scope. Exclude ignored plays from normal totals. Keep them available through an explicit history filter. Show incomplete records separately where identifiable. Count recorded activity even with missing outcomes, but exclude incomplete or unresolved outcomes from result metrics.

Use the configured timezone, local day boundaries and half-open periods from start inclusive to next boundary exclusive. Weeks begin on the configured day. Offer today, current week/month/quarter/year, last 7/30/90/365 calendar days including today, previous month/year, a selected year, all time and custom inclusive dates. Compare with the prior equivalent interval or same dates last year. Mark partial periods, clamp unavailable leap dates and suppress percentage change for zero baselines.

Combine different filter categories with AND. Within a category default to OR. Player matching explicitly offers any, all or exact human participants. Personal measures require the selected profile to have participated. No resolved personal profile means unavailable personal metrics. Never count expansions, result rows or copies as additional plays.

## Core metrics

| Measure | Rule |
| --- | --- |
| Plays and active days | Distinct play UUIDs and distinct local play dates. Count each overnight play on its start date. |
| Unique games | Distinct primary game identities. Report expansion uses alongside this figure. |
| New to me | First recorded participation by the selected player in a title falls in the period. Search earlier history before applying the date filter. Label as first recorded when history is limited. |
| Unique companions | Distinct identifiable human players other than the selected participant in shared plays. Exclude NPCs and anonymous placeholders from identity-based totals. |
| Playtime | Sum positive known minutes once per play. Display known count over eligible count. Mean divides by known durations only. |
| H-index | Sort play counts by primary game descending. Find the largest position h whose count is at least h. Empty history gives zero. |
| Win rate | Competitive wins divided by resolved competitive appearances. A recorded shared win counts as a win for each winner. Also show shared win count. Keep solo, cooperative and team breakdowns distinct. |
| Adjusted wins | For a resolved contest with k winners, allocate 1/k win credit to each winner. Expected credit is 1/n for n competing individuals or teams under equal chances. Sum credit minus expectation over contests. |
| Score distribution | Numeric scores only, including zero. Report sample size, median, mean, range, quartiles and sample standard deviation when at least two observations exist. Compare within compatible game, variant and scoring units. |
| Winning margin | Difference between the best and runner-up scores in the correct direction. Use zero for a confirmed tie at the top. Suppress when manual outcomes contradict numeric order. |

### Worked checks

- Four distinct games with counts 6, 4, 3 and 1 yield 14 plays and an H-index of 3.
- Durations of 30, 60 and unrecorded yield 90 recorded minutes, a mean of 45 and coverage of 2/3.
- In a four-person two-way shared victory, each winner gets one recorded win, 0.5 adjusted credit and 0.25 expected credit. Total adjusted credit across the table equals one.
- One winning appearance and one unknown outcome give 1/1 resolved wins with 1/2 coverage. Always display both figures.

## Outcome classification

Use reliably decoded play mode first and game defaults second. Treat cooperation and teams as independent dimensions. Preserve source winner flags, manual decisions and ranks. A manual winner can establish victory without establishing the order of the other participants. Flag conflicting records. Do not assign everyone else last place.

| Mode | Treatment |
| --- | --- |
| Individual competition | Prefer complete valid ranks. Allow tied ranks. Infer rankings only from complete comparable scores with verified direction and no contradictory decision. |
| Team competition | Group verified memberships, count one competing unit per team, require consistent team outcomes and rank each team once. |
| Cooperative | Count one shared success or failure per resolved mission. All-false flags alone cannot distinguish an unfinished game from a loss without verified mode semantics. |
| Solo | Separate personal bests, score history and explicit scenario outcomes. |
| NPC or anonymous involvement | Show in history. Exclude from initial skill ratings and named rivalry comparisons where identity or fairness is uncertain. |
| Missing outcome or conflicting mode | Keep in activity and show a reason for exclusion. |

### TrueSkill and comparisons

Maintain separate per-game ratings with an explicit versioned parameter set. Pin and test a compatible implementation before using it. Replay eligible ranked results by play time and UUID as a deterministic fallback. Flag identical or imprecise timestamps. Rebuild fully on replacement. Record before/after mean and uncertainty for every rated participant.

The current leaderboard score is mean minus three standard deviations. Display uncertainty, sample count and last rated play. Allow a configurable minimum, initially five rated appearances for a published ranking. Keep lower samples visible as provisional. Team updates use the teams together. Validate draws, identical priors, underdog wins and repeated replay. Experimental overall ratings require their own replay and label because games measure different skills.

For a player pair count shared eligible contests on opposing sides only. Compare finishing ranks, awarding 1 for ahead, 0.5 for equal and 0 for behind. Divide by comparable meetings. A second-place finisher beats a third-place finisher in this matrix even if neither won. Reverse cells sum to 100% before rounding. Include wins, ties, losses and a link to those meetings. Hide self-comparisons.

### Implemented rules for milestone 6

- Model v1 uses `ts-trueskill` 5.1.0, μ = 25, σ = 25/3, β = 25/6, τ = 25/300, 10% draw probability and equal participation. The browser rebuilds the history from the active snapshot on demand. No derived ratings survive replacement. Replaying all games uses the same priors independently of each game's leaderboard. These are local estimates and may differ from the phone app.
- Ratings use the selected primary game and the inclusive end day, or all primary games in the experimental model. Other filters affect ordinary metrics. Date-only plays sort at local midnight. Resolve equal times by play UUID. An unstable update excludes the entire contest.
- Use the game cooperative flag and prefer the play team flag over the game default. Preserve unknown scoring codes as separate formats. No mode is inferred from an undocumented code. All human winners with no winning NPC establish mission success. A winning NPC with all human results explicitly false establishes a loss. Other outcomes remain unknown. Unknowns interrupt a streak. There is no verified scenario key for attempts to first success.
- For competitive metrics require distinct, named human participants and consistent memberships, ranks and flags. Accept a complete order from scores only with a known direction, points enabled, no manual override and agreement with all recorded decisions. Team score inference requires equal scores within each team. A winner-only contest with multiple losing sides earns win credit but supplies no order for ratings or pairwise comparisons.
- Score distributions include human numeric values. Quartiles interpolate at (n − 1) × p. Report each sheet row separately by section, repetition and template identity within the selected format. Skip unmatched cells and explicitly labelled total or subtotal rows. Do not sum categories to reconstruct a final score. The source total remains authoritative.

## Game and group analysis

- Analyze starting advantage, seat, role, faction, board, expansion and experience only where recorded and interpretable. Keep unclassified roles separate. Compare against player-count-adjusted expectations. Show observations and group sizes, never causal claims.
- For scoring breakdowns group compatible templates by game, version, variant and scoring category. Exclude subtotal duplication, unresolved cells and unused rows. Separate rounds from lifetime totals. Compare category averages, winner distributions and personal trends.
- For cooperation show joint attempts, successes, party composition, streaks and performance by board or role. Report attempts until first success only with stable scenario identities and known outcomes.
## Activity

- Calendar buckets use the local start day in the configured timezone. A play spanning midnight counts once and contributes its full known duration on the start day. Week views respect the configured first weekday. Lifetime and Memories span all periods while retaining other filters. Heatmap intensity scales to the largest value in the displayed interval. A question mark or dashed outline in Minutes means that no positive duration is known.
- Session rule v1 runs over the full active library before display filters. Compare consecutive plays at the same known location with at least one shared identifiable human. Join when the next start is at most 90 minutes after the previous end, including overlaps and midnight crossings. For a missing duration measure from the previous start and flag the estimate. Excluded plays are skipped before testing adjacency.
- An explicit offset identifies an instant. Interpret offset-free local times in the selected IANA timezone. Ambiguous or nonexistent wall times and date-only starts form separate sessions unless joined manually. Order simultaneous starts by source UUID. Sum known play minutes separately from elapsed time, which runs from first start to latest end and requires known times for every play.
- Each correction applies to one source play UUID. A split forces a boundary before that play. A join additionally records the previous eligible UUID. If either play is missing or they cease to be neighbors, keep the join inactive and show it for review. Resetting removes the override. Changes to time settings recompute suggestions.
- Count each identified person once per session. Group exact lineups of at least two identified people independently of player order, excluding anonymous lineups and NPCs. Subset mode requires all selected people and allows guests. Count individual competitive wins separately from cooperative results. Shared wins count once per winner. Skip team, solo and unresolved contests in personal winning runs.
- Streaks count distinct consecutive local days, weeks or months with activity through the earlier of today and the filter end. Sample data uses 31 December 2025. The previous period counts as current while the new period is open. Use the most recent run when longest runs tie. Anniversaries use the earliest recorded primary game play matching the non-date filters. February 29 matches leap days only.

## Collection and discovery

Ownership is a property of a copy. Count a title once if any copy is owned. Offer separate title, copy and expansion counts. A title has recorded use if played directly or explicitly used as an expansion. Label primary plays and expansion uses separately.

- Utilization equals owned titles with recorded use divided by owned titles in scope. List unplayed titles and configurable inactivity independently. No owned titles means unavailable.
- Sum known paid amounts per currency. Never treat missing amounts as zero or convert without a verified rate. Show priced-copy coverage. Distinguish explicitly free copies.
- Per-copy cost per play divides known price by linked qualifying uses. Cost per hour uses known linked minutes divided by 60 as the denominator. Without linked uses, show unavailable. Keep title-level estimates separately labeled.
- Example — a copy costing 24 with three linked one-hour plays yields 8 per play and 8 per hour. A second copy of unknown price leaves expenditure coverage at 1/2.
- Acquisition trends require actual dates. Reconstruct historical ownership only from verified events. Current ownership cannot establish what was owned in a past year.

### Implemented rules for milestone 7

- Each imported copy UUID contributes once to a selected ownership group. The combined view includes the union of current and previous ownership flags. Wishlist status alone does not establish ownership. Game filters limit the inventory. Player, venue and other play filters limit recorded use within the selection.
- Utilization counts each title once per distinct active play, even if an expansion link repeats. The never-played list, inactivity, rating comparison and copy costs use full active history. Inactivity starts at an inclusive gap of 365 local calendar days by default. The sample library uses 31 December 2025 as its reference date.
- The highest quarter of positive source game ratings qualifies for the underplayed list. Round the number of qualifying ratings up and include all ties at the cutoff. The default ceiling is five lifetime uses. Missing game ratings have no rank. Copy ratings and game ratings remain separate.
- Keep prices in millionths of a currency unit through aggregation, matching the database precision. Only nonnegative numeric prices are eligible. Trim currency labels and normalize case. Missing currency labels exclude amounts from sums and price comparisons, while preserving the original values in the copy list. An explicitly linked play counts for the primary copy only. An expansion association cannot identify an edition.
- Acquisition dates are calendar dates. The period applies inclusively to both endpoints. Count distinct titles within each bucket, so a title bought in two different years contributes once to each year. Totals across copies stay independent of how those purchases are grouped.

## Goals and achievements

- Evaluate active plays through today in the configured timezone, or 31 December 2025 for the sample. Use inclusive dates, saved conditions and primary games only. Ignore unrelated dashboard filters. One-off goals use a custom interval. The first monthly or yearly interval can be partial. Calendar boundaries start new independent periods. Earlier periods with matching activity appear in history. Date arrows also reach empty periods.
- Fixed grids count only the chosen UUIDs, including missing titles as empty slots. Dynamic grids sort eligible titles by credited plays descending, then game UUID ascending. Both cap each game's contribution before summing. An extra play of a completed game never fills another row. A 10 × 10 needs 100 credits. For distinct games or active days keep one supporting play per game or day. Duration goals use positive recorded minutes. Simple totals can exceed their targets.
- Expected progress is the target times the fraction of days elapsed through today, rounded up for display. A positive pace projects the finish from elapsed days and credits earned. Flag projections beyond the deadline. The required weekly rate uses the remaining target divided by days after today times seven. On the final day show the remaining amount due today. Discovery adds five points to a game in an unfinished grid row, once per game across active challenges. Future, complete and expired challenges give no bonus.
- Achievements use active history independently of custom challenges. Process the plays in session chronology, record the first qualifying local date for each tier and link the contributing plays through that point. Recompute after replacement. Missing history can move or revoke an unlock. Never infer historical ownership.

| Achievement | Evidence | Bronze | Silver | Gold |
| --- | --- | ---: | ---: | ---: |
| At the table | Plays | 10 | 100 | 500 |
| Regular player | Distinct active days | 7 | 30 | 100 |
| Time well spent | Minutes | 600 | 3,000 | 12,000 |
| Game explorer | Distinct primary games | 5 | 25 | 100 |
| Change of scenery | Distinct known locations | 2 | 5 | 10 |
| Better together | Confirmed cooperative victories | 1 | 10 | 50 |
| Good company | Identified companions of the profile player | 3 | 10 | 25 |
| Victory lap | Eligible individual wins by the profile player, including shared wins | 1 | 25 | 100 |

## Reports

Reports use active plays with the workspace period, timezone, week start and play filters. Comparisons keep the same non-date filters. The summary shows absolute changes. All time has no comparison. Monthly rows cover active months. Games count primary titles. Collection rows count currently owned copies within the game selection, including unused titles. Each matching play credits a title at most once as a primary game or expansion. Missing durations are blank in the log and add zero minutes to totals. Timed plays show coverage.

Player wins use eligible individual contests. Groups require at least two identified participants and an exact lineup. Player and game aliases are assigned within the report. They can change between selections.

Wrapped and Yearbook start on January 1. The end is the earliest of December 31, today and the backup date when known. A later recorded active play through today extends a stale backup date. A partial year's baseline ends on the corresponding date in the previous year, clamping February 29 to February 28. This cutoff measures available coverage and cannot detect gaps in logging. Wrapped skips comparisons with no prior plays, playtime without timed plays, and top games or lineups without a repeat. Peak month needs multiple active months and at least two plays in the busiest month.

All formats share a projection that omits identifiers, private notes, pictures and financial data. CSV quotes text and guards formula prefixes. The Excel workbook uses literal strings and numeric cells. Local SVG illustrations contain escaped text and geometric shapes. The PDF uses rasterized pages. See [Reports](../README.md#reports) for limits.
