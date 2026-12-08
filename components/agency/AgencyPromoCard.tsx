"use client"

// Agency (สังกัด) banner — the first block on the homepage, above the hero and
// kept visually apart from the membership content below it. Rendered only
// when the server decided the visitor is in Thailand (app/[locale]/bundles/page.tsx).
//
// Built from the store's own pieces (bg-card surface, primary
// button) plus real game cover art fading in from the right. No checklist
// ticks or pricing-style layout, so it doesn't read as a membership plan.
// The whole banner is one link; the "button" is a styled span (no nested links).
import { useTranslations } from "next-intl"
import { agencyUrl } from "@/lib/agencyPromo"
import { getImageUrl } from "@/lib/getImageUrl"

function CoverWall({ covers }: { covers: string[] }) {
  return (
    <div className="absolute inset-[-40%_-15%] grid rotate-[-8deg] grid-cols-4 content-center gap-2.5 transition-transform duration-500 group-hover:scale-[1.04]">
      {[...covers, ...covers, ...covers].slice(0, 12).map((src, i) => (
        <div key={i} className="aspect-[4/3] overflow-hidden rounded-lg border border-border-soft">
          <img src={getImageUrl(src)} alt="" loading="lazy" className="h-full w-full object-cover" />
        </div>
      ))}
    </div>
  )
}

export default function AgencyPromoCard({ locale, covers = [], className = "" }: { locale: string; covers?: string[]; className?: string }) {
  const t = useTranslations("Agency")
  const art = covers.slice(0, 6)

  return (
    <section className={className} aria-labelledby="agency-promo-title" data-testid="agency-promo">
      <a
        href={agencyUrl(locale, "homepage")}
        target="_blank"
        rel="noopener"
        data-testid="agency-promo-link"
        className="group relative flex flex-col overflow-hidden rounded-[14px] border border-border-soft bg-bg-card text-text-base no-underline transition-colors hover:border-accent/40 md:min-h-[128px] md:flex-row md:items-center md:gap-8 md:px-8 md:py-6"
      >
        {art.length > 0 && (
          <>
            {/* Desktop: art on the right half, fading into the card from the left. */}
            <div aria-hidden="true" className="pointer-events-none absolute inset-y-0 right-0 hidden w-[52%] overflow-hidden md:block">
              <CoverWall covers={art} />
              <div className="absolute inset-0" style={{ background: "linear-gradient(90deg,var(--color-bg-card) 0%,color-mix(in srgb,var(--color-bg-card) 55%,transparent) 45%,color-mix(in srgb,var(--color-bg-card) 25%,transparent) 100%)" }} />
            </div>
            {/* Mobile: a short strip of art above the text. */}
            <div aria-hidden="true" className="pointer-events-none relative h-[88px] overflow-hidden md:hidden">
              <CoverWall covers={art} />
              <div className="absolute inset-0" style={{ background: "linear-gradient(0deg,var(--color-bg-card) 0%,transparent 70%)" }} />
            </div>
          </>
        )}

        <div className="relative min-w-0 flex-1 px-5 pt-4 md:p-0">
          <p className="mb-1.5 text-[0.72rem] font-semibold text-text-muted">
            <span className="font-bold text-text-base">{t("tag")}</span>
            <span className="mx-1.5 text-text-dim">·</span>
            {t("eyebrow")}
          </p>
          <h2 id="agency-promo-title" className="text-[1.2rem] font-black leading-[1.25] tracking-[-0.02em] sm:text-[1.45rem]">
            {t("title")}{" "}
            <span className="block text-accent-lighter sm:inline">{t("headline")}</span>
          </h2>
          <p className="mt-1.5 text-[0.8rem] leading-relaxed text-text-muted">
            {t("body")}
            <span className="text-text-dim"> · {t("terms")}</span>
          </p>
        </div>

        <div className="relative shrink-0 px-5 pb-5 pt-4 md:p-0">
          <span className="inline-flex w-full items-center justify-center rounded-[10px] bg-accent px-6 py-3 text-[0.85rem] font-bold text-on-accent shadow-[0_4px_16px_rgba(0,0,0,0.25)] transition-colors group-hover:bg-accent-light md:w-auto">
            {t("cta")}
          </span>
        </div>
      </a>
    </section>
  )
}
