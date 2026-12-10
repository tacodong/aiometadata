// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const {test} = require('node:test');
const assert = require('node:assert/strict');
const { loadAiTestModule } = require('./loadAiTestModule.ts');

test('save validation requires the selected provider, including server-held OpenAI-compatible', () => {
  const exports = loadAiTestModule('configure/src/lib/configStatus.ts', {'./artProviders': {CONTENT_TYPES: [], ART_TYPES: []}});
  const caps = {hasBuiltInTmdb: true, hasBuiltInTvdb: true, hasBuiltInGemini: false, hasOpenAICompatible: true};
  const config = {search: {ai_enabled: true, ai_provider: 'openai'}, apiKeys: {}};
  assert.equal(exports.missingRequiredKeys(config, caps).length, 0);
  assert.equal(exports.requirementFor(config, 'ai_service'), 'AI search is enabled and set to OpenAI-compatible');
  assert.equal(exports.isKeyConfigured(config, 'ai_service', {...caps, hasOpenAICompatible: false}), false);
  for (const provider of ['gemini', 'openrouter']) {
    config.search.ai_provider = provider;
    assert.equal(exports.isKeyConfigured(config, 'ai_service', caps), false);
    config.apiKeys[provider] = 'test-only';
    assert.equal(exports.isKeyConfigured(config, 'ai_service', caps), true);
    config.apiKeys[provider] = '';
  }
  config.search.ai_provider = 'gemini';
  assert.equal(exports.isKeyConfigured(config, 'ai_service', {...caps, hasBuiltInGemini: true}), true);
  config.search.ai_enabled = false;
  assert.equal(exports.missingRequiredKeys(config, caps).length, 0);
});
