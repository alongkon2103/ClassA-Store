import { matchesBundleStripePayment } from "@/lib/bundlePayment"
import { recordTikkiesReversal } from "@/lib/integrations/tikkiesReversal"
import { desktopPurchaseExpiry } from "@/lib/desktopOrderAccess"
// app/api/webhook/route.ts

import { resolveTikkiesBinding } from "@/lib/integrations/tikkiesRoblox"
import Stripe from "stripe"
import { headers } from "next/headers"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { releaseOrderDiscount } from "@/lib/discountCodes"
import { prepareAffiliateEarning, reverseAffiliateEarning } from "@/lib/affiliateEarnings"
import { awardPointsForOrder } from "@/lib/points"
import { fetchStripeCardCountry } from "@/lib/stripeCardCountry"
import { notify } from "@/lib/notifications"
import { fulfillPaidOrder } from "@/lib/orderFulfillment"
import { NextRequest } from "next/server"

export const runtime = "nodejs"

const stripe         = new Stripe(process.env.STRIPE_SECRET_KEY!)
const endpointSecret = process.env.STRIPE_WEBHOOK_SECRET!

// Sentinel for "permanent" variants — column is NOT NULL so we can't use null.
// The whitelist check uses (expires_at.getFullYear() > now+50) to detect permanent.
const PERMANENT_EXPIRES_AT = new Date("9999-12-31T00:00:00.000Z")

function computeExpiresAt(variant: { duration_type?: string | null; duration_days?: number | null } | null | undefined): Date {
  if (!variant?.duration_type || variant.duration_type === "permanent") {
    return PERMANENT_EXPIRES_AT
  }
  if (variant.duration_type === "days" && variant.duration_days) {
    return new Date(Date.now() + variant.duration_days * 24 * 60 * 60 * 1000)
  }
  // Unknown duration_type (e.g. premium add-on variants without duration) → permanent
  return PERMANENT_EXPIRES_AT
}

