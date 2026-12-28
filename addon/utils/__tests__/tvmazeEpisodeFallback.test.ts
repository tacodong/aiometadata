// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAiTestModule } = require('./loadAiTestModule.ts');

const { fillEpisodes, findShow, mergeEpisodes } = loadAiTestModule('addon/lib/tvmazeEpisodeFallback.ts', {});
const NOW = Date.parse('2026-12-01T00:00:00Z');
const show = (extra = {}) => ({ id: 1, name: 'Nightly Desk', type: 'Talk Show', premiered: '2005-03-14', externals: {}, ...extra });
const episode = (season, number, date, type = 'regular') => ({ season, number, airstamp: `${date}T23:00:00+00:00`, name: date, type });
const video = (season, number, date) => ({ id: `tt0000001:${season}:${number}`, season, episode: number, released: `${date}T23:00:00Z` });
const episodes = [episode(2026, 1, '2026-10-01'), episode(2026, 2, '2026-10-02'), episode(2026, 3, '2026-11-20'), episode(2027, 1, '2027-01-05')];
const sources = (found, list = episodes) => ({
  getShowByImdbId: async () => null,
  getShowByTvdbId: async () => null,
  searchShows: async () => found.map((s) => ({ show: s })),
  getShowEpisodes: async () => list,
});
const ids = (videos) => Array.from(videos, (v) => v.id);

test('appends newer airings without changing listed videos or ids', () => {
  const listed = [video(22, 1, '2026-10-01'), video(22, 2, '2026-10-02')];
  const merged = mergeEpisodes(listed, episodes, show(), 'tt0000001', NOW);
  assert.equal(merged[0], listed[0]);
  assert.deepEqual(ids(merged), ['tt0000001:22:1', 'tt0000001:22:2', 'tt0000001:2026:3', 'tt0000001:2027:1']);
  assert.equal(merged.at(-1).available, false);
});

test('leaves current, scripted and undated lists alone', () => {
  for (const [listed, kind] of [
    [[video(2026, 3, '2026-11-20')], 'Talk Show'],
    [[video(1, 1, '2026-10-01')], 'Scripted'],
    [[{ id: 'tt0000001:1:1', season: 1, episode: 1 }], 'News'],
  ]) assert.equal(mergeEpisodes(listed, episodes, show({ type: kind }), 'tt0000001', NOW), listed);
});

test('lists TVmaze year seasons when the provider has no episodes', async () => {
  const meta = { id: 'tt0000001', imdb_id: 'tt0000001', name: 'Nightly Desk', year: '2005', videos: [] };
  const filled = await fillEpisodes(meta, {}, sources([show({ type: 'Scripted' })]));
  assert.deepEqual(ids(filled.videos), ['tt0000001:2026:1', 'tt0000001:2026:2', 'tt0000001:2026:3', 'tt0000001:2027:1']);
  assert.equal(filled.id, meta.id);
  const noImdb = await fillEpisodes({ ...meta, id: 'tvdb:5', imdb_id: undefined }, { tvdbId: 5 }, sources([show()]));
  assert.equal(noImdb.videos[0].id, 'tvdb:5:2026:1');
});

test('matches by name only when it is unambiguous', async () => {
  const known = { imdbId: 'tt0000001', name: 'Nightly Desk', year: '2005' };
  assert.equal((await findShow(known, sources([show()])))?.id, 1);
  for (const found of [
    [show(), show({ id: 2 })],
    [show({ premiered: '2019-01-01' })],
    [show({ name: 'Nightly Desk Extra' })],
    [show({ externals: { imdb: 'tt9999999' } })],
  ]) assert.equal(await findShow(known, sources(found)), null);
  assert.equal(await findShow({ name: 'Nightly Desk' }, sources([show()])), null);
});

test('replaces unusable IDs on shows TVmaze links to nothing else', async () => {
  const meta = { id: 'tvmaze:1', name: 'Nightly Desk', year: '2005', videos: [{ id: 'null:1:1', season: 1, episode: 1 }] };
  const linked = await fillEpisodes(meta, {}, { ...sources([show()]), findStreamId: async () => 'tmdb:7' });
  assert.equal(linked.videos[0].id, 'tmdb:7:2026:1');
  assert.equal(linked.videos.length, 4);
  const unlinked = await fillEpisodes(meta, {}, sources([show()]));
  assert.equal(unlinked.videos[0].id, 'tvmaze:1:2026:1');
});

test('an unrelated primary search page does not hide a unique exact TVmaze result', async () => {
  const { supplementSearch } = loadAiTestModule('addon/lib/tvmazeEpisodeFallback.ts', {});
  const unrelated = [{ id: 'tt1', name: 'Inside the NBA Parody' }];
  const exact = { id: 'tvmaze:7671', name: 'Inside the NBA' };
  const lookup = async () => [...unrelated, exact];
  assert.deepEqual(ids(await supplementSearch('Inside the NBA', unrelated, lookup)), [exact.id, 'tt1']);
  assert.equal(await supplementSearch('Inside the NBA', [exact], async () => assert.fail('duplicate lookup')).then(r => r[0]), exact);
  assert.equal(await supplementSearch('Inside the NBA', unrelated, async () => [exact, { ...exact, id: 'tvmaze:2' }]), unrelated);
  assert.equal(await supplementSearch('Inside the NBA', unrelated, async () => []), unrelated);
});
