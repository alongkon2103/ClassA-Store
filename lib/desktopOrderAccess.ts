// Single-game desktop_program purchases (not bundles): what a paid order writes to user_program_access,
// and how a refund/revocation takes it back. Tikkies, the desktop app and the store library all read only
// that row, so the row must follow the money.
import type { Prisma } from "@prisma/client"
import { BUNDLE_BLOCKED_WHITELIST, lockBundleEntitlement } from "./bundleFulfillment"

const PERMANENT = new Date("9999-12-31T00:00:00.000Z")
const DAY = 86400000
const isPermanent = (date: Date) => date.getUTCFullYear() >= 9000
type Variant = { duration_type?: string | null; duration_days?: number | null } | null | undefined
type AccessDb = Pick<Prisma.TransactionClient, "user_program_access">

/** Days a package adds, or null for permanent (no package, "permanent", or an unusable days value). */
function packageDays(variant: Variant): number | null {
  if (!variant?.duration_type || variant.duration_type === "permanent") return null
  if (variant.duration_type === "days" && Number.isInteger(variant.duration_days) && variant.duration_days! > 0) return variant.duration_days!
  return null
}

/** Expiry after a paid single purchase. A days package is added to the current ACTIVE, unexpired access
 *  (renewing early keeps the time left, membership time included) and never shortens permanent access. */
export async function desktopPurchaseExpiry(db: AccessDb, userId: string, productId: string, variant: Variant, now = new Date()): Promise<Date> {
  const days = packageDays(variant)
  if (days === null) return PERMANENT
  const row = await db.user_program_access.findUnique({ where: { user_id_product_id: { user_id: userId, product_id: productId } }, select: { status: true, expires_at: true } })
  if (row && row.status === "ACTIVE" && isPermanent(row.expires_at)) return PERMANENT
  const base = row && row.status === "ACTIVE" && row.expires_at > now ? row.expires_at.getTime() : now.getTime()
  return new Date(Math.min(base + days * DAY, PERMANENT.getTime()))
}

/**
 * The order has just been refunded/revoked/cancelled (its status is already written, in this transaction).
 * Access is recomputed from the buyer's other orders that still grant this game (other single purchases,
 * membership games, event prizes): the latest of them wins, none left = REVOKED. Time added outside orders
 * (admin desktop grants, points) is not restored automatically.
 */
export async function reverseDesktopOrderInTransaction(tx: Prisma.TransactionClient, order: { id: string; user_id: string | null; product_id: string }, now = new Date()): Promise<boolean> {
  if (!order.user_id) return false
  // Same lock key as membership grants/reversals of this account and game.
  await lockBundleEntitlement(tx, `desktop_program:${order.user_id}:${order.product_id}`)
  await tx.$queryRaw`SELECT id FROM user_program_access WHERE user_id = ${order.user_id}::uuid AND product_id = ${order.product_id}::uuid FOR UPDATE`
  const row = await tx.user_program_access.findUnique({ where: { user_id_product_id: { user_id: order.user_id, product_id: order.product_id } }, select: { status: true } })
  if (!row) return false
  const others = await tx.orders.findMany({
    where: { user_id: order.user_id, product_id: order.product_id, id: { not: order.id }, status: "paid", expires_at: { gt: now },
      OR: [{ whitelist_status: null }, { whitelist_status: { notIn: BUNDLE_BLOCKED_WHITELIST } }] },
    select: { expires_at: true }, take: 1000,
  })
  const best = others.reduce<Date | null>((max, o) => o.expires_at && (!max || o.expires_at > max) ? o.expires_at : max, null)
  await tx.user_program_access.update({
    where: { user_id_product_id: { user_id: order.user_id, product_id: order.product_id } },
    data: best ? { status: "ACTIVE", expires_at: best, updated_at: now } : { status: "REVOKED", updated_at: now },
  })
  return true
}