export async function POST(req: NextRequest) {
  const body        = await req.text()
  const headersList = await headers()
  const sig         = headersList.get("stripe-signature")

  if (!sig) return new Response("No signature", { status: 400 })

  let event: Stripe.Event
  try {
    event = stripe.webhooks.constructEvent(body, sig, endpointSecret)
  } catch (err: unknown) {
    console.error("Webhook error:", (err as Error).message)
    return new Response(`Webhook Error: ${(err as Error).message}`, { status: 400 })
  }

  if (event.type === "charge.refunded" || event.type === "charge.dispute.created") {
    const object = event.data.object as Stripe.Charge | Stripe.Dispute
    const intent = typeof object.payment_intent === "string" ? object.payment_intent : object.payment_intent?.id
    if (event.type === "charge.refunded" && !(object as Stripe.Charge).amount_refunded) return new Response("ok")
    if (intent) {
      let order = await prisma.orders.findUnique({ where: { stripe_payment_intent: intent }, select: { id: true } })
      if (!order) {
        // Refund may arrive before checkout.session.completed; the verified gateway session links it to the stored order.
        const sessions = await stripe.checkout.sessions.list({ payment_intent: intent, limit: 100 })
        const onlyAddons = sessions.data.length > 0 && sessions.data.every(s => s.metadata?.isUpgrade === "true" || s.metadata?.paymentType === "premium_addon")
        if (onlyAddons) return new Response("ok")
        for (const session of sessions.data) {
          if (session.metadata?.isUpgrade === "true" || session.metadata?.paymentType === "premium_addon") continue
          order = await prisma.orders.findUnique({ where: { stripe_session_id: session.id }, select: { id: true } })
          if (order) break
        }
      }
      if (!order) return new Response("Order association pending", { status: 503 })
      await recordTikkiesReversal(order.id, event.type === "charge.refunded" ? "refunded" : "disputed")
    }
    return new Response("ok")
  }

  // ─────────────────────────────────────────────
  // PAYMENT SUCCESS
  // ─────────────────────────────────────────────
  if (event.type === "checkout.session.completed") {
    const session   = event.data.object as Stripe.Checkout.Session
    const orderId   = session.metadata?.orderId
    const productId = session.metadata?.productId

    if (!orderId || !productId) return new Response("Missing metadata", { status: 200 })
    if (session.payment_status !== "paid") return new Response("ok")

    const order = await prisma.orders.findUnique({
      where: { id: orderId },
      include: {
        products:         true,
        product_variants: true,
        users: {
          include: { accounts: true },
        },
      },
    })

    if (!order) return new Response("ok")
    if (order.bundle_parent_id) return new Response("ok")
    if (order.products.type === "bundle") {
      if (!matchesBundleStripePayment(order, session)) return new Response("Invalid membership payment", { status: 400 })
      if (session.metadata?.isUpgrade === "true") return new Response("Invalid bundle upgrade", { status: 400 })
      await prisma.orders.updateMany({
        where: { id: order.id, status: { notIn: ["refunded", "revoked", "cancelled", "disputed", "expired"] } },
        data: { stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : null },
      })
      await fulfillPaidOrder(order.id)
      return new Response("ok")
    }
    if (["refunded", "revoked", "cancelled", "disputed"].includes(order.status)) return new Response("ok")
    const robloxBinding = order?.products.type === "roblox_whitelist" ? await resolveTikkiesBinding(order.whitelisted_username, order) : {}
    // Stripe webhook always operates on real customer orders — user_id is always
    // set (manual admin-recorded orders never enter Stripe). Narrow the type so
    // downstream code can treat order.user_id and order.users as non-null.
    if (!order.user_id || !order.users) {
      console.error("Stripe webhook saw an order without a user — ignoring", order.id)
      return new Response("ok")
    }

    const isUpgrade     = session.metadata?.isUpgrade === "true"
    const isPremium     = session.metadata?.isPremium === "true"
    const paidAmount    = session.amount_total ? session.amount_total / 100 : 0
    const paymentMethod = session.payment_method_types?.[0] ?? "unknown"

    // ─────────────────────────────────────────────
    // UPGRADE FLOW
    // ─────────────────────────────────────────────
    if (isUpgrade) {
      // ดึง record เดิมเพื่อคง expires_at ไว้
      const existing = await prisma.user_whitelist_access.findUnique({
        where: {
          ign_product_id: {                              // ✅ แก้จาก user_id_product_id
            ign:        order.whitelisted_username || "unknown",
            product_id: order.product_id,
          },
        },
      })

      // Preserve existing expiry on upgrade; if no prior record (edge case), derive from variant.
      const expiresAt = existing?.expires_at ?? computeExpiresAt(order.product_variants)

      await prisma.$transaction([
        // 1. mark order เป็น premium
        prisma.orders.update({
          where: { id: orderId, status: { notIn: ["refunded", "revoked", "cancelled", "disputed"] } },
          data:  { ...robloxBinding, is_premium_order: true },
        }),

        // 2. upsert access record
        prisma.user_whitelist_access.upsert({
          where: {
            ign_product_id: {                            // ✅ แก้จาก user_id_product_id
              ign:        order.whitelisted_username || "unknown",
              product_id: order.product_id,
            },
          },
          create: {
            ign:        order.whitelisted_username || "unknown", // ✅ แก้จาก user_id
            product_id: order.product_id,
            is_premium: true,
            expires_at: expiresAt,
          },
          update: {
            is_premium: true,
            updated_at: new Date(),
          },
        }),

        // 3. บันทึกประวัติ upgrade
        prisma.premium_upgrades.create({
          data: {
            order_id:          orderId,
            user_id:           order.user_id,
            product_id:        order.product_id,
            amount:            paidAmount,
            payment_method:    paymentMethod,
            stripe_session_id: session.id,
          },
        }),
      ])

      return new Response("ok")
    }

    // ─────────────────────────────────────────────
    // NORMAL FLOW
    // ─────────────────────────────────────────────
    if (["paid", "refunded", "revoked", "cancelled", "disputed"].includes(order.status)) return new Response("ok")

    // Permanent variants → year 9999; otherwise paid_at + duration_days.
    // Desktop programs: a days package extends the buyer's current access instead of overwriting it.
    const expiresAt = order.products.type === "desktop_program"
      ? await desktopPurchaseExpiry(prisma, order.user_id, order.product_id, order.product_variants)
      : computeExpiresAt(order.product_variants)

    // Check if we should increment discount_used
    const shouldIncrementDiscount = !!(
      order.variant_id &&
      order.products.has_limited_discount &&
      order.product_variants &&
      Number(order.product_variants.discount_pct) > 0 &&
      (order.product_variants.discount_used ?? 0) < (order.product_variants.discount_limit ?? 0)
    )

    // Affiliate commission (frozen) — Stripe fulfils inline here rather than via
    // fulfillPaidOrder, so the capture must live in this path too or every card/
    // promptpay sale would miss its commission. Added to the paid txn = atomic.
    const earning = await prepareAffiliateEarning(order)

    // Issuing country of the card (best-effort, null for PromptPay) — stored so
    // we can compute the real Stripe fee tier per order later.
    const cardCountry = await fetchStripeCardCountry(stripe, {
      sessionId: session.id,
      paymentIntentId: typeof session.payment_intent === "string" ? session.payment_intent : null,
    })

    // Entitlement write branches on product type (mirrors lib/orderFulfillment):
    //   desktop_program → user_program_access keyed by the buyer (user_id), which
    //                     is what the desktop app checks via /api/desktop/me
    //   everything else → user_whitelist_access keyed by ign (Roblox etc.)
    // Before this branch existed, desktop buyers landed in user_whitelist_access
    // (ign = email) and the program never saw their entitlement.
    const isDesktop = order.products.type === "desktop_program"
    const entitlementOp: Prisma.PrismaPromise<unknown> = isDesktop
      ? prisma.user_program_access.upsert({
          where:  { user_id_product_id: { user_id: order.user_id, product_id: order.product_id } },
          create: { user_id: order.user_id, product_id: order.product_id, expires_at: expiresAt, status: "ACTIVE" },
          update: { expires_at: expiresAt, status: "ACTIVE", updated_at: new Date() },
        })
      : prisma.user_whitelist_access.upsert({
          where:  { ign_product_id: { ign: order.whitelisted_username || "unknown", product_id: order.product_id } },
          create: { ign: order.whitelisted_username || "unknown", product_id: order.product_id, is_premium: isPremium, expires_at: expiresAt },
          update: { product_id: order.product_id, is_premium: isPremium, expires_at: expiresAt, updated_at: new Date() },
        })

    const ops: Prisma.PrismaPromise<unknown>[] = [
      // 1. update order
      prisma.orders.update({
        where: { id: orderId, status: { notIn: ["paid", "refunded", "revoked", "cancelled", "disputed"] } },
        data: {
          stripe_payment_intent: typeof session.payment_intent === "string" ? session.payment_intent : null,
          ...robloxBinding,
          status:           "paid",
          paid_at:          new Date(),
          card_country:     cardCountry,
          // Overwrite the Stripe-session expiry (set at checkout, ~30–60 min)
          // with the actual subscription expiry. Without this, paid orders look
          // expired within an hour and disappear from the active orders list.
          expires_at:       expiresAt,
          whitelist_status: "whitelisted",
          is_premium_order: isPremium,
        },
      }),

      // 2. grant the entitlement (table depends on product type — see above)
      entitlementOp,

      // 3. Increment discount quota if applicable
      ...(shouldIncrementDiscount ? [
        prisma.product_variants.update({
          where: { id: order.variant_id! },
          data: { discount_used: { increment: 1 } }
        })
      ] : []),

      // 4. Freeze affiliate commission if this order carries an affiliate code
      ...(earning ? [prisma.affiliate_earnings.create({ data: earning })] : [])
    ]
    await prisma.$transaction(ops)

    // AC Points: ให้แต้มจากราคาเกม (ไม่รวมค่าธรรมเนียม) หลัง commit — best-effort, ทำซ้ำได้ไม่ให้ซ้ำ
    await awardPointsForOrder(orderId)

    // Notify the affiliate of the new commission (best-effort, after commit).
    if (earning) {
      await notify({
        userId: earning.affiliate_user_id,
        type: "commission_earned",
        data: { amount: Number(earning.commission_amount) },
        link: "/affiliate",
      })
    }

    // ─────────────────────────────────────────────
    // DISCORD ROLE
    // ─────────────────────────────────────────────
    const discordAccount = order.users.accounts.find((a) => a.provider === "discord")
    const discordUserId  = discordAccount?.provider_account_id
    const roleId         = order.products.discord_role_id
    const guildId        = order.products.discord_guild_id

    if (discordUserId && roleId) {
      try {
        const botResponse = await fetch("http://localhost:3700/assignrole", {
          method:  "POST",
          headers: {
            "Content-Type": "application/json",
            "x-api-key":    process.env.API_ASSIGN_ROLE_KEY!,
          },
          body: JSON.stringify({ userId: discordUserId, roleId, guildId }),
        })
        if (!botResponse.ok) {
          console.error("Bot API returned error status:", botResponse.status)
        }
      } catch (error) {
        console.error("Could not connect to Discord Bot API:", error)
      }
    }
  }

  // ─────────────────────────────────────────────
  // EXPIRED
  // ─────────────────────────────────────────────
  if (event.type === "checkout.session.expired") {
    const session     = event.data.object as Stripe.Checkout.Session
    const orderId     = session.metadata?.orderId
    const isUpgrade   = session.metadata?.isUpgrade === "true"
    const paymentType = session.metadata?.paymentType

    // ==================================================
    // PREMIUM UPGRADE EXPIRED
    // ==================================================
    if (isUpgrade || paymentType === "premium_addon") {
      if (session.id) {
        await prisma.premium_upgrades.updateMany({
          where: { stripe_session_id: session.id },
          data:  { status: "expired" },
        })
      }
      return new Response("ok")
    }

    // ==================================================
    // NORMAL ORDER EXPIRED
    // ==================================================
    if (orderId) {
      const order = await prisma.orders.findUnique({
        where:  { id: orderId },
        select: { status: true, discount_code_id: true },
      })

      if (order?.status === "pending") {
        // ทำ 2 อย่างใน txn เดียว: mark expired + คืน slot ของ discount code (ถ้ามี)
        // เพื่อไม่ให้ slot ค้างถาวรจาก order ที่ user ทิ้ง
        await prisma.$transaction(async (tx) => {
          if (order.discount_code_id) {
            await releaseOrderDiscount(tx, orderId)
          }
          await tx.orders.update({
            where: { id: orderId, status: "pending" },
            data: { status: "expired" },
          })
        })
      }
    }
  }

  return new Response("ok")
}
