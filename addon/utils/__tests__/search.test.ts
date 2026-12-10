// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const vm = require('node:vm');
const { loadAiTestModule, repoFile, compileTs } = require('./loadAiTestModule.ts');
const { buildPrompt } = loadAiTestModule('addon/utils/gemini-service.ts', name => {
  if (name === 'dotenv') return {config() {}};
  if (name === 'consola') return {withTag: () => ({warn() {}, debug() {}})};
  return {};
});

test('search service uses server transport and the shared prompt/parser, including native search', async () => {
  let request;
  const {performSearch} = loadAiTestModule('addon/utils/openai-search.ts', {
    './openai-compatible': { generateContent: async args => { request = args; return { text: '[{"title":"Arrival","year":2016,"type":"movie"}]' }; } },
    './gemini-service': { buildPrompt, parseAIResponse: JSON.parse },
  });
  const query = 'thoughtful science fiction';
  const settings = {ai_openai_web_search: true, ai_openai_reasoning_effort: 'medium'};
  assert.equal((await performSearch(query, 'mixed', 'search-model', settings))[0].title, 'Arrival');
  assert.equal(request.model, 'search-model');
  assert.match(request.prompt, /Make one targeted web search/);
  assert.equal(request.useGrounding, true);
  assert.equal(request.reasoningEffort, 'medium');
  assert.equal(request.timeout, 90000);
  assert.equal(request.apiKey, undefined);
  await performSearch(query, 'mixed', 'search-model');
  assert.match(request.prompt, /Use your training knowledge/);
  assert.equal(request.useGrounding, false);
  assert.equal(request.timeout, 60000);
});

test('native web search uses its tool and does not assume supplied results', () => {
  const prompt = buildPrompt('两京十五日', 'mixed', 20, 'openai');
  assert.match(prompt, /Make one targeted web search/);
  assert.match(prompt, /shorter list of confidently identified matches to more searches/);
  assert.doesNotMatch(prompt, /results have been provided|Do NOT attempt to call/);
  assert.match(buildPrompt('Arrival', 'mixed', 20, 'context'), /results have been provided/);
  assert.match(buildPrompt('Arrival', 'mixed', 20, false), /Use your training knowledge/);
});

test('compiled search dispatch keeps existing providers, enrichment, filters and explicit failure', async () => {
  const source = compileTs(readFileSync(repoFile('addon/lib/getSearch.ts'), 'utf8'));
  const begin = source.indexOf('async function performAiSearch(');
  const end = source.indexOf('\nasync function ', begin + 1);
  assert.ok(begin > 0 && end > begin);
  let selected;
  let failed = false;
  const module = { exports: {} };
  const suggestions = [{ title: 'Arrival', type: 'movie' }, { title: 'unreleased', type: 'movie' }];
  const search = async name => { selected = name; if (failed) throw Error('HTTP 503'); return suggestions; };
  vm.runInNewContext(source.slice(begin, end) + '\nmodule.exports = performAiSearch;', {
    module, Date, console,
    logger: new Proxy({}, { get: () => () => {} }),
    resolveGeminiModel: model => model || 'gemini-default',
    withWebSearch: model => model,
    searchSupersede_1: { throwIfSearchSuperseded() {}, isSearchSuperseded: () => false },
    openai_compatible_1: { modelFor: () => 'search-model' },
    openai_search_1: { performSearch: () => search('openai') },
    performOpenRouterSearch: () => search('openrouter'),
    performGeminiSearch: () => search('gemini'),
    matchAndEnrichFromTMDB: async suggestion => suggestion,
    Utils: { isReleasedDigitally: meta => meta.title !== 'unreleased' },
    process: { env: { BUILT_IN_GEMINI_API_KEY: 'test-only' } },
    require: name => {
      if (name === '../utils/webSearch') return { chosenWebSearch: () => ({ source: null, provider: true }) };
      if (name === '../utils/ai-endpoint') return { isCustomAiEndpoint: () => false };
      throw Error(name);
    },
  });
  for (const provider of ['openai', 'gemini', 'openrouter']) {
    const result = await module.exports('test query', 'en-US', {
      apiKeys: { gemini: 'test-only', openrouter: 'test-only' },
      search: { ai_provider: provider, ai_model: 'search-model' }, hideUnreleasedDigitalSearch: true,
    });
    assert.equal(selected, provider);
    assert.equal(result.metas.length, 1);
    assert.equal(result.metas[0].title, 'Arrival');
  }
  failed = true;
  const result = await module.exports('test', 'en-US', { search: { ai_provider: 'openai' } });
  assert.equal(selected, 'openai');
  assert.equal(result.metas.length, 0);
  assert.match(result.error, /OpenAI-compatible.*HTTP 503/);
});

test('compiled search cache separates OpenAI-compatible model, reasoning and live-search settings', () => {
  const source = compileTs(readFileSync(repoFile('addon/lib/getCache.ts'), 'utf8'));
  const begin = source.indexOf('const searchConfig = {');
  const end = source.indexOf('const searchConfigString =', begin);
  assert.ok(begin > 0 && end > begin);
  const context = {
    searchOrder: [], hasAgeRatingCap: () => false,
    require: name => {
      if (name === './mal') return { isJikanEnabled: () => true };
      throw Error(name);
    },
    settingsService_1: { getSetting: () => context.model },
    model: 'server-model',
    module: { exports: {} },
  };
  vm.runInNewContext('module.exports = config => {' + source.slice(begin, end) + 'return JSON.stringify(searchConfig);};', context);
  const key = (fields = {}) => context.module.exports({ search: { ai_provider: 'openai', ...fields } });
  assert.notEqual(key(), key({ ai_openai_web_search: true }));
  assert.equal(JSON.parse(key()).aiOpenaiGroundedPromptVersion, undefined);
  assert.equal(JSON.parse(key({ ai_openai_web_search: true })).aiOpenaiGroundedPromptVersion, 1);
  assert.notEqual(key(), key({ ai_openai_reasoning_effort: 'medium' }));
  assert.notEqual(key(), key({ ai_model: 'other-model' }));
  const before = key();
  context.model = 'new-server-model';
  assert.notEqual(before, key());
});
