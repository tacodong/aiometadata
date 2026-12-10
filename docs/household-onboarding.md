<!-- SPDX-License-Identifier: AGPL-3.0-or-later WITH AdditionRef-AIOMetadata-FSL-linking -->
<!-- Copyright (C) 2021-2026 cedya77 and AIOMetadata contributors, see NOTICE -->
# Household onboarding

Guided setup is an opt-in way to create a separate AIOMetadata configuration,
connect your own history, and install it in your Nuvio profile. It uses the
normal configure editor, password dialog and ownership checks, not a second
account system.

## Operator setup

| Server setting | Default | Effect |
| --- | --- | --- |
| `HOUSEHOLD_ONBOARDING_ENABLED` | `false` | Set to `true` to show Guided setup and enable same-origin OAuth popup handoff. When off, `?setup=personal` leaves the ordinary editor unchanged and no vault routes are registered. |
| `HOUSEHOLD_VAULT_URL` | Unset | HTTP(S) base for the AIOManager invitation service, for example `https://vault.example.com`. Required for vault intake, not for the rest of guided setup. Restart after changing either setting. |

New configurations use built-in TMDB and the [server-held OpenAI-compatible
provider](ENVIRONMENT_VARIABLES.md#server-held-openai-compatible-provider).
Configure a usable default model that supports the preset's low reasoning and
web search. Both model fields are left blank so they use this default. Full
settings still support other providers and personal keys. Existing configurations
keep their saved settings unless the user edits them.

Use AIOManager to create a named vault invitation. Share its private invitation
link directly with its recipient; the link's fragment carries the invitation
ID, token and recipient-key fingerprint. The relay forwards only invitation
lookup, encrypted submission and receipt lookup. It does not forward cookies
or owner credentials, follow redirects, or expose the service URL to the
browser. The recipient verifies the public-key fingerprint and encrypts their
selected keys in the browser before sending them. A received submission is
pending until the administrator imports it into the unlocked vault.

## Household member setup

1. Open **Guided setup** in Configure, or visit `/configure?setup=personal`.
   For an existing configuration, add `?setup=personal` to its private
   configure link and sign in using the usual option. Keep that link and its
   password private. A signed-in native account can keep the configuration in
   its profile list.
2. Connect your own Simkl account or enter your personal MDBList key, then save
   the connections. The OAuth popup checks the origin, popup window and provider.
   If automatic handoff is unavailable, paste the Token ID in the same dialog.
   Simkl PIN remains available where enabled. The current For You engine needs
   at least ten watched titles from Simkl or MDBList. Trakt and AniList are
   optional and do not supply that history.
3. Review the consent notice before building recommendations: watched-title
   history is sent to the configured model service. Wait for the native build
   jobs to finish. If a request fails after submission, check existing jobs
   before starting another. Use the native install dialog for the addon.
4. Follow the Nuvio signup and tracking steps in the guide. The household
   administrator still handles QR enrollment, approved addon assignments and
   Collections/layout publication. This setup does not copy another person's
   configuration or install their addons.
5. If invited, open the vault invitation, select only your own keys and label
   them with the corresponding service account names. Never submit account
   passwords or OAuth tokens. Vault copies are separate from application saves;
   backing up a subtitle key does not configure a subtitle addon. If a response
   is uncertain, leave the page open to retry the same encrypted submission or
   check its receipt.
