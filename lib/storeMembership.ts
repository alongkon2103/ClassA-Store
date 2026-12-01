import { prisma } from './prisma'
import { buildBundleCatalog } from './bundleCatalog'

/** Only advertise membership on games actually included in the current public offer. */
export async function readStoreMembership() {
  const rows = await prisma.products.findMany({
    where: { is_active: true, OR: [{ type: 'bundle', slug: 'ac-games-membership' }, { type: { in: ['roblox_whitelist', 'desktop_program'] } }], AND: [{ OR: [{ is_consignment: false }, { is_consignment: null }] }] },
    include: { product_images: { orderBy: { sort_order: 'asc' } }, product_variants: { where: { is_active: true }, orderBy: { sort_order: 'asc' } } },
    orderBy: [{ display_order: 'asc' }, { created_at: 'desc' }],
  })
  return buildBundleCatalog(rows.filter(row => row.slug === 'ac-games-membership'), rows).find(bundle => bundle.bundle_includes_tikkies) ?? null
}
