import assert from "node:assert/strict"
import crypto from "node:crypto"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { NextRequest } from "next/server"

const pluginDir = fs.mkdtempSync(path.join(os.tmpdir(), "tikkies-minecraft-route-"))
process.env.DESKTOP_PLUGIN_DIR = pluginDir

const token = crypto.randomBytes(48).toString("base64url")
process.env.TIKKIES_API_KEY_SHA256 = crypto.createHash("sha256").update(token).digest("hex")
process.env.TIKKIES_API_ENABLED = "true"
process.env.NEXTAUTH_SECRET = "test-only-download-secret"
process.env.NEXT_PUBLIC_APP_URL = "https://aclassstore.com"
let limited = false, transactions = 0
const db = {
  $queryRaw: async (parts: TemplateStringsArray, ...values: unknown[]) => parts.join().includes("INSERT") ? [values[0], values[1]].map(key_hash => ({ key_hash, count: limited ? 999999 : 1, reset_at: new Date(Date.now() + 60000) })) : [],
  $executeRaw: async () => 0,
  $transaction: async (fn: (tx: unknown) => unknown) => { transactions++; return fn(db) },
  // admin plugin upload and the signed download (AC Pig Panic, AC Diamond)
  products: {
    findFirst: async ({ where }: { where: { program_key: string } }) => ["ac_pig_panic", "ac_diamond"].includes(where.program_key) ? { id: "33333333-3333-4333-8333-333333333333", program_key: where.program_key, name_en: "x", name_th: "x" } : null,
    findMany: async () => ["ac_pig_panic", "ac_diamond"].map(program_key => ({ id: program_key, program_key, name_en: program_key, name_th: program_key })),
  },
  users: { findUnique: async () => ({ email: "buyer@example.com" }) },
}
const file = require.resolve("../lib/prisma")
require.cache[file] = { id: file, filename: file, loaded: true, exports: { prisma: db } } as NodeModule
let isAdmin = true
const adminFile = require.resolve("../lib/adminAuth")
require.cache[adminFile] = { id: adminFile, filename: adminFile, loaded: true, exports: { validateAdmin: async () => isAdmin ? { isValid: true } : { isValid: false, response: new Response(null, { status: 403 }) } } } as NodeModule
const { POST } = require("../app/api/integrations/tikkies/minecraft/route")
const body = { email: "buyer@example.com", productId: "11111111-1111-4111-8111-111111111111", machineId: "machine-12345678" }
const req = (value: unknown = body, auth: string | null = token, suffix = "") => new NextRequest("https://aclassstore.com/api/integrations/tikkies/minecraft" + suffix, { method: "POST", headers: { "content-type": "application/json", ...(auth ? { authorization: "Bearer " + auth } : {}) }, body: JSON.stringify(value) })
async function main() {
  assert.equal((await POST(req(body, null))).status, 401)
  assert.equal((await POST(req(body, "b".repeat(48)))).status, 401)
  process.env.TIKKIES_API_ENABLED = "false"; assert.equal((await POST(req())).status, 403); process.env.TIKKIES_API_ENABLED = "true"
  assert.equal((await POST(req({ ...body, url: "https://evil.test" }))).status, 400)
  assert.equal((await POST(req(body, token, "?email=forged@example.com"))).status, 400)
  assert.equal((await POST(req({ ...body, machineId: "x".repeat(9000) }))).status, 400)
  assert.equal(transactions, 0, "invalid/private requests must never touch entitlements or HWID")
  limited = true
  let response = await POST(req()); assert.equal(response.status, 429); assert.ok(response.headers.get("retry-after")); assert.equal(transactions, 0)
  limited = false
  response = await POST(req()); assert.equal(response.status, 403); assert.match(response.headers.get("cache-control") || "", /no-store/)
  assert.equal((await response.json()).error, "game_not_owned"); assert.equal(transactions, 1)
  console.log("PASS Minecraft store route: private credentials, bounded input, current entitlement, no-store and rate limits")
  await pluginRoutes()
  console.log("PASS plugin admin/download routes: AC Diamond upload needs a valid tikkies-spec.json, the list summarises it, downloads are named per program")
}

