# Parent membership orders in admin

Goal: admin orders, dashboard/analytics recent orders and order statistics show/count the membership parent once with its recorded amount. Each membership can open a read-only game detail dialog. Keep all entitlement/payment records and game/Tikkies behavior intact.

Design: shared parent-sale predicate excludes TRIAL, BUNDLE_GAME and any row with a bundle parent. Apply it consistently to admin list/recent/count/ranking/report queries, preserving real standalone zero-value/manual orders. Read actual bundle children (including new games) with frozen snapshot fallback for pending account-bound games; send names/status/expiry only to authorized admin pages. Reusable accessible dialog exposes game grants without making child rows sales or exposing keys.

- [x] Reproduce duplicate counting through actual admin server pages with a disposable database.
- [x] Implement shared sale filter and read-only bundle game model; update admin orders, recent lists and analytics counts/rankings. Add accessible game dialog and zero-value manual recipient fallback.
- [x] Verify parent counts/revenue, real amount, no child sales, game detail content, keyboard open/close, no entitlement writes, prior membership/payment/renewal regressions; TypeScript/lint and independent review. Production build remains the deployment preparation gate.
- [ ] Commit/push Git, compare local/remote/VPS/served source and dirty trees, build exact commit, back up and activate. Verify version/health/access/UI and record rollback. Keep workers on the same release.

Baseline: clean local, origin/main, VPS and clean serving source 218e2cd04724bb2f921ac0754045a5456fbc68de; serving build _oP18maZwgtXGl16aK7mC. No schema/dependency changes or production test grants/payments.

Review: independent read-only review and final delta review found no Critical/Important issues. UI fixture uses actual admin component/CSS with synthetic data at loopback3121 only; browser verified included-game search, one parent row, correct amount, native dialog, Enter/Escape, Tab/Shift+Tab containment and opener focus restoration. Fixed observed focus escape and React render-clock lint warning. Local QA server stopped; localhost3100 stayed closed.
