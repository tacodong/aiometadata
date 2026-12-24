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
    const keys = [];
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
          rowKind: row => row.kind,
          watchedIndex: async (_, viewer) => ({ rows: [
            { kind: 'series', title: viewer, watchedAt: '2026-01-01' },
            { kind: 'movie', title: 'Dune', year: 1984, watchedAt: '2024-01-01' },
            { kind: 'movie', title: 'Dune', year: 2021, watchedAt: '2025-01-01' },
            { kind: 'movie', title: 'Good Bye, Lenin!', year: 2003 },
          ] }),
        };
        if (name === './keep') return { readLastPicks: async () => null };
        if (name === './refresh') return { bumpRowStamp: async () => {} };
        if (name === '../../lib/getCache') return { cacheWrapGlobal: (key, build) => { keys.push(key); return build(); } };
        if (name === './provider') return {
          resolveProvider: () => ({ provider, model: 'chosen-model', clientPath: 'client', webSearch: false }),
          picksTimeoutMs, reasoningEffort: () => 'low', reasonLanguage: () => '', refreshTtl: () => 86400, budgetFor: n => n,
        };
        if (name === 'client') return { generateContent };
        throw new Error(`Unexpected dependency: ${name}`);
    }, {process: {env: {}}});
    const profile = { summary: 'Enjoys first contact', likes: [], dislikes: [], directors: [], eras: [], avoid: [] };
    await rank.recommend({}, 'test-user', profile, 'movie');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].timeout, deadline);
    assert.equal(calls[0].prompt.includes('["title",1999,"movie",8,"reason"]'), provider === 'openai');
    assert.equal(calls[0].prompt.includes('Recommend 125 titles'), true);
    assert.equal(calls[0].prompt.includes('exactly 125 distinct rows'), provider === 'openai');
    assert.equal(calls[0].model, 'chosen-model');
    assert.equal(calls[0].reasoningEffort, 'low');
    assert.match(calls[0].prompt, /Enjoys first contact/);
    assert.ok(calls[0].prompt.includes(provider === 'openai'
      ? '2021 Dune\n1984 Dune\n2003 Good Bye, Lenin!\n? test-user'
      : 'Dune (2021), Dune (1984), Good Bye, Lenin! (2003), test-user'));
    await rank.recommend({}, 'second-user', { ...profile, summary: 'Prefers comedy' }, 'movie');
    assert.notEqual(keys[0], keys[1]);
    assert.match(calls[1].prompt, /Prefers comedy/);
    assert.match(calls[1].prompt, /second-user/);
    assert.doesNotMatch(calls[1].prompt, /test-user|first contact/);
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

const { parsePicks } = loadAiTestModule('addon/utils/recommendations/rank.ts', {
  'consola': { withTag: () => ({ warn() {} }) },
  '../openai-compatible': {}, './history': {}, '../titleMatch': {}, './provider': {}, '../envNumber': envNumber,
});
const fields = ['A "Title" [Part 2]', 1999, 'series', 8, 'Raison, avec {accolades} et 漢字.'];
const pick = { title: fields[0], year: 1999, kind: 'series', fit: 8, reason: fields[4] };

test('compact picks preserve every field and existing object responses', () => {
  const rows = Array.from({length: 125}, (_, i) => [fields[0] + i, ...fields.slice(1)]);
  const expected = rows.map(row => ({ ...pick, title: row[0] }));
  for (const picks of [rows, expected]) {
    assert.deepEqual(JSON.parse(JSON.stringify(parsePicks(JSON.stringify({picks})))), expected);
  }
});

test('reject shifted rows, preserve complete picks around a broken or truncated row', () => {
  const raw = JSON.stringify(fields);
  const input = '{"picks":[' + raw + ',["bad",1999,"series",,"oops"],' + JSON.stringify(pick) + ',["partial"';
  assert.deepEqual(JSON.parse(JSON.stringify(parsePicks(input))), [pick, pick]);
  for (const row of [['x'], ['x',1999,'book',4,'wrong kind'], ['x',1999,'movie',13,'bad score'],
                     ['x', 'reason', 'series', 6, 'bad year'], ['x',2000,'movie',8,null]]) {
    assert.equal(parsePicks(JSON.stringify({picks:[row]})).length, 0);
  }
});
