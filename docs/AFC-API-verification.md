# AFC API readiness — 2026-12-11

## Prepared

- Product `860be7ea-fb53-4a22-9bf7-f3c3a2f5d4af`, slug `afc`, inactive Roblox-whitelist draft. No price variants, paid orders or customer grants were created by provisioning.
- Universe `10782028015`, place `102286931543447`, protocol `roblox-interactive-v1`.
- Commands AFCHelper / AFCPrank with provisional Rose 5655 / GG 6247 bindings, combo-complete enabled.
- Product-scoped credential generated into a private directory; only its hash registered in the shared relay. No key in Git or public docs.
- AFC added to the existing tester-preview list; previous entries and tester emails preserved. Other game registry rows compared before/after and unchanged.
- No new application route, migration, bridge restart, EXE build, Studio edit or place publication required/performed.

## Verification

- Canonical store defaults/integration contract: PASS.
- Deployed relay HTTP tested on an ephemeral local port with in-memory SQLite: PASS. 100 viewer identities; quantity 1000 retained; replay deduplication; valid ACK; stale-generation rejection; wrong key/place/game rejection; Dance-only command rejection; 32x32 portrait payload and matching portraitId.
- Existing relay regression suite: 36 passed, 0 failed.
- Existing store AC Dance API contract tests: PASS.
- Existing tester/coming-soon access regression: PASS.
- Real public HTTPS room register/poll/leave with AFC credentials and an empty player list: PASS. No live gameplay event sent.
- Linked existing tester accounts: 4 verified for preview and interactive command access; anonymous library hides AFC. Canonical defaults verified separately by the accompanying verification script.

## Operations

Private source branch: `codex/afc-api` in ClassA-Store. Operational checkout: `/var/www/ClassA-Store-afc-api-20261211` (exact commit recorded in Git).

Running website build remains `af9fef2` at `/var/www/ClassA-Store-release-af9fef2da5ef-20261209T083122Z/.next`; website application code was not replaced. AClassStore restarted only to load the additive preview environment setting, and PM2 state saved. Shared relay stayed running.

Private server exports/backups: `/home/alongkon/afc-api-private-20261211/`. Backups include prior store environment and consistent SQLite backup. Do not share that directory wholesale: it contains private environment/database information. Give the game team only the scoped receiver config through a private channel.

Rollback of preview: remove only AFC's UUID from TIKKIES_COMING_SOON_PRODUCT_IDS in the affected env files and PM2 environment; restart AClassStore and save PM2. Keep other preview IDs. Do not restore the whole relay database over newer events. Product may remain inactive; remove its relay registration only after confirming there are no active AFC bindings. No rollback of Magnet/Dance code is needed because their code was not changed.

## Remaining game-team work

Implement the HTTP receiver, receipt/ACK logic, string TikTok viewer identity, quantity aggregation and portrait renderer. The current AFCGift signature takes only kind/userId/name; it does not already implement the full contract. NPC movement/AI, serving, rounds, win conditions and real TikTok LIVE were not tested in this API-only task. Opening AFC in Tikkies alone will not spawn NPCs before the game receiver exists.
