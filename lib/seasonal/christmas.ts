// ─────────────────────────────────────────────────────────────────────────
// Christmas seasonal theme — on/off switch and automatic end time.
//
//   CHRISTMAS_THEME_ENABLED = false → the site renders exactly as before.
//   Otherwise the theme is on until CHRISTMAS_THEME_ENDS_AT, then switches
//   itself off with no deploy needed:
//     • server-rendered pages stop adding body.christmas-theme (layout.tsx)
//     • pages pre-rendered before the cut-off drop the class before first
//       paint (CHRISTMAS_EXPIRY_SCRIPT, inlined at the top of <body>)
//     • tabs left open across the cut-off drop it on the dot (ChristmasDecor)
//   Every rule in app/christmas-theme.css is scoped under body.christmas-theme,
//   so removing the class removes the whole theme.
//
// Admin pages (anything rendering [data-admin-shell]) always keep the normal
// palette and never show the banner/snow, even while the theme is on.
// ─────────────────────────────────────────────────────────────────────────
export const CHRISTMAS_THEME_ENABLED = true

// 26 Dec 2026 00:00 Bangkok time (UTC+7) = 25 Dec 2026 17:00 UTC.
export const CHRISTMAS_THEME_ENDS_AT = Date.parse("2026-12-26T00:00:00+07:00")

export const CHRISTMAS_THEME_CLASS = "christmas-theme"

// Locale-less path prefixes where the banner and snow overlay are not mounted.
export const CHRISTMAS_DECOR_EXCLUDED_PREFIXES = ["/admin"]

export function isChristmasThemeActive(now: number = Date.now()): boolean {
  return CHRISTMAS_THEME_ENABLED && now < CHRISTMAS_THEME_ENDS_AT
}

// Runs synchronously at the top of <body>, before anything paints.
export const CHRISTMAS_EXPIRY_SCRIPT =
  `if(Date.now()>=${CHRISTMAS_THEME_ENDS_AT})document.body.classList.remove(${JSON.stringify(CHRISTMAS_THEME_CLASS)})`
