// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import {useEffect, useRef, useState} from 'react';
import {useConfig} from '@/contexts/ConfigContext';
import {useSave} from '@/contexts/SaveContext';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {fingerprint, intakeServices, sealEntries, type IntakeEntry} from './vault-intake';

type Invitation = {id: string; token: string; fingerprint: string};
type Recipient = {person: string; publicKey: string};
const additional = ['subsource', 'subdl', 'community', 'opensubtitles', 'animeskip'];

export function parseInvitation(fragment: string): Invitation | null {
  const value = new URLSearchParams(fragment.replace(/^#/, '')).get('enroll');
  const match = value?.match(/^([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12})\.([A-Za-z0-9_-]{43})\.([A-Za-z0-9_-]{43})$/);
  return match ? {id: match[1], token: match[2], fingerprint: match[3]} : null;
}

export function VaultSubmission({accountsPending}: {accountsPending: boolean}) {
  const {config, auth} = useConfig();
  const {isDirty, isSaving} = useSave();
  const [invite, setInvite] = useState<Invitation | null>(() => parseInvitation(window.location.hash));
  const [recipient, setRecipient] = useState<Recipient | null>(null);
  const [accounts, setAccounts] = useState<Record<string, string>>({});
  const [extra, setExtra] = useState<Record<string, string>>({});
  const [include, setInclude] = useState<Record<string, boolean>>({});
  const [receipt, setReceipt] = useState('');
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [consent, setConsent] = useState(false);
  const [invitationInput, setInvitationInput] = useState('');
  const request = async (tail: string, body?: unknown) => {
    if (!invite) throw new Error('Open your named invitation first.');
    const response = await fetch(`/api/household-vault/invites/${invite.id}/${tail}`, {
      method: body ? 'POST' : 'GET', credentials: 'omit', referrerPolicy: 'no-referrer',
      headers: {'Content-Type': 'application/json', 'x-onboarding-token': invite.token},
      ...(body ? {body: JSON.stringify(body)} : {}),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw new Error(data?.error || 'Vault submission is unavailable. Application saves are separate.');
    return data;
  };
  useEffect(() => {
    if (!invite) return;
    let cancelled = false;
    setRecipient(null); setMessage('Checking your invitation…');
    void request('public').then(async data => {
      if (await fingerprint(data.publicKey) !== invite.fingerprint) throw new Error('Recipient key changed. Ask the administrator for a new invitation.');
      if (!cancelled) {setRecipient(data); setMessage('Invitation checked. Select only your own keys, then enter each service account name.');}
    }).catch(e => {if (!cancelled) setMessage(e.message);});
    return () => {cancelled = true;};
  }, [invite]);
  const values = {...Object.fromEntries(Object.keys(intakeServices).map(service => [service, (config.apiKeys as Record<string, unknown>)[service]])), ...extra};
  const available = Object.keys(intakeServices).filter(service => typeof values[service] === 'string' && (values[service] as string).trim());
  const submit = async () => {
    if (!recipient || !invite || !consent || isDirty || isSaving || accountsPending || !auth.authenticated) return;
    setBusy(true);
    try {
      const entries: IntakeEntry[] = available.filter(service => include[service]).map(service => ({service, account: accounts[service] || '', value: values[service] as string}));
      const envelope = await sealEntries(recipient.publicKey, invite.id, entries);
      const id = crypto.randomUUID();
      // Keep the same identity and envelope for an explicit retry after an uncertain response.
      pending.current = {id, envelope};
      await sendPending();
    } catch (e) {setMessage(e instanceof Error ? e.message : 'Submission failed.');}
    finally {setBusy(false);}
  };
  const pending = useRef<{id: string; envelope: Awaited<ReturnType<typeof sealEntries>>} | null>(null);
  const sendPending = async () => {
    if (!pending.current) return;
    const result = await request('submit', pending.current);
    setReceipt(result.id); pending.current = null;
    setMessage('Encrypted copy received — pending import into the owner’s unlocked AIOManager vault. Your application configuration was saved separately.');
  };
  return <Card>
    <CardHeader><CardTitle>Keep your keys in the household vault</CardTitle><CardDescription>One labeled copy for the administrator, encrypted for their AIOManager vault. OAuth connections stay in the native apps; no account passwords are collected here.</CardDescription></CardHeader>
    <CardContent className="space-y-4">
      {!invite && <>
        <p className="text-sm">Ask the administrator for your named onboarding invitation. You can keep using this setup page while waiting.</p>
        <Input aria-label="Private vault invitation" type="password" value={invitationInput} onChange={e => setInvitationInput(e.target.value)} placeholder="Paste your private invitation link" />
        <Button variant="outline" onClick={() => {
          try {const url = new URL(invitationInput); const parsed = parseInvitation(url.hash);
            if (url.origin !== window.location.origin || !parsed) throw new Error();
            setInvite(parsed); setInvitationInput('');
          } catch {setMessage('Use the private AIOMetadata invitation supplied by the administrator.');}
        }}>Open vault invitation</Button>
      </>}
      {recipient && <>
        <p>Household account: <strong>{recipient.person}</strong>. If this is not you, stop and ask for your own invitation.</p>
        <details><summary className="cursor-pointer">Optional subtitle / skip key backup</summary>
          <p className="text-sm my-3">These fields only back up keys to the vault. They do not configure Submaker or Nuvio. Apply the same key on your personal addon’s Configure page or the matching Nuvio setting. Community Subtitles uses your private addon link.</p>
          {additional.map(service => <label className="block my-3 text-sm" key={service}>{intakeServices[service]}
            <Input type="password" autoComplete="off" aria-label={`${intakeServices[service]} vault backup`} value={extra[service] || ''} onChange={e => setExtra(previous => ({...previous, [service]: e.target.value}))} />
          </label>)}
        </details>
        {available.map(service => <div className="space-y-2 border rounded p-3" key={service}>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!include[service]} onChange={e => setInclude(previous => ({...previous, [service]: e.target.checked}))} />{intakeServices[service]} — include my key</label>
          {include[service] && <Input aria-label={`${intakeServices[service]} service account name`} value={accounts[service] || ''} maxLength={120} onChange={e => setAccounts(previous => ({...previous, [service]: e.target.value}))} placeholder="Your username or email at this service" />}
        </div>)}
        <label className="flex items-start gap-2 text-sm"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />I want these selected personal keys stored in the household administrator’s AIOManager vault with my account names.</label>
        {(isDirty || accountsPending) && <p className="text-sm">Save your AIOMetadata changes above before copying keys.</p>}
        <Button disabled={busy || !!pending.current || !consent || !!isDirty || accountsPending || isSaving || !auth.authenticated || !available.some(service => include[service])} onClick={() => void submit()}>Copy selected keys to vault</Button>
        {pending.current && <Button variant="outline" disabled={busy} onClick={() => {setBusy(true); void sendPending().catch(() => setMessage('Could not confirm receipt. Keep this page open and retry the same submission.')).finally(() => setBusy(false));}}>Retry same encrypted submission</Button>}
        {receipt && <Button variant="outline" disabled={busy} onClick={() => {setBusy(true); void request(`receipt/${receipt}`).then(data => setMessage(data.state === 'imported' ? 'Imported into the owner’s AIOManager vault and cloud-synced.' : 'Encrypted copy received; still waiting for the owner to import.')).catch(e => setMessage(e.message)).finally(() => setBusy(false));}}>Check vault import status</Button>}
      </>}
      {message && <p role="status" className="text-sm">{message}</p>}
    </CardContent>
  </Card>;
}
