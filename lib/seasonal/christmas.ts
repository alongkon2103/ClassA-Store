// ─────────────────────────────────────────────────────────────────────────
// Christmas seasonal theme — the ONE on/off switch.
//
//   true  → <body class="christmas-theme"> + festive banner + light snowfall.
//   false → the site renders exactly as before. Every rule in
//           app/christmas-theme.css is scoped under body.christmas-theme, and
//           <ChristmasDecor /> is not mounted, so nothing seasonal remains.
//
// Admin pages (anything rendering [data-admin-shell]) always keep the normal
// palette and never show the banner/snow, even while this flag is on.
// ─────────────────────────────────────────────────────────────────────────
export const CHRISTMAS_THEME_ENABLED = true

export const CHRISTMAS_THEME_CLASS = "christmas-theme"

// Locale-less path prefixes where the banner and snow overlay are not mounted.
export const CHRISTMAS_DECOR_EXCLUDED_PREFIXES = ["/admin"]
