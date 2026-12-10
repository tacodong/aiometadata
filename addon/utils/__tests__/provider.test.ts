// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { loadAiTestModule } = require('./loadAiTestModule.ts');

test('explicit provider selection preserves Gemini and keeps personal models isolated', () => {
  let available = true;
  const { resolveProvider } = loadAiTestModule('addon/utils/recommendations/provider.ts', {
    '../openai-compatible': { available: () => available, modelFor: config => config.recommendations?.openai_model || 'server-default' },
    '../envNumber': require('../envNumber.ts'),
    '../ai-model-resolver': { resolveRecommendationModel: () => 'default-model', isPresetModel: () => false, withWebSearch: model => model },
    '../ai-endpoint': { isCustomAiEndpoint: () => false },
    '../webSearch': { chosenWebSearch: () => ({ source: null, provider: true }) },
  }, {process: {env: {}}});
  const gemini = { apiKeys: { gemini: 'profile-gemini' } };
  assert.equal(resolveProvider(gemini).provider, 'gemini');
  assert.equal(resolveProvider(gemini).apiKey, 'profile-gemini');
  const personal = model => ({ ...gemini, recommendations: { provider: 'openai', openai_model: model } });
  assert.equal(resolveProvider(personal('model-a')).model, 'model-a');
  assert.equal(resolveProvider(personal('model-b')).model, 'model-b');
  assert.equal(resolveProvider(personal('model-a')).apiKey, '');
  assert.equal(resolveProvider({}).provider, 'openai');
  assert.equal(resolveProvider({ apiKeys: { openrouter: 'test-key' } }).provider, 'openrouter');
  available = false;
  assert.equal(resolveProvider(personal('model-a')), null);
  assert.equal(resolveProvider(gemini).provider, 'gemini');
});
