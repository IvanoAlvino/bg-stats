<img src="src/app/icon.svg" alt="" width="80">

# Game Night Atlas

A self-hosted web dashboard for your [BG Stats](https://www.bgstatsapp.com) data. Export your library from the app as JSON, import it here, and explore your plays, games and players in a browser.

> Unofficial hobby project. Not affiliated with BG Stats or BoardGameGeek.

<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/screenshots/home-light.webp">
  <img src="docs/screenshots/home-dark.webp" alt="Home page with key figures, an activity chart, the most played games and a calendar of plays">
</picture>

## Features

- **Dashboard** with widgets that you can arrange
- **Plays, games, players and locations** with search and filters
- **Insights**: win rates, head-to-head, co-op results and player rankings
- **Collection**: use of your games, costs and cost per play
- **Discover**: suggestions for what to play or buy
- **Reports**: PDF, PNG, Excel and CSV

## Screenshots

| Games | Insights |
| --- | --- |
| ![Game library as a grid of illustrated cards](docs/screenshots/games.webp) | ![Figures and a table of games for one year](docs/screenshots/insights.webp) |
| **Head-to-head** | **Reports** |
| ![Results of each player against each opponent](docs/screenshots/head-to-head.webp) | ![First page of the yearly Wrapped report](docs/screenshots/reports.webp) |
| **Play details** | **Cost statistics** |
| ![Standings and score sheet of one play](docs/screenshots/play.webp) | ![Table of prices, plays, cost per play and cost per hour](docs/screenshots/costs.webp) |

All screenshots show the built-in sample data. With your own library, the app can show the covers from BoardGameGeek.

## Quick start

You need Docker with Compose.

```sh
git clone https://github.com/IvanoAlvino/game-night-atlas.git
cd game-night-atlas
cp .env.example .env   # set POSTGRES_PASSWORD
docker compose up --build -d --wait
```

Open <http://localhost:3000>. The app shows sample data until you import your own.

> [!WARNING]
> The app has **no login**, and Docker publishes it on all network interfaces. Anyone who can reach it can read and replace your library. Use it only on a trusted network, and do not expose it to the internet.

To deploy with Portainer, or to back up and restore, see the [deployment guide](docs/DEPLOYMENT.md).

## Import your data

1. Make a full JSON export in BG Stats. Only exports from the Android app, version 6.15.1, are verified.
2. In Game Night Atlas, choose **Open backup → Import to server** and select the file.
3. Review the summary and confirm.

Each import replaces the previous library, but keeps your settings and dashboards. To look at a file without sending it to the server, choose **Browser only**.

## BoardGameGeek data (optional)

- **Covers** load from BoardGameGeek (BGG) in your browser. You can turn them off in **Settings**.
- **Ranks and ratings** come from the [BGG rank file](https://boardgamegeek.com/data_dumps/bg_ranks). Download it and upload it in **Settings**.
- **Weight, mechanics and descriptions** need your own BGG API token. Set `BGG_ENABLED=true` and `BGG_API_TOKEN` in `.env`.

The BGG API terms permit only non-commercial use. See [BGG integration](docs/BGG_INTEGRATION.md).

## Development

You need Node 24 and a PostgreSQL 17 database. Set `DATABASE_URL` in `.env`, then:

```sh
npm ci
npx prisma generate
npm run db:deploy
npm run dev
```

Run `npm test` and `npm run typecheck` before you commit.

More documentation: [architecture](docs/ARCHITECTURE.md) · [import format](docs/IMPORT_FORMAT.md) · [calculation rules](docs/ANALYTICS.md) · [design system](docs/DESIGN_SYSTEM.md)

## License

[MIT](LICENSE)
