// Engine-based desktop programs for Tikkies (Godot games, e.g. Golf Vacuum Live).
//
// * A program is a `desktop_program` product whose program_key is in PROGRAMS below.
// * Access: an ACTIVE user_program_access row (bought on its own) OR, when the key is listed in
//   TIKKIES_MEMBERSHIP_PROGRAM_KEYS, any active Tikkies membership (readTikkiesMembership).
//   A membership game is never sold on its own, so its product stays is_active=false (hidden from the
//   store pages) and is listed in Tikkies when either:
//     - its product id is in TIKKIES_COMING_SOON_PRODUCT_IDS: "coming soon", listed to and played by the
//       testers in TIKKIES_TESTER_EMAILS only (isGameTester; nobody else sees it), or
//     - its program_key is in TIKKIES_MEMBERSHIP_PROGRAM_KEYS: released, owned by every active member.
//   Coming soon wins while both are set.
// * Files are served from DESKTOP_PROGRAM_DIR/<program_key>/<version>/ (outside public/), listed
//   in meta.json with their sha256/size, via short-lived HMAC-signed URLs bound to the account.
// * The manifest carries two licences: the Ed25519 desktop licence (same as the Minecraft program)
//   and an RSA-SHA256 "gameLicence" the Godot game verifies itself (Godot's Crypto has RSA).
import crypto from "node:crypto"
import fs from "node:fs"
import path from "node:path"
import type { Prisma } from "@prisma/client"
import { TikkiesError, parseIdentities, type Identity } from "./tikkies"
import { resolveTikkiesCustomer } from "./tikkiesCustomer"
import { readTikkiesMembership } from "./tikkiesMembership"
import { signLicence, LICENCE_MAX_DAYS } from "../desktopLicence"

export const PROGRAMS = {
  golf_vacuum: { engine: "godot", files: ["GolfVacuum.exe", "GolfVacuum.pck", "spec.json"] },
} as const satisfies Record<string, { engine: "godot"; files: readonly string[] }>
export type ProgramKey = keyof typeof PROGRAMS
export const isProgramKey = (key: string | null | undefined): key is ProgramKey => !!key && Object.prototype.hasOwnProperty.call(PROGRAMS, key)

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i
const VERSION = /^[A-Za-z0-9._+-]{1,40}$/
const SHA256 = /^[a-f0-9]{64}$/
const MAX_FILE = 2 * 1024 * 1024 * 1024
const DOWNLOAD_TTL_MS = 5 * 60 * 1000
// Licences handed to a Godot game last one day at most: Tikkies renews them every 20 minutes while the
// game runs, so a copied licence or a revoked account stops working within a day instead of three.
const GAME_LICENCE_MS = 24 * 3600 * 1000
const PROGRAM_DIR = () => process.env.DESKTOP_PROGRAM_DIR || path.join(process.cwd(), "storage", "program")

export function membershipProgramKeys(): Set<string> {
  return new Set((process.env.TIKKIES_MEMBERSHIP_PROGRAM_KEYS ?? "").split(",").map(k => k.trim()).filter(isProgramKey))
}
export function comingSoonProductIds(): Set<string> {
  return new Set((process.env.TIKKIES_COMING_SOON_PRODUCT_IDS ?? "").split(",").map(id => id.trim().toLowerCase()).filter(id => UUID.test(id)))
}
// Games not on sale yet ("coming soon": Roblox drafts and programs) are seen and played only by these testers:
// store account emails, comma separated, kept in the server .env (never in git). A store role, even admin,
// does not make anyone a tester; an empty list hides coming soon games from everyone.
export function testerEmails(): Set<string> {
  return new Set((process.env.TIKKIES_TESTER_EMAILS ?? "").split(",").map(email => email.trim().toLowerCase())
    .filter(email => email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)).slice(0, 50))
}
/** An ACTIVE store account reached through a linked sign-in (Google/Discord) whose own store email is a tester. */
export function isGameTester(customer: Customer | null, identities?: Identity[]): boolean {
  if (!customer || customer.nativeStatus !== "ACTIVE" || !identities?.length || !customer.email) return false
  return testerEmails().has(customer.email.trim().toLowerCase())
}

// ── files ──────────────────────────────────────────────────────────────────────
export type ProgramFile = { name: string; sha256: string; size: number }
export type ProgramRelease = { version: string; files: ProgramFile[] }

