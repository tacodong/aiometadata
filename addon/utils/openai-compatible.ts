// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import { readFileSync } from 'node:fs';
import { getSetting } from '../lib/settingsService';
import { validateServerEndpoint } from './ai-endpoint';

function connection(): { base: string; key: string } {
  const endpoint = getSetting('OPENAI_COMPAT_BASE_URL').trim();
  const file = getSetting('OPENAI_COMPAT_API_KEY_FILE').trim();
  let key: string;
  try {
    key = (file ? readFileSync(file, 'utf8') : getSetting('OPENAI_COMPAT_API_KEY')).trim();
  } catch {
    throw new Error('OpenAI-compatible provider is not configured');
  }
  if (!endpoint || !key) throw new Error('OpenAI-compatible provider is not configured');
  return { base: validateServerEndpoint(endpoint), key };
}

export function available(): boolean {
  try { connection(); return true; } catch { return false; }
}

export function configureCapabilities() {
  return {
    hasOpenAICompatible: available(),
    openAICompatibleName: getSetting('OPENAI_COMPAT_NAME').trim() || 'OpenAI-compatible',
  };
}

type ModelConfig = { search?: { ai_model?: string }; recommendations?: { openai_model?: string } };

export function modelFor(config: ModelConfig, purpose: 'search' | 'recommendations' = 'recommendations'): string {
  const configured = purpose === 'search' ? config?.search?.ai_model : config?.recommendations?.openai_model;
  const model = (typeof configured === 'string' ? configured.trim() : '') || getSetting('OPENAI_COMPAT_MODEL').trim();
  if (!/^[a-z0-9][a-z0-9._:/-]{0,149}$/i.test(model)) {
    throw new Error('Choose a valid OpenAI-compatible model');
  }
  return model;
}

interface GenerateOptions {
  model: string;
  prompt: string;
  systemPrompt?: string;
  timeout?: number;
  maxTokens?: number;
  reasoningEffort?: string;
  useGrounding?: boolean;
}

interface ResponsesPayload {
  status?: string;
  output_text?: string;
  output?: Array<{ type: string; content?: Array<{ type: string; text?: string }> }>;
  usage?: { input_tokens?: number; output_tokens?: number };
}

// Use the same validated origin and bearer. Never replay a submitted request over HTTP.
function socketResponse(base: string, key: string, body: string, signal: AbortSignal): Promise<Response> {
  return new Promise((resolve, reject) => {
    signal.throwIfAborted();
    const { WebSocket } = require('undici');
    const url = new URL(base + '/responses');
    url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
    const socket = new WebSocket(url, { headers: { Authorization: 'Bearer ' + key } });
    const items = new Map<number, unknown>();
    let settled = false;
    function finish(result?: Response) {
      if (settled) return;
      settled = true;
      signal.removeEventListener('abort', fail);
      if (result) resolve(result);
      else reject(new Error('OpenAI-compatible WebSocket request failed'));
      socket.close();
    }
    function fail() { finish(); }
    signal.addEventListener('abort', fail, { once: true });
    socket.onclose = socket.onerror = fail;
    socket.onopen = () => {
      if (settled) return;
      try { socket.send(JSON.stringify({ type: 'response.create', ...JSON.parse(body) })); }
      catch { fail(); }
    };
    socket.onmessage = ({ data }) => {
      if (settled) return;
      try {
        const event = JSON.parse(data);
        if (event.type === 'response.output_item.done') {
          items.set(event.output_index, event.item);
        } else if (event.type === 'response.completed' || event.type === 'response.done') {
          const result = event.response;
          if (result.status !== 'completed' || result.error) return fail();
          if (!result.output?.length && items.size)
            result.output = Array.from(items).sort(([a], [b]) => a - b).map(([, item]) => item);
          finish(Response.json(result));
        } else if (['error', 'response.error', 'response.failed', 'response.incomplete', 'response.cancelled'].includes(event.type)) {
          fail();
        }
      } catch { fail(); }
    };
  });
}

export async function generateContent({ model, prompt, systemPrompt, timeout = 60000, maxTokens = 8192, reasoningEffort, useGrounding = false }: GenerateOptions) {
  const { base, key } = connection();
  const options: RequestInit = {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${key}` },
    body: JSON.stringify({
      model,
      input: [{ role: 'user', content: prompt }],
      store: false,
      max_output_tokens: maxTokens,
      ...(systemPrompt ? { instructions: systemPrompt } : {}),
      ...(reasoningEffort ? { reasoning: { effort: reasoningEffort } } : {}),
      ...(useGrounding ? { tools: [{ type: 'web_search' }] } : {}),
    }),
    redirect: 'error',
    signal: AbortSignal.timeout(timeout),
  };
  async function send(): Promise<Response> {
    if (process.env.OPENAI_COMPAT_TRANSPORT === 'websocket') {
      try { return await socketResponse(base, key, options.body as string, options.signal); }
      catch { throw new Error('OpenAI-compatible WebSocket request failed'); }
    }
    try { return await fetch(`${base}/responses`, options); }
    catch { throw new Error('OpenAI-compatible request failed'); }
  }
  let response = await send();
  const retryCodes = getSetting('OPENAI_COMPAT_RETRY_502_CODES').split(',').map(code => code.trim()).filter(Boolean);
  if (response.status === 502 && retryCodes.length) {
    const failure = await response.json().catch(() => null) as { error?: { code?: string } } | null;
    if (retryCodes.includes(failure?.error?.code) && !options.signal.aborted) response = await send();
  }
  // Never surface provider-controlled response bodies or exception causes.
  if (!response.ok) {
    await response.body?.cancel().catch(() => undefined);
    throw new Error(`OpenAI-compatible request failed (HTTP ${response.status})`);
  }
  const data: ResponsesPayload = await response.json().catch(() => null);
  if (!data || (data.status && data.status !== 'completed')) {
    throw new Error(`OpenAI-compatible response was not completed (HTTP ${response.status})`);
  }
  const text = typeof data.output_text === 'string' && data.output_text || (Array.isArray(data.output) ? data.output : [])
    .filter(item => item?.type === 'message' && Array.isArray(item.content))
    .flatMap(item => item.content)
    .filter(item => item?.type === 'output_text' && typeof item.text === 'string')
    .map(item => item.text).join('\n');
  if (!text.trim()) throw new Error(`OpenAI-compatible response contained no text (HTTP ${response.status})`);
  return {
    text,
    finishReason: 'stop',
    usage: data.usage ? { promptTokens: data.usage.input_tokens, completionTokens: data.usage.output_tokens } : null,
  };
}
