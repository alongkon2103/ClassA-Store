"use client"

import { useEffect, useState } from "react"
import { AGENCY_PROMO_ENABLED } from "@/lib/agencyPromo"

// One request per page load, shared by every Navbar mount (same pattern as the
// feature-flag cache). Hidden until the answer arrives, so non-Thai visitors
// never see the item flash in.
let cached: boolean | null = null
let pending: Promise<boolean> | null = null

function fetchThaiVisitor(): Promise<boolean> {
  if (cached !== null) return Promise.resolve(cached)
  if (!pending) {
    pending = fetch("/api/visitor-region", { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : { thai: false }))
      .then((d: { thai?: boolean }) => (cached = d.thai === true))
      .catch(() => false)
  }
  return pending
}

export function useThaiVisitor(): boolean {
  const [thai, setThai] = useState(cached ?? false)
  useEffect(() => {
    if (!AGENCY_PROMO_ENABLED) return
    let cancelled = false
    fetchThaiVisitor().then((v) => { if (!cancelled) setThai(v) })
    return () => { cancelled = true }
  }, [])
  return thai
}