/** current.json -> { version }; <version>/meta.json -> { version, files: [{ name, sha256, size }] }. */
export function readProgramRelease(key: ProgramKey): ProgramRelease | null {
  try {
    const root = path.join(PROGRAM_DIR(), key)
    const current = JSON.parse(fs.readFileSync(path.join(root, "current.json"), "utf8")) as { version?: unknown }
    if (typeof current.version !== "string" || !VERSION.test(current.version)) return null
    const meta = JSON.parse(fs.readFileSync(path.join(root, current.version, "meta.json"), "utf8")) as { version?: unknown; files?: unknown }
    if (meta.version !== current.version || !Array.isArray(meta.files)) return null
    const wanted: readonly string[] = PROGRAMS[key].files
    const files: ProgramFile[] = []
    for (const name of wanted) {
      const f = (meta.files as ProgramFile[]).find(x => x && x.name === name)
      if (!f || !SHA256.test(String(f.sha256)) || !Number.isSafeInteger(f.size) || f.size < 1 || f.size > MAX_FILE) return null
      const st = fs.statSync(path.join(root, current.version, name))
      if (!st.isFile() || st.size !== f.size) return null
      files.push({ name, sha256: f.sha256, size: f.size })
    }
    return { version: current.version, files }
  } catch { return null }
}
export function programFilePath(key: ProgramKey, version: string, name: string): string | null {
  if (!VERSION.test(version) || !(PROGRAMS[key].files as readonly string[]).includes(name)) return null
  return path.join(PROGRAM_DIR(), key, version, name)
}

// ── signed download URLs ───────────────────────────────────────────────────────
function downloadSignature(account: string, key: string, version: string, file: string, exp: number): string {
  const secret = process.env.NEXTAUTH_SECRET || ""
  if (!secret) throw new Error("NEXTAUTH_SECRET is not set")
  return crypto.createHmac("sha256", secret).update(`desktop-program\n${account}\n${key}\n${version}\n${file}\n${exp}`).digest("hex")
}
export function signProgramDownload(origin: URL, account: string, key: ProgramKey, version: string, file: string, now = Date.now()): string {
  const exp = now + DOWNLOAD_TTL_MS
  const url = new URL("/api/desktop/program/download", origin)
  url.search = new URLSearchParams({ program: key, file, account, v: version, exp: String(exp), sig: downloadSignature(account, key, version, file, exp) }).toString()
  return url.href
}
export function verifyProgramDownload(account: string, key: string, version: string, file: string, exp: number, sig: string, now = Date.now()): boolean {
  if (!isProgramKey(key) || !UUID.test(account) || !Number.isFinite(exp) || exp < now || exp > now + DOWNLOAD_TTL_MS + 60000 || !/^[a-f0-9]{64}$/.test(sig)) return false
  const expected = downloadSignature(account, key, version, file, exp)
  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
}

// ── game licence (RSA, verified inside the game) ───────────────────────────────
function gameLicenceKey(): crypto.KeyObject {
  let pem = process.env.GAME_LICENCE_RSA_PRIVATE_KEY || ""
  if (!pem) throw new Error("GAME_LICENCE_RSA_PRIVATE_KEY is not set")
  if (!pem.includes("BEGIN")) pem = Buffer.from(pem, "base64").toString("utf8")
  return crypto.createPrivateKey(pem.replace(/\\n/g, "\n"))
}
const isoSeconds = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, "Z")
/** payload = "program=..\naccount=..\nissued=..\nnot-after=..\n"; signature = RSA PKCS#1 v1.5 / SHA-256, base64. */
export function signGameLicence(key: ProgramKey, account: string, expiry: Date, now: Date) {
  const notAfter = new Date(Math.min(now.getTime() + LICENCE_MAX_DAYS * 86400000, expiry.getTime()))
  const payload = `program=${key}\naccount=${account}\nissued=${isoSeconds(now)}\nnot-after=${isoSeconds(notAfter)}\n`
  const signature = crypto.sign("sha256", Buffer.from(payload, "utf8"), gameLicenceKey()).toString("base64")
  return { payload, signature, notAfter: isoSeconds(notAfter) }
}

