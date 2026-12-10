// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import { createHash } from 'node:crypto';
import { normalizeOriginalLanguageOnly } from './originalLanguageOnly.mjs';
import languages from '@cospired/i18n-iso-languages';

// Apply after building the usual profile-language search card or title details.

type Translation = {
  iso_639_1: string;
  iso_3166_1: string;
  data?: { title?: string; name?: string; overview?: string };
};

type TmdbLogo = {
  file_path: string;
  iso_639_1: string | null;
  iso_3166_1?: string | null;
  vote_average: number;
};

type TmdbSource = {
  original_language?: string;
  original_title?: string;
  original_name?: string;
  origin_country?: string[];
  production_countries?: { iso_3166_1: string }[];
  translations?: { translations?: Translation[] };
  images?: { logos?: TmdbLogo[] };
};

const isChinese = (language: string) => language === 'zh' || language === 'cn';
const baseLanguage = (locale: string) => locale.toLowerCase().split('-')[0];

type OriginalLanguageConfig = {
  preferOriginalLanguageSearch?: unknown;
  originalLanguageOnly?: unknown;
};

export function wantsOriginalSearchText(config: OriginalLanguageConfig | undefined, originalLanguage: string | undefined, locale: string): boolean {
  if (config?.preferOriginalLanguageSearch !== true || !originalLanguage) return false;
  const original = originalLanguage.toLowerCase();
  const base = baseLanguage(original);
  const allowed = normalizeOriginalLanguageOnly(config.originalLanguageOnly);
  if (allowed.length && !allowed.includes(isChinese(base) ? 'zh' : base)) return false;
  // Chinese needs locale-aware script selection even when the base languages match.
  return isChinese(original) || original !== baseLanguage(locale);
}

function chineseRegions(original: string, locale: string): string[] {
  const [language, region] = locale.toLowerCase().split('-');
  if (isChinese(language)) {
    if (region === 'tw') return ['TW', 'HK', 'CN', 'SG'];
    if (region === 'hk') return ['HK', 'TW', 'CN'];
    if (region === 'cn' || region === 'sg') return ['CN', 'SG', 'TW', 'HK'];
  }
  return original === 'cn' ? ['HK', 'TW', 'CN'] : ['CN', 'SG', 'TW', 'HK'];
}

/** TVDB text and artwork use ISO 639-2 codes, with provider-specific script aliases. */
export function originalTvdbLanguageCodes(config: OriginalLanguageConfig | undefined, originalLanguage: string | undefined, locale: string): string[] {
  if (!originalLanguage) return [];
  const code = originalLanguage.toLowerCase();
  const chinese = ['zho', 'zhtw', 'chi', 'zh'].includes(code);
  const base = chinese ? 'zh' : languages.toAlpha2(code);
  if (!wantsOriginalSearchText(config, base, locale)) return [];
  if (chinese) {
    const scripts = chineseRegions('zh', locale).map(region => region === 'TW' || region === 'HK' ? 'zhtw' : 'zho');
    return [...new Set(scripts), 'chi', 'zh'];
  }
  if (base === 'pt') return code === 'pt' ? ['pt', 'por'] : ['por', 'pt'];
  return [code];
}

function pickTranslation(source: TmdbSource, original: string, locale: string): Translation | undefined {
  const list = source.translations?.translations;
  if (!Array.isArray(list)) return;
  // Match language and country as separate ISO fields, like getTmdb.getTranslations.
  if (isChinese(original)) {
    const alternate = original === 'cn' ? 'zh' : 'cn';
    for (const region of chineseRegions(original, locale)) {
      const translation = list.find(t => t?.iso_639_1 === original && t.iso_3166_1 === region)
        ?? list.find(t => t?.iso_639_1 === alternate && t.iso_3166_1 === region);
      if (translation) return translation;
    }
    return;
  }
  const country = source.origin_country?.[0] || source.production_countries?.[0]?.iso_3166_1;
  return list.find(t => t?.iso_639_1 === original && t.iso_3166_1 === country)
    ?? list.find(t => t?.iso_639_1 === original);
}

export function originalLogoLanguages(originalLanguage: string): string[] {
  const original = originalLanguage.toLowerCase();
  return isChinese(original) ? ['zh', 'cn'] : [original];
}

