// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
export function personalRecommendations() {
  return {provider: 'openai', openai_model: '', sources: 'both',
    reasoning_effort: 'low', web_search: true, refresh_hours: 24} as const;
}

export const personalRows = [
  {id: 'recommendations.movies', name: 'Films For You', type: 'movie'},
  {id: 'recommendations.series', name: 'Series For You', type: 'series'},
  {id: 'recommendations.anime', name: 'Anime For You', type: 'anime'},
];

/** Fresh native defaults only: never seed a new user with another person's accounts. */
export function newPersonalConfig(defaults: any, name: string) {
  const config = structuredClone(defaults);
  config.addonName = name.trim() || 'My AIOMetadata';
  config.apiKeys = {};
  for (const field of ['managerAccounts', 'managers', 'jellyfin', 'configHash', 'configVersion', 'userUUID']) delete config[field];
  config.providers = {...config.providers, movie: 'tmdb', series: 'tmdb'};
  config.catalogSetupComplete = true;
  config.catalogs = personalRows.map(row => ({...row, source: 'recommendations', enabled: true, showInHome: true}));
  config.search = {...config.search, enabled: true, ai_enabled: true, ai_provider: 'openai',
    ai_model: '', ai_openai_reasoning_effort: 'low', ai_openai_web_search: true,
    providers: {...config.search?.providers, movie: 'tmdb.search', series: 'tmdb.search'},
    engineEnabled: {...config.search?.engineEnabled, 'tvdb.search': false, 'tvdb.collections.search': false, 'gemini.search': true}};
  config.recommendations = personalRecommendations();
  return config;
}

export function acceptsOAuthMessage(event: {origin: string; source: unknown; data: any},
  origin: string, popup: unknown, provider: string): boolean {
  return !!popup && event.origin === origin && event.source === popup &&
    event.data?.type === 'aiometadata:oauth-connected' && event.data?.provider === provider &&
    typeof event.data?.tokenId === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(event.data.tokenId);
}
