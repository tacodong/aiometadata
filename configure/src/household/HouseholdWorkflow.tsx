// SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking
// Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE
import {Card, CardContent, CardDescription, CardHeader, CardTitle} from '@/components/ui/card';

export const serviceDirectory = [
  {name: 'TMDB', url: 'https://www.themoviedb.org/settings/api', destination: 'AIOMetadata → Optional API keys → TMDB. Shared access is already available; a personal key is optional. Nuvio uses built-in TMDB metadata; no matching personal key is required.'},
  {name: 'TVDB', url: 'https://thetvdb.com/api-information', destination: 'AIOMetadata → Optional API keys → TVDB, if choosing TVDB in full settings. Default TMDB series metadata does not need this.'},
  {name: 'Fanart.tv', url: 'https://fanart.tv/get-an-api-key/', destination: 'AIOMetadata → Optional API keys → Fanart. Select the artwork provider in full settings if desired.'},
  {name: 'TOP Posters', url: 'https://api.top-posters.com/user/dashboard', destination: 'AIOMetadata → Optional API keys → Top Poster. Select it as the poster provider in full settings. Some features may require a subscription.'},
  {name: 'MDBList', url: 'https://mdblist.com/preferences/#api_key_uid', destination: 'AIOMetadata → Connect watch history → MDBList personal API key. Also sign in separately in Nuvio → Settings → Tracking → MDBList. Current Nuvio can use that login for ratings; older clients have an optional ratings key in Integrations.'},
  {name: 'Simkl', url: 'https://simkl.com/', destination: 'Create your own account, then use Connect Simkl here. Also connect separately in Nuvio → Settings → Tracking → Simkl. No developer key is needed. Import existing history at simkl.com/apps/import/ if needed.'},
  {name: 'Trakt', url: 'https://trakt.tv/', destination: 'Optional: connect through the Trakt button here and separately in Nuvio → Settings → Tracking → Trakt. This For You engine reads Simkl/MDBList history.'},
  {name: 'AniList', url: 'https://anilist.co/signup', destination: 'Optional: create an account and use Connect AniList here for personal anime lists. Check your Nuvio client for supported integrations; do not paste a token into an unrelated field.'},
  {name: 'AniSkip', url: 'https://github.com/aniskip/aniskip-api', destination: 'Public anime skip API; no personal developer key in this setup. Nuvio’s AnimeSkip integration is a different service and can ask for an AnimeSkip client ID.'},
  {name: 'PublicMetaDB', url: 'https://publicmetadb.com/', destination: 'AIOMetadata → Optional API keys → PublicMetaDB, if you want its ratings/features. Optional.'},
  {name: 'OpenSubtitles', url: 'https://www.opensubtitles.com/', destination: 'Use your personal subtitle addon’s private Configure page. Submaker supports an OpenSubtitles login; standalone v3 can work without one. Do not enter your password on this page or send it to a form.'},
  {name: 'SubSource', url: 'https://subsource.net/api-docs', destination: 'Create a key from your account’s API dashboard, then enter it in your personal Submaker Configure page → SubSource. You can copy an encrypted vault backup below.'},
  {name: 'SUBDL', url: 'https://subdl.com/panel/api', destination: 'Create a personal key, then enter it in your personal Submaker Configure page → SUBDL. You can copy an encrypted vault backup below.'},
  {name: 'Stremio Community Subtitles', url: 'https://stremio-community-subtitles.top/', destination: 'Register/sign in to get your personal addon link, then enter it in your personal subtitle addon where supported. Treat the link as a credential.'},
];