// ── access ─────────────────────────────────────────────────────────────────────
type Customer = { id: string; email: string | null; nativeStatus: string | null; hwid: string | null }
export type ProgramAccess = { access: "owned" | "locked" | "expired" | "revoked"; expiresAt: Date | null; via: "purchase" | "membership" | "preview" | null }
const PERMANENT = new Date("9999-12-31T00:00:00Z")

export async function readProgramAccess(db: Prisma.TransactionClient, customer: Customer | null, product: { id: string; program_key: string | null },
  now: Date, identities?: Identity[], preview = false): Promise<ProgramAccess> {
  if (!customer) return { access: "locked", expiresAt: null, via: null }
  if (customer.nativeStatus === "KICKED") return { access: "revoked", expiresAt: null, via: null }
  const row = await db.user_program_access.findUnique({ where: { user_id_product_id: { user_id: customer.id, product_id: product.id } }, select: { status: true, expires_at: true } })
  if (row && row.status === "ACTIVE" && row.expires_at > now) return { access: "owned", expiresAt: row.expires_at, via: "purchase" }
  if (isProgramKey(product.program_key) && membershipProgramKeys().has(product.program_key) && customer.email) {
    const membership = await readTikkiesMembership(db, customer.email, now, identities)
    if (membership.allowed && membership.expiresAt) return { access: "owned", expiresAt: new Date(membership.expiresAt), via: "membership" }
  }
  if (preview) return { access: "owned", expiresAt: new Date(now.getTime() + 24 * 3600000), via: "preview" }
  if (row && row.status !== "ACTIVE") return { access: "revoked", expiresAt: null, via: null }
  if (row) return { access: "expired", expiresAt: row.expires_at, via: null }
  return { access: "locked", expiresAt: null, via: null }
}

// ── manifest ───────────────────────────────────────────────────────────────────
// purpose "spec": Tikkies only wants spec.json to show the game's page (events/settings). That answer has
// no licences, signs a download link for spec.json only, and does not bind the PC: looking at a game on
// another computer must not lock the account to it. Playing (no purpose) checks and binds the PC.
export type ProgramRequest = { email: string; productId: string; machineId: string; identities?: Identity[]; purpose?: "spec" }
export function parseProgramRequest(body: unknown): ProgramRequest {
  if (!body || typeof body !== "object" || Array.isArray(body)) throw new TikkiesError("invalid_input", 400)
  const row = body as Record<string, unknown>
  if (Object.keys(row).some(key => !["email", "productId", "machineId", "identities", "purpose"].includes(key)) || (row.purpose !== undefined && row.purpose !== "spec") ||
      typeof row.email !== "string" || row.email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(row.email.trim()) ||
      typeof row.productId !== "string" || !UUID.test(row.productId) ||
      typeof row.machineId !== "string" || !/^[A-Za-z0-9._:-]{8,256}$/.test(row.machineId)) throw new TikkiesError("invalid_input", 400)
  return { email: row.email.trim().toLowerCase(), productId: row.productId.toLowerCase(), machineId: row.machineId,
    ...(row.identities === undefined ? {} : { identities: parseIdentities({ identities: row.identities }) }), ...(row.purpose === "spec" ? { purpose: "spec" as const } : {}) }
}

