# Scoped USD pricing release

Base: current published/running source `ea5d4e3e26f234ce29aee73ef3d11f0f7ab575bb`, including the existing Discord Studio changes. Clean VPS launcher/serving checkout and matching build manifest were checked before preparation.

Only these changes are authorized for this release:

- English website A Class monthly membership uses USD19 per30 days before the existing payment fees. Catalog, checkout and server-created Stripe/PayPal/PayPal.me orders use the same pricing policy. Existing codes/fees and PayPal.me identification cents remain. Frozen PayPal bundle retry amounts remain stable if exchange rates change. Signed Tikkies THB offers retain their agreed amounts.
- English Shop cards opt into USD primary/current/crossed-out amounts, using each product's supplied exchange rate. Thai/other locales and default/home cards retain their existing priority. Catalog variants, purchase options and prices stored in the database remain unchanged.

Explicitly excluded: replacing standalone Monthly plans with membership links; catalog/premium variant filtering; membership-only game fallback; three fixed price rows; bundle arrival animation/highlight; membership navigation changes. The pending work remains in `C:/Users/IssaraNV/.codex/worktrees/manual-membership-grants/ClassA-Store`.

No schema/dependency changes, production grants or charges. Tests use disposable PGlite and provider doubles. The user-closed localhost3100/database tunnel remain closed. VPS builds only the exact published Git commit; rollback and final version metadata are recorded by the verified deployment helper.

Review corrected an additional signed-offer path: Google/Discord sessions can carry a native Tikkies offer too. The server passes bound-price context to checkout before session hydration; API creation preserves that quote unless an ordinary customer explicitly selects the current website offer. Native-only accounts cannot bypass their signed quote. Ordinary game purchases remain available. Actual server-page/API regressions cover each path. An older quote test still expected the retired admin-only membership rule; only its assertions were updated to the already-deployed buyer roles/error, with no change to authorization behavior.

Pre-publish verification passed: isolated checkout creation/page pricing; real rendered card currency; bound quote and buyer-status checks; paid membership renewal regression; latest Discord Studio proxy checks; deployment rollback tests; TypeScript; targeted lint with no errors (existing image/effect warnings only); diff whitespace and excluded-path comparison. Independent release review and signed-offer follow-up review had no remaining Critical/Important finding. Local3100/tunnel have not been restarted.