export function HouseholdStart() {
  return <Card>
    <CardHeader><CardTitle>Start here: Nuvio and your household setup</CardTitle><CardDescription>Use your own accounts. Keep these steps open while you work through the setup below.</CardDescription></CardHeader>
    <CardContent className="space-y-4 text-sm">
      <ol className="list-decimal pl-5 space-y-3">
        <li>Get <a href="https://nuvio.tv/" target="_blank" rel="noopener noreferrer" className="underline">Nuvio</a>. In the app, create an account with your email and your own password, confirm your email if asked, and sign in on your devices. Create or select your personal profile.</li>
        <li>Ask the household administrator for a Nuvio approval link. They open your named AIOManager account → Connections → Add Connection → Nuvio → Sign in with QR code. Open their temporary link or scan the QR, then authorize your own Nuvio login. They keep the dialog open, select your correct profile and confirm Add Connection. You never need their AIOManager workspace login.</li>
        <li>The administrator assigns the approved shared addons and your personal AIOMetadata, syncs them, and applies the household Collections layout. Existing users keep their current configuration; use their private guided setup link below to replace temporary histories. New users create one configuration. Collections require the household rollout step in addition to addon sync.</li>
        <li>Create <a href="https://simkl.com/" target="_blank" rel="noopener noreferrer" className="underline">Simkl</a> and optionally <a href="https://mdblist.com/" target="_blank" rel="noopener noreferrer" className="underline">MDBList</a> accounts. If you already track elsewhere, <a href="https://simkl.com/apps/import/" target="_blank" rel="noopener noreferrer" className="underline">import your history into Simkl</a>. Ten watched titles are needed for For You; a new account can finish the rest of setup first.</li>
      </ol>
      <p>Allow the administrator to finish enrollment before expecting addons or collections to appear. Tracker logins in Nuvio and AIOMetadata are separate; both are covered below.</p>
    </CardContent>
  </Card>;
}

export function HouseholdFinish() {
  return <Card>
    <CardHeader><CardTitle>Finish on each Nuvio device</CardTitle><CardDescription>AIOMetadata reads history for recommendations; Nuvio must also be connected to record what you watch.</CardDescription></CardHeader>
    <CardContent className="space-y-4 text-sm">
      <ol className="list-decimal pl-5 space-y-3">
        <li>In Nuvio → Settings → Tracking, connect the same personal Simkl account used above. Connect MDBList or Trakt too if you use them. Approve each device-code/QR request in your own account. Menu names vary by client version; check each device’s connection status.</li>
        <li>In Integrations, choose metadata, ratings and skip features you want. Current Nuvio’s MDBList login can supply ratings; a separate optional ratings key exists in some versions. Do not enter TMDB, TVDB or Fanart keys unless that client actually offers a matching field.</li>
        <li>Ask for your personal subtitle addon’s private Configure link when adding subtitle keys. Shared addon credentials would affect everyone; use a personal configuration for your own keys. Save there and have the administrator update your addon assignment.</li>
        <li>Return to Nuvio Home or switch away from and back to your profile to pull changes. Check one Continue Watching area, one Up Next row, and For You when history is ready. Keep the approved collection order. If addons are missing, ask the administrator to check the selected profile and sync result.</li>
      </ol>
      <p>In the native Install or update dialog above, AIOManager sync can update your personal addon when the administrator gives you an account connection API key. That key can affect that account’s addons: keep it private. It does not enroll your Nuvio login or publish Collections.</p>
    </CardContent>
  </Card>;
}

export function ServiceDirectory() {
  return <details className="rounded-lg border p-4"><summary className="cursor-pointer font-semibold">Signup links, optional keys and where each connection goes</summary>
    <p className="text-sm mt-3">Start with Simkl. All extra keys are optional for the shared TMDB/OpenAI-compatible AI setup. Register only for services you want; skip paid plans unless you need their features.</p>
    <dl className="space-y-4 mt-4">{serviceDirectory.map(service => <div key={service.name}>
      <dt className="font-semibold"><a href={service.url} target="_blank" rel="noopener noreferrer" className="underline">{service.name} — signup / key page</a></dt>
      <dd className="text-sm text-muted-foreground mt-1">{service.destination}</dd>
    </div>)}</dl>
  </details>;
}
