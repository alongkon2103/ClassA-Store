import TikkiesMapping from "@/components/admin/products/TikkiesMapping"
// app/admin/products/[id]/page.tsx
import { prisma } from "@/lib/prisma"
import { notFound } from "next/navigation"
import ProductForm from "@/components/admin/products/ProductForm"
import { setRequestLocale } from "next-intl/server"
import { requireAdminPage } from "@/lib/adminAuth"
import { isSpecProgram } from "@/lib/integrations/godotCatalog"

export default async function EditProductPage({
  params, searchParams
}: {
  params: Promise<{ id: string, locale: string }>
  searchParams: Promise<{ tab?: string }>
}) {
  const session = await requireAdminPage(["admin", "partnership"])
  const { id, locale } = await params
  const { tab } = await searchParams
  setRequestLocale(locale)

  const product = await prisma.products.findUnique({
    where: { id },
    include: {
      product_variants: { orderBy: { sort_order: "asc" } },
      product_images: { orderBy: { sort_order: "asc" } },
      product_videos: { orderBy: { sort_order: "asc" } },
      product_gifts: { orderBy: { sort_order: "asc" } },
      product_presets: { orderBy: [{ sort_order: { sort: "asc", nulls: "last" } }, { created_at: { sort: "asc", nulls: "last" } }, { id: "asc" }] },
      product_functions: { orderBy: { sort_order: "asc" } },
      product_features: { orderBy: { sort_order: "asc" } },
      product_consignments: { orderBy: { created_at: "asc" } },
      product_shares: { include: { partners: true } },
    },
  })
  if (!product) notFound()
  if (product.type === "bundle" && session.user.role !== "admin") notFound()
  // Partnership edits only their own products (same rule as /api/admin/products/[id])
  if (session.user.role === "partnership" && product.created_by_id !== session.user.id) notFound()

  const gifts = await prisma.gifts.findMany({
    orderBy: { sort_order: "asc" }
  })

  const allPartners = await prisma.partners.findMany({
    orderBy: { name: "asc" }
  })

  const safe = {
    ...product,
    price: Number(product.price),
    commission_pct: Number(product.commission_pct ?? 0),
    product_consignments: product.product_consignments.map(c => ({
      ...c,
      payout_share: Number(c.payout_share)
    })),
    product_shares: product.product_shares.map(s => ({
      ...s,
      share_pct: Number(s.share_pct)
    })),
    product_variants: product.product_variants.map((v) => ({ 
      ...v, 
      price: Number(v.price),
      premium_addon_price: Number(v.premium_addon_price ?? 0),
      discount_pct: Number(v.discount_pct ?? 0)
    })),
    // a Godot PC game (program registry) or a Minecraft plugin with a spec (AC Diamond): its defaults tab
    // lists the published game's own events
    godot_program: product.type === "desktop_program" && isSpecProgram(product.program_key),
  }

  return <ProductForm mode="edit" product={safe} allGifts={gifts} allPartners={allPartners} initialTab={tab}
    integrationPanel={session.user.role === "admin" && product.type === "roblox_whitelist" ? <TikkiesMapping productId={product.id} universeId={product.roblox_universe_id} placeIds={product.roblox_place_ids} /> : undefined} />
}
