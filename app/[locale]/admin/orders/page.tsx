import { requireAdminPage } from "@/lib/adminAuth"
import { prisma } from "@/lib/prisma"
import AdminOrdersClient from "./AdminOrdersClient"
import { primarySaleWhere, adminBundleChildren, readBundleOrderDetails } from "@/lib/orderSales"

export const dynamic = "force-dynamic"

export default async function AdminOrdersPage() {
  await requireAdminPage(["admin", "partnership"])
  const orders = await prisma.orders.findMany({
    where: {
      ...primarySaleWhere,
      status: "paid",
    },
    orderBy: { created_at: "desc" },
    include: {
      users:            { select: { username: true, avatar: true, email: true } },
      products:         { select: { name_en: true, name_th: true, type: true } },
      product_variants: { select: { label_en: true, label_th: true } },
      recorded_by:      { select: { username: true, avatar: true } },
      bundle_children: adminBundleChildren,
    },
  })

  return (
    <AdminOrdersClient
      orders={orders.map((o) => ({
        ...o,
        bundleDetails: readBundleOrderDetails(o),
        amount:          Number(o.amount),
        discount_amount: o.discount_amount === null ? null : Number(o.discount_amount),
        expected_amount: o.expected_amount === null ? null : Number(o.expected_amount),
        goods_amount: o.goods_amount === null ? null : Number(o.goods_amount),
        created_at:      o.created_at?.toISOString() ?? null,
        paid_at:         o.paid_at?.toISOString()    ?? null,
      }))}
    />
  )
}
