// Desktop plugin delivery — the web side of "ปลั๊กอินโหลดจากเซิร์ฟเวอร์" (see
// AGENTS.md). Admin uploads a base ACPigPanic.jar; each authorized user downloads
// a copy with a per-account `watermark.properties` embedded, via a short-lived
// signed URL. Files live OUTSIDE public/ so the jar is never served unauthenticated.
//
// Zip handling is dependency-free (Windows prod has no `zip` CLI): a jar is a zip,
// and we append one STORED entry by rewriting the central directory ourselves.

import fs from "node:fs"
import path from "node:path"
import crypto from "node:crypto"
import zlib from "node:zlib"
import { MINECRAFT_SPEC_FILE, MINECRAFT_SPEC_MAX_BYTES, MinecraftSpecError, isMinecraftSpecProgram, parseMinecraftSpec, type MinecraftSpec } from "./minecraftPrograms"

const PLUGIN_DIR = process.env.DESKTOP_PLUGIN_DIR || path.join(process.cwd(), "storage", "plugin")
// Everything is scoped to a program_key subdir so each desktop program has its
// own jar / version / per-account cache.
const safe = (s: string) => s.replace(/[^\w.-]/g, "_")
const programDir = (programKey: string) => path.join(PLUGIN_DIR, safe(programKey))
const baseJarPath = (programKey: string) => path.join(programDir(programKey), "base.jar")
const metaPath = (programKey: string) => path.join(programDir(programKey), "meta.json")
const cacheDir = (programKey: string) => path.join(programDir(programKey), "cache")

const DOWNLOAD_TTL_MS = 5 * 60 * 1000 // signed download link: 5 minutes
const SIGN_SECRET = () => process.env.NEXTAUTH_SECRET || ""

// ── metadata ─────────────────────────────────────────────────────────────────
// spec: the plugin's own tikkies-spec.json, kept only for programs that ship one (AC Diamond; lib/minecraftPrograms.ts)
export type PluginMeta = { version: string; sha256: string; size: number; uploaded_at: string; spec?: MinecraftSpec }

export function getBasePlugin(programKey: string): PluginMeta | null {
  try {
    if (!fs.existsSync(baseJarPath(programKey))) return null
    const meta = JSON.parse(fs.readFileSync(metaPath(programKey), "utf8")) as PluginMeta
    if (!meta || !meta.version) return null
    return meta
  } catch {
    return null
  }
}

/**
 * Store a freshly-uploaded base jar + version, and drop stale per-account caches. A program that ships a
 * tikkies-spec.json must have a valid one for this version at the JAR root, or nothing is saved
 * (throws MinecraftSpecError, the current plugin stays as it was).
 */
export function saveBasePlugin(programKey: string, jar: Buffer, version: string): PluginMeta {
  const spec = isMinecraftSpecProgram(programKey) ? readPluginSpec(jar, programKey, version.trim()) : null
  fs.mkdirSync(programDir(programKey), { recursive: true })
  fs.writeFileSync(baseJarPath(programKey), jar)
  const meta: PluginMeta = {
    version: version.trim(),
    sha256: sha256(jar),
    size: jar.length,
    uploaded_at: new Date().toISOString(),
    ...(spec ? { spec } : {}),
  }
  fs.writeFileSync(metaPath(programKey), JSON.stringify(meta, null, 2))
  // base changed → every per-account watermarked copy is stale
  try { fs.rmSync(cacheDir(programKey), { recursive: true, force: true }) } catch { /* nothing to clear */ }
  return meta
}

/** tikkies-spec.json from the JAR root, checked for this program and version (lib/minecraftPrograms.ts). */
export function readPluginSpec(jar: Buffer, programKey: string, version: string): MinecraftSpec {
  const raw = readZipEntry(jar, MINECRAFT_SPEC_FILE, MINECRAFT_SPEC_MAX_BYTES)
  if (!raw) throw new MinecraftSpecError("missing at the JAR root")
  return parseMinecraftSpec(raw, programKey, version)
}

// ── per-account watermarked build (cached) ───────────────────────────────────
export type BuiltJar = { buffer: Buffer; sha256: string }

/**
 * The watermarked jar for (program, account, version). Built once and cached on
 * disk; cache key includes the version so a new upload regenerates it. Returns
 * null if no base plugin is uploaded for this program yet.
 */
