# Parent membership order display QA

## Result

Admin paid orders and dashboard/analytics recent orders show each membership parent once, at its actual recorded amount. The shared sale predicate excludes both linked bundle children and orphan BUNDLE_GAME records, plus existing trial exclusions. Genuine standalone zero-value/manual orders remain visible. Dashboard and analytics totals, status/channel/source/chart counts and product/variant rankings use primary sale records. Top sellers are ordered by filtered sale counts rather than unfiltered relation counts.

Membership rows open a read-only game dialog with actual included games, grant status, expiry, actual order amount and frozen full-Tikkies inclusion. Actual children take precedence over frozen fallback, preserving revoked states and showing future games; missing frozen account-bound games are shown as pending. The dialog does not expose license keys or mutate any access. Search by an included game name finds the parent membership. Manual rows fall back to the actual account name when no buyer label was entered.

## Verification performed

- `node scripts/run-membership-db-qa.cjs scripts/check-parent-order-display-db.ts`: initial actual dashboard test failed with13 orders instead of4. Final test executes real dashboard/orders/analytics server pages against synthetic disposable PGlite data: membership619 +8 children0, ordinary paid100, legitimate admin0, pending50, trial and orphan internal grant. Counts are parent-only, paid revenue remains719, one membership row contains all8 games, and authorized pages serialize the correct amount/details.
- All-status, payment/source/product/chart counts and date-filtered/empty analytics views pass. DTO tests cover pending account-bound games, revoked-child precedence, newly added games, corrupt historical snapshot fallback and searching by an included game. Deep before/after equality confirms orders, game whitelist, desktop access and full-Tikkies rights/expiry remain untouched by page reads.
- Existing paid-store renewal suite passes (signed Stripe, PayPal return, PayPal.me fulfillment, replay, invalid/unpaid terms, expired/lifetime access, ownership/product/player separation, admin/store cross-renewal, refund and rollback). Existing admin renewal suite passes, including pending email and shared game/Tikkies/future-game expiry.
- TypeScript and targeted ESLint pass. Browser checked the actual admin component and actual compiled CSS with clearly labeled synthetic fixtures at127.0.0.1:3121. One parent row/actual amount, included-game search, dialog content, keyboard opening, Escape closing, focus restoration and Tab/Shift+Tab containment pass. Screenshots are in the local ignored `.deploy/member-order-qa/` directory.
- Independent code review and final delta review reported no Critical/Important finding. Local QA server stopped; port3100 remained closed.

## Limits and release checks

No production test grants, charges, entitlement mutations, schema or dependency changes. The schema-only test database does not install custom production triggers. Synthetic browser fixture is not an authenticated production screenshot. Production build, source/manifest version match, HTTP/access checks and live read-only query checks are release gates; commit and rollback metadata are recorded by the verified Git deployment helper. Preserve the old build/checkout/worker definitions and run the same release for the web/payment/membership processes.
