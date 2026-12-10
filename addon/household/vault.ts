// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import type { Express, Request, Response as ExpressResponse } from 'express';
import { householdVaultBase } from './settings';

const path = '/api/household-vault/invites';
const uuid = (value: unknown): value is string => typeof value === 'string' && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);

/** No user-controlled destination or owner API is reachable through this relay. */
export async function relay(base: string, req: Request, res: ExpressResponse, operation: unknown, fetcher = fetch) {
  const { id, submission } = req.params;
  const token = req.headers['x-onboarding-token'];
  const allowed = (req.method === 'GET' && operation === 'public' && !submission) ||
    (req.method === 'POST' && operation === 'submit' && !submission) ||
    (req.method === 'GET' && operation === 'receipt' && uuid(submission));
  res.setHeader('Cache-Control', 'no-store');
  if (!allowed || !uuid(id) || typeof token !== 'string' || !/^[A-Za-z0-9_-]{43}$/.test(token)) {
    return res.status(400).json({ error: 'Invalid vault invitation request.' });
  }
  const body = req.method === 'POST' ? JSON.stringify(req.body) : undefined;
  if (body && Buffer.byteLength(body) > 36000) {
    return res.status(413).json({ error: 'Encrypted submission is too large.' });
  }
  try {
    const response = await fetcher(`${base}/api/household/invites/${id}/${operation}${submission ? `/${submission}` : ''}`, {
      method: req.method,
      redirect: 'error',
      signal: AbortSignal.timeout(10000),
      headers: { 'Content-Type': 'application/json', 'x-onboarding-token': token },
      ...(body ? { body } : {}),
    });
    return res.status(response.status).json(await response.json());
  } catch {
    return res.status(502).json({ error: 'The vault service is unavailable. Your application save is separate; keep this page open to retry the same encrypted submission.' });
  }
}

export function registerHouseholdVault(app: Express): void {
  const base = householdVaultBase();
  if (!base) return;
  app.all(`${path}/:id/:operation`, (req, res) => relay(base, req, res, req.params.operation));
  app.all(`${path}/:id/receipt/:submission`, (req, res) => relay(base, req, res, 'receipt'));
}
