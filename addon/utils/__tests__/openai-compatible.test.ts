// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const { test, afterEach } = require('node:test');
const assert = require('node:assert/strict');
const client = require('./loadAiTestModule.ts').loadAiTestModule('addon/utils/openai-compatible.ts', {
  'node:fs': require('node:fs'),
  '../lib/settingsService': { getSetting: name => process.env[name] || '' },
  './ai-endpoint': require('./loadAiTestModule.ts').loadAiTestModule('addon/utils/ai-endpoint.ts', { '../lib/settingsService': {} }),
});
const originalFetch = global.fetch;
const originalEnv = { ...process.env };
afterEach(() => { global.fetch = originalFetch; process.env = { ...originalEnv }; });

function configure() {
  process.env.OPENAI_COMPAT_BASE_URL = 'https://gateway.example.com/v1/';
  process.env.OPENAI_COMPAT_API_KEY = 'test-only-key';
  delete process.env.OPENAI_COMPAT_API_KEY_FILE;
  delete process.env.OPENAI_COMPAT_RETRY_502_CODES;
  delete process.env.OPENAI_COMPAT_NAME;
  process.env.OPENAI_COMPAT_MODEL = 'test-model';
}

test('Responses request retains reasoning, search, and token budget; extracts output', async () => {
  configure();
  global.fetch = async (url, options) => {
    assert.equal(url, 'https://gateway.example.com/v1/responses');
    assert.equal(options.redirect, 'error');
    assert.equal(options.headers.Authorization, 'Bearer test-only-key');
    assert.deepEqual(JSON.parse(options.body), {
      model: 'test-model', input: [{ role: 'user', content: 'test prompt' }],
      instructions: 'test system', store: false, max_output_tokens: 4096,
      reasoning: { effort: 'medium' }, tools: [{ type: 'web_search' }],
    });
    assert.ok(options.signal instanceof AbortSignal);
    return new Response(JSON.stringify({ status: 'completed',
      output: [{ type: 'reasoning', content: [] },
        { type: 'message', content: [{ type: 'output_text', text: '{"picks":[]}' }] }],
      usage: { input_tokens: 20, output_tokens: 30 } }));
  };
  const result = await client.generateContent({ model: 'test-model', prompt: 'test prompt',
    systemPrompt: 'test system', reasoningEffort: 'medium', useGrounding: true, maxTokens: 4096 });
  assert.equal(result.text, '{"picks":[]}');
  assert.deepEqual({...result.usage}, { promptTokens: 20, completionTokens: 30 });
});

test('server credential cannot be overridden through a profile', () => {
  configure();
  assert.ok(client.available());
  assert.equal(client.modelFor({}), 'test-model');
  assert.equal(client.modelFor({ recommendations: { openai_model: 'another-model' } }), 'another-model');
  const config = { search: { ai_model: 'search-model' }, recommendations: { openai_model: 'recommendation-model' } };
  assert.equal(client.modelFor(config, 'search'), 'search-model');
  assert.equal(client.modelFor(config), 'recommendation-model');
  assert.equal(client.modelFor({ recommendations: config.recommendations }, 'search'), 'test-model');
  assert.throws(() => client.modelFor({ search: { ai_model: 'bad model' } }, 'search'), /valid/);
  assert.throws(() => client.modelFor({ recommendations: { openai_model: '../bad model' } }), /valid/);
  process.env.OPENAI_COMPAT_BASE_URL = 'https://user:pass@gateway.example.com/v1';
  assert.equal(client.available(), false);
});

test('missing credentials and unsafe URLs fail closed before sending', async () => {
  configure();
  delete process.env.OPENAI_COMPAT_API_KEY;
  global.fetch = () => assert.fail('must not send');
  await assert.rejects(client.generateContent({ model: 'test-model', prompt: 'test' }), /not configured/);
  process.env.OPENAI_COMPAT_API_KEY = 'test-only-key';
  for (const url of ['file:///tmp/key', 'https://gateway.example.com/?key=secret', 'https://gateway.example.com/#secret']) {
    process.env.OPENAI_COMPAT_BASE_URL = url;
    assert.equal(client.available(), false);
  }
});

test('provider errors do not disclose bodies or silently switch providers', async () => {
  configure();
  global.fetch = async () => new Response('private response with keys', { status: 429 });
  await assert.rejects(client.generateContent({ model: 'test-model', prompt: 'test' }),
    error => error.message === 'OpenAI-compatible request failed (HTTP 429)');
  global.fetch = async () => new Response(JSON.stringify({ status: 'incomplete', output_text: 'partial JSON' }));
  await assert.rejects(client.generateContent({ model: 'test-model', prompt: 'test' }), /not completed/);
  global.fetch = async () => new Response(JSON.stringify({ status: 'completed', output: [] }));
  await assert.rejects(client.generateContent({ model: 'test-model', prompt: 'test' }), /no text/);
});

