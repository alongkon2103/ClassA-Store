import {resolveTikkiesCustomer} from './tikkiesCustomer'
import {parseIdentities,type Identity} from './tikkies'
import type { Prisma } from "@prisma/client"
import { TikkiesError } from "./tikkies"
import { getBasePlugin, buildWatermarkedJar, signDownload } from "../desktopPlugin"
import { signLicence } from "../desktopLicence"
import { claimTikkiesDevice, readTikkiesDevice } from "./tikkiesDevice"
import { MINECRAFT_PROGRAMS, isMinecraftProgram, licenceProgramFor } from "../minecraftPrograms"
import { comingSoonProductIds, isGameTester } from "./tikkiesPrograms"

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
// A coming soon game (inactive, its id in TIKKIES_COMING_SOON_PRODUCT_IDS) is played by the testers in
// TIKKIES_TESTER_EMAILS only, on a one-day pass like the Godot programs (lib/integrations/tikkiesPrograms.ts).
const PREVIEW_MS = 24 * 3600 * 1000
export type MinecraftRequest = { email: string; productId: string; machineId: string;identities?:Identity[] }

export function parseMinecraftRequest(body: unknown): MinecraftRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new TikkiesError("invalid_input", 400)
  const row = body as Record<string, unknown>
  if (Object.keys(row).some(key => !["email", "productId", "machineId","identities"].includes(key)) ||
      typeof row.email !== "string" || row.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) ||
      typeof row.productId !== "string" || !UUID.test(row.productId) ||
      typeof row.machineId !== "string" || !/^[A-Za-z0-9._:-]{8,256}$/.test(row.machineId)) throw new TikkiesError("invalid_input", 400)
  return { email: row.email.trim().toLowerCase(), productId: row.productId, machineId: row.machineId,...(row.identities===undefined?{}:{identities:parseIdentities({identities:row.identities})}) }
}

/** Called within a DB transaction. A failed entitlement/signing/build rolls back a new HWID binding. */
export async function issueTikkiesMinecraft(db: Prisma.TransactionClient, input: MinecraftRequest, now: Date, origin: string) {
  let store: URL
  try {
    store = new URL(origin)
    if (store.protocol !== "https:" || store.pathname !== "/" || store.username || store.password || store.port || store.search || store.hash || !process.env.NEXTAUTH_SECRET) throw new Error()
  } catch { throw new TikkiesError("minecraft_not_configured", 503) }
  const customer=await resolveTikkiesCustomer(db,input.email,input.identities)
  if (!customer) throw new TikkiesError("game_not_owned", 403)
  if (customer.nativeStatus === "KICKED") throw new TikkiesError("account_blocked", 403)
  const select = { id: true, program_key: true, name_en: true, name_th: true } as const
  let product = await db.products.findFirst({ where: { id: input.productId, type: "desktop_program", is_active: true }, select })
  let preview = false
  if (!product && comingSoonProductIds().has(input.productId.toLowerCase()) && isGameTester(customer, input.identities)) {
    product = await db.products.findFirst({ where: { id: input.productId, type: "desktop_program", is_active: false }, select })
    preview = !!product
  }
  if (!product) throw new TikkiesError("game_not_found", 404)
  const key = product.program_key
  if (!isMinecraftProgram(key)) throw new TikkiesError("minecraft_not_supported", 409)
  const program = MINECRAFT_PROGRAMS[key]
  const entitlement = await db.user_program_access.findUnique({ where: { user_id_product_id: { user_id: customer.id, product_id: product.id } }, select: { status: true, expires_at: true } })
  let expiry: Date
  if (preview && !(entitlement?.status === "ACTIVE" && entitlement.expires_at.getTime() > now.getTime() + 1000)) expiry = new Date(now.getTime() + PREVIEW_MS)
  else {
    if (!entitlement || entitlement.status !== "ACTIVE") throw new TikkiesError("game_not_owned", 403)
    if (entitlement.expires_at.getTime() <= now.getTime() + 1000) throw new TikkiesError("game_access_expired", 403)
    expiry = entitlement.expires_at
  }
  // Same Tikkies PC binding as the Godot programs (users.tikkies_hwid), apart from the store Desktop Program's users.hwid.
  const bound = await readTikkiesDevice(db, customer.id)
  if (bound !== null && bound !== input.machineId) throw new TikkiesError("minecraft_device_mismatch", 409)

  const meta = getBasePlugin(key)
  if (!meta || !/^[A-Za-z0-9._+-]{1,100}$/.test(meta.version)) throw new TikkiesError("minecraft_plugin_unavailable", 503)
  // The spec stored when this version was uploaded (lib/desktopPlugin.ts saveBasePlugin) must still be its own.
  const spec = program.spec ? meta.spec : undefined
  if (program.spec && (!spec || spec.programKey !== key || spec.version !== meta.version)) throw new TikkiesError("minecraft_plugin_unavailable", 503)
  const licence = signLicence(customer.id, expiry, now, licenceProgramFor(key))
  const built = buildWatermarkedJar(key, customer.id, customer.email)
  if (!built || built.buffer.length < 1 || built.buffer.length > 64 * 1024 * 1024) throw new TikkiesError("minecraft_plugin_unavailable", 503)

  if (bound === null) await claimTikkiesDevice(db, customer.id, input.machineId, "minecraft")
  const { exp, sig } = signDownload(customer.id, key, meta.version)
  const url = new URL("/api/desktop/plugin/download", store)
  url.search = new URLSearchParams({ program: key, account: customer.id, v: meta.version, exp: String(exp), sig }).toString()
  return {
    schemaVersion: 1, gameId: product.id, name: (product.name_th || product.name_en).slice(0, 300), programKey: key,
    server: { ...program.server }, plugin: { version: meta.version, sha256: built.sha256, size: built.buffer.length, url: url.href },
    licence: { token: licence.token, notAfter: licence.notAfter, account: customer.id },
    expiresAt: expiry.getUTCFullYear() >= 9000 ? null : expiry.toISOString(),
    // the plugin's tikkies-spec.json (events, settings, default Actions) for programs that ship one
    ...(spec ? { spec } : {}),
  }
}
