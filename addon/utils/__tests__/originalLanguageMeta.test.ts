// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { localizeOriginalMeta, metaTextCacheSignature } = require('../originalLanguageMetadata.ts') as typeof import('../originalLanguageMetadata.ts');

const enabledConfig = { preferOriginalLanguageSearch: true };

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
  images: { logos: [
    { iso_639_1: 'en', iso_3166_1: 'US', file_path: '/tHZXBKpIGgc1nDFqMDkGaIWjXj1.png', vote_average: 5 },
    { iso_639_1: 'zh', iso_3166_1: 'CN', file_path: '/r1p8yV0sqp59ZwSNfFKyvNT94Zq.png', vote_average: 1.75 },
    { iso_639_1: 'zh', iso_3166_1: 'CN', file_path: '/hTqI4wIQbUWbwHIouq3Bz43he4s.png', vote_average: 3.334 },
  ] },
  translations: { translations: [
    { iso_639_1: 'zh', iso_3166_1: 'CN', data: { title: '霸王别姬', overview: '两位京剧演员一起长大。' } },
    { iso_639_1: 'zh', iso_3166_1: 'TW', data: { title: '霸王別姬', overview: '兩位京劇演員一起長大。' } },
  ] },
};

test('opted-in movie details replace the logo with the best original-language logo', () => {
  assert.deepEqual(localizeOriginalMeta(meta, source, 'en-US', enabledConfig), {
    ...meta, name: '霸王别姬', description: '两位京剧演员一起长大。',
    logo: 'https://image.tmdb.org/t/p/original/hTqI4wIQbUWbwHIouq3Bz43he4s.png',
    _originalLanguageLogo: true,
  });
});

test('opted-out movie details stay unchanged', () => {
  assert.equal(localizeOriginalMeta(meta, source, 'en-US', { preferOriginalLanguageSearch: false }), meta);
});

test('original title can replace the profile title without replacing its overview', () => {
  const noOverview = { ...source, translations: { translations: [
    { iso_639_1: 'zh', iso_3166_1: 'CN', data: { overview: ' ' } },
  ] } };
  assert.deepEqual(localizeOriginalMeta(meta, noOverview, 'en-US', enabledConfig), { ...meta, name: '霸王别姬',
    logo: 'https://image.tmdb.org/t/p/original/hTqI4wIQbUWbwHIouq3Bz43he4s.png',
    _originalLanguageLogo: true });
});

test('series uses the regional translation and keeps episode text and overview attribution', () => {
  const series = { ...meta, type: 'series', videos: [{ title: 'Episode 1', overview: 'Episode overview' }] };
  const seriesSource = { ...source, original_name: source.original_title, translations: { translations: [
    ...source.translations.translations,
    { iso_639_1: 'zh', iso_3166_1: 'HK', data: { name: '霸王別姬', overview: '兩位京劇演員一起長大。' } },
  ] } };
  assert.deepEqual(localizeOriginalMeta(series, seriesSource, 'zh-HK', enabledConfig, overview => `${overview}\n\n[Meta provided by TMDB]`), {
    ...series, name: '霸王別姬', description: '兩位京劇演員一起長大。\n\n[Meta provided by TMDB]',
    logo: 'https://image.tmdb.org/t/p/original/hTqI4wIQbUWbwHIouq3Bz43he4s.png',
    _originalLanguageLogo: true,
  });
});

test('meta text cache signature preserves the legacy hash when off and isolates opt-in', () => {
  assert.equal(metaTextCacheSignature('1234567890', { preferOriginalLanguageSearch: false }), '1234567890');
  assert.equal(metaTextCacheSignature('1234567890', undefined), '1234567890');
  assert.equal(metaTextCacheSignature('1234567890', enabledConfig), '1234567890-original-language-logo-v2');
});


test('Taiwanese Chinese logos take precedence over higher-rated mainland logos for zh-TW', () => {
  const regional = { ...source, images: { logos: [...source.images.logos,
    { iso_639_1: 'cn', iso_3166_1: 'TW', file_path: '/tw.png', vote_average: 1 },
  ] } };
  assert.equal(localizeOriginalMeta(meta, regional, 'zh-TW', enabledConfig).logo,
    'https://image.tmdb.org/t/p/original/tw.png');
});

test('a missing original-language logo is omitted instead of using the English logo', () => {
  const englishArt = { ...source, images: { logos: [source.images.logos[0]] } };
  assert.equal(Object.hasOwn(localizeOriginalMeta(meta, englishArt, 'en-US', enabledConfig), 'logo'), false);
});

test('an already identical name keeps the existing logo', () => {
  const alreadyOriginal = { ...meta, name: '霸王别姬' };
  assert.equal(localizeOriginalMeta(alreadyOriginal, source, 'en-US', enabledConfig).logo, 'logo.png');
});

test('localizing only the overview keeps the existing logo', () => {
  const overviewOnly = { ...source, original_title: '', translations: { translations: [
    { iso_639_1: 'zh', iso_3166_1: 'CN', data: { overview: '两位京剧演员一起长大。' } },
  ] } };
  const result = localizeOriginalMeta(meta, overviewOnly, 'en-US', enabledConfig);
  assert.equal(result.description, '两位京剧演员一起长大。');
  assert.equal(result.logo, 'logo.png');
});
