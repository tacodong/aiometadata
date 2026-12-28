// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE

// Opt-in TVmaze episodes for programs the configured provider lists sparsely or not at all.

const DAY = 86_400_000;
const DATED_TYPES = new Set(['talk show', 'news', 'variety', 'sports', 'game show', 'panel show', 'award show', 'reality']);
const STREAM_ID = /^(tt\d+|tmdb:\d+|tvdb:\d+)(?::\d+:\d+)?$/;

export interface FallbackSources {
  getShowByImdbId(id: string): Promise<any>;
  getShowByTvdbId(id: string): Promise<any>;
  searchShows(query: string): Promise<any[]>;
  getShowEpisodes(id: number): Promise<any[] | null>;
  /** A stream add-on ID for a show that TVmaze links to nothing else. */
  findStreamId?(show: any): Promise<string | undefined>;
}

function normalise(value: unknown): string {
  return String(value ?? '').normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
    .replace(/['’]/g, '').replace(/&/g, ' and ').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

/** Preserve the primary provider's suggestions when a title is missing. */
export async function supplementSearch(query: string, primary: any[], lookup: () => Promise<any[]>): Promise<any[]> {
  const name = normalise(query);
  const exact = (item: any) => normalise(item.name) === name;
  if (!name || primary.some(exact)) return primary;
  const alternatives = await lookup();
  if (primary.length === 0) return alternatives;
  const matches = alternatives.filter(exact);
  if (matches.length !== 1 || primary.some(item => item.id === matches[0].id)) return primary;
  return [matches[0], ...primary];
}

/** By external ID first, then one exact name and premiere year that no ID contradicts. */
export async function findShow(
  known: { imdbId?: string; tvdbId?: string | number; name?: string; year?: string | number },
  sources: FallbackSources,
): Promise<any> {
  const imdbId = /^tt\d+$/.test(known.imdbId ?? '') ? known.imdbId! : undefined;
  const byId = (imdbId && await sources.getShowByImdbId(imdbId))
    || (known.tvdbId && await sources.getShowByTvdbId(String(known.tvdbId)));
  if (byId?.id) return byId;

  const name = normalise(known.name);
  const year = Number.parseInt(String(known.year ?? ''), 10);
  if (!name || !year) return null;
  const matches = (await sources.searchShows(known.name!) ?? []).map((result: any) => result.show).filter((show: any) =>
    normalise(show?.name) === name
    && Math.abs(Number(show.premiered?.slice(0, 4)) - year) <= 1
    && !(imdbId && show.externals?.imdb && show.externals.imdb !== imdbId));
  return matches.length === 1 ? matches[0] : null;
}

const time = (value: unknown): number => (value ? new Date(value as string).getTime() : Number.NaN);

function toVideo(episode: any, baseId: string, show: any, now: number) {
  const released = episode.airstamp ? new Date(episode.airstamp) : null;
  return {
    // TVmaze's own season numbers, so a stream add-on can resolve the same airing.
    id: `${baseId}:${episode.season}:${episode.number}`,
    title: episode.name || `Episode ${episode.number}`,
    season: episode.season,
    episode: episode.number,
    thumbnail: episode.image?.original ?? show.image?.original ?? null,
    overview: String(episode.summary ?? '').replace(/<[^>]*>?/g, ''),
    released,
    available: released !== null && released.getTime() <= now,
    runtime: episode.runtime ? `${episode.runtime}min` : undefined,
  };
}

/**
 * With no episodes, lists TVmaze's. Otherwise only appends newer year-numbered
 * airings of dated programs. Existing videos and IDs are returned unchanged.
 */
export function mergeEpisodes(videos: any[], episodes: any[], show: any, baseId: string, now = Date.now()): any[] {
  const regular = episodes.filter((e) => e.season > 0 && e.number > 0 && !/special/i.test(e.type ?? ''));
  const existing = videos.filter((v) => Number(v.season) > 0);
  if (existing.length === 0) return [...videos, ...regular.map((e) => toVideo(e, baseId, show, now))];
  if (!DATED_TYPES.has(String(show.type).toLowerCase())) return videos;

  const listed = existing.map((v) => time(v.released)).filter((t) => t <= now);
  if (listed.length === 0) return videos;
  const latest = Math.max(...listed);
  const taken = new Set(existing.map((v) => `${v.season}:${v.episode}`));
  const newer = regular.filter((e) => e.season >= 1900 && !taken.has(`${e.season}:${e.number}`)
    && time(e.airstamp) > latest + 1.5 * DAY);
  if (!newer.some((e) => time(e.airstamp) <= now)) return videos;
  return [...videos, ...newer.map((e) => toVideo(e, baseId, show, now))];
}

/** Prefers an ID that stream add-ons understand over a TVmaze-only one. */
export function streamBaseId(meta: any, show: any, allIds: any = {}): string {
  const existing = (meta.videos ?? []).find((v: any) => Number(v.season) > 0 && STREAM_ID.test(v.id ?? ''));
  if (existing) return existing.id.match(STREAM_ID)![1];
  const imdb = meta.imdb_id || show.externals?.imdb || allIds.imdbId;
  if (/^tt\d+$/.test(imdb ?? '')) return imdb;
  const tmdb = show.externals?.themoviedb || allIds.tmdbId;
  if (tmdb) return `tmdb:${tmdb}`;
  const tvdb = show.externals?.thetvdb || allIds.tvdbId;
  return tvdb ? `tvdb:${tvdb}` : meta.id;
}

export async function fillEpisodes(meta: any, allIds: any, sources: FallbackSources): Promise<any> {
  const show = await findShow({
    imdbId: meta.imdb_id || allIds?.imdbId,
    tvdbId: allIds?.tvdbId,
    name: meta.name,
    year: meta.year || meta.releaseInfo,
  }, sources);
  if (!show) return meta;
  // IDs built without an IMDb ID read "null:…" or "undefined:…" and cannot request anything.
  const listed = meta.videos ?? [];
  const current = listed.filter((v: any) => !/^(?:null|undefined):/.test(String(v.id)));
  if (current.some((v: any) => Number(v.season) > 0) && !DATED_TYPES.has(String(show.type).toLowerCase())) return meta;
  const episodes = await sources.getShowEpisodes(show.id);
  if (!episodes?.length) return meta;
  let baseId = streamBaseId({ ...meta, videos: current }, show, allIds);
  if (!STREAM_ID.test(baseId)) baseId = await sources.findStreamId?.(show) ?? baseId;
  const videos = mergeEpisodes(current, episodes, show, baseId);
  return videos.length === listed.length && current.length === listed.length ? meta : { ...meta, videos };
}
