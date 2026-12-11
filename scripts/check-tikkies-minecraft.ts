import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import crypto from "node:crypto"
import zlib from "node:zlib"

// A real JAR (zip) built here: STORED or DEFLATED entries, as Maven/Gradle write them.
function crc32(buf: Buffer) {
  let crc = 0xffffffff
  for (const byte of buf) { let c = (crc ^ byte) & 0xff; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; crc = c ^ (crc >>> 8) }
  return (crc ^ 0xffffffff) >>> 0
}
function jar(entries: [name: string, data: Buffer, deflate?: boolean][]): Buffer {
  const parts: Buffer[] = [], central: Buffer[] = []
  let offset = 0
  for (const [name, data, deflate] of entries) {
    const body = deflate ? zlib.deflateRawSync(data) : data, n = Buffer.from(name), crc = crc32(data)
    const local = Buffer.alloc(30); local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(deflate ? 8 : 0, 8)
    local.writeUInt32LE(crc, 14); local.writeUInt32LE(body.length, 18); local.writeUInt32LE(data.length, 22); local.writeUInt16LE(n.length, 26)
    const cd = Buffer.alloc(46); cd.writeUInt32LE(0x02014b50, 0); cd.writeUInt16LE(20, 4); cd.writeUInt16LE(20, 6); cd.writeUInt16LE(deflate ? 8 : 0, 10)
    cd.writeUInt32LE(crc, 16); cd.writeUInt32LE(body.length, 20); cd.writeUInt32LE(data.length, 24); cd.writeUInt16LE(n.length, 28); cd.writeUInt32LE(offset, 42)
    parts.push(local, n, body); central.push(cd, n); offset += 30 + n.length + body.length
  }
  const cd = Buffer.concat(central), end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10); end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16)
  return Buffer.concat([...parts, cd, end])
}
// AC Diamond's tikkies-spec.json (TIKKIES-INTEGRATION.md B), trimmed to what the store reads.
const diamondSpec = (version: string): Record<string, unknown> => ({
  schemaVersion: 1, protocol: "tikkies-minecraft-v1", programKey: "ac_diamond", version, name: "AC Diamond", name_en: "AC Diamond",
  effects: [
    { key: "steal", name: "ขโมยเพชร", name_en: "Diamond Thief", category: "troll" },
    { key: "arrows", name: "พายุธนู", name_en: "Arrow Storm", category: "troll" },
    { key: "warden", name: "วอร์เดน", name_en: "Warden", category: "troll" },
    { key: "cats", name: "แมวขุดเพชร", name_en: "Mining Cats", category: "help" },
  ],
  groups: [{ id: "round", label: "รอบและเป้าหมาย", label_en: "Round and goal", help: "จบรอบเมื่อเก็บเพชรครบ", help_en: "A round ends at the goal" }, { id: "mining", label: "การขุด", label_en: "Mining" }],
  settings: [
    { key: "target", group: "round", type: "int", min: 1, step: 10, default: 1000, apply: "live", label: "เป้าเพชร (เม็ด)", label_en: "Diamond goal (diamonds)" },
    { key: "ores.density", group: "mining", type: "select", default: "0.04", apply: "next_round", options: [{ value: "0.02", label: "น้อย", label_en: "Few" }, { value: "0.04", label: "ปกติ", label_en: "Normal" }], label: "เพชรในพื้นที่", label_en: "Diamonds in the area" },
    { key: "collect.auto_pickup", group: "mining", type: "bool", default: true, apply: "live", label: "เพชรลอยเข้าตัว", label_en: "Diamonds fly to you" },
    { key: "events.steal.diamonds", group: "events", type: "int", min: 0, default: 50, label: "ขโมยเพชร: จำนวนเพชร (เม็ด)", label_en: "Diamond Thief: diamonds taken (diamonds)" },
    { key: "events.arrows.count", group: "events", type: "int", min: 1, default: 10, label: "พายุธนู: จำนวนลูกธนู (ลูก)", label_en: "Arrow Storm: arrows (arrows)" },
    { key: "events.arrows.seconds", group: "events", type: "float", min: 0.5, default: 4, label: "พายุธนู: นาน (วินาที)", label_en: "Arrow Storm: lasts (s)" },
    { key: "events.warden.diamonds_per_hit", group: "events", type: "int", min: 0, default: 100, zero: "ไม่หักเพชร", zero_en: "None", label: "วอร์เดน: เสียเพชรต่อครั้ง (เม็ด)", label_en: "Warden: diamonds per hit (diamonds)" },
  ],
  defaultActions: [
    { trigger: { type: "gift", giftId: "5655", giftName: "Rose" }, effect: "steal", count: 1 },
    { trigger: { type: "gift", giftId: "5269", giftName: "TikTok" }, effect: "cats" },
    { trigger: { type: "like", likeThreshold: 100 }, effect: "arrows" },
    { trigger: { type: "follow" }, effect: "arrows", count: 3 },
  ],
  hud: { unit: "เพชร", unit_en: "diamonds", done: "เก็บแล้ว {n}", done_en: "Collected {n}" },
})

