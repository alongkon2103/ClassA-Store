// Single-game checkout packages and desktop program purchase terms.
// Run: node --import tsx scripts/check-desktop-order-access.ts   (no database)
import assert from "node:assert/strict"
import { checkoutVariant } from "../lib/checkoutVariant"
import { desktopPurchaseExpiry } from "../lib/desktopOrderAccess"

const DAY = 86400000
async function main() {
  // ---- checkout package: a single game must name one of its active normal packages
  const variants = [
    { id: "v30", is_active: true, variant_type: "normal" },
    { id: "vperm", is_active: true, variant_type: null },
    { id: "vold", is_active: false, variant_type: "normal" },
    { id: "vprem", is_active: true, variant_type: "premium" },
  ]
  const game = { type: "desktop_program", product_variants: variants }
  assert.equal(checkoutVariant(game, "v30")?.id, "v30")
  assert.equal(checkoutVariant(game, "vperm")?.id, "vperm", "a package without a type is a normal package")
  assert.equal(checkoutVariant(game, undefined), null, "no package: refused (used to charge products.price for permanent access)")
  assert.equal(checkoutVariant(game, "unknown"), null, "unknown package: refused")
  assert.equal(checkoutVariant(game, "vold"), null, "disabled package: refused")
  assert.equal(checkoutVariant(game, "vprem"), null, "the premium add-on is not a package")
  assert.equal(checkoutVariant({ type: "roblox_whitelist", product_variants: variants }, ""), null, "same rule for Roblox games")
  assert.equal(checkoutVariant({ type: "bundle", product_variants: variants }, "nope"), undefined, "bundles keep their own validation")

  // ---- purchase term: days are added to current access; permanent stays permanent
  const now = new Date("2026-12-07T00:00:00Z")
  let row: { status: string; expires_at: Date } | null = null
  const db = { user_program_access: { findUnique: async () => row } }
  const term = (variant: { duration_type?: string | null; duration_days?: number | null } | null) => desktopPurchaseExpiry(db as never, "u", "p", variant, now)
  const days30 = { duration_type: "days", duration_days: 30 }
  assert.equal((await term(days30)).getTime(), now.getTime() + 30 * DAY, "first purchase: 30 days from now")
  row = { status: "ACTIVE", expires_at: new Date(now.getTime() + 10 * DAY) }
  assert.equal((await term(days30)).getTime(), now.getTime() + 40 * DAY, "renewing early keeps the 10 days left")
  row = { status: "ACTIVE", expires_at: new Date(now.getTime() - DAY) }
  assert.equal((await term(days30)).getTime(), now.getTime() + 30 * DAY, "expired access: 30 days from now")
  row = { status: "REVOKED", expires_at: new Date(now.getTime() + 10 * DAY) }
  assert.equal((await term(days30)).getTime(), now.getTime() + 30 * DAY, "revoked access is not extended")
  row = { status: "ACTIVE", expires_at: new Date("9999-12-31T00:00:00Z") }
  assert.equal((await term(days30)).getUTCFullYear(), 9999, "a days package never shortens permanent access")
  row = null
  assert.equal((await term({ duration_type: "permanent" })).getUTCFullYear(), 9999)
  assert.equal((await term(null)).getUTCFullYear(), 9999, "legacy order without a package stays permanent")
  console.log("PASS desktop orders: single-game checkout needs an active normal package; purchases extend access and never shorten permanent access")
}
main().catch(e => { console.error(e); process.exit(1) })
