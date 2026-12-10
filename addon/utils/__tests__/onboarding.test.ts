// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadAiTestModule} = require('./loadAiTestModule.ts');
const {newPersonalConfig, personalRows, acceptsOAuthMessage} = loadAiTestModule(
  'configure/src/household/personal-onboarding.ts', {}, {structuredClone},
);

test('fresh personal setup has no inherited connections and needs no personal TVDB or model key', () => {
  const defaults = {providers: {series: 'tvdb'}, apiKeys: {simklTokenId: 'someone-else', mdblist: 'private'},
    managerAccounts: [{secret: 'fixture'}], jellyfin: {apiKey: 'fixture'}, recommendations: {sources: 'simkl'},
    search: {providers: {series: 'tvdb.search'}, engineEnabled: {'tvdb.search': true}}};
  const config = newPersonalConfig(defaults, ' Example ');
  assert.equal(config.addonName, 'Example');
  assert.equal(Object.keys(config.apiKeys).length, 0);
  assert.equal(config.managerAccounts, undefined);
  assert.equal(config.jellyfin, undefined);
  assert.equal(config.providers.series, 'tmdb');
  assert.equal(config.search.ai_provider, 'openai');
  assert.equal(config.search.ai_model, '');
  assert.equal(config.search.ai_openai_web_search, true);
  assert.equal(config.search.engineEnabled['tvdb.search'], false);
  assert.equal(config.recommendations.openai_model, '');
  assert.equal(config.recommendations.web_search, true);
  assert.equal(config.recommendations.sources, 'both');
  assert.equal(config.catalogs.length, personalRows.length);
  assert.equal(defaults.apiKeys.mdblist, 'private');
});

test('OAuth handoff accepts only the actual same-origin popup and expected provider', () => {
  const popup = {};
  const event = {origin: 'https://example.test', source: popup,
    data: {type: 'aiometadata:oauth-connected', provider: 'simkl', tokenId: '00000000-0000-4000-8000-000000000001'}};
  assert.equal(acceptsOAuthMessage(event, event.origin, popup, 'simkl'), true);
  assert.equal(acceptsOAuthMessage(event, event.origin, {}, 'simkl'), false);
  assert.equal(acceptsOAuthMessage(event, 'https://other.test', popup, 'simkl'), false);
  assert.equal(acceptsOAuthMessage(event, event.origin, popup, 'anilist'), false);
  assert.equal(acceptsOAuthMessage(event, event.origin, null, 'simkl'), false);
  assert.equal(acceptsOAuthMessage({...event, data: {...event.data, tokenId: '</script>'}}, event.origin, popup, 'simkl'), false);
});

test('OAuth callback scripts escape token data and message only the current origin', () => {
  let enabled = true;
  const {renderOAuthPage} = loadAiTestModule('addon/lib/oauthPage.ts', {
    '../household/settings': {householdOnboardingEnabled: () => enabled},
  });
  const page = renderOAuthPage({provider: 'simkl', status: 'success', title: 'Connected', message: 'Ready', tokenId: '</script><script>bad()</script>'});
  assert(page.includes('window.location.origin'));
  assert(page.includes('aiometadata:oauth-connected'));
  assert(!page.includes('"tokenId":"</script>'));
  const error = renderOAuthPage({provider: 'simkl', status: 'error', title: 'Error', message: 'Retry'});
  assert(!error.includes('postMessage('));
  enabled = false;
  assert(!renderOAuthPage({provider: 'simkl', status: 'success', title: 'Connected', message: 'Ready', tokenId: 'fixture'}).includes('postMessage('));
});


test('vault envelope is encrypted, decrypts for the intended invitation, and is not reusable for a different one', async () => {
  const {createRecipient, sealEntries, openEntries} = loadAiTestModule('configure/src/household/vault-intake.ts', {}, {
    crypto: globalThis.crypto, TextEncoder, TextDecoder, Uint8Array, btoa, atob,
  });
  const {publicKey, privateKey} = await createRecipient();
  const entries = [{service: 'tmdb', account: 'Example', value: 'fixture-only'}];
  const envelope = await sealEntries(publicKey, 'first-invite', entries);
  assert(!JSON.stringify(envelope).includes(entries[0].value));
  assert.equal(JSON.stringify(await openEntries(privateKey, 'first-invite', envelope)), JSON.stringify(entries));
  await assert.rejects(openEntries(privateKey, 'different-invite', envelope));
});
