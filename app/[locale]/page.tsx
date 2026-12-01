// Keep the original homepage in LegacyHomePage.tsx for a future switch back.
// Render the membership storefront here without changing the visitor's URL.
export const dynamic = "force-dynamic"

export { default, generateMetadata } from "./bundles/page"