async function pluginRoutes() {
  const admin = await import("../app/api/admin/desktop/plugin/route")
  const download = await import("../app/api/desktop/plugin/download/route")
  const { signDownload, addStoredEntry } = await import("../lib/desktopPlugin")
  // a one-entry STORED zip: tikkies-spec.json (or any file) at the JAR root
  const zipWith = (name: string, data: Buffer) => { const empty = Buffer.alloc(22); empty.writeUInt32LE(0x06054b50); return addStoredEntry(empty, name, data) }
  const upload = async (program: string, version: string, jar: Buffer) => {
    const form = new FormData(); form.set("program", program); form.set("version", version); form.set("file", new File([new Uint8Array(jar)], "plugin.jar"))
    return (await admin.POST(new NextRequest("https://aclassstore.com/api/admin/desktop/plugin", { method: "POST", body: form })))!
  }
  const spec = { schemaVersion: 1, protocol: "tikkies-minecraft-v1", programKey: "ac_diamond", version: "0.2.0", name: "AC Diamond", name_en: "AC Diamond",
    effects: [{ key: "steal", name: "ขโมยเพชร", name_en: "Diamond Thief", category: "troll" }],
    settings: [{ key: "events.steal.diamonds", type: "int", min: 0, default: 50, label: "ขโมยเพชร: จำนวนเพชร (เม็ด)" }],
    defaultActions: [{ trigger: { type: "gift", giftId: "5655", giftName: "Rose" }, effect: "steal" }] }
  try {
    isAdmin = false; assert.equal((await upload("ac_diamond", "0.2.0", zipWith("tikkies-spec.json", Buffer.from(JSON.stringify(spec))))).status, 403); isAdmin = true
    let response = await upload("ac_diamond", "0.2.0", zipWith("plugin.yml", Buffer.from("name: ACDiamond")))
    assert.equal(response.status, 400); assert.match((await response.json()).error, /tikkies-spec\.json: missing at the JAR root/)
    response = await upload("ac_diamond", "0.2.1", zipWith("tikkies-spec.json", Buffer.from(JSON.stringify(spec))))
    assert.equal(response.status, 400); assert.match((await response.json()).error, /not the uploaded version/)
    assert.equal(fs.existsSync(path.join(pluginDir, "ac_diamond")), false, "refused uploads store nothing")
    response = await upload("ac_diamond", "0.2.0", zipWith("tikkies-spec.json", Buffer.from(JSON.stringify(spec))))
    assert.equal(response.status, 200)
    const saved = (await response.json()).plugin
    assert.deepEqual(saved.spec, { version: "0.2.0", effects: 1, settings: 1, defaultActions: 1 }, "the admin answer summarises the spec")
    response = await upload("ac_pig_panic", "1.3.9", zipWith("plugin.yml", Buffer.from("name: ACPigPanic")))
    assert.equal(response.status, 200)
    assert.deepEqual(Object.keys((await response.json()).plugin), ["version", "sha256", "size", "uploaded_at"], "AC Pig Panic upload unchanged")
    const listed = (await (await admin.GET())!.json()).programs
    assert.deepEqual(listed.map((p: { program_key: string; plugin: { version: string; spec?: unknown } }) => [p.program_key, p.plugin.version, p.plugin.spec ?? null]), [["ac_pig_panic", "1.3.9", null], ["ac_diamond", "0.2.0", { version: "0.2.0", effects: 1, settings: 1, defaultActions: 1 }]])
    for (const [program, version, filename] of [["ac_pig_panic", "1.3.9", "ACPigPanic.jar"], ["ac_diamond", "0.2.0", "ACDiamond.jar"]]) {
      const account = "22222222-2222-4222-8222-222222222222", { exp, sig } = signDownload(account, program, version)
      const res = await download.GET(new NextRequest("https://aclassstore.com/api/desktop/plugin/download?" + new URLSearchParams({ program, account, v: version, exp: String(exp), sig })))
      assert.equal(res.status, 200); assert.equal(res.headers.get("content-disposition"), `attachment; filename="${filename}"`)
      const body = Buffer.from(await res.arrayBuffer())
      assert.ok(body.includes(Buffer.from(`account=${account}
program=${program}
`)))
    }
  } finally { fs.rmSync(pluginDir, { recursive: true, force: true }) }
}
main().catch(error => { console.error(error); process.exitCode = 1 })
