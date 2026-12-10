// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { localizeOriginalMeta, metaTextCacheSignature } = require('../originalLanguageMetadata.ts') as typeof import('../originalLanguageMetadata.ts');

const meta = {
  id: 'tt0106332',
  imdb_id: 'tt0106332',
  type: 'movie',
  name: 'Farewell My Concubine',
  description: 'Two Peking opera performers grow up together.',
  slug: 'farewell-my-concubine',
  poster: 'poster.jpg',
  logo: 'logo.png',
  links: [{ name: 'Farewell My Concubine' }],
};
const source = {
  original_language: 'zh',
  original_title: '霸王别姬',
  translations: { translations: [
    { iso_639_1: 'zh', iso_3166_1: 'CN', data: { title: '霸王别姬', overview: '两位京剧演员一起长大。' } },
    { iso_639_1: 'zh', iso_3166_1: 'TW', data: { title: '霸王別姬', overview: '兩位京劇演員一起長大。' } },
  ] },
};

test('opted-in movie details change only the title and overview', () => {
  assert.deepEqual(localizeOriginalMeta(meta, source, 'en-US', true), {
    ...meta, name: '霸王别姬', description: '两位京剧演员一起长大。',
  });
});

test('opted-out movie details stay unchanged', () => {
  assert.equal(localizeOriginalMeta(meta, source, 'en-US', false), meta);
});

test('original title can replace the profile title without replacing its overview', () => {
  const noOverview = { ...source, translations: { translations: [
    { iso_639_1: 'zh', iso_3166_1: 'CN', data: { overview: ' ' } },
  ] } };
  assert.deepEqual(localizeOriginalMeta(meta, noOverview, 'en-US', true), { ...meta, name: '霸王别姬' });
});

test('series uses the regional translation and keeps episode text and overview attribution', () => {
  const series = { ...meta, type: 'series', videos: [{ title: 'Episode 1', overview: 'Episode overview' }] };
  const seriesSource = { ...source, original_name: source.original_title, translations: { translations: [
    ...source.translations.translations,
    { iso_639_1: 'zh', iso_3166_1: 'HK', data: { name: '霸王別姬', overview: '兩位京劇演員一起長大。' } },
  ] } };
  assert.deepEqual(localizeOriginalMeta(series, seriesSource, 'zh-HK', true, overview => `${overview}\n\n[Meta provided by TMDB]`), {
    ...series, name: '霸王別姬', description: '兩位京劇演員一起長大。\n\n[Meta provided by TMDB]',
  });
});

test('meta text cache signature preserves the legacy hash when off and isolates opt-in', () => {
  assert.equal(metaTextCacheSignature('1234567890', false), '1234567890');
  assert.equal(metaTextCacheSignature('1234567890', undefined), '1234567890');
  assert.equal(metaTextCacheSignature('1234567890', true), '1234567890-original-language');
});
