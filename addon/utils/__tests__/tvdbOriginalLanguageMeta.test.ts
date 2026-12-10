// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const source = readFileSync(require.resolve('../../lib/getMeta.js'), 'utf8');
const { transpile, ModuleKind } = require('typescript');
const tvdbLanguage = { exports: {} };
runInNewContext(transpile(readFileSync(require.resolve('../tvdbLanguage.ts'), 'utf8'), { module: ModuleKind.CommonJS }), {
  module: tvdbLanguage, exports: tvdbLanguage.exports,
});
const english = { name: 'Localized title', overview: 'Localized overview' };
const simplified = { name: '太平年', overview: '简体简介' };
const traditional = { name: '太平年（臺灣）', overview: '繁體簡介' };
const japanese = { name: '日本語の題名', overview: '日本語のあらすじ' };
const translated = ({ name, overview }: typeof english, language: string) => ({ language, name, overview });

// Run the real builders without initializing provider clients, Redis, or ID maps.
async function build(type: 'movie' | 'series', locale: string, enabled: boolean | undefined,
  originalLanguage: string, originals: ReturnType<typeof translated>[],
  enrichment?: (params: { append_to_response: string }) => unknown, originalLanguageOnly?: string[]) {
  const noValue = () => undefined;
  const noList = () => [];
  const module = { exports: {} };
  const mocks: Record<string, unknown> = {
    dotenv: { config: noValue },
    consola: { withTag: () => ({ debug: noValue }) },
    './getImdbRating': { getImdbRating: noValue },
    './getTmdb': { movieInfo: enrichment, tvInfo: enrichment, keywordNamesOf: noValue },
    './id-mapper': { getMappingByTmdbId: noValue },
    './language-map': { to3LetterCodeResolved: () => ({
      code3: ({ 'en-US': 'eng', 'ja-JP': 'jpn', 'zh-TW': 'zho', 'zh-HK': 'zho', 'zh-SG': 'zho' })[locale], resolved: true,
    }) },
    './metaColdStore': { deriveStabilityStamp: noValue },
    './metaDetails': { tvdbMovieDetails: noValue, tvdbSeriesDetails: noValue },
    '../utils/contentRating': { buildCertificationMap: noValue },
    '../utils/originalLanguageMetadata': require('../originalLanguageMetadata.ts'),
    '../utils/tvdbLanguage': tvdbLanguage.exports,
    '../utils/parseProps': {
      getMoviePoster: noValue, getMovieBackground: noValue, getMovieLogo: () => 'https://images.test/regular',
      getSeriesPoster: noValue, getSeriesBackground: noValue, getSeriesLogo: () => 'https://images.test/regular',
      buildPosterProxyUrl: noValue, parseTvdbTrailers: () => ({ trailers: [] }), selectTvdbTrailersByLanguage: noList,
      buildLinks: noList, parseCast: noList, parseSlug: noValue, parseRunTime: noValue,
      isPosterRatingEnabled: () => false, buildReleaseInfo: noValue,
      addMetaProviderAttribution: (overview: string, provider: string) => `${overview}\n\n[Meta provided by ${provider}]`,
    },
  };
  runInNewContext(`${source}\nmodule.exports = { buildTvdbMovieResponse, buildTvdbSeriesResponse };`, {
    module, require: (name: string) => mocks[name] ?? {}, process: { env: { HOST_NAME: 'https://addon.test' } },
  });
  const { buildTvdbMovieResponse, buildTvdbSeriesResponse } = module.exports as Record<string, (...args: any[]) => Promise<any>>;
  const translations = [translated(english, 'eng'), ...originals];
  const record = {
    id: 123, ...english, originalLanguage, first_release: {},
    translations: { nameTranslations: translations, overviewTranslations: translations },
    artworks: ['eng', 'zhtw', 'zho', 'jpn'].map(language => ({
      type: type === 'movie' ? 25 : 23, language, image: `https://images.test/${language}`,
    })),
  };
  const args = [locale, { preferOriginalLanguageSearch: enabled, originalLanguageOnly, showMetaProviderAttribution: true }, undefined,
    { allIds: enrichment ? { tmdbId: 456 } : {} }];
  return type === 'movie' ? buildTvdbMovieResponse('tvdb:123', record, ...args)
    : buildTvdbSeriesResponse('tvdb:123', record, undefined, ...args, false, false);
}

