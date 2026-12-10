// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import { getSetting } from '../lib/settingsService';
import { validateServerEndpoint } from '../utils/ai-endpoint';

export function householdOnboardingEnabled(): boolean {
  return getSetting('HOUSEHOLD_ONBOARDING_ENABLED').trim().toLowerCase() === 'true';
}

export function householdVaultBase(): string | null {
  if (!householdOnboardingEnabled()) return null;
  const base = getSetting('HOUSEHOLD_VAULT_URL').trim();
  try { return base ? validateServerEndpoint(base) : null; }
  catch { return null; }
}
