/**
 * The matching rule: decides whether a Spotify track is a given Ballot Nominee.
 * Used for both the playlist diff and search results, so a track added by
 * search is always recognised as the same Nominee next week.
 */

function normalize(s) {
  return String(s)
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[\u2018\u2019\u02bc`´]/g, "'")
    .replace(/[^\p{L}\p{N}\s']/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function cleanTitle(s) {
  let t = String(s)
    // Bracketed credits anywhere: "(feat. X)", "[ft. X]", "(with X)".
    .replace(/\s*[([]\s*(?:feat\.?|ft\.?|featuring|with)\s[^()[\]]*[)\]]/gi, ' ')
    // Bare credits run to the end: "Lies feat. Lana Del Rey".
    .replace(/\s+(?:feat\.|ft\.|feat|featuring)\s.*$/i, '')
    .trim();
  // Trailing "( … )" / "[ … ]" suffixes, possibly several.
  let prev;
  do {
    prev = t;
    t = t.replace(/\s*[([][^()[\]]*[)\]]\s*$/, '').trim();
  } while (t !== prev && t);
  // " - Remastered 2011", " - Radio Edit", " - Single Version", …
  t = t.replace(/\s+[-–—]\s+.*$/, '');
  return normalize(t);
}

function cleanArtist(s) {
  return normalize(s).replace(/^the /, '');
}

function matches(track, nominee) {
  const first = track.artists && track.artists[0];
  const trackArtist = first ? cleanArtist(first.name || '') : '';
  if (!trackArtist) return false;
  return (
    cleanTitle(track.name || '') === cleanTitle(nominee.title) &&
    cleanArtist(nominee.artist).includes(trackArtist)
  );
}

module.exports = { normalize, cleanTitle, cleanArtist, matches };
