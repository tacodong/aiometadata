// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE

/** @param {unknown} value @returns {string[]} */
export function normalizeOriginalLanguageOnly(value) {
  if (!Array.isArray(value)) return [];
  const codes = value.flatMap(entry => typeof entry === 'string' ? [entry.trim().toLowerCase()] : []);
  return [...new Set(codes.filter(code => /^[a-z]{2}$/.test(code)))].sort();
}
