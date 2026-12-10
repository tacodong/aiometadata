// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import {useEffect, useRef, useState} from 'react';
import {useConfig} from '@/contexts/ConfigContext';
import {useSave} from '@/contexts/SaveContext';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Label} from '@/components/ui/label';
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';
import {Callout} from '@/components/settings/Callout';
import {SimklConnect} from '@/components/accounts/SimklConnect';
import {ApiKeyConnect} from '@/components/accounts/ApiKeyConnect';
import {IntegrationsSettings} from '@/components/sections/IntegrationsSettings';
import {TraktIntegration} from '@/components/sections/TraktIntegration';
import {AniListIntegration} from '@/components/sections/AniListIntegration';
import {HouseholdStart, HouseholdFinish, ServiceDirectory} from './HouseholdWorkflow';
import {VaultSubmission} from './VaultSubmission';
import {newPersonalConfig, personalRecommendations, personalRows} from './personal-onboarding';

type Job = {catalogId: string; stage: string; picks: number; error?: string};
type Status = {counts: {total: number}; provider: {provider: string; model: string} | null};

async function jsonRequest(url: string, init?: RequestInit) {
  const response = await fetch(url, init);
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw new Error(data?.error || 'The request could not be completed. Try again.');
  return data;
}

export function PersonalOnboarding() {
  const {config, setConfig, auth, hasBuiltInTmdb, hasOpenAICompatible, householdVaultEnabled, isLoading, createDefaultConfig} = useConfig();
  const {requestSave, isSaving, isDirty, error, canSave, missingKeys, openInstall, installUrl, savedConfig} = useSave();
  const [name, setName] = useState('');
  const [prepared, setPrepared] = useState(false);
  const [saveNext, setSaveNext] = useState(false);
  const [message, setMessage] = useState('');
  const [simklName, setSimklName] = useState('');
  const [mdbName, setMdbName] = useState('');
  const [status, setStatus] = useState<Status | null>(null);
  const [reading, setReading] = useState(false);
  const [jobs, setJobs] = useState<Job[]>([]);
  const [starting, setStarting] = useState(false);
  const [consent, setConsent] = useState(false);
  const [showOptional, setShowOptional] = useState(false);
  const [accountPending, setAccountPending] = useState(false);
  const [optionalAccount, setOptionalAccount] = useState<'trakt' | 'anilist' | null>(null);
  const [batchStarted, setBatchStarted] = useState(false);
  const linked = useRef<string | null>(null);
  const uuid = auth.authenticated ? auth.userUUID : null;
  const connected = !!(config.apiKeys.simklTokenId || config.apiKeys.mdblist);
  const running = jobs.some(j => j.stage !== 'done' && j.stage !== 'error');
  const ready = !!(uuid && !isDirty && !accountPending && connected && status?.provider && status.counts.total >= 10);
  const setupUrl = uuid ? `${window.location.origin}/stremio/${encodeURIComponent(uuid)}/configure?setup=personal` : '';

  useEffect(() => {
    if (!saveNext) return;
    setSaveNext(false);
    requestSave();
  }, [saveNext, requestSave]);

  useEffect(() => {if (savedConfig) setAccountPending(false);}, [savedConfig]);

  // Associate a freshly created configuration with the user's existing native login, if any.
  useEffect(() => {
    if (!uuid || !auth.password || linked.current === uuid) return;
    linked.current = uuid;
    void (async () => {
      const identity = await jsonRequest('/api/auth/status');
      if (!identity.signedIn) return;
      await jsonRequest('/api/profiles', {method: 'POST', headers: {'Content-Type': 'application/json'},
        body: JSON.stringify({userUUID: uuid, password: auth.password, label: config.addonName || 'My AIOMetadata'})});
    })().catch(() => setMessage('Keep your private setup link below. Saving it to your sign-in account could not be completed.'));
  }, [uuid, auth.password, config.addonName]);

  useEffect(() => {
    if (!config.apiKeys.simklTokenId) {setSimklName(''); return;}
    let cancelled = false;
    void jsonRequest('/api/oauth/token/info', {method: 'POST', headers: {'Content-Type': 'application/json'},
      body: JSON.stringify({tokenId: config.apiKeys.simklTokenId})})
      .then(data => {if (!cancelled) setSimklName(data.provider === 'simkl' ? data.username || 'Connected' : 'Connection needs replacing');})
      .catch(() => {if (!cancelled) setSimklName('Connection needs replacing');});
    return () => {cancelled = true;};
  }, [config.apiKeys.simklTokenId]);

  useEffect(() => {
    setStatus(null);
    if (!uuid || isDirty || accountPending || !connected) return;
    let cancelled = false;
    setReading(true);
    void jsonRequest(`/api/recommendations/status?userUUID=${encodeURIComponent(uuid)}`, { headers: auth.password ? { 'x-config-password': auth.password } : undefined })
      .then(data => {if (!cancelled) setStatus(data);})
      .catch(e => {if (!cancelled) setMessage(e.message);})
      .finally(() => {if (!cancelled) setReading(false);});
    return () => {cancelled = true;};
  }, [uuid, auth.password, isDirty, accountPending, connected, config.apiKeys.simklTokenId, config.apiKeys.mdblist]);

  useEffect(() => {
    if (!uuid) return;
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout>;
    const poll = async () => {
      try {
        const data = await jsonRequest(`/api/recommendations/jobs?userUUID=${encodeURIComponent(uuid)}`, { headers: auth.password ? { 'x-config-password': auth.password } : undefined });
        if (cancelled) return;
        setJobs(data.jobs || []);
        if ((data.jobs || []).some((j: Job) => j.stage !== 'done' && j.stage !== 'error')) timer = setTimeout(poll, 2000);
      } catch {if (!cancelled) setMessage('Could not read build progress. Refresh this page before starting another build.');}
    };
    void poll();
    return () => {cancelled = true; clearTimeout(timer);};
  }, [uuid, auth.password, starting]);

  const create = () => {
    setMessage('');
    setConfig(newPersonalConfig(createDefaultConfig(), name));
    setPrepared(true);
    setSaveNext(true);
  };

  const connect = (key: string, value: string) => {
    setStatus(null);
    setConsent(false);
    setAccountPending(true);
    setBatchStarted(false);
    setJobs([]);
    setConfig(previous => ({...previous, apiKeys: {...previous.apiKeys, [key]: value}}));
    setMessage('Connection checked. Save your accounts below to use this history.');
  };

  const generate = async () => {
    if (!ready || !consent || starting || running) return;
    setStarting(true);
    setBatchStarted(true);
    setMessage('');
    try {
      // Adopt jobs started elsewhere before submitting anything new.
      const current = await jsonRequest(`/api/recommendations/jobs?userUUID=${encodeURIComponent(uuid!)}`, {headers: auth.password ? {'x-config-password': auth.password} : undefined});
      setJobs(current.jobs || []);
      for (const row of personalRows) {
        if (!config.catalogs.some(c => c.id === row.id && c.enabled)) continue;
        const active = (current.jobs || []).find((j: Job) => j.catalogId === row.id);
        if (active && active.stage !== 'done' && active.stage !== 'error') continue;
        const result = await jsonRequest('/api/recommendations/generate', {method: 'POST',
          headers: {'Content-Type': 'application/json'}, body: JSON.stringify({userUUID: uuid, catalogId: row.id, password: auth.password})});
        setJobs(previous => [...previous.filter(j => j.catalogId !== row.id), result.job]);
      }
    } catch (e) {
      setMessage(`${e instanceof Error ? e.message : 'Build request failed'} Refresh to check existing jobs before trying again.`);
    } finally {setStarting(false);}
  };

  const enabledRows = personalRows.filter(row => config.catalogs.some(c => c.id === row.id && c.enabled));
  const done = batchStarted && enabledRows.length > 0 && enabledRows
    .every(row => jobs.some(j => j.catalogId === row.id && j.stage === 'done'));

  return <main className="mx-auto max-w-3xl space-y-6 pb-12">
    <div className="space-y-2">
      <h1 className="text-3xl font-semibold">Your recommendations, your history</h1>
      <p className="text-muted-foreground">Set up Nuvio, connect your personal tracking accounts, and build your For You rows with the household addon setup.</p>
      <Button variant="link" onClick={() => {const url = new URL(window.location.href); url.searchParams.delete('setup'); window.history.pushState({}, '', url); window.dispatchEvent(new Event('popstate'));}}>Open full settings</Button>
    </div>
    <HouseholdStart />
    {(message || error) && <Callout variant={error ? 'danger' : 'info'}>{error || message}</Callout>}
    <Card>
      <CardHeader><CardTitle>1. Your configuration</CardTitle><CardDescription>A separate configuration keeps your history and recommendations personal.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        {uuid ? <>
          <p>Opened: <strong>{config.addonName || 'My AIOMetadata'}</strong></p>
          <Label htmlFor="personal-setup-link">Private setup link — bookmark this and keep your configuration password</Label>
          <Input id="personal-setup-link" readOnly value={setupUrl} onFocus={e => e.target.select()} />
        </> : <>
          <p>Already have a configuration? Use <strong>Login</strong> at the top to open it. For a new user, create one below.</p>
          <Label htmlFor="personal-name">Configuration name</Label>
          <Input id="personal-name" value={name} onChange={e => setName(e.target.value)} placeholder="Your name" />
          {!hasBuiltInTmdb || !hasOpenAICompatible ? <Callout variant="warn">The server needs shared TMDB and OpenAI-compatible AI access before this guided setup can create a configuration. Ask the administrator, or use full settings with your own provider.</Callout> :
            <Button disabled={isSaving || isLoading} onClick={prepared ? requestSave : create}>{isSaving ? 'Saving…' : 'Create my configuration'}</Button>}
          {prepared && missingKeys.length > 0 && <p role="alert">Missing: {missingKeys.map(k => k.name).join(', ')}. Use optional keys below or ask the administrator.</p>}
        </>}
      </CardContent>
    </Card>
    {uuid && <>
      <Card>
        <CardHeader><CardTitle>2. Connect your watch history</CardTitle><CardDescription>Choose Simkl, MDBList, or both. Check the account name before saving, especially on a shared browser.</CardDescription></CardHeader>
        <CardContent className="space-y-5">
          <section className="space-y-2"><h2 className="font-semibold">Simkl {simklName && `— ${simklName}`}</h2>
            <p className="text-sm text-muted-foreground">Sign in to your own Simkl account. No developer API key is needed. Authorizing again replaces the connection on this configuration after you save.</p>
            <SimklConnect onConnected={(token, username) => {connect('simklTokenId', token); setSimklName(username);}} />
          </section>
          <section className="space-y-2"><h2 className="font-semibold">MDBList {mdbName && `— ${mdbName}`}</h2>
            <p className="text-sm text-muted-foreground">Optional when Simkl has your history. Get your personal key from <a className="underline" href="https://mdblist.com/preferences/#api_key_uid" target="_blank" rel="noopener noreferrer">MDBList preferences</a>.</p>
            <ApiKeyConnect service="mdblist" onConnected={(key, found) => {connect('mdblist', key); setMdbName(found.label);}} />
            {config.apiKeys.mdblist && !mdbName && <p className="text-sm">An MDBList key is already configured. Connect your own key above if this was a temporary setup.</p>}
          </section>
          <Button disabled={!canSave || isSaving || (!isDirty && !accountPending)} onClick={requestSave}>{isSaving ? 'Saving…' : 'Save my accounts'}</Button>
          {!isDirty && !accountPending && connected && <p role="status">Accounts saved.</p>}
        </CardContent>
      </Card>
      <Card>
        <CardHeader><CardTitle>3. Build your recommendations</CardTitle><CardDescription>Recommendations use your watched titles, so a brand-new history account may need more activity first.</CardDescription></CardHeader>
        <CardContent className="space-y-4">
          <p role="status">{reading ? 'Reading saved watch history…' : isDirty || accountPending ? 'Save your changes to check readiness.' :
            status ? `${status.counts.total} watched titles found. At least 10 are needed.` : 'Connect and save a history account first.'}</p>
          {status && !status.provider && <Callout variant="warn">No recommendation provider is available. Ask the administrator to check this configuration.</Callout>}
          {enabledRows.length < 3 && <Button variant="outline" disabled={isSaving || running} onClick={() => setConfig(previous => ({...previous,
            recommendations: previous.recommendations?.provider ? previous.recommendations : personalRecommendations(),
            catalogs: [...previous.catalogs.filter(c => !personalRows.some(r => r.id === c.id)), ...personalRows.map(r => ({...r, type: r.type as any, source: 'recommendations' as any, enabled: true, showInHome: true}))]}))}>Enable all three For You rows, then save my accounts</Button>}
          {ready && <Label className="flex items-start gap-3"><input type="checkbox" checked={consent} onChange={e => setConsent(e.target.checked)} />
            <span>Use my watched-title history with the configured AI provider to generate recommendations.</span></Label>}
          <Button disabled={!ready || !consent || starting || running || done} onClick={generate}>{running || starting ? 'Building recommendations…' : done ? 'Recommendations ready' : 'Build my For You rows'}</Button>
          <ul className="space-y-2" aria-live="polite">{jobs.filter(j => personalRows.some(r => r.id === j.catalogId)).map(job => <li key={job.catalogId}>
            {personalRows.find(r => r.id === job.catalogId)?.name}: {job.stage === 'done' ? `${job.picks} picks ready` : job.error || job.stage.replace(/-/g, ' ')}
          </li>)}</ul>
          <p className="text-sm text-muted-foreground">The first build can take several minutes. You can return using your private setup link. New setups refresh picks every 24 hours by default.</p>
          {installUrl && <Button variant="outline" disabled={!!isDirty || accountPending || isSaving} onClick={() => openInstall()}>Install or update my addon</Button>}
          <p className="text-sm text-muted-foreground">For an existing household Nuvio profile, keep its installed personal addon. New household profiles also need the shared layout applied by the administrator; this page does not copy another user's Nuvio setup.</p>
        </CardContent>
      </Card>
    </>}
    <Card>
      <CardHeader><CardTitle>Optional enhancements</CardTitle><CardDescription>Skip these to start. Shared metadata access is enough for the default setup; personal tracking accounts should always be your own.</CardDescription></CardHeader>
      <CardContent className="space-y-4">
        <Button variant="outline" onClick={() => setShowOptional(v => !v)} aria-expanded={showOptional}>{showOptional ? 'Hide optional API keys' : 'Add optional API keys'}</Button>
        {showOptional && <><IntegrationsSettings />{uuid && <Button disabled={!canSave || !isDirty || isSaving} onClick={requestSave}>Save optional keys</Button>}</>}
        <p className="text-sm">TMDB, TVDB, Fanart.tv, Top Posters and PublicMetaDB keys can be entered above. Choosing a different metadata or poster provider is available in full settings.</p>
        {uuid && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setOptionalAccount('trakt')}>Connect Trakt (optional)</Button><Button variant="outline" onClick={() => setOptionalAccount('anilist')}>Connect AniList (optional)</Button></div>}
        <p className="text-sm">Trakt and AniList can provide personal lists and tracking; this recommendation engine reads Simkl and MDBList history. AniSkip does not require a personal developer key for this flow.</p>
        <p className="text-sm">OpenSubtitles, Subsource, SUBDL and Stremio Community Subs are configured in your subtitle addon, rather than AIOMetadata. Ask for the private setup link for that addon; do not submit passwords or API keys in a public form.</p>
      </CardContent>
    </Card>
    <ServiceDirectory />
    {householdVaultEnabled && <VaultSubmission accountsPending={accountPending} />}
    <HouseholdFinish />
    <TraktIntegration isOpen={optionalAccount === 'trakt'} onClose={() => setOptionalAccount(null)} />
    <AniListIntegration isOpen={optionalAccount === 'anilist'} onClose={() => setOptionalAccount(null)} />
  </main>;
}
