import type { Prisma } from '@prisma/client'
import { parseBundleSnapshot, type BundleSnapshot } from './bundles'

/** Entitlement children are not sales. Real standalone zero-value orders remain. */
export const primarySaleWhere = {
  bundle_parent_id: null,
  order_type: { notIn: ['TRIAL', 'BUNDLE_GAME'] },
} satisfies Prisma.ordersWhereInput

export const adminBundleChildren = {
  orderBy: [{ created_at: 'asc' }, { id: 'asc' }],
  select: {
    id: true, product_id: true, status: true, whitelist_status: true,
    whitelisted_username: true, expires_at: true,
    products: { select: { name_th: true, name_en: true, type: true } },
  },
} satisfies Prisma.orders$bundle_childrenArgs

export type BundleOrderGame = {
  id: string; productId: string; nameTh: string; nameEn: string; type: string;
  status: string; whitelistStatus: string | null; username: string | null;
  expiresAt: string | null; pendingAccount: boolean;
}
export type BundleOrderDetailsData = {
  games: BundleOrderGame[]; includesTikkies: boolean; expiresAt: string | null;
}
type Child = {
  id: string; product_id: string; status: string; whitelist_status: string | null;
  whitelisted_username: string | null; expires_at: Date | string | null;
  products: { name_th: string; name_en: string; type: string };
}
function iso(value: Date | string | null | undefined) {
  if (!value) return null
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? date.toISOString() : null
}

/** Read-only display model: actual children include games added after purchase.
 * Frozen missing games explain pending account-bound grants; never grant access. */
export function readBundleOrderDetails(order: {
  order_type?: string; products?: { type?: string } | null; bundle_snapshot?: unknown;
  expires_at?: Date | string | null; bundle_children?: readonly Child[]; user_id?: string | null;
}): BundleOrderDetailsData | null {
  const children = order.bundle_children ?? []
  if (order.order_type !== 'BUNDLE' && order.products?.type !== 'bundle' && !children.length) return null
  let terms: BundleSnapshot | null = null
  try { terms = parseBundleSnapshot(order.bundle_snapshot) } catch { /* Actual child records remain readable for legacy terms. */ }
  const games = new Map<string, BundleOrderGame>()
  for (const item of terms?.items ?? []) games.set(item.productId, {
    id: 'pending-' + item.productId, productId: item.productId, nameTh: item.nameTh, nameEn: item.nameEn,
    type: item.type, status: 'pending', whitelistStatus: 'pending', username: null,
    expiresAt: iso(order.expires_at), pendingAccount: item.type === 'desktop_program' && order.user_id === null,
  })
  for (const child of children) games.set(child.product_id, {
    id: child.id, productId: child.product_id, nameTh: child.products.name_th, nameEn: child.products.name_en,
    type: child.products.type, status: child.status, whitelistStatus: child.whitelist_status,
    username: child.whitelisted_username, expiresAt: iso(child.expires_at), pendingAccount: false,
  })
  return { games: [...games.values()], includesTikkies: terms?.tikkiesMembership === true, expiresAt: iso(order.expires_at) }
}

/** Rank on filtered sale counts, rather than unfiltered relation counts. */
export async function readTopSellingProducts(db: Pick<Prisma.TransactionClient, 'orders' | 'products'>) {
  const groups = await db.orders.groupBy({
    by: ['product_id'], where: { ...primarySaleWhere, status: 'paid', products: { is_active: true } },
    _count: { _all: true }, orderBy: [{ _count: { product_id: 'desc' } }, { product_id: 'asc' }], take: 5,
  })
  if (!groups.length) return []
  const products = await db.products.findMany({ where: { id: { in: groups.map(group => group.product_id) } }, select: { id: true, slug: true, name_th: true, name_en: true } })
  const byId = new Map(products.map(product => [product.id, product]))
  return groups.flatMap(group => { const product = byId.get(group.product_id); return product ? [{ ...product, _count: { orders: group._count._all } }] : [] })
}