async function main() {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "tikkies-minecraft-test-"))
  process.env.DESKTOP_PLUGIN_DIR = temporary
  process.env.NEXTAUTH_SECRET = "test-only-download-secret"
  const { privateKey, publicKey } = crypto.generateKeyPairSync("ed25519")
  process.env.LICENCE_PRIVATE_KEY = privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  try {
    const file = path.join(process.cwd(), "lib/integrations/tikkiesMinecraft.ts")
    assert.ok(fs.existsSync(file), "Minecraft needs an entitlement-gated watermarked plugin manifest")
    const { parseMinecraftRequest, issueTikkiesMinecraft } = await import("../lib/integrations/tikkiesMinecraft")
    const { saveBasePlugin, verifyDownload } = await import("../lib/desktopPlugin")
    // Minimal real ZIP/JAR, not a pretend plugin-download response.
    const emptyZip = Buffer.alloc(22); emptyZip.writeUInt32LE(0x06054b50)
    saveBasePlugin("ac_pig_panic", emptyZip, "1.3.9")
    const gameId = "11111111-1111-4111-8111-111111111111", storeId = "22222222-2222-4222-8222-222222222222"
    const now = new Date("2026-11-17T00:00:00Z"), end = new Date("2026-11-17T12:00:00Z")
    let hwid: string | null = null, status = "ACTIVE", expiry = end, nativeStatus: string | null = null, duplicate = false, supported = true, active = true, binds = 0, raced = false, machineTaken = false
    const db = {
      // users.tikkies_hwid is read/claimed with SQL (lib/integrations/tikkiesDevice.ts); the store Desktop Program's
      // users.hwid is a different device and never blocks Tikkies.
      $queryRaw: async (q: TemplateStringsArray) => q.join("?").includes("tikkies_hwid") ? [{ tikkies_hwid: hwid }]
        : duplicate ? [{ id: storeId, email: "buyer@example.com", nativeStatus, hwid: "desktop-program-device" }, { id: "other" }] : [{ id: storeId, email: "buyer@example.com", nativeStatus, hwid: "desktop-program-device" }],
      $executeRaw: async (q: TemplateStringsArray, machineId: string, userId: string) => {
        assert.match(q.join("?"), /SET tikkies_hwid = \? WHERE id = \?::uuid AND tikkies_hwid IS NULL/); assert.equal(userId, storeId)
        if (machineTaken) throw Object.assign(new Error("duplicate key value violates unique constraint \"users_tikkies_hwid_key\""), { code: "P2010", meta: { code: "23505" } })
        if (raced) { hwid = "racing-machine"; return 0 }
        if (hwid !== null) return 0
        hwid = machineId; binds++; return 1
      },
      products: { findFirst: async () => active ? { id: gameId, name_th: "AC Pig Panic", name_en: "AC Pig Panic", program_key: supported ? "ac_pig_panic" : "unknown" } : null },
      user_program_access: { findUnique: async () => ({ status, expires_at: expiry }) },
      users: {
        findUnique: async () => ({ id:storeId,email:"current-store@example.test",nativeStatus,hwid:"desktop-program-device-0123456789abcdef" }),
      },
    }
    const identityDb={...db,accounts:{findMany:async()=>[{user_id:storeId}]}}
    const input = { email: " Buyer@Example.com ", productId: gameId, machineId: "machine-12345678" }
    assert.deepEqual(parseMinecraftRequest(input), { ...input, email: "buyer@example.com" })
    for (const bad of [{ ...input, email: null }, { ...input, machineId: "x" }, { ...input, machineId: "bad\nidentity" }, { ...input, productId: "../escape" }, { ...input, url: "https://evil.test" }]) assert.throws(() => parseMinecraftRequest(bad), /invalid_input/)
    const issue = () => issueTikkiesMinecraft(db as never, parseMinecraftRequest(input), now, "https://aclassstore.com")
    const manifest = await issue()
    assert.equal(manifest.gameId, gameId); assert.equal(manifest.licence.account, storeId); assert.equal(manifest.licence.notAfter, "2026-11-17T12:00:00Z")
    assert.deepEqual(manifest.server, { minecraftVersion: "1.21.4", javaMajor: 21, pluginFilename: "ACPigPanic.jar", pluginFolder: "ACPigPanic" })
    const [body, signature] = manifest.licence.token.split(".")
    assert.equal(crypto.verify(null, Buffer.from(body, "base64url"), publicKey, Buffer.from(signature, "base64url")), true)
    assert.match(Buffer.from(body, "base64url").toString(), new RegExp(`^account=${storeId}\\n`))
    // AC Pig Panic stays exactly as it was: manifest fields, licence payload (no program line), meta.json
    assert.deepEqual(Object.keys(manifest), ["schemaVersion", "gameId", "name", "programKey", "server", "plugin", "licence", "expiresAt"])
    assert.equal(Buffer.from(body, "base64url").toString(), `account=${storeId}\nissued=2026-11-17T00:00:00Z\nnot-after=2026-11-17T12:00:00Z\n`)
    assert.deepEqual(Object.keys(JSON.parse(fs.readFileSync(path.join(temporary, "ac_pig_panic", "meta.json"), "utf8"))), ["version", "sha256", "size", "uploaded_at"])
    const download = new URL(manifest.plugin.url), sp = download.searchParams
    assert.equal(download.origin, "https://aclassstore.com"); assert.equal(sp.get("account"), storeId)
    assert.equal(verifyDownload(storeId, "ac_pig_panic", "1.3.9", Number(sp.get("exp")), sp.get("sig")!), true)
    const cached = fs.readFileSync(path.join(temporary, "ac_pig_panic", "cache", storeId + "-1.3.9.jar"))
    assert.equal(manifest.plugin.sha256, crypto.createHash("sha256").update(cached).digest("hex")); assert.equal(manifest.plugin.size, cached.length)
    assert.ok(cached.includes(Buffer.from(`account=${storeId}\nprogram=ac_pig_panic\n`)))
    assert.equal(binds, 1); await issue(); assert.equal(binds, 1, "same machine must not rebind")
    for(const provider of ['google','discord'] as const){const bound=await issueTikkiesMinecraft(identityDb as never,{...parseMinecraftRequest(input),email:'historical@example.test',identities:[{provider,providerAccountId:'owned-subject'}]},now,'https://aclassstore.com');assert.equal(bound.licence.account,storeId,'Minecraft license/HWID uses the durable owner for both providers')}
    hwid = "different-machine"; await assert.rejects(issue, /minecraft_device_mismatch/); assert.equal(hwid, "different-machine")
    hwid = null; raced = true; await assert.rejects(issue, /minecraft_device_mismatch/); assert.equal(hwid, "racing-machine"); raced = false
    hwid = null; machineTaken = true; await assert.rejects(issue, /minecraft_device_in_use/); assert.equal(hwid, null); machineTaken = false
    hwid = null; status = "REVOKED"; await assert.rejects(issue, /game_not_owned/); assert.equal(hwid, null, "denied users must not claim a machine")
    status = "ACTIVE"; expiry = now; await assert.rejects(issue, /game_access_expired/)
    expiry = end; nativeStatus = "KICKED"; await assert.rejects(issue, /account_blocked/)
    nativeStatus = null; duplicate = true; await assert.rejects(issue, /identity_conflict/)
    duplicate = false; supported = false; await assert.rejects(issue, /minecraft_not_supported/)
    supported = true; active = false; await assert.rejects(issue, /game_not_found/)
    console.log("PASS Minecraft store: current rights, one machine, account-bound signed licence and real watermarked JAR")
    await diamond({ temporary, publicKey, storeId, pigId: gameId, now, end })
    console.log("PASS AC Diamond store: spec read from the uploaded JAR (refused when missing/invalid), program-scoped licence, own server folder, spec in the manifest, coming soon for testers, spec events in defaults and library")
  } finally { fs.rmSync(temporary, { recursive: true, force: true }) }
}
type Ctx = { temporary: string; publicKey: crypto.KeyObject; storeId: string; pigId: string; now: Date; end: Date }
async function diamond({ temporary, publicKey, storeId, pigId, now, end }: Ctx) {
  const { parseMinecraftRequest, issueTikkiesMinecraft } = await import("../lib/integrations/tikkiesMinecraft")
  const { saveBasePlugin, getBasePlugin, verifyDownload, readZipEntry } = await import("../lib/desktopPlugin")
  const { MinecraftSpecError } = await import("../lib/minecraftPrograms")
  const json = (value: unknown) => Buffer.from(JSON.stringify(value))
  const good = diamondSpec("0.2.0"), effects = good.effects as Record<string, unknown>[]
  // ---- upload: tikkies-spec.json at the JAR root must be valid for this program and version, or nothing is stored
  const refused: [Buffer, RegExp][] = [
    [jar([["plugin.yml", Buffer.from("name: ACDiamond\n")]]), /missing at the JAR root/],
    [jar([["assets/tikkies-spec.json", json(good)]]), /missing at the JAR root/],
    [jar([["tikkies-spec.json", json(diamondSpec("0.1.9"))]]), /not the uploaded version/],
    [jar([["tikkies-spec.json", json({ ...good, protocol: "tikkies-godot-v1" })]]), /protocol/],
    [jar([["tikkies-spec.json", json({ ...good, programKey: "ac_pig_panic" })]]), /programKey/],
    [jar([["tikkies-spec.json", json({ ...good, schemaVersion: 2 })]]), /schemaVersion/],
    [jar([["tikkies-spec.json", json({ ...good, effects: [] })]]), /effects/],
    [jar([["tikkies-spec.json", json({ ...good, effects: [...effects, effects[0]] })]]), /duplicate effect/],
    [jar([["tikkies-spec.json", json({ ...good, effects: [{ key: "Bad Key" }] })]]), /effect key/],
    [jar([["tikkies-spec.json", json({ ...good, settings: "target" })]]), /settings/],
    [jar([["tikkies-spec.json", json({ ...good, settings: [{ key: "events.creeper.power", type: "int", min: 0, default: 3 }] })]]), /names no event/],
    [jar([["tikkies-spec.json", json({ ...good, settings: [{ key: "a.b.c.d", type: "bool", default: true }] })]]), /setting key/],
    [jar([["tikkies-spec.json", json({ ...good, settings: [{ key: "target", type: "slider", default: 1 }] })]]), /type/],
    [jar([["tikkies-spec.json", json({ ...good, settings: [{ key: "target", type: "int", min: 5, default: 1 }] })]]), /range/],
    [jar([["tikkies-spec.json", json({ ...good, settings: [{ key: "start", type: "select", default: "x", options: [{ value: "surface" }] }] })]]), /default/],
    [jar([["tikkies-spec.json", json({ ...good, defaultActions: [{ trigger: { type: "follow" }, effect: "creeper" }] })]]), /defaultActions/],
    [jar([["tikkies-spec.json", Buffer.from("{not json")]]), /JSON/],
    [jar([["tikkies-spec.json", json({ ...good, pad: "x".repeat(256 * 1024) }), true]]), /256 KB/],
    [jar([["tikkies-spec.json", json(good)], ["tikkies-spec.json", json(good)]]), /more than one/],
    [Buffer.from("PK\x03\x04 not a zip"), /not a zip/],
  ]
  for (const [bad, reason] of refused) assert.throws(() => saveBasePlugin("ac_diamond", bad, "0.2.0"), (e: unknown) => e instanceof MinecraftSpecError && reason.test(e.message), String(reason))
  assert.equal(getBasePlugin("ac_diamond"), null, "a refused upload stores nothing")
  assert.equal(fs.existsSync(path.join(temporary, "ac_diamond")), false)
  const diamondJar = jar([["plugin.yml", Buffer.from("name: ACDiamond\n")], ["tikkies-spec.json", json(good), true]])
  assert.deepEqual(saveBasePlugin("ac_diamond", diamondJar, "0.2.0").spec, good, "kept unchanged")
  const metaFile = path.join(temporary, "ac_diamond", "meta.json"), stored = JSON.parse(fs.readFileSync(metaFile, "utf8"))
  assert.deepEqual(stored.spec, good); assert.equal(stored.version, "0.2.0")
  assert.deepEqual(saveBasePlugin("ac_diamond", jar([["tikkies-spec.json", json(good)]]), "0.2.0").spec, good, "a STORED entry works too")
  fs.writeFileSync(path.join(temporary, "ac_diamond", "base.jar"), diamondJar)
  assert.throws(() => saveBasePlugin("ac_diamond", jar([["plugin.yml", Buffer.from("x")]]), "0.2.1"), MinecraftSpecError)
  assert.equal(getBasePlugin("ac_diamond")!.version, "0.2.0", "a refused new version leaves the current one in place")
  assert.equal(saveBasePlugin("ac_pig_panic", jar([["plugin.yml", Buffer.from("name: ACPigPanic\n")]]), "1.3.9").spec, undefined, "AC Pig Panic needs no spec")
  // Optional: the real release JAR (never the -DEV build), e.g. AC_DIAMOND_JAR=.../ACDiamond-0.2.0.jar AC_DIAMOND_VERSION=0.2.0
  if (process.env.AC_DIAMOND_JAR) {
    const real = saveBasePlugin("ac_diamond", fs.readFileSync(process.env.AC_DIAMOND_JAR), process.env.AC_DIAMOND_VERSION || "0.2.0").spec!
    assert.equal(real.programKey, "ac_diamond"); assert.equal((real.effects as unknown[]).length, 10)
    console.log("real JAR accepted: spec " + real.version + ", " + (real.effects as unknown[]).length + " events, " + (real.settings as unknown[]).length + " settings")
    saveBasePlugin("ac_diamond", diamondJar, "0.2.0")
  }

  // ---- manifest: same shape as AC Pig Panic plus spec; ACDiamond server folder; licence names the program
  const diamondId = "44444444-4444-4444-8444-444444444444"
  let active = true, access: { status: string; expires_at: Date } | null = { status: "ACTIVE", expires_at: end }, hwid: string | null = null
  const customer = { id: storeId, email: "tester@example.test", nativeStatus: "ACTIVE", hwid: null }
  const db = {
    $queryRaw: async (q: TemplateStringsArray) => q.join("?").includes("tikkies_hwid") ? [{ tikkies_hwid: hwid }] : [customer],
    $executeRaw: async (_q: TemplateStringsArray, machineId: string) => { if (hwid !== null) return 0; hwid = machineId; return 1 },
    products: { findFirst: async ({ where }: { where: { is_active: boolean } }) => where.is_active === active ? { id: diamondId, name_th: "AC Diamond", name_en: "AC Diamond", program_key: "ac_diamond" } : null },
    user_program_access: { findUnique: async () => access },
    users: { findUnique: async () => customer },
    accounts: { findMany: async () => [{ user_id: storeId }] },
  }
  const tester = [{ provider: "google" as const, providerAccountId: "tester-subject" }]
  const issue = (identities?: typeof tester) => issueTikkiesMinecraft(db as never, { ...parseMinecraftRequest({ email: "tester@example.test", productId: diamondId, machineId: "machine-12345678" }), ...(identities ? { identities } : {}) }, now, "https://aclassstore.com")
  const manifest = await issue()
  assert.deepEqual(Object.keys(manifest), ["schemaVersion", "gameId", "name", "programKey", "server", "plugin", "licence", "expiresAt", "spec"])
  assert.equal(manifest.programKey, "ac_diamond"); assert.equal(manifest.gameId, diamondId); assert.equal(manifest.expiresAt, "2026-11-17T12:00:00.000Z")
  assert.deepEqual(manifest.server, { minecraftVersion: "1.21.4", javaMajor: 21, pluginFilename: "ACDiamond.jar", pluginFolder: "ACDiamond" })
  assert.deepEqual(manifest.spec, good)
  const [body, signature] = manifest.licence.token.split(".")
  assert.equal(crypto.verify(null, Buffer.from(body, "base64url"), publicKey, Buffer.from(signature, "base64url")), true)
  const payload = Buffer.from(body, "base64url").toString()
  assert.equal(payload, `program=ac_diamond\naccount=${storeId}\nissued=2026-11-17T00:00:00Z\nnot-after=2026-11-17T12:00:00Z\n`, "Licence.java requires program=ac_diamond")
  const props = Object.fromEntries(payload.trim().split("\n").map(line => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]))
  assert.deepEqual(props, { program: "ac_diamond", account: storeId, issued: "2026-11-17T00:00:00Z", "not-after": "2026-11-17T12:00:00Z" })
  const url = new URL(manifest.plugin.url), sp = url.searchParams
  assert.equal(url.pathname, "/api/desktop/plugin/download"); assert.equal(sp.get("program"), "ac_diamond"); assert.equal(sp.get("v"), "0.2.0")
  assert.equal(verifyDownload(storeId, "ac_diamond", "0.2.0", Number(sp.get("exp")), sp.get("sig")!), true)
  assert.equal(verifyDownload(storeId, "ac_pig_panic", "0.2.0", Number(sp.get("exp")), sp.get("sig")!), false, "a download link is bound to its program")
  const cached = fs.readFileSync(path.join(temporary, "ac_diamond", "cache", storeId + "-0.2.0.jar"))
  assert.equal(manifest.plugin.sha256, crypto.createHash("sha256").update(cached).digest("hex")); assert.equal(manifest.plugin.size, cached.length)
  assert.ok(cached.includes(Buffer.from(`account=${storeId}\nprogram=ac_diamond\n`)))
  assert.equal(readZipEntry(cached, "tikkies-spec.json", 1 << 20)!.toString(), JSON.stringify(good), "the watermarked copy keeps the spec")
  assert.equal(hwid, "machine-12345678", "same one-PC binding as AC Pig Panic")
  // the stored spec must still belong to the stored version
  fs.writeFileSync(metaFile, JSON.stringify({ ...stored, spec: { ...good, version: "0.1.0" } }))
  await assert.rejects(issue(), /minecraft_plugin_unavailable/)
  fs.writeFileSync(metaFile, JSON.stringify({ ...stored, spec: undefined }))
  await assert.rejects(issue(), /minecraft_plugin_unavailable/, "a JAR stored without its spec is not handed out")
  fs.writeFileSync(metaFile, JSON.stringify(stored))
  // coming soon (inactive, in TIKKIES_COMING_SOON_PRODUCT_IDS): testers only, on a one-day pass
  active = false; access = null
  const env = { soon: process.env.TIKKIES_COMING_SOON_PRODUCT_IDS, testers: process.env.TIKKIES_TESTER_EMAILS }
  try {
    delete process.env.TIKKIES_COMING_SOON_PRODUCT_IDS; process.env.TIKKIES_TESTER_EMAILS = "tester@example.test"
    await assert.rejects(issue(tester), /game_not_found/, "inactive and not coming soon: no such game")
    process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = diamondId
    await assert.rejects(issue(), /game_not_found/, "an email without a linked sign-in is not a tester")
    process.env.TIKKIES_TESTER_EMAILS = "other@example.test"
    await assert.rejects(issue(tester), /game_not_found/, "not a tester")
    process.env.TIKKIES_TESTER_EMAILS = "tester@example.test"
    const preview = await issue(tester)
    assert.equal(preview.expiresAt, "2026-11-18T00:00:00.000Z"); assert.equal(preview.licence.notAfter, "2026-11-18T00:00:00Z")
    access = { status: "ACTIVE", expires_at: new Date("9999-12-31T00:00:00Z") }
    const bought = await issue(tester)
    assert.equal(bought.expiresAt, null); assert.equal(bought.licence.notAfter, "2026-11-20T00:00:00Z", "a tester who owns it keeps the normal licence")
    customer.nativeStatus = "KICKED"; await assert.rejects(issue(tester), /account_blocked/); customer.nativeStatus = "ACTIVE"

    // ---- defaults: AC Diamond's own events (platform "godot" = the game's spec events + per-Action values)
    const { godotCatalog, isSpecProgram, isGodotProgram } = await import("../lib/integrations/godotCatalog")
    assert.deepEqual([isSpecProgram("ac_diamond"), isGodotProgram("ac_diamond"), isSpecProgram("ac_pig_panic")], [true, false, false])
    const catalog = godotCatalog("ac_diamond")!
    assert.equal(catalog.version, "0.2.0")
    assert.deepEqual(catalog.commands.map(c => [c.key, c.name, c.nameTh, c.category]), [["steal", "Diamond Thief", "ขโมยเพชร", "troll"], ["arrows", "Arrow Storm", "พายุธนู", "troll"], ["warden", "Warden", "วอร์เดน", "troll"], ["cats", "Mining Cats", "แมวขุดเพชร", "help"]])
    assert.deepEqual(catalog.commands.find(c => c.key === "arrows")!.params.map(p => [p.name, p.label, p.unit, p.type, p.min, p.value]), [["count", "จำนวนลูกธนู", "ลูก", "int", 1, 10], ["seconds", "นาน", "วินาที", "float", 0.5, 4]])
    assert.deepEqual(catalog.commands.find(c => c.key === "warden")!.params.map(p => [p.name, p.unit, p.value]), [["diamonds_per_hit", "เม็ด", 100]])
    const { validateGameDefaults } = await import("../lib/tikkiesGameDefaults")
    const effectId = "00000000-0000-4000-8000-000000000001"
    const doc = { schemaVersion: 1, platform: "godot", effects: [{ id: effectId, key: "steal", name: "Diamond Thief", imageUrl: null, category: "troll", responses: [{ type: "gameEffect", event: "steal" }] }],
      actions: [{ id: "diamond-gift-5655", effectId, name: "Diamond Thief", enabled: true, cooldownSec: 0, trigger: { type: "gift", giftId: "5655", giftName: "Rose", triggerThreshold: 1 }, params: { diamonds: 200 } }] }
    assert.deepEqual(validateGameDefaults(doc, { godotCommands: catalog.commands }).actions[0].params, { diamonds: 200 })
    assert.throws(() => validateGameDefaults({ ...doc, effects: [{ ...doc.effects[0], responses: [{ type: "gameEffect", event: "addmobs" }] }], actions: [] }, { godotCommands: catalog.commands }), "only AC Diamond's own events")
    assert.throws(() => validateGameDefaults({ ...doc, actions: [{ ...doc.actions[0], params: { seconds: 5 } }] }, { godotCommands: catalog.commands }), "only the values steal has")
    const { readAdminGameDefaults } = await import("../lib/integrations/tikkiesGameDefaults")
    const adminDb = { $transaction: async (fn: (tx: unknown) => unknown) => fn(adminDb), $queryRaw: async () => [],
      products: { findFirst: async () => ({ id: diamondId, type: "desktop_program", program_key: "ac_diamond" }) },
      product_functions: { findMany: async () => [] }, product_presets: { findMany: async () => [] } }
    const view = await readAdminGameDefaults(adminDb as never, diamondId, "https://aclassstore.com")
    assert.equal(view.platform, "godot"); assert.equal(view.source, "empty"); assert.deepEqual(view.godot, { version: "0.2.0", commands: catalog.commands })

    // ---- library: listed to testers as coming soon, named so Tikkies picks the AC Diamond descriptor
    const { readTikkiesLibrary } = await import("../lib/integrations/tikkiesLibrary")
    const row = { id: diamondId, slug: "ac-diamond", name_th: "AC Diamond", name_en: "AC Diamond", description_th: "", description_en: "", type: "desktop_program", info_page_url: null, roblox_place_ids: [], program_key: "ac_diamond", product_images: [] }
    const pig = { ...row, id: pigId, slug: "ac-pig-panic", name_th: "AC Pig Panic", name_en: "AC Pig Panic", program_key: "ac_pig_panic" }
    let sale = false
    type Where = { is_active?: boolean; type?: string; AND?: unknown; OR?: { id?: { in: string[] }; program_key?: { in: string[] } }[] }
    const libDb = {
      ...db,
      products: { findMany: async ({ where }: { where: Where }) => where.AND ? [] : where.is_active === true ? (sale ? [pig, row] : [pig])
        : where.is_active === false && where.type === "desktop_program" && !sale ? [row].filter(r => where.OR!.some(c => c.id?.in.includes(r.id) || c.program_key?.in.includes(r.program_key))) : [] },
      orders: { findMany: async () => [] }, point_redemptions: { findMany: async () => [] }, user_whitelist_access: { findMany: async () => [] },
      user_program_access: { findUnique: async () => null, findMany: async () => [{ product_id: pigId, status: "ACTIVE", expires_at: new Date("9999-12-31T00:00:00Z") }] },
    }
    const lib = async () => (await readTikkiesLibrary(libDb as never, "tester@example.test", now, "https://aclassstore.com", undefined, tester)).games as Record<string, unknown>[]
    let games = await lib()
    const pigRow = games.find(g => g.id === pigId)!
    assert.deepEqual([pigRow.platform, pigRow.access, "integration" in pigRow], ["program", "owned", false], "AC Pig Panic rows stay as they were")
    const soon = games.find(g => g.id === diamondId)!
    assert.deepEqual([soon.platform, soon.access, soon.comingSoon, soon.preview, soon.expiresAt], ["program", "locked", true, true, null])
    assert.deepEqual(soon.integration, { engine: "minecraft", programKey: "ac_diamond" })
    process.env.TIKKIES_TESTER_EMAILS = "other@example.test"
    assert.equal((await lib()).some(g => g.id === diamondId), false, "not a tester: not listed at all")
    process.env.TIKKIES_TESTER_EMAILS = "tester@example.test"; process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = ""
    assert.equal((await lib()).some(g => g.id === diamondId), false, "inactive and not coming soon: hidden")
    sale = true; games = await lib()
    const onSale = games.find(g => g.id === diamondId)!
    assert.deepEqual([onSale.access, onSale.comingSoon, onSale.integration], ["locked", undefined, { engine: "minecraft", programKey: "ac_diamond" }], "on sale: a normal program row that names AC Diamond")
  } finally {
    for (const [name, value] of [["TIKKIES_COMING_SOON_PRODUCT_IDS", env.soon], ["TIKKIES_TESTER_EMAILS", env.testers]] as const) { if (value === undefined) delete process.env[name]; else process.env[name] = value }
  }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
