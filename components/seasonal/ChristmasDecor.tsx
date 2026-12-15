"use client"

// Christmas decorations: a slim greeting banner above the page and a light,
// CSS-only snowfall overlay. Styling lives in app/christmas-theme.css and is
// scoped under body.christmas-theme, so this renders nothing visible when the
// class is absent. Mounted from app/[locale]/layout.tsx only while
// the theme is active (lib/seasonal/christmas.ts). If a tab is still open at
// CHRISTMAS_THEME_ENDS_AT it removes body.christmas-theme and itself on the dot.

import { useEffect, useState, type CSSProperties } from "react"
import { useTranslations } from "next-intl"
import { usePathname } from "@/i18n/routing"
import { CHRISTMAS_DECOR_EXCLUDED_PREFIXES, CHRISTMAS_THEME_CLASS, CHRISTMAS_THEME_ENDS_AT } from "@/lib/seasonal/christmas"

// Kept small on purpose: CSS hides flakes 13+ on narrow screens.
const FLAKE_COUNT = 24

// Deterministic "random" values so the server and client render identical
// markup (no hydration mismatch, no Math.random at render time).
const FLAKES = Array.from({ length: FLAKE_COUNT }, (_, i) => {
  const duration = 10 + ((i * 13) % 9)
  return {
    "--x": `${(((i * 0.618034) % 1) * 100).toFixed(2)}%`,
    "--size": `${3 + ((i * 7) % 5)}px`,
    "--dur": `${duration}s`,
    "--delay": `-${((i * 3.7) % duration).toFixed(2)}s`,
    "--drift": `${(i % 2 ? 1 : -1) * (12 + ((i * 11) % 28))}px`,
    "--alpha": (0.45 + ((i * 3) % 5) * 0.1).toFixed(2),
  } as CSSProperties
})

function TreeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" className="xmas-banner__icon">
      <path d="M12 2.5l1.1 2.3 2.5.3-1.8 1.7.5 2.5L12 8.1 9.7 9.3l.5-2.5-1.8-1.7 2.5-.3z" fill="#D4AF37" />
      <path d="M12 7.5l4.5 6h-2.2l4.2 5.5H5.5l4.2-5.5H7.5z" fill="#2E9E5B" />
      <rect x="10.8" y="19" width="2.4" height="3" rx=".5" fill="#8B5A2B" />
      <circle cx="10" cy="14.6" r="1" fill="#E74C3C" />
      <circle cx="14.2" cy="16.8" r="1" fill="#F7DC6F" />
    </svg>
  )
}

function GiftIcon() {
  return (
    <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" focusable="false" className="xmas-banner__icon">
      <rect x="3.5" y="10" width="17" height="11" rx="1.5" fill="#E74C3C" />
      <rect x="2.5" y="7" width="19" height="4" rx="1" fill="#C0392B" />
      <rect x="10.8" y="7" width="2.4" height="14" fill="#D4AF37" />
      <path d="M12 7c-1.6-3.6-5.4-3.8-5.4-1.6C6.6 7 9.5 7 12 7zm0 0c1.6-3.6 5.4-3.8 5.4-1.6C17.4 7 14.5 7 12 7z" fill="none" stroke="#D4AF37" strokeWidth="1.6" />
    </svg>
  )
}

export default function ChristmasDecor() {
  const t = useTranslations("Christmas")
  const pathname = usePathname() || "/"
  const [ended, setEnded] = useState(false)

  // Switch the whole theme off at the end time, even for a tab left open.
  useEffect(() => {
    const end = () => {
      document.body.classList.remove(CHRISTMAS_THEME_CLASS)
      setEnded(true)
    }
    const msLeft = CHRISTMAS_THEME_ENDS_AT - Date.now()
    if (msLeft <= 0) { end(); return }
    if (msLeft > 2_147_483_647) return // beyond setTimeout's range; a later page load handles it
    const timer = setTimeout(end, msLeft)
    return () => clearTimeout(timer)
  }, [])

  if (ended) return null
  if (CHRISTMAS_DECOR_EXCLUDED_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return null
  }

  return (
    <>
      {/* Greeting strip above the navbar; scrolls away, navbar stays sticky. */}
      <aside className="xmas-banner" aria-label={t("banner_label")}>
        <TreeIcon />
        <p className="xmas-banner__text">
          <strong className="xmas-banner__title">{t("banner_title")}</strong>
          <span className="xmas-banner__long">{t("banner_text")}</span>
          <span className="xmas-banner__short">{t("banner_short")}</span>
        </p>
        <GiftIcon />
      </aside>

      {/* Decorative snowfall: fixed, click-through, hidden for reduced motion. */}
      <div className="xmas-snow" aria-hidden="true">
        {FLAKES.map((style, i) => <i key={i} style={style} />)}
      </div>
    </>
  )
}
