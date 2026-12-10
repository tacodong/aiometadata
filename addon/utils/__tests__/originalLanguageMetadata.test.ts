// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { localizeOriginalSearchCard, searchMetadataCacheSuffix, wantsOriginalSearchText } = require('../originalLanguageMetadata.ts') as typeof import('../originalLanguageMetadata.ts');

const farewell = { id: 'tt0106332', _tmdbId: '10997', type: 'movie', name: 'Farewell My Concubine', description: 'Two Peking opera performers.' };
const simplified = { iso_639_1: 'zh', iso_3166_1: 'CN', data: { title: '霸王别姬', overview: '两位京剧演员的故事。' } };
const traditional = { iso_639_1: 'zh', iso_3166_1: 'TW', data: { title: '霸王別姬', overview: '兩位京劇演員的故事。' } };
const film = { id: 10997, original_language: 'zh', original_title: '霸王别姬', translations: { translations: [traditional, simplified] } };

test('Farewell My Concubine uses the requested Chinese variant without changing card identity', () => {
  for (const [locale, translation] of [['en-US', simplified], ['zh-CN', simplified], ['zh-TW', traditional]] as const) {
    assert.deepEqual(localizeOriginalSearchCard(farewell, film, locale, true), {
      ...farewell, name: translation.data.title, description: translation.data.overview,
    });
  }
});

test('missing synopsis and title fall back independently; existing attribution is preserved', () => {
  const source = { ...film, translations: { translations: [{ ...simplified, data: { title: '', overview: '  ' } }] } };
  assert.deepEqual(localizeOriginalSearchCard(farewell, source, 'en-US', true), { ...farewell, name: film.original_title });
  assert.deepEqual(localizeOriginalSearchCard(farewell, film, 'en-US', true, text => `${text} (TMDB)`), {
    ...farewell, name: simplified.data.title, description: `${simplified.data.overview} (TMDB)`,
  });
  const onlyOverview = { original_language: 'zh', translations: { translations: [{ ...simplified, data: { overview: simplified.data.overview } }] } };
  assert.deepEqual(localizeOriginalSearchCard(farewell, onlyOverview, 'en-US', true), { ...farewell, description: simplified.data.overview });
});

test('mixed results retain order and IDs, and same-language English is unchanged', () => {
  const korean = { id: 'tmdb:123', type: 'series', name: 'Test series', description: 'English synopsis' };
  const koreanSource = { original_language: 'ko', original_name: '테스트', production_countries: [{ iso_3166_1: 'KR' }], translations: { translations: [
    { iso_639_1: 'ko', iso_3166_1: 'US', data: { name: 'Other title', overview: 'Other synopsis' } },
    { iso_639_1: 'ko', iso_3166_1: 'KR', data: { name: '테스트 시리즈', overview: '한국어 줄거리' } },
  ] } };
  const english = { id: 'tt1234567', type: 'movie', name: 'English title', description: 'English synopsis' };
  const results = [[farewell, film], [korean, koreanSource], [english, { original_language: 'en', original_title: 'Different' }]] as const;
  assert.deepEqual(results.map(([card, source]) => localizeOriginalSearchCard(card, source, 'en-US', true)), [
    { ...farewell, name: simplified.data.title, description: simplified.data.overview },
    { ...korean, name: '테스트 시리즈', description: '한국어 줄거리' },
    english,
  ]);
});

test('Cantonese favors Hong Kong on non-Chinese profiles and honors regional fallbacks', () => {
  const hk = { iso_639_1: 'cn', iso_3166_1: 'HK', data: { title: '港版片名', overview: '港版簡介' } };
  const source = { ...film, original_language: 'cn', translations: { translations: [simplified, traditional, hk] } };
  for (const [locale, title] of [['en-US', hk.data.title], ['zh-HK', hk.data.title], ['zh-TW', traditional.data.title], ['zh-SG', simplified.data.title]]) {
    assert.equal(localizeOriginalSearchCard(farewell, source, locale, true).name, title);
  }
  assert.equal(localizeOriginalSearchCard(farewell, { ...source, translations: { translations: [simplified, hk] } }, 'zh-TW', true).name, hk.data.title);
});

test('off, absent, and nonboolean settings preserve the card and the legacy cache namespace', () => {
  for (const enabled of [false, undefined, 'true']) {
    assert.strictEqual(localizeOriginalSearchCard(farewell, film, 'en-US', enabled), farewell);
    assert.equal(wantsOriginalSearchText(enabled, 'zh', 'en-US'), false);
    assert.equal(searchMetadataCacheSuffix(enabled), '');
  }
  assert.equal(wantsOriginalSearchText(true, 'en', 'en-US'), false);
  assert.notEqual(searchMetadataCacheSuffix(true), searchMetadataCacheSuffix(false));
});


test('only search cards with a logo field receive a matching original-language logo', () => {
  const source = { ...film, images: { logos: [
    { iso_639_1: 'zh', file_path: '/hTqI4wIQbUWbwHIouq3Bz43he4s.png', vote_average: 3.334 },
  ] } };
  assert.equal(Object.hasOwn(localizeOriginalSearchCard(farewell, source, 'en-US', true), 'logo'), false);
  const localized = localizeOriginalSearchCard({ ...farewell, logo: 'english.png' }, source, 'en-US', true);
  assert.equal(localized.logo, 'https://image.tmdb.org/t/p/original/hTqI4wIQbUWbwHIouq3Bz43he4s.png');
});
