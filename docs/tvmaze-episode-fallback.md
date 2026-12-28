# TVmaze episode fallback

A per-configuration setting, off by default, under **Providers → Series Provider**.
It helps daily, talk, news and sports programs that the chosen series provider
lists sparsely or not at all.

- **Search:** series search uses TVmaze only when the chosen provider returns
  nothing.
- **Details with no episodes:** TVmaze's episodes are listed.
- **Sparse details:** for dated program types, year-numbered TVmaze airings newer
  than the latest listed episode are appended. Gaps before that are not filled.
- **Matching:** external ID first, then one exact name and premiere year that no
  ID contradicts. When the provider returns no details, IMDb's suggestion
  endpoint supplies the name and year.

Existing episodes and IDs are unchanged, except unusable `null:…` IDs that the
TVmaze builder produces for shows with no IMDb ID. Added videos keep TVmaze's own
season numbers, such as `tt0784889:2026:2`, so a stream add-on can resolve the
same airing. Turning the setting off restores the previous behaviour.

With **TVmaze** as the series provider, existing episodes keep its renumbered
seasons. Stream matching by air date may not resolve those.
