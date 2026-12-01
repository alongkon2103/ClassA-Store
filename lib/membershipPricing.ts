import { formatDisplayMoney, validUsdRate } from './displayCurrency'

type MembershipProduct = { slug?: string; type?: string }
type MembershipVariant = { duration_type?: string | null; duration_days?: number | null; variant_type?: string | null }

export const MEMBERSHIP_USD_PRICE = 19

export function isMonthlyGameVariant(variant: MembershipVariant) {
  return variant.variant_type !== 'premium' && variant.duration_type !== 'permanent' && variant.duration_days === 30
}

export function isBoundMembershipQuote(user: { provider?: string; checkoutOffer?: unknown }, fromStore = false) {
  return user.provider === 'tikkies-checkout' || Boolean(user.checkoutOffer && !fromStore)
}

/** Website offer only. Existing signed Tikkies offers retain their quoted THB price. */
export function usesFixedMembershipUsd(product: MembershipProduct, variant: MembershipVariant | null | undefined, locale: string, quotedOffer = false) {
  return locale === 'en' && !quotedOffer && product.type === 'bundle' && product.slug === 'ac-games-membership' && variant?.duration_type === 'days' && variant.duration_days === 30
}

/** The server resolves this itself; clients never supply the authoritative rate/amount. */
export function membershipBasePriceThb(originalThb: number, product: MembershipProduct, variant: MembershipVariant | null | undefined, locale: string, rate?: number | null, quotedOffer = false) {
  if (!usesFixedMembershipUsd(product, variant, locale, quotedOffer)) return originalThb
  if (!validUsdRate(rate)) throw new Error('Membership exchange rate unavailable')
  return Math.round(MEMBERSHIP_USD_PRICE / rate * 100) / 100
}

export function membershipPriceLabel(originalThb: number, product: MembershipProduct, variant: MembershipVariant | null | undefined, locale: string, rate?: number | null, quotedOffer = false) {
  return usesFixedMembershipUsd(product, variant, locale, quotedOffer) ? `$${MEMBERSHIP_USD_PRICE}` : formatDisplayMoney(originalThb, locale, rate)
}
