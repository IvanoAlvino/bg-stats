# BoardGameGeek integration

BoardGameGeek (BGG) data is optional. Import, statistics and reports must work without it. Imported data always wins over BGG data.

## Sources

| Source | Gives | Needs |
| --- | --- | --- |
| Image links in the BG Stats export | Covers. The browser loads them from `cf.geekdo-images.com`. | Nothing |
| [Rank file](https://boardgamegeek.com/data_dumps/bg_ranks), uploaded in Settings | Ranks, ratings and rank history | BGG account |
| XML API | Weight, mechanics, description, player count advice, expansions, hot list | `BGG_ENABLED=true` and `BGG_API_TOKEN` |

## Rules that the code must keep

These come from the BGG terms or protect the user. Do not remove them to make the code simpler or faster.

- **Non-commercial use only.** Each installation uses its own token from an approved BGG application.
- **Credit.** Show "Data from BoardGameGeek" with a link where the data shows. The BGG terms also ask for the "Powered by BGG" logo in public-facing uses. The app does not have it yet.
- **Slow requests.** One request for each 5 seconds, at most 20 IDs for each request, and obey `Retry-After`. The pace is our own careful choice, not a published limit.
- **Expiry.** Facts expire after 30 days, and the app then hides them until a refresh.
- **Privacy.** Send only public game IDs. Never send plays, players, notes or prices.
- **Token.** It stays on the server. No API route returns it.
- **Images.** Load covers only over HTTPS from `cf.geekdo-images.com`. The server gets a cover only for reports, through `/api/covers`.

BGG blocks automated reads of its terms, so nobody has compared this list with the official page. Read [the API terms](https://boardgamegeek.com/using_the_xml_api) before you set a token.

## Behavior that is easy to break

- A manual match in `BggMatch` wins over the imported BGG ID. An empty ID means "not linked". To go back to the imported ID, delete the match.
- An authorization failure stops the worker until the server restarts.
- A failed refresh keeps the facts that are not expired.
- An older rank file is refused, so that the rank history stays in order.