export function buildWatermarkedJar(programKey: string, account: string, email: string | null): BuiltJar | null {
  const meta = getBasePlugin(programKey)
  if (!meta) return null

  fs.mkdirSync(cacheDir(programKey), { recursive: true })
  const cacheFile = path.join(cacheDir(programKey), `${safe(account)}-${safe(meta.version)}.jar`)

  if (fs.existsSync(cacheFile)) {
    const buf = fs.readFileSync(cacheFile)
    return { buffer: buf, sha256: sha256(buf) }
  }

  const base = fs.readFileSync(baseJarPath(programKey))
  const watermark = Buffer.from(
    `account=${account}\n` +
    `program=${programKey}\n` +
    `issued-to=${email ?? "unknown"}\n` +
    `issued-at=${new Date().toISOString().slice(0, 10)}\n`,
    "utf8",
  )
  const out = addStoredEntry(base, "watermark.properties", watermark)
  fs.writeFileSync(cacheFile, out)
  return { buffer: out, sha256: sha256(out) }
}

// ── short-lived signed download URL (HMAC, account + program bound) ───────────
export function signDownload(account: string, programKey: string, version: string): { exp: number; sig: string } {
  const exp = Date.now() + DOWNLOAD_TTL_MS
  return { exp, sig: signature(account, programKey, version, exp) }
}

export function verifyDownload(account: string, programKey: string, version: string, exp: number, sig: string): boolean {
  if (!Number.isFinite(exp) || exp < Date.now()) return false
  const expected = signature(account, programKey, version, exp)
  if (expected.length !== sig.length) return false
  try {
    return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(sig))
  } catch {
    return false
  }
}

function signature(account: string, programKey: string, version: string, exp: number): string {
  return crypto.createHmac("sha256", SIGN_SECRET())
    .update(`desktop-plugin\n${account}\n${programKey}\n${version}\n${exp}`)
    .digest("hex")
}

// ── helpers ───────────────────────────────────────────────────────────────────
export function sha256(buf: Buffer): string {
  return crypto.createHash("sha256").update(buf).digest("hex")
}

