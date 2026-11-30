# Native USD membership handoff

The native Tikkies catalog now advertises the existing website monthly USD19 price before fees as optional `priceUSD`. Other terms, products and stored THB prices retain their existing contract.

New English clients explicitly select `pricing: website` with the authenticated Google/Discord handoff. The server checks the current eligible membership, carries the marker in the encrypted pending context/hash, and includes the authoritative USD price in both initial and reloaded confirmation previews. Explicit account confirmation opens the already-supported current-store checkout (`from=store`). No payment-provider or fee implementation changed.

Legacy native THB quotes and their normal-browser previews remain bound as before. Native-only sessions do not gain a way around their signed quote. Removing the new marker invalidates the pending context hash. New-mode requests without a verified provider handoff fail closed.

Verification includes real Next handlers and real Chromium Google/Discord handoffs, legacy English/Thai confirmation, USD19 confirmation/reload, replay/CSRF/account checks, catalog eligibility and source-of-truth metadata, quote binding, website USD rendering, disposable in-memory PostgreSQL payment-route regressions, TypeScript and targeted lint. The only lint warning is the pre-existing profile `<img>` optimization warning. Tests make no real provider charge or grant and do not read production database credentials.

Deployment uses the existing verified Git release helper. The preflight baseline is published/served commit `e00ddb785f11a58657c3a3e0530581b7fdab1bba`; its launcher checkout was clean and serving `/var/www/ClassA-Store-release-e00ddb785f11-20261129T142405Z/.next`. The helper records the new exact commit, serving build and rollback location under `.deploy/current.json`. Native task evidence records final deployment results. User-closed localhost3100 and database tunnel remain closed.
