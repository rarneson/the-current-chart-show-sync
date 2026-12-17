const { test } = require('node:test');
const assert = require('node:assert/strict');
const { matches } = require('../src/match');

const track = (artist, name) => ({ name, artists: [{ name: artist }] });
const nominee = (artist, title) => ({ artist, title });

test('accents on Spotify do not block a match', () => {
  assert.equal(
    matches(
      track('Hermanos Gutiérrez', 'Los Ojos Del Cóndor'),
      nominee('Hermanos Gutierrez', 'Los Ojos Del Condor')
    ),
    true
  );
});

test('punctuation differences in the artist do not block a match', () => {
  assert.equal(matches(track('hey, nothing', 'Hound'), nominee('hey nothing', 'Hound')), true);
});

test('same title by a different artist is not a match (the two "Hound"s)', () => {
  assert.equal(matches(track('Julien Baker', 'Hound'), nominee('hey nothing', 'Hound')), false);
  assert.equal(matches(track('hey, nothing', 'Hound'), nominee('Julien Baker', 'Hound')), false);
});

test('a trailing bracketed suffix on the Spotify title is ignored', () => {
  assert.equal(
    matches(
      track('Brittany Howard', 'Makings Of Tomorrow (from the Netflix Film "14TH")'),
      nominee('Brittany Howard', 'Makings Of Tomorrow')
    ),
    true
  );
});

test('a joined-artist Nominee matches its first artist with a bracketed feat. credit', () => {
  assert.equal(
    matches(track('Doechii', 'girl, get up. (feat. SZA)'), nominee('Doechii and SZA', 'girl, get up.')),
    true
  );
});

test('a bare feat. credit in the Nominee title is ignored', () => {
  assert.equal(
    matches(track('Zach Bryan', 'Lies (feat. Lana Del Rey)'), nominee('Zach Bryan', 'Lies feat. Lana Del Rey')),
    true
  );
  assert.equal(
    matches(track('Zach Bryan', 'Lies'), nominee('Zach Bryan', 'Lies ft. Lana Del Rey')),
    true
  );
});

test('a " - …" version suffix on the Spotify title is ignored', () => {
  assert.equal(
    matches(track('Lucinda Williams', 'Streets Of Minneapolis - Radio Edit'), nominee('Lucinda Williams', 'Streets Of Minneapolis')),
    true
  );
});

test('the wrong songs search used to return do not match', () => {
  assert.equal(
    matches(track('Bruce Springsteen', 'Streets of Minneapolis - Radio Mix'), nominee('Lucinda Williams', 'Streets Of Minneapolis')),
    false
  );
  assert.equal(matches(track('Trampled By Turtles', 'Wild Winds'), nominee('Trampled By Turtles', 'Good Dogs')), false);
});

test('a leading "The" in the artist is ignored', () => {
  assert.equal(matches(track('Linda Lindas', 'Too Many Things'), nominee('The Linda Lindas', 'Too Many Things')), true);
  assert.equal(matches(track('The Beths', 'Metal'), nominee('Beths', 'Metal')), true);
});

test('a track with no artist never matches', () => {
  assert.equal(matches({ name: 'Hound', artists: [] }, nominee('Julien Baker', 'Hound')), false);
  assert.equal(matches({ name: 'Hound', artists: [{ name: '' }] }, nominee('Julien Baker', 'Hound')), false);
});

test('a bare "with" inside a title is part of the title', () => {
  assert.equal(
    matches(track('Arts Fishing Club', 'Hope Is the Thing'), nominee('Arts Fishing Club', 'Hope Is the Thing with Feathers')),
    false
  );
  assert.equal(
    matches(track('Arts Fishing Club', 'Hope Is The Thing With Feathers'), nominee('Arts Fishing Club', 'Hope Is the Thing with Feathers')),
    true
  );
});
