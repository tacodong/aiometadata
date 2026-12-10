// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import { buildPrompt, parseAIResponse } from './gemini-service';
import { generateContent } from './openai-compatible';

interface SearchSettings {
  ai_openai_web_search?: boolean;
  ai_openai_reasoning_effort?: 'minimal' | 'low' | 'medium' | 'high';
}

export async function performSearch(query: string, type: string, model: string, search: SearchSettings = {}): Promise<Array<{ type: string; title: string; year: number }>> {
  const useGrounding = search.ai_openai_web_search === true;
  const response = await generateContent({
    model,
    prompt: buildPrompt(query, type, 20, useGrounding ? 'openai' : false),
    timeout: useGrounding ? 90000 : 60000,
    reasoningEffort: search.ai_openai_reasoning_effort || 'low',
    useGrounding,
  });
  return parseAIResponse(response.text, type);
}
