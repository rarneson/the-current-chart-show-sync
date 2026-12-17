const { scrapeBallot } = require('./scraper');
const {
  ensurePlaylist,
  addToPlaylist,
  getPlaylistItems,
  removeFromPlaylist,
  searchCandidates,
} = require('./spotify');
const { matches } = require('./match');

const MIN_NOMINEES = 40;

const label = (n) => `${n.artist} - ${n.title}`;

/**
 * Match the playlist against the Ballot without touching Spotify.
 * For each Nominee, the earliest-added matching item is kept and later
 * matches are duplicates. Items matching no Nominee are stale.
 */
function planBallotSync(items, nominees) {
  const claimed = new Set();
  const kept = [];
  const duplicates = [];
  const missing = [];

  for (const nominee of nominees) {
    const hits = items
      .filter((item) => matches(item, nominee))
      .sort((a, b) => a.addedAt.localeCompare(b.addedAt));
    hits.forEach((item) => claimed.add(item));
    if (hits.length === 0) {
      missing.push(nominee);
      continue;
    }
    kept.push({ nominee, item: hits[0] });
    duplicates.push(...hits.slice(1));
  }

  const stale = items.filter((item) => !claimed.has(item));
  return { kept, duplicates, stale, missing };
}

/**
 * Keep the Ballot playlist in step with the current Ballot.
 * Throws on any failure; the caller logs it and lets the other syncs run.
 */
async function syncBallot(page, spotifyApi, { saveEnvVar }) {
  console.log('--- Scraping the Chart Show Ballot ---\n');
  const { week, nominees, closed } = await scrapeBallot(page);

  // Guard rails — nothing below this block runs unless the scrape is trustworthy.
  if (nominees.length === 0 && closed) {
    console.log('No open Ballot (voting is closed). Nothing to do.\n');
    return;
  }
  if (nominees.length < MIN_NOMINEES) {
    throw new Error(
      `Only ${nominees.length} Nominee(s) on the Ballot page (need ${MIN_NOMINEES}+) — refusing to touch the playlist`
    );
  }
  if (!week) {
    throw new Error('Could not read the Ballot week — refusing to touch the playlist');
  }
  const lastWeek = process.env.LAST_BALLOT_WEEK || '';
  if (lastWeek && week <= lastWeek) {
    console.log(`Ballot for week ${week} is already synced (last: ${lastWeek}). Skipping.\n`);
    return;
  }

  const playlistId = await ensurePlaylist(spotifyApi, {
    envKey: 'SPOTIFY_BALLOT_PLAYLIST_ID',
    create: false,
  });

  console.log(`\n--- Diffing Ballot (week ${week}) against the playlist ---\n`);
  const items = await getPlaylistItems(spotifyApi, playlistId);
  const { kept, duplicates, stale, missing } = planBallotSync(items, nominees);
  console.log(
    `Playlist has ${items.length} item(s): ${kept.length} kept, ${duplicates.length} duplicate(s), ${stale.length} not on the Ballot.`
  );

  console.log(`\n--- Searching for ${missing.length} new Nominee(s) ---\n`);
  const toAdd = [];
  const notFound = [];
  for (const nominee of missing) {
    const candidates = await searchCandidates(spotifyApi, nominee.artist, nominee.title);
    const hit = candidates.find((track) => matches(track, nominee));
    if (hit && !toAdd.includes(hit.uri)) {
      toAdd.push(hit.uri);
      console.log(`  + ${label(nominee)} → ${hit.artists[0].name} - ${hit.name}`);
    } else if (hit) {
      console.log(`  = ${label(nominee)} → same track as another Nominee, skipped`);
    } else {
      notFound.push(nominee);
      console.log(`  ✗ ${label(nominee)} [#${nominee.id}] NOT FOUND`);
    }
  }

  // Removal is by URI and drops every occurrence, so a duplicate that shares
  // a kept item's URI can't be removed without losing the keeper.
  const keptUris = new Set(kept.map((k) => k.item.uri));
  const removeUris = [];
  for (const item of [...stale, ...duplicates]) {
    if (keptUris.has(item.uri)) {
      console.log(`  ! ${item.artists[0]?.name} - ${item.name}: duplicate of a kept track, left in place`);
      continue;
    }
    if (!removeUris.includes(item.uri)) removeUris.push(item.uri);
  }

  if (removeUris.length > 0) {
    console.log(`\n--- Removing ${removeUris.length} track(s) ---\n`);
    for (const item of [...stale, ...duplicates]) {
      if (removeUris.includes(item.uri)) {
        console.log(`  - ${item.artists[0]?.name} - ${item.name}`);
      }
    }
    await removeFromPlaylist(spotifyApi, playlistId, removeUris);
  }

  if (toAdd.length > 0) {
    console.log(`\n--- Adding ${toAdd.length} track(s) at the top ---\n`);
    for (let i = 0; i < toAdd.length; i += 100) {
      await addToPlaylist(spotifyApi, playlistId, toAdd.slice(i, i + 100), i);
    }
  }

  saveEnvVar('LAST_BALLOT_WEEK', week);

  console.log(
    `\nBallot playlist synced (week ${week}): ${kept.length} kept, ${toAdd.length} added, ${removeUris.length} removed, ${notFound.length} not found.`
  );
  if (notFound.length > 0) {
    console.log('Not found on Spotify (will retry next week):');
    notFound.forEach((n) => console.log(`  ${label(n)}`));
  }
  console.log(`https://open.spotify.com/playlist/${playlistId}\n`);
}

module.exports = { syncBallot, planBallotSync };
