// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { normalizeSearchTitle, matchesSearchTitle } = require('../searchTitleMatching.ts') as typeof import('../searchTitleMatching.ts');

test('matches Chinese titles without collapsing unrelated titles to the same value', () => {
  assert.equal(normalizeSearchTitle('霸王别姬'), '霸王别姬');
  assert.equal(matchesSearchTitle(normalizeSearchTitle('霸王别姬'), 'Farewell My Concubine', '霸王别姬'), true);
  assert.equal(matchesSearchTitle(normalizeSearchTitle('霸王别姬'), '活着'), false);
  assert.equal(matchesSearchTitle(normalizeSearchTitle('!!!'), '???'), false);
});

test('keeps the former Latin accent, punctuation, underscore and spacing behavior', () => {
  assert.equal(matchesSearchTitle(normalizeSearchTitle('Amélie'), 'Amelie'), true);
  assert.equal(normalizeSearchTitle('  A-B_2   & C! '), 'ab_2 c');
});
