// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAiTestModule } = require('./loadAiTestModule.ts');
const envNumber = require('../envNumber.ts');
const { picksTimeoutMs } = loadAiTestModule('addon/utils/recommendations/provider.ts', { '../envNumber': envNumber, '../openai-compatible': {} });

for (const [provider, deadline] of [['openai', 90000], ['gemini', 90000], ['openrouter', 90000]]) {
  test(`${provider} ranking preserves the model and uses its generation deadline`, async () => {
    const calls = [];
    const generateContent = async options => { calls.push(options); return { text: '{"picks":[]}' }; };
    const logger = { info() {}, warn() {}, debug() {} };
    const rank = loadAiTestModule('addon/utils/recommendations/rank.ts', name => {
        if (name === 'consola') return { withTag: () => logger };
        if (name === '../envNumber') return envNumber;
        if (name === '../titleMatch') return {};
        if (name === '../../lib/cacheSourceRefetch') return {sourceRefetchRequested: () => false};
        if (name === '../openai-compatible') return { generateContent };
        if (name === './history') return {
          collectWatchedRows: async () => [],
          resolveSources: () => ({ choice: 'simkl' }),
          viewerKey: (_config, userUUID) => userUUID,
          watchedIndex: async () => ({ rows: [] }),
        };
        if (name === './keep') return { readLastPicks: async () => null };
        if (name === './refresh') return { bumpRowStamp: async () => {} };
        if (name === '../../lib/getCache') return { cacheWrapGlobal: (_key, build) => build() };
        if (name === './provider') return {
          resolveProvider: () => ({ provider, model: 'chosen-model', clientPath: 'client', webSearch: false }),
          picksTimeoutMs, reasoningEffort: () => 'low', reasonLanguage: () => '', refreshTtl: () => 86400, budgetFor: n => n,
        };
        if (name === 'client') return { generateContent };
        throw new Error(`Unexpected dependency: ${name}`);
    }, {process: {env: {}}});
    await rank.recommend({}, 'test-user', { summary: '', likes: [], dislikes: [], directors: [], eras: [], avoid: [] }, 'movie');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].timeout, deadline);
    assert.equal(calls[0].model, 'chosen-model');
    assert.equal(calls[0].reasoningEffort, 'low');
  });
}


test('compatible picks timeout overrides the shared setting only for this provider', t => {
  const original = {...process.env};
  t.after(() => { process.env = original; });
  process.env.RECOMMENDATION_PICKS_TIMEOUT = '111';
  process.env.OPENAI_COMPAT_PICKS_TIMEOUT = '222';
  assert.equal(picksTimeoutMs('openai'), 222000);
  assert.equal(picksTimeoutMs('gemini'), 111000);
  assert.equal(picksTimeoutMs('openrouter'), 111000);
  process.env.OPENAI_COMPAT_PICKS_TIMEOUT = 'invalid';
  assert.equal(picksTimeoutMs('openai'), 111000);
});
