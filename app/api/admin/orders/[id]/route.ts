import { recordTikkiesReversal } from "@/lib/integrations/tikkiesReversal"
import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { validateAdmin } from "@/lib/adminAuth"
import { releaseOrderDiscount } from "@/lib/discountCodes"
import { reverseAffiliateEarning } from "@/lib/affiliateEarnings"
import { awardPointsForOrder, reversePointsForOrder } from "@/lib/points"
import { fulfillPaidOrder } from "@/lib/orderFulfillment"
import { reverseBundleInTransaction } from "@/lib/bundleReversal"
import { reverseDesktopOrderInTransaction } from "@/lib/desktopOrderAccess"

const RELEASE_DISCOUNT_STATUSES = new Set(["expired", "cancelled"])

// Closed sets — everything downstream (revenue pages, whitelist checks,
// fulfillment) branches on exact string values, so a typo or ad-hoc status
// would silently fall through every report.
const ALLOWED_STATUSES = new Set(["pending", "paid", "expired", "cancelled", "refunded", "revoked", "disputed", "Admin Buy"])
const ALLOWED_WHITELIST_STATUSES = new Set(["pending", "whitelisted", "expired", "removed", "revoked", "suspended"])

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await validateAdmin(["admin"])
  if (!admin.isValid) return admin.response

  const { id }  = await params
  const body    = await req.json()

  if (body.status && !ALLOWED_STATUSES.has(body.status)) {
    return NextResponse.json({ error: `Invalid status: ${body.status}` }, { status: 400 })
  }
  if (body.whitelist_status && !ALLOWED_WHITELIST_STATUSES.has(body.whitelist_status)) {
    return NextResponse.json({ error: `Invalid whitelist_status: ${body.whitelist_status}` }, { status: 400 })
  }

  // Fetch the order first to check for discounts
  const order = await prisma.orders.findUnique({
    where: { id },
    include: { products: true, product_variants: true }
  })
  
  if (!order) return NextResponse.json({ error: "Order not found" }, { status: 404 })
  if (order.bundle_parent_id) return NextResponse.json({ error: "Manage this game through its bundle purchase" }, { status: 409 })

  if (["refunded", "revoked", "disputed"].includes(body.status)) {
    if (!["roblox_whitelist", "bundle", "desktop_program"].includes(order.products.type)) return NextResponse.json({ error: "Reversal requires a game or bundle order" }, { status: 400 })
    await recordTikkiesReversal(id, body.status, admin.session!.user.id)
    return NextResponse.json({ ok: true })
  }
  if (["refunded", "revoked", "disputed"].includes(order.status) && body.status && body.status !== order.status) return NextResponse.json({ error: "Reversed orders cannot be reopened; grant a new order after review" }, { status: 409 })

  const becomingPaid = body.status === "paid" && order.status !== "paid"
  // A desktop program's right is the buyer's account row: marking it paid runs the normal fulfillment
  // (row, discount quota, commission, points) instead of only flipping the status.
  if (order.products.type === "desktop_program" && becomingPaid) {
    if (["refunded", "revoked", "disputed", "cancelled"].includes(order.status)) return NextResponse.json({ error: "Reversed orders cannot be reopened; grant a new order after review" }, { status: 409 })
    if (!order.user_id) return NextResponse.json({ error: "This order has no store account; grant the program from Desktop › Users" }, { status: 400 })
    await fulfillPaidOrder(id)
    return NextResponse.json({ ok: true })
  }
  if (order.products.type === "bundle") {
    if (body.status === "paid") {
      if (["refunded", "revoked", "disputed", "cancelled", "expired"].includes(order.status)) return NextResponse.json({ error: "Reversed orders cannot be reopened" }, { status: 409 })
      await fulfillPaidOrder(id)
      return NextResponse.json({ ok: true })
    }
    if (body.whitelist_status && !body.status) return NextResponse.json({ error: "Bundle rights follow the purchase status" }, { status: 400 })
    if (body.status && !["cancelled", "expired", "pending"].includes(body.status)) return NextResponse.json({ error: "Unsupported bundle status" }, { status: 400 })
    if (order.status === "paid" && body.status === "pending") return NextResponse.json({ error: "A paid bundle cannot be made pending" }, { status: 409 })
  }
  const shouldIncrementDiscount = becomingPaid && !!(
    order.variant_id &&
    order.products.has_limited_discount &&
    order.product_variants &&
    Number(order.product_variants.discount_pct) > 0 &&
    (order.product_variants.discount_used ?? 0) < (order.product_variants.discount_limit ?? 0)
  )

  // ถ้า admin เปลี่ยน order เป็น expired/cancelled และ order ใช้ discount code อยู่
  // → คืน slot ของ code นั้น (เหมือนกรณี Stripe expired webhook)
  const shouldReleaseCode =
    body.status &&
    RELEASE_DISCOUNT_STATUSES.has(body.status) &&
    !RELEASE_DISCOUNT_STATUSES.has(order.status) &&
    !!order.discount_code_id

  // Cancelling/expiring an order undoes any affiliate commission it earned.
  // reverseAffiliateEarning no-ops when there's no earning, so this is safe on
  // every order; it flags clawback if the commission was already paid out.
  const shouldReverseEarning =
    body.status &&
    RELEASE_DISCOUNT_STATUSES.has(body.status) &&
    !RELEASE_DISCOUNT_STATUSES.has(order.status)

  const result = await prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM orders WHERE id = ${id}::uuid FOR UPDATE`
    if (order.products.type === "bundle") {
      const locked = await tx.orders.findUnique({ where: { id }, select: { status: true } })
      // Payment/refund may have completed while this operator request waited.
      if (!locked || locked.status !== order.status) return null
    }
    if (shouldReleaseCode) {
      await releaseOrderDiscount(tx, id)
    }
    if (shouldReverseEarning) {
      if (order.products.type === "bundle") await reverseBundleInTransaction(tx, id, "revoked")
      await reverseAffiliateEarning(tx, id)
      // ยกเลิก/หมดอายุหลังจ่ายแล้ว → หัก AC Points ที่เคยให้คืน (no-op ถ้าไม่เคยได้)
      await reversePointsForOrder(id, tx)
    }

    const updatedOrder = await tx.orders.update({
      where: { id, ...(body.status ? { status: { notIn: ["refunded", "revoked", "disputed"] } } : {}) },
      data: {
        ...(body.whitelist_status && { whitelist_status: body.whitelist_status }),
        ...(body.status           && { status: body.status }),
        // A paid order without paid_at appears in status-based totals but
        // vanishes from every time-series chart (they all filter/bucket on
        // paid_at) — stamp it when the admin flips an order to paid.
        ...(becomingPaid && !order.paid_at && { paid_at: new Date() }),
        ...(body.whitelist_status === "whitelisted" && { fulfilled_at: new Date() }),
        updated_at: new Date(),
      },
    })

    if (order.products.type === "desktop_program" && order.status === "paid" && shouldReverseEarning) {
      await reverseDesktopOrderInTransaction(tx, { id, user_id: order.user_id, product_id: order.product_id })
    }

    if (shouldIncrementDiscount) {
      await tx.product_variants.update({
        where: { id: order.variant_id! },
        data: { discount_used: { increment: 1 } }
      })
    }

    return updatedOrder
  })

  // แอดมินเปลี่ยนเป็น paid เอง → ให้ AC Points เหมือนจ่ายผ่านระบบ (best-effort)
  if (!result) return NextResponse.json({ error: "Order changed while updating; refresh before retrying" }, { status: 409 })
  if (becomingPaid) await awardPointsForOrder(id)

  return NextResponse.json({ ...result, amount: Number(result.amount) })
}
