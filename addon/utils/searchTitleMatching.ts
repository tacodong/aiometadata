// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE

export function normalizeSearchTitle(title: string | undefined): string {
  if (!title) return '';
  return title.toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^\p{L}\p{N}_\s]/gu, '')
    .replace(/\s+/g, ' ')
    .trim();
}

export function matchesSearchTitle(normalizedTitle: string, ...titles: (string | undefined)[]): boolean {
  return normalizedTitle !== '' && titles.some(title => normalizeSearchTitle(title) === normalizedTitle);
}