// CRC-32 (IEEE) — table-built once. Node's zlib.crc32 isn't available on every
// supported Node, so compute it ourselves.
let CRC_TABLE: Uint32Array | null = null
function crc32(buf: Buffer): number {
  if (!CRC_TABLE) {
    CRC_TABLE = new Uint32Array(256)
    for (let n = 0; n < 256; n++) {
      let c = n
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      CRC_TABLE[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (let i = 0; i < buf.length; i++) crc = CRC_TABLE[(crc ^ buf[i]) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

/**
 * One file of a zip/jar by its exact name (read through the central directory, like Java does): STORED or
 * DEFLATED, at most `max` bytes, CRC checked. null when absent; throws MinecraftSpecError when the archive
 * or entry cannot be read safely (no zip64, no encryption, one entry per name).
 */
export function readZipEntry(zip: Buffer, name: string, max: number): Buffer | null {
  const bad = (reason: string): never => { throw new MinecraftSpecError(reason) }
  let eocd = -1
  for (let i = zip.length - 22; i >= 0 && i >= zip.length - 22 - 0xffff; i--) {
    if (zip.readUInt32LE(i) === 0x06054b50) { eocd = i; break }
  }
  if (eocd < 0) bad("the JAR is not a zip")
  const total = zip.readUInt16LE(eocd + 10), cdSize = zip.readUInt32LE(eocd + 12), cdOffset = zip.readUInt32LE(eocd + 16)
  if (cdOffset + cdSize > eocd) bad("the JAR central directory is damaged")
  let found: Buffer | null = null
  for (let at = cdOffset, n = 0; n < total; n++) {
    if (at + 46 > cdOffset + cdSize || zip.readUInt32LE(at) !== 0x02014b50) bad("the JAR central directory is damaged")
    const flags = zip.readUInt16LE(at + 8), method = zip.readUInt16LE(at + 10), crc = zip.readUInt32LE(at + 16)
    const packed = zip.readUInt32LE(at + 20), size = zip.readUInt32LE(at + 24)
    const nameLength = zip.readUInt16LE(at + 28), extraLength = zip.readUInt16LE(at + 30), commentLength = zip.readUInt16LE(at + 32)
    const local = zip.readUInt32LE(at + 42), entry = zip.subarray(at + 46, at + 46 + nameLength).toString("utf8")
    at += 46 + nameLength + extraLength + commentLength
    if (entry !== name) continue
    if (found) bad("more than one " + name)
    if (flags & 1) bad(name + " is encrypted")
    if (size > max || packed > max + 1024) bad(name + " is larger than " + Math.round(max / 1024) + " KB")
    if (local + 30 > zip.length || zip.readUInt32LE(local) !== 0x04034b50) bad(name + " cannot be read")
    const start = local + 30 + zip.readUInt16LE(local + 26) + zip.readUInt16LE(local + 28)
    if (start + packed > cdOffset) bad(name + " cannot be read")
    const data = zip.subarray(start, start + packed)
    let out: Buffer
    if (method === 0) out = Buffer.from(data)
    else if (method === 8) {
      try { out = zlib.inflateRawSync(data, { maxOutputLength: max + 1 }) } catch { return bad(name + " cannot be read") }
    } else return bad(name + " uses an unsupported compression")
    if (out.length !== size || crc32(out) !== crc) bad(name + " is damaged")
    found = out
  }
  return found
}

/**
 * Append one STORED (uncompressed) file to a zip/jar buffer by rewriting the
 * central directory. Small files only (no zip64) — a jar is well under the
 * 4GB / 65535-entry limits. Existing entries are untouched, so the archive stays
 * valid for any reader (Java reads via the central directory).
 */
export function addStoredEntry(zip: Buffer, name: string, content: Buffer): Buffer {
  const EOCD_SIG = 0x06054b50
  let eocd = -1
  for (let i = zip.length - 22; i >= 0; i--) {
    if (zip.readUInt32LE(i) === EOCD_SIG) { eocd = i; break }
  }
  if (eocd < 0) throw new Error("addStoredEntry: not a zip (no EOCD found)")

  const totalEntries = zip.readUInt16LE(eocd + 10)
  const cdSize = zip.readUInt32LE(eocd + 12)
  const cdOffset = zip.readUInt32LE(eocd + 16)

  const nameBuf = Buffer.from(name, "utf8")
  const crc = crc32(content)
  const size = content.length

  // Local file header (30) + name + data
  const lfh = Buffer.alloc(30)
  lfh.writeUInt32LE(0x04034b50, 0)
  lfh.writeUInt16LE(20, 4)   // version needed
  lfh.writeUInt16LE(0, 6)    // flags
  lfh.writeUInt16LE(0, 8)    // method 0 = STORED
  lfh.writeUInt16LE(0, 10)   // mod time
  lfh.writeUInt16LE(0x21, 12) // mod date (1980-01-01, non-zero so tools don't warn)
  lfh.writeUInt32LE(crc, 14)
  lfh.writeUInt32LE(size, 18) // compressed
  lfh.writeUInt32LE(size, 22) // uncompressed
  lfh.writeUInt16LE(nameBuf.length, 26)
  lfh.writeUInt16LE(0, 28)   // extra len
  const localEntry = Buffer.concat([lfh, nameBuf, content])

  // Central directory header (46) + name
  const cdh = Buffer.alloc(46)
  cdh.writeUInt32LE(0x02014b50, 0)
  cdh.writeUInt16LE(20, 4)   // version made by
  cdh.writeUInt16LE(20, 6)   // version needed
  cdh.writeUInt16LE(0, 8)    // flags
  cdh.writeUInt16LE(0, 10)   // method
  cdh.writeUInt16LE(0, 12)   // mod time
  cdh.writeUInt16LE(0x21, 14) // mod date
  cdh.writeUInt32LE(crc, 16)
  cdh.writeUInt32LE(size, 20)
  cdh.writeUInt32LE(size, 24)
  cdh.writeUInt16LE(nameBuf.length, 28)
  cdh.writeUInt16LE(0, 30)   // extra len
  cdh.writeUInt16LE(0, 32)   // comment len
  cdh.writeUInt16LE(0, 34)   // disk number start
  cdh.writeUInt16LE(0, 36)   // internal attrs
  cdh.writeUInt32LE(0, 38)   // external attrs
  cdh.writeUInt32LE(cdOffset, 42) // relative offset of local header (where we insert)
  const cdEntry = Buffer.concat([cdh, nameBuf])

  const before = zip.subarray(0, cdOffset)             // existing local entries
  const centralDir = zip.subarray(cdOffset, cdOffset + cdSize)

  const newCdOffset = cdOffset + localEntry.length
  const newCdSize = cdSize + cdEntry.length
  const newTotal = totalEntries + 1

  const newEocd = Buffer.alloc(22)
  newEocd.writeUInt32LE(EOCD_SIG, 0)
  newEocd.writeUInt16LE(0, 4)
  newEocd.writeUInt16LE(0, 6)
  newEocd.writeUInt16LE(newTotal, 8)
  newEocd.writeUInt16LE(newTotal, 10)
  newEocd.writeUInt32LE(newCdSize, 12)
  newEocd.writeUInt32LE(newCdOffset, 16)
  newEocd.writeUInt16LE(0, 20)

  return Buffer.concat([before, localEntry, centralDir, cdEntry, newEocd])
}
