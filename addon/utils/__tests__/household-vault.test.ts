// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const {test} = require('node:test');
const assert = require('node:assert/strict');
const {loadAiTestModule} = require('./loadAiTestModule.ts');
const base = 'https://vault.example.com';
const values: Record<string, string> = {};
const getSetting = key => values[key] || '';
const settings = loadAiTestModule('addon/household/settings.ts', {
  '../lib/settingsService': {getSetting},
  '../utils/ai-endpoint': loadAiTestModule('addon/utils/ai-endpoint.ts', {'../lib/settingsService': {getSetting}}),
});
const {relay: relayRequest, registerHouseholdVault} = loadAiTestModule('addon/household/vault.ts', {
  './settings': settings,
}, {Buffer});
const relay = (req, res, fetcher) => relayRequest(base, req, res, req.params.operation, fetcher);
const id = '00000000-0000-4000-8000-000000000001';
const token = 'A'.repeat(43);
function reply() {return {headers: {}, setHeader(k,v) {this.headers[k]=v;}, status(v) {this.statusCode=v;return this;}, json(v) {this.body=v;return this;}};}
test('relay uses fixed manager intake paths and forwards no owner credentials or cookies', async () => {
  for (const [method,operation,submission] of [['GET','public'],['POST','submit'],['GET','receipt',id]]) {
    const res=reply();
    await relay({method,params:{id,operation,submission},headers:{'x-onboarding-token':token, cookie:'private',authorization:'private'},body:{id,envelope:{v:1}}},res,async (url,init)=>{
      assert.equal(url,`${base}/api/household/invites/${id}/${operation}${submission ? `/${id}` : ''}`);
      assert.deepEqual(Object.keys(init.headers).sort(),['Content-Type','x-onboarding-token']);
      assert.equal(init.redirect,'error');
      assert.ok(init.signal instanceof AbortSignal);
      return {status:200,json:async()=>({state:'pending'})};
    });
    assert.equal(res.statusCode,200);assert.equal(res.headers['Cache-Control'],'no-store');
  }
});
test('relay rejects owner methods, injected paths, missing tokens and oversized bodies', async () => {
  for (const change of [{method:'DELETE'},{params:{id,operation:'pending'}},{params:{id:'../../owner',operation:'public'}},{params:{id:'-'.repeat(36),operation:'public'}},{headers:{}},{method:'POST',params:{id,operation:'submit'},body:{data:'a'.repeat(36000)}}]) {
    const res=reply();
    await relay({method:'GET',params:{id,operation:'public'},headers:{'x-onboarding-token':token},...change},res,()=>{throw new Error('Must not fetch');});
    assert([400,413].includes(res.statusCode));
  }
});
test('uncertain upstream failures retain a retryable receipt state without leaking upstream errors', async () => {
  const res=reply();await relay({method:'GET',params:{id,operation:'public'},headers:{'x-onboarding-token':token}},res,async()=>{throw new Error('private runtime details');});
  assert.equal(res.statusCode,502);assert(!JSON.stringify(res.body).includes('private runtime'));
});


test('routes register only with both household onboarding and a valid vault URL', () => {
  const routes = [];
  const app = {all(path) {routes.push(path);}};
  values.HOUSEHOLD_VAULT_URL = base;
  assert.equal(settings.householdOnboardingEnabled(), false);
  registerHouseholdVault(app);
  assert.equal(routes.length, 0);
  values.HOUSEHOLD_ONBOARDING_ENABLED = 'true';
  assert.equal(settings.householdOnboardingEnabled(), true);
  for (const url of ['', 'https://vault.example.com/?unexpected']) {
    values.HOUSEHOLD_VAULT_URL = url;
    registerHouseholdVault(app);
    assert.equal(routes.length, 0);
  }
  values.HOUSEHOLD_VAULT_URL = base;
  registerHouseholdVault(app);
  assert.deepEqual(routes, ['/api/household-vault/invites/:id/:operation', '/api/household-vault/invites/:id/receipt/:submission']);
});
