// Agency (สังกัด) promotion — AC Entertainment Live, shown to visitors in Thailand only.
//
// On/off: AGENCY_PROMO_ENABLED. Placements: the Navbar item and the homepage
// card (components/agency/*). Thailand is decided from Cloudflare's
// CF-IPCountry request header (the same header /api/track already records).
// It fails closed: with no country header nothing is shown.

export const AGENCY_PROMO_ENABLED = true

export const AGENCY_SITE = "https://ac.aclassstore.com"

export type AgencyPlacement = "nav" | "homepage"

// Agency site has /th and /en; UTM tags let the agency side measure traffic from the store.
export function agencyUrl(locale: string, placement: AgencyPlacement) {
  const lang = locale === "th" ? "th" : "en"
  return `${AGENCY_SITE}/${lang}?utm_source=aclassstore&utm_medium=${placement}&utm_campaign=agency_promo`
}

export function visitorCountry(headers: Headers): string | null {
  const country = (headers.get("cf-ipcountry") ?? headers.get("x-vercel-ip-country") ?? "").trim().toUpperCase()
  if (country) return country
  // Local dev has no Cloudflare in front: DEV_VISITOR_COUNTRY=TH simulates a Thai visitor.
  if (process.env.NODE_ENV !== "production") return (process.env.DEV_VISITOR_COUNTRY ?? "").trim().toUpperCase() || null
  return null
}

export function isThaiVisitor(headers: Headers): boolean {
  return AGENCY_PROMO_ENABLED && visitorCountry(headers) === "TH"
}
