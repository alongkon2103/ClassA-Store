type ShopVariant = { price: unknown; discounted_price?: unknown; variant_type?: string | null; is_active?: boolean | null }

/** Addons cannot be purchased alone; a membership-only card has its own offer. */
export function standaloneShopVariants<T extends ShopVariant>(variants: T[] | null | undefined, membershipOnly = false): T[] {
  return membershipOnly ? [] : (variants ?? []).filter(v => v.is_active !== false && v.variant_type !== 'premium')
}

export function shopStartingPrice(item: { price?: unknown; product_variants?: ShopVariant[]; membership_only?: boolean }): number {
  const prices = standaloneShopVariants(item.product_variants, item.membership_only).map(v => Number(v.discounted_price ?? v.price)).filter(price => Number.isFinite(price) && price >= 0)
  return prices.length ? Math.min(...prices) : Number(item.price ?? 0)
}