const chinese = [translated(traditional, 'zhtw'), translated(simplified, 'zho')];
const assertText = (meta: { name: string; description: string }, expected: typeof english) => {
  assert.equal(meta.name, expected.name);
  assert.equal(meta.description, `${expected.overview}\n\n[Meta provided by TVDB]`);
};

for (const type of ['movie', 'series'] as const) {
  for (const [locale, expected, logo] of [
    ['en-US', simplified, 'zho'], ['zh-SG', simplified, 'zho'],
    ['zh-TW', traditional, 'zhtw'], ['zh-HK', traditional, 'zhtw'],
  ] as const) {
    test(`TVDB ${type} selects the Chinese script and logo for ${locale}`, async () => {
      const meta = await build(type, locale, true, 'zho', chinese);
      assertText(meta, expected);
      // The zh-SG default already has this title, so no logo override is needed.
      assert.equal(meta.logo, `https://images.test/${locale === 'zh-SG' ? 'regular' : logo}`);
    });
  }

  test(`TVDB ${type} uses Japanese original text and artwork for en-US`, async () => {
    const meta = await build(type, 'en-US', true, 'jpn', [translated(japanese, 'jpn')]);
    assertText(meta, japanese);
    assert.equal(meta.logo, 'https://images.test/jpn');
  });

  test(`TVDB ${type} retains localized output when switched off or already in the original language`, async () => {
    const disabled = await build(type, 'en-US', false, 'zho', chinese);
    assertText(disabled, english);
    assert.equal(disabled.logo, 'https://images.test/regular');
    assert.equal(JSON.stringify(disabled), JSON.stringify(await build(type, 'en-US', undefined, 'zho', chinese)));
    const direct = [translated(japanese, 'jpn')];
    assert.equal(JSON.stringify(await build(type, 'ja-JP', true, 'jpn', direct)),
      JSON.stringify(await build(type, 'ja-JP', false, 'jpn', direct)));
  });

  test(`TVDB ${type} honors zh for both script aliases and skips non-selected titles`, async () => {
    for (const code of ['zho', 'zhtw']) {
      const meta = await build(type, 'zh-TW', true, code, chinese, undefined, ['zh']);
      assertText(meta, traditional);
      assert.equal(meta.logo, 'https://images.test/zhtw');
    }
    const meta = await build(type, 'en-US', true, 'jpn', [translated(japanese, 'jpn')], undefined, ['zh']);
    assertText(meta, english);
    assert.equal(meta.logo, 'https://images.test/regular');
  });

  test(`TVDB ${type} keeps existing localized text when original translations are missing`, async () => {
    const meta = await build(type, 'en-US', true, 'zho', []);
    assertText(meta, english);
    assert.equal(meta.logo, 'https://images.test/regular');
  });

  test(`TVDB ${type} can reuse its single mapped TMDB detail fetch for missing original text`, async () => {
    let calls = 0;
    const meta = await build(type, 'en-US', true, 'zho', [], ({ append_to_response }) => {
      calls++;
      return append_to_response.split(',').includes('translations') ? {
        original_language: 'zh', translations: { translations: [{
          iso_639_1: 'zh', iso_3166_1: 'CN', data: { ...simplified, title: simplified.name },
        }] },
      } : {};
    });
    assertText(meta, simplified);
    assert.equal(meta.logo, 'https://images.test/zho');
    assert.equal(calls, 1);
  });
}