// TMDB's logo picker favors vote average and keeps the first image on ties.
export function hasHigherTmdbImageRating(image: { vote_average: number }, best?: { vote_average: number } | null): boolean {
  return !best || image.vote_average > best.vote_average;
}

function pickOriginalLogo(logos: TmdbLogo[] | undefined, original: string, locale: string): TmdbLogo | undefined {
  if (!Array.isArray(logos)) return;
  const languages = originalLogoLanguages(original);
  const regions = isChinese(original) ? chineseRegions(original, locale) : [];
  let best: TmdbLogo | undefined;
  let bestRegion = regions.length;
  for (const logo of logos) {
    if (!logo?.file_path || !languages.includes(logo.iso_639_1)) continue;
    const index = regions.indexOf(logo.iso_3166_1);
    const region = index === -1 ? regions.length : index;
    if (region < bestRegion || (region === bestRegion && hasHigherTmdbImageRating(logo, best))) {
      best = logo;
      bestRegion = region;
    }
  }
  return best;
}

const nonBlank = (text: string | undefined) => typeof text === 'string' && text.trim() ? text : undefined;

function originalTitle(type: string, source: TmdbSource, translation?: Translation['data']): string | undefined {
  return type === 'movie'
    ? nonBlank(translation?.title) ?? nonBlank(source.original_title)
    : nonBlank(translation?.name) ?? nonBlank(source.original_name);
}

export function replacesOriginalMetaName(type: string, name: string | undefined, source: TmdbSource, locale: string, config: OriginalLanguageConfig | undefined): boolean {
  if (!wantsOriginalSearchText(config, source.original_language, locale)) return false;
  const title = originalTitle(type, source, pickTranslation(source, source.original_language!.toLowerCase(), locale)?.data);
  return !!title && title !== name;
}

export function localizeOriginalMeta<T extends { type: string; name?: string; description?: string }>(
  card: T, source: TmdbSource, locale: string, config: OriginalLanguageConfig | undefined,
  formatOverview: (overview: string) => string = overview => overview,
): T {
  if ((card.type !== 'movie' && card.type !== 'series') || !wantsOriginalSearchText(config, source.original_language, locale)) return card;
  const translation = pickTranslation(source, source.original_language!.toLowerCase(), locale)?.data;
  const title = originalTitle(card.type, source, translation);
  const overview = nonBlank(translation?.overview);
  const localized: T & { logo?: string; _originalLanguageLogo?: true } = {
    ...card,
    ...(title ? { name: title } : {}),
    ...(overview ? { description: formatOverview(overview) } : {}),
  };
  if (title && title !== card.name && Object.hasOwn(card, 'logo')) {
    const logo = pickOriginalLogo(source.images?.logos, source.original_language!.toLowerCase(), locale);
    localized._originalLanguageLogo = true;
    if (logo) localized.logo = `https://image.tmdb.org/t/p/original${logo.file_path}`;
    else delete localized.logo;
  }
  return localized;
}

export { localizeOriginalMeta as localizeOriginalSearchCard };

/** A separate cache namespace only for profiles that restrict the enabled preference. */
export function originalLanguageRestrictionSuffix(config: OriginalLanguageConfig | undefined): string {
  if (config?.preferOriginalLanguageSearch !== true) return '';
  const codes = normalizeOriginalLanguageOnly(config.originalLanguageOnly);
  return codes.length ? `-only-${createHash('sha256').update(codes.join(',')).digest('hex').slice(0, 16)}` : '';
}

/** Keep the existing off/default cache namespace; opted-in cards are separate. */
export function searchMetadataCacheSuffix(config: OriginalLanguageConfig | undefined): string {
  return config?.preferOriginalLanguageSearch === true ? `:original-language-logo-v1${originalLanguageRestrictionSuffix(config)}` : '';
}

/** Separate localized title details without adding a segment to the component-key layout. */
export function metaTextCacheSignature(hash: string, config: OriginalLanguageConfig | undefined): string {
  return config?.preferOriginalLanguageSearch === true ? `${hash}-original-language-logo-v2${originalLanguageRestrictionSuffix(config)}` : hash;
}
