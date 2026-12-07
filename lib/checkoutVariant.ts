// The package a single-game checkout charges for. A non-bundle sale must name one of the product's
// active, normal packages: an unknown or disabled variantId used to fall back to products.price, and
// fulfillment then granted permanent access (no variant = permanent) at that base price.
// Bundles keep their own validation (prepareBundleCheckout -> freezeBundle).
type CheckoutVariant = { id: string; is_active: boolean | null; variant_type: string | null }

export const VARIANT_UNAVAILABLE = { error: "Package not available", errorCode: "VARIANT_UNAVAILABLE" } as const

/** undefined = bundle without a matching package (bundle code decides); null = refuse the sale. */
export function checkoutVariant<V extends CheckoutVariant>(product: { type: string; product_variants: V[] }, variantId: unknown): V | null | undefined {
  const variant = typeof variantId === "string" ? product.product_variants.find(v => v.id === variantId) : undefined
  if (product.type === "bundle") return variant
  if (!variant || variant.is_active !== true || (variant.variant_type && variant.variant_type !== "normal")) return null
  return variant
}