test('known upstream body failure retries once with the same request and deadline', async () => {
  configure();
  process.env.OPENAI_COMPAT_RETRY_502_CODES = ' other_code , upstream_error ';
  const failure = () => new Response(JSON.stringify({error: {
    code: 'upstream_error', message: 'native upstream response body failed',
  }}), {status: 502});
  const calls = [];
  global.fetch = async (url, options) => {
    calls.push({url, options});
    return calls.length === 1 ? failure() : new Response(JSON.stringify({status: 'completed', output_text: 'results'}));
  };
  const result = await client.generateContent({model: 'test-model', prompt: 'test', useGrounding: true});
  assert.equal(result.text, 'results');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].options, calls[1].options);
  assert.equal(calls[0].url, calls[1].url);
  let count = 0;
  global.fetch = async () => { count++; return failure(); };
  await assert.rejects(client.generateContent({model: 'test-model', prompt: 'test'}), /HTTP 502/);
  assert.equal(count, 2);
});

test('other gateway errors, incomplete output and transport uncertainty are not replayed', async () => {
  configure();
  for (const status of [401, 429, 500, 502, 503]) {
    let calls = 0;
    global.fetch = async () => { calls++; return new Response('private error', {status}); };
    await assert.rejects(client.generateContent({model: 'test-model', prompt: 'test'}),
      error => error.message === `OpenAI-compatible request failed (HTTP ${status})`);
    assert.equal(calls, 1);
  }
  let calls = 0;
  global.fetch = async () => { calls++; throw new TypeError('connection lost'); };
  await assert.rejects(client.generateContent({model: 'test-model', prompt: 'test'}), /^Error: OpenAI-compatible request failed$/);
  assert.equal(calls, 1);
});


test('502 retries are opt-in and match the code, not the message', async () => {
  configure();
  for (const codes of ['', 'different_error']) {
    process.env.OPENAI_COMPAT_RETRY_502_CODES = codes;
    let calls = 0;
    global.fetch = async () => {
      calls++;
      return Response.json({error: {code: 'upstream_error'}}, {status: 502});
    };
    await assert.rejects(client.generateContent({model: 'test-model', prompt: 'test'}), /HTTP 502/);
    assert.equal(calls, 1);
  }
});

test('public configure capabilities contain only availability and display label', () => {
  configure();
  assert.deepEqual({...client.configureCapabilities()}, {hasOpenAICompatible: true, openAICompatibleName: 'OpenAI-compatible'});
  process.env.OPENAI_COMPAT_NAME = 'Example provider';
  process.env.OPENAI_COMPAT_API_KEY_FILE = '/nonexistent/test-only-key';
  assert.deepEqual({...client.configureCapabilities()}, {hasOpenAICompatible: false, openAICompatibleName: 'Example provider'});
});

function socketClient(reply) {
  class Socket {
    constructor(url, options) {
      assert.equal(url.href, 'wss://gateway.example.com/v1/responses');
      assert.equal(options.headers.Authorization, 'Bearer test-only-key');
      queueMicrotask(() => this.onopen());
    }
    send(body) { reply(this, JSON.parse(body)); }
    close() { this.onclose(); }
  }
  return require('./loadAiTestModule.ts').loadAiTestModule('addon/utils/openai-compatible.ts', {
    'node:fs': require('node:fs'), undici: { WebSocket: Socket },
    '../lib/settingsService': { getSetting: name => process.env[name] || '' },
    './ai-endpoint': { validateServerEndpoint: value => value.replace(/\/$/, '') },
  }, { Response });
}

test('WebSocket preserves grounded search, effort, output and usage', async () => {
  configure();
  process.env.OPENAI_COMPAT_TRANSPORT = 'websocket';
  const unit = socketClient((socket, body) => {
    assert.equal(body.type, 'response.create');
    assert.equal(body.tools[0].type, 'web_search');
    assert.equal(body.reasoning.effort, 'medium');
    assert.equal(body.store, false);
    const emit = event => socket.onmessage({ data: JSON.stringify(event) });
    emit({ type: 'response.output_item.done', output_index: 1,
      item: { type: 'message', content: [{ type: 'output_text', text: 'found' }] } });
    emit({ type: 'response.completed', response: { status: 'completed', output: [],
      usage: { input_tokens: 23, output_tokens: 2 } } });
  });
  const result = await unit.generateContent({ model: 'test-model', prompt: 'find', reasoningEffort: 'medium', useGrounding: true });
  assert.equal(result.text, 'found');
  assert.equal(result.usage.promptTokens, 23);
});

test('WebSocket terminal errors do not leak response details or replay over HTTP', async () => {
  configure();
  process.env.OPENAI_COMPAT_TRANSPORT = 'websocket';
  let attempts = 0;
  global.fetch = () => { attempts++; throw Error('unexpected replay'); };
  const unit = socketClient(socket => {
    attempts++;
    socket.onmessage({ data: JSON.stringify({ type: 'response.failed', error: 'sensitive' }) });
  });
  await assert.rejects(unit.generateContent({ model: 'test-model', prompt: 'rank' }),
    { message: 'OpenAI-compatible WebSocket request failed' });
  assert.equal(attempts, 1);
});
