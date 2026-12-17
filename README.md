# The Current Chart Show Sync

Scrapes [The Current's](https://www.thecurrent.org/) weekly [Chart Show](https://www.thecurrent.org/programs/chart-show) top 20 and syncs it to a Spotify playlist. Also tracks the [Chart Show Hall of Fame](https://www.thecurrent.org/feature/2013/03/28/chart-show-hall-of-fame) — songs retired after 10+ weeks on the chart — and keeps a playlist of the current week's [Ballot](https://www.thecurrent.org/poll/chartshow) (the songs listeners can vote for).

Runs on a schedule via Docker + [supercronic](https://github.com/aptible/supercronic).

## Setup

### 1. Create a Spotify App

1. Go to [developer.spotify.com/dashboard](https://developer.spotify.com/dashboard)
2. Create an app with redirect URI: `http://127.0.0.1:8888/callback`
3. Note your Client ID and Client Secret

### 2. Configure Environment

```bash
cp .env.example .env
```

Fill in `SPOTIFY_CLIENT_ID` and `SPOTIFY_CLIENT_SECRET`. Set `SPOTIFY_PLAYLIST_ID` to an existing playlist ID, or leave it blank to create a new playlist automatically.

| Key | Meaning |
|---|---|
| `SPOTIFY_HOF_PLAYLIST_ID` | Hall of Fame playlist. Never auto-created. |
| `LAST_HOF_SONG_COUNT` | Hall of Fame songs already synced. The Hall of Fame sync is skipped while unset. |
| `SPOTIFY_BALLOT_PLAYLIST_ID` | Ballot playlist (`7o8MJyaNrNeMMNQZkSDV9u`). Never auto-created; the Ballot sync fails if it's missing or invalid. |
| `LAST_BALLOT_WEEK` | `YYYYMMDD` of the last synced Ballot (the Wednesday it opened). Written after each successful Ballot sync. |

### 3. Authorize with Spotify

```bash
npm install
npm run authorize
```

This starts a local server and opens Spotify's OAuth flow in your browser. The refresh token is saved to `.env` automatically.

### 4. Test

```bash
npm start
```

This runs all three syncs (Chart, Hall of Fame, Ballot). Each one is isolated: a failure is logged, the others still run, and the process exits non-zero. Run a single sync with `node src/index.js chart`, `hall-of-fame` or `ballot`.

Unit tests for the Ballot matching rule: `npm test`.

## Docker

Build and run with Docker Compose:

```bash
docker compose build
docker compose up -d
```

The container runs `supercronic`, which runs every sync on Thursdays at 3pm Central and the Ballot sync on Wednesdays at 1pm Central (configured in `crontab`).

```bash
# View logs
docker compose logs -f

# Manual test run
docker compose exec chart-show node src/index.js
```

## Deployment (Synology NAS)

A GitHub Actions workflow builds and pushes the image to GHCR on every push to `main`. The NAS just pulls the prebuilt `linux/amd64` image — no source code or build tools needed.

### Initial setup

```bash
# On the NAS
mkdir -p /volume1/docker/chart-show && cd /volume1/docker/chart-show

# Get the prod compose file
curl -fsSLO https://raw.githubusercontent.com/rarneson/the-current-chart-show-sync/main/docker-compose.prod.yml

# Add your .env (with Spotify credentials + tokens)
nano .env

# Pull and start
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

### Updating

```bash
cd /volume1/docker/chart-show
docker compose -f docker-compose.prod.yml pull
docker compose -f docker-compose.prod.yml up -d
```

## How It Works

1. Uses Puppeteer (headless Chrome) to scrape the chart — the site returns 403 to plain HTTP requests
2. Searches Spotify for each track by artist + title
3. Replaces the weekly playlist contents with the matched tracks
4. Checks the Hall of Fame page for new inductees and appends them to a separate playlist
5. Diffs the Ballot playlist against the current Ballot: Nominees already there keep their spot, new ones are searched and added at the top, and tracks no longer on the Ballot are removed
6. Tracks state in `.env` (`LAST_EPISODE_URL`, `LAST_HOF_SONG_COUNT`, `LAST_BALLOT_WEEK`) to avoid duplicate updates