/** Called within a DB transaction (a failed check rolls back a new device binding). */
export async function issueTikkiesProgram(db: Prisma.TransactionClient, input: ProgramRequest, now: Date, origin: string) {
  let store: URL
  try {
    store = new URL(origin)
    if (store.protocol !== "https:" || store.pathname !== "/" || store.username || store.password || store.port || store.search || store.hash || !process.env.NEXTAUTH_SECRET || !process.env.LICENCE_PRIVATE_KEY || !process.env.GAME_LICENCE_RSA_PRIVATE_KEY) throw new Error()
  } catch { throw new TikkiesError("program_not_configured", 503) }
  const customer = await resolveTikkiesCustomer(db, input.email, input.identities)
  if (!customer) throw new TikkiesError("game_not_owned", 403)
  if (customer.nativeStatus === "KICKED") throw new TikkiesError("account_blocked", 403)
  const product = await db.products.findFirst({ where: { id: input.productId, type: "desktop_program" }, select: { id: true, program_key: true, is_active: true, name_th: true, name_en: true } })
  if (!product || !isProgramKey(product.program_key)) throw new TikkiesError("game_not_found", 404)
  const comingSoon = !product.is_active && comingSoonProductIds().has(product.id)
  const listed = product.is_active || comingSoon || membershipProgramKeys().has(product.program_key)
  const preview = comingSoon && isGameTester(customer, input.identities)
  // A coming soon game does not exist for anyone but its testers (the library does not list it either).
  if (comingSoon && !preview) throw new TikkiesError("game_not_found", 404)
  const access = await readProgramAccess(db, customer, product, now, input.identities, preview)
  // A program taken off sale (inactive, not coming soon, not a membership game) stays playable by the
  // accounts that already bought it, and does not exist for anyone else.
  if (!listed && access.via !== "purchase") throw new TikkiesError("game_not_found", 404)
  if (access.access === "revoked") throw new TikkiesError("account_blocked", 403)
  if (access.access === "expired") throw new TikkiesError("game_access_expired", 403)
  if (access.access !== "owned" || !access.expiresAt) throw new TikkiesError("game_not_owned", 403)
  if (access.expiresAt.getTime() <= now.getTime() + 1000) throw new TikkiesError("game_access_expired", 403)
  const expiry = access.expiresAt.getUTCFullYear() >= 9000 ? PERMANENT : access.expiresAt
  const name = (product.name_th || product.name_en).slice(0, 300), key = product.program_key
  if (input.purpose === "spec") {
    const release = readProgramRelease(key)
    if (!release) throw new TikkiesError("program_files_unavailable", 503)
    return {
      schemaVersion: 1, purpose: "spec" as const, gameId: product.id, name, programKey: key, engine: PROGRAMS[key].engine, version: release.version, access: access.via,
      files: release.files.map(f => ({ ...f, url: f.name === "spec.json" ? signProgramDownload(store, customer.id, key, release.version, f.name, now.getTime()) : null })),
      expiresAt: expiry.getUTCFullYear() >= 9000 ? null : expiry.toISOString(),
    }
  }
  // One PC per account for Tikkies games (users.tikkies_hwid). The store Desktop Program binds users.hwid,
  // a separate device, so neither app locks the other out.
  const device = await db.users.findUnique({ where: { id: customer.id }, select: { tikkies_hwid: true } })
  const bound = device?.tikkies_hwid ?? null
  if (bound !== null && bound !== input.machineId) throw new TikkiesError("program_device_mismatch", 409)

  const release = readProgramRelease(key)
  if (!release) throw new TikkiesError("program_files_unavailable", 503)
  if (bound === null) await claimTikkiesDevice(db, customer.id, input.machineId, "program")
  const licenceUntil = new Date(Math.min(expiry.getTime(), now.getTime() + GAME_LICENCE_MS))
  const licence = signLicence(customer.id, licenceUntil, now)
  const gameLicence = signGameLicence(key, customer.id, licenceUntil, now)
  return {
    schemaVersion: 1, gameId: product.id, name, programKey: key,
    engine: PROGRAMS[key].engine, version: release.version, access: access.via,
    files: release.files.map(f => ({ ...f, url: signProgramDownload(store, customer.id, key, release.version, f.name, now.getTime()) })),
    licence: { token: licence.token, notAfter: licence.notAfter, account: customer.id },
    gameLicence: { payload: gameLicence.payload, signature: gameLicence.signature, notAfter: gameLicence.notAfter },
    expiresAt: expiry.getUTCFullYear() >= 9000 ? null : expiry.toISOString(),
  }
}

/** First play binds the account to this PC (users.tikkies_hwid); one PC holds one account. */
export async function claimTikkiesDevice(db: Prisma.TransactionClient, userId: string, machineId: string, kind: "program" | "minecraft") {
  try {
    const claimed = await db.users.updateMany({ where: { id: userId, tikkies_hwid: null }, data: { tikkies_hwid: machineId } })
    if (claimed.count !== 1) {
      const current = await db.users.findUnique({ where: { id: userId }, select: { tikkies_hwid: true } })
      if (current?.tikkies_hwid !== machineId) throw new TikkiesError(`${kind}_device_mismatch`, 409)
    }
  } catch (error) {
    if ((error as { code?: string }).code === "P2002") throw new TikkiesError(`${kind}_device_in_use`, 409)
    throw error
  }
}
