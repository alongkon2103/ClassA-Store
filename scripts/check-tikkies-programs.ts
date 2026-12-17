// Engine-based desktop programs (Godot): files, signed downloads, RSA game licence, access and manifest.
// Run: node --import tsx scripts/check-tikkies-programs.ts   (no database, test-only keys)
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import crypto from "node:crypto"

async function main() {
  const temporary = fs.mkdtempSync(path.join(os.tmpdir(), "tikkies-program-test-"))
  process.env.DESKTOP_PROGRAM_DIR = temporary
  process.env.NEXTAUTH_SECRET = "test-only-download-secret"
  const ed = crypto.generateKeyPairSync("ed25519")
  process.env.LICENCE_PRIVATE_KEY = ed.privateKey.export({ type: "pkcs8", format: "pem" }).toString()
  const rsa = crypto.generateKeyPairSync("rsa", { modulusLength: 2048 })
  process.env.GAME_LICENCE_RSA_PRIVATE_KEY = Buffer.from(rsa.privateKey.export({ type: "pkcs8", format: "pem" }).toString()).toString("base64")
  const gameId = "11111111-1111-4111-8111-111111111111", storeId = "22222222-2222-4222-8222-222222222222"
  try {
    const P = await import("../lib/integrations/tikkiesPrograms")
    // ---- release files
    assert.equal(P.readProgramRelease("golf_vacuum"), null, "no files uploaded yet")
    const dir = path.join(temporary, "golf_vacuum", "0.1.0"); fs.mkdirSync(dir, { recursive: true })
    const files = { "GolfVacuum.exe": Buffer.from("MZ-test-exe"), "GolfVacuum.pck": Buffer.from("GDPC-test-pack"), "spec.json": Buffer.from('{"schemaVersion":1}') }
    for (const [n, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, n), b)
    const meta = { version: "0.1.0", files: Object.entries(files).map(([name, b]) => ({ name, size: b.length, sha256: crypto.createHash("sha256").update(b).digest("hex") })) }
    fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify(meta)); fs.writeFileSync(path.join(temporary, "golf_vacuum", "current.json"), '{"version":"0.1.0"}')
    const release = P.readProgramRelease("golf_vacuum")!
    assert.equal(release.files.length, 3)
    fs.writeFileSync(path.join(dir, "GolfVacuum.pck"), "tampered-size")
    assert.equal(P.readProgramRelease("golf_vacuum"), null, "a file whose size differs from meta.json is refused")
    fs.writeFileSync(path.join(dir, "GolfVacuum.pck"), files["GolfVacuum.pck"])
    assert.equal(P.programFilePath("golf_vacuum", "0.1.0", "../../etc/passwd"), null)
    assert.equal(P.programFilePath("golf_vacuum", "../x", "GolfVacuum.exe"), null)
    // ---- the second Godot game (AC Car Wash): its own files only
    assert.equal(P.isProgramKey("ac_car_wash"), true)
    const cw = path.join(temporary, "ac_car_wash", "0.1.0"); fs.mkdirSync(cw, { recursive: true })
    const cwFiles = { "ACCarWash.exe": Buffer.from("MZ-car-wash"), "ACCarWash.pck": Buffer.from("GDPC-car-wash"), "spec.json": Buffer.from('{"schemaVersion":1}') }
    for (const [n, b] of Object.entries(cwFiles)) fs.writeFileSync(path.join(cw, n), b)
    fs.writeFileSync(path.join(cw, "meta.json"), JSON.stringify({ version: "0.1.0", files: Object.entries(cwFiles).map(([name, b]) => ({ name, size: b.length, sha256: crypto.createHash("sha256").update(b).digest("hex") })) }))
    fs.writeFileSync(path.join(temporary, "ac_car_wash", "current.json"), '{"version":"0.1.0"}')
    assert.deepEqual(P.readProgramRelease("ac_car_wash")!.files.map(f => f.name), ["ACCarWash.exe", "ACCarWash.pck", "spec.json"])
    assert.equal(P.programFilePath("ac_car_wash", "0.1.0", "GolfVacuum.exe"), null, "another game's file name is not served")
    assert.match(P.signGameLicence("ac_car_wash", storeId, new Date("2027-01-01T00:00:00Z"), new Date("2026-12-09T00:00:00Z")).payload, /^program=ac_car_wash\n/)
    // ---- the third Godot game (AC Farmer): its own files only
    assert.equal(P.isProgramKey("ac_farmer"), true)
    const fm = path.join(temporary, "ac_farmer", "0.1.0"); fs.mkdirSync(fm, { recursive: true })
    const fmFiles = { "ACFarmer.exe": Buffer.from("MZ-farmer"), "ACFarmer.pck": Buffer.from("GDPC-farmer"), "spec.json": Buffer.from('{"schemaVersion":1}') }
    for (const [n, b] of Object.entries(fmFiles)) fs.writeFileSync(path.join(fm, n), b)
    fs.writeFileSync(path.join(fm, "meta.json"), JSON.stringify({ version: "0.1.0", files: Object.entries(fmFiles).map(([name, b]) => ({ name, size: b.length, sha256: crypto.createHash("sha256").update(b).digest("hex") })) }))
    fs.writeFileSync(path.join(temporary, "ac_farmer", "current.json"), '{"version":"0.1.0"}')
    assert.deepEqual(P.readProgramRelease("ac_farmer")!.files.map(f => f.name), ["ACFarmer.exe", "ACFarmer.pck", "spec.json"])
    assert.equal(P.programFilePath("ac_farmer", "0.1.0", "ACCarWash.exe"), null, "another game's file name is not served")
    assert.match(P.signGameLicence("ac_farmer", storeId, new Date("2027-01-01T00:00:00Z"), new Date("2026-12-16T00:00:00Z")).payload, /^program=ac_farmer\n/)
    // ---- signed downloads
    const url = new URL(P.signProgramDownload(new URL("https://aclassstore.com"), storeId, "golf_vacuum", "0.1.0", "GolfVacuum.pck"))
    const sp = url.searchParams
    assert.equal(url.pathname, "/api/desktop/program/download")
    assert.equal(P.verifyProgramDownload(storeId, "golf_vacuum", "0.1.0", "GolfVacuum.pck", Number(sp.get("exp")), sp.get("sig")!), true)
    assert.equal(P.verifyProgramDownload(storeId, "golf_vacuum", "0.1.0", "GolfVacuum.exe", Number(sp.get("exp")), sp.get("sig")!), false, "signature is per file")
    assert.equal(P.verifyProgramDownload(gameId, "golf_vacuum", "0.1.0", "GolfVacuum.pck", Number(sp.get("exp")), sp.get("sig")!), false, "signature is per account")
    assert.equal(P.verifyProgramDownload(storeId, "golf_vacuum", "0.1.0", "GolfVacuum.pck", Date.now() - 1, sp.get("sig")!), false, "expired")
    // ---- RSA game licence (what the Godot game verifies with Crypto.verify)
    const now = new Date("2026-12-05T00:00:00Z")
    const gl = P.signGameLicence("golf_vacuum", storeId, new Date("2027-01-01T00:00:00Z"), now)
    assert.equal(gl.payload, `program=golf_vacuum\naccount=${storeId}\nissued=2026-12-05T00:00:00Z\nnot-after=2026-12-08T00:00:00Z\n`)
    assert.equal(crypto.verify("sha256", Buffer.from(gl.payload), rsa.publicKey, Buffer.from(gl.signature, "base64")), true)
    assert.equal(P.signGameLicence("golf_vacuum", storeId, new Date("2026-12-06T00:00:00Z"), now).notAfter, "2026-12-06T00:00:00Z", "capped by access expiry")
    // ---- manifest
    let isActive = false, role = "admin", hwid: string | null = null, membershipKeys = "", nativeStatus = "ACTIVE", purchased: { status: string; expires_at: Date } | null = null
    process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = gameId
    const db = {
      // users.tikkies_hwid is read/claimed with SQL (lib/integrations/tikkiesDevice.ts), apart from the Desktop Program's users.hwid.
      $queryRaw: async (q: TemplateStringsArray) => q.join("?").includes("tikkies_hwid") ? [{ tikkies_hwid: hwid }] : [{ id: storeId, email: "member@example.com", nativeStatus, hwid: "desktop-program-device-64" }],
      $executeRaw: async (q: TemplateStringsArray, machineId: string, userId: string) => {
        assert.match(q.join("?"), /SET tikkies_hwid = \? WHERE id = \?::uuid AND tikkies_hwid IS NULL/); assert.equal(userId, storeId)
        if (hwid !== null) return 0; hwid = machineId; return 1
      },
      accounts: { findMany: async () => [{ user_id: storeId }] },
      products: { findFirst: async () => ({ id: gameId, program_key: "golf_vacuum", is_active: isActive, name_th: "ดูดลูกกอล์ฟ", name_en: "Golf Vacuum Live" }) },
      user_program_access: { findUnique: async () => purchased },
      orders: { findMany: async () => [] },
      users: {
        findUnique: async () => ({ id: storeId, email: "member@example.com", nativeStatus, role, hwid: "desktop-program-device-64" }),
      },
    }
    const identities = [{ provider: "google" as const, providerAccountId: "admin-subject" }]
    const input = P.parseProgramRequest({ email: "Member@Example.com", productId: gameId, machineId: "machine-12345678", identities })
    const issue = (over = {}) => { process.env.TIKKIES_MEMBERSHIP_PROGRAM_KEYS = membershipKeys; return P.issueTikkiesProgram(db as never, { ...input, ...over }, now, "https://aclassstore.com") }
    // coming soon: a tester (TIKKIES_TESTER_EMAILS, by store email, via a linked sign-in) plays it; nobody else gets it
    process.env.TIKKIES_TESTER_EMAILS = " other@example.com, MEMBER@example.com ,not-an-email"
    // spec only (Tikkies showing the game page): spec.json link only, no licences, the PC is NOT bound
    const view = await issue({ purpose: "spec" })
    assert.equal("licence" in view, false); assert.equal("gameLicence" in view, false); assert.equal(hwid, null, "viewing the game does not bind the PC")
    assert.deepEqual(view.files.map(f => [f.name, f.url === null]), [["GolfVacuum.exe", true], ["GolfVacuum.pck", true], ["spec.json", false]])
    assert.equal(P.parseProgramRequest({ ...input, purpose: "spec" }).purpose, "spec")
    assert.throws(() => P.parseProgramRequest({ ...input, purpose: "play" }), /invalid_input/)
    const m = await issue()
    if (!m.gameLicence || !m.licence) throw new Error("a play manifest carries licences")
    assert.equal(m.gameLicence.notAfter, "2026-12-06T00:00:00Z", "licences for the game last one day"); assert.equal(m.licence.notAfter, m.gameLicence.notAfter)
    assert.equal(m.programKey, "golf_vacuum"); assert.equal(m.engine, "godot"); assert.equal(m.access, "preview"); assert.equal(m.version, "0.1.0")
    assert.deepEqual(m.files.map(f => f.name), ["GolfVacuum.exe", "GolfVacuum.pck", "spec.json"])
    assert.equal(crypto.verify("sha256", Buffer.from(m.gameLicence.payload), rsa.publicKey, Buffer.from(m.gameLicence.signature, "base64")), true)
    const [body, sig] = m.licence.token.split(".")
    assert.equal(crypto.verify(null, Buffer.from(body, "base64url"), ed.publicKey, Buffer.from(sig, "base64url")), true)
    assert.equal(hwid, "machine-12345678", "device bound (users.tikkies_hwid) like the Minecraft program; the Desktop Program's users.hwid is not in the way")
    await assert.rejects(issue({ machineId: "another-machine-1" }), /program_device_mismatch/)
    await assert.rejects(issue({ identities: undefined }), /game_not_found/, "a tester must come through a linked sign-in, not an email claim")
    process.env.TIKKIES_TESTER_EMAILS = "other@example.com"
    assert.equal(role, "admin"); await assert.rejects(issue(), /game_not_found/, "coming soon: a shop admin who is not a tester does not get the game")
    membershipKeys = "golf_vacuum"; await assert.rejects(issue(), /game_not_found/, "coming soon wins over membership until released")
    delete process.env.TIKKIES_TESTER_EMAILS; await assert.rejects(issue(), /game_not_found/, "no testers set: nobody")
    process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = ""; membershipKeys = ""
    await assert.rejects(issue(), /game_not_found/, "inactive, not coming soon, not released: hidden")
    purchased = { status: "ACTIVE", expires_at: new Date("2027-06-01T00:00:00Z") }
    assert.equal((await issue()).access, "purchase", "taken off sale: an account that bought it still plays it")
    purchased = { status: "REVOKED", expires_at: new Date("2027-06-01T00:00:00Z") }; await assert.rejects(issue(), /game_not_found/, "taken off sale: a refunded buyer gets nothing")
    purchased = null
    // released to members: the product stays inactive (never sold alone), key in TIKKIES_MEMBERSHIP_PROGRAM_KEYS
    membershipKeys = "golf_vacuum"
    await assert.rejects(issue(), /game_not_owned/, "no membership, no purchase")
    purchased = { status: "ACTIVE", expires_at: new Date("2027-06-01T00:00:00Z") }
    assert.equal((await issue()).access, "purchase")
    purchased = { status: "REVOKED", expires_at: new Date("2027-06-01T00:00:00Z") }; await assert.rejects(issue(), /account_blocked|game_not_owned/)
    purchased = null; nativeStatus = "KICKED"; await assert.rejects(issue(), /account_blocked/)
    nativeStatus = "ACTIVE"
    fs.rmSync(path.join(temporary, "golf_vacuum", "current.json")); purchased = { status: "ACTIVE", expires_at: new Date("2027-06-01T00:00:00Z") }
    await assert.rejects(issue(), /program_files_unavailable/)
    for (const bad of [{ email: "x" }, { productId: "../x" }, { machineId: "bad\nid" }, { url: "https://evil.test" }]) assert.throws(() => P.parseProgramRequest({ ...{ email: "a@b.co", productId: gameId, machineId: "machine-12345678" }, ...bad }), /invalid_input/)
    const env = process.env.GAME_LICENCE_RSA_PRIVATE_KEY; delete process.env.GAME_LICENCE_RSA_PRIVATE_KEY
    await assert.rejects(issue(), /program_not_configured/); process.env.GAME_LICENCE_RSA_PRIVATE_KEY = env
    // ---- library rows (what Tikkies "My games" shows)
    const { readTikkiesLibrary } = await import("../lib/integrations/tikkiesLibrary")
    const product = { id: gameId, slug: "golf-vacuum-live", name_th: "Golf Vacuum Live", name_en: "Golf Vacuum Live", description_th: "", description_en: "", type: "desktop_program",
      info_page_url: null, roblox_place_ids: [], program_key: "golf_vacuum", product_images: [] }
    let libRole = "admin", libPurchased: { status: string; expires_at: Date } | null = null
    const libDb = {
      $queryRaw: async () => [{ id: storeId, email: "member@example.com", nativeStatus: "ACTIVE", hwid: null }],
      accounts: { findMany: async () => [{ user_id: storeId }] },
      users: { findUnique: async () => ({ id: storeId, email: "member@example.com", nativeStatus: "ACTIVE", hwid: null, role: libRole }) },
      products: { findMany: async ({ where }: { where: { is_active?: boolean; type?: unknown; AND?: unknown[] } }) =>
        where.AND ? (libPurchased?.status === "ACTIVE" ? [product] : []) : where.is_active === false && where.type === "desktop_program" ? [product] : [] },
      orders: { findMany: async () => [] }, user_program_access: { findMany: async () => [], findUnique: async () => libPurchased },
      point_redemptions: { findMany: async () => [] }, user_whitelist_access: { findMany: async () => [] },
      product_gifts: { findMany: async ({ where }: { where: { product_id: string } }) => { libImageReads++; return where.product_id === gameId ? [{ id: "gift-1", url: "/uploads/farm-guide.png", filename: "Gift guide" }] : [] } },
    }
    let libImageReads = 0
    const lib = (productId?: string) => readTikkiesLibrary(libDb as never, "member@example.com", now, "https://aclassstore.com", productId, identities)
    process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = gameId; process.env.TIKKIES_MEMBERSHIP_PROGRAM_KEYS = ""; process.env.TIKKIES_TESTER_EMAILS = "member@example.com"
    libRole = "customer"
    let row = (await lib()).games.find((g: { id: string }) => g.id === gameId) as Record<string, unknown>
    assert.equal(row.comingSoon, true); assert.equal(row.preview, true, "a tester sees and can play it, whatever the store role"); assert.equal(row.platform, "program")
    assert.deepEqual(row.integration, { engine: "godot", programKey: "golf_vacuum" })
    assert.equal("imageAssets" in row, false); assert.equal(libImageReads, 0, "the catalog list never reads images")
    // a tester opening the coming soon game (Tikkies' Images tab) gets the images uploaded on the product page
    row = (await lib(gameId)).games.find((g: { id: string }) => g.id === gameId) as Record<string, unknown>
    assert.deepEqual(row.imageAssets, [{ id: "gift-1", name: "Gift guide", url: "https://aclassstore.com/uploads/farm-guide.png" }])
    libRole = "admin"; process.env.TIKKIES_TESTER_EMAILS = "other@example.com"
    assert.equal((await lib()).games.some((g: { id: string }) => g.id === gameId), false, "not a tester (even a shop admin): not listed at all")
    delete process.env.TIKKIES_TESTER_EMAILS
    assert.equal((await lib()).games.some((g: { id: string }) => g.id === gameId), false, "no testers set: listed to nobody")
    process.env.TIKKIES_COMING_SOON_PRODUCT_IDS = ""; process.env.TIKKIES_MEMBERSHIP_PROGRAM_KEYS = "golf_vacuum"
    row = (await lib()).games.find((g: { id: string }) => g.id === gameId) as Record<string, unknown>
    assert.equal(row.comingSoon, undefined); assert.equal(row.access, "locked", "released, but this customer has no membership")
    process.env.TIKKIES_MEMBERSHIP_PROGRAM_KEYS = ""
    assert.equal((await lib()).games.some((g: { id: string }) => g.id === gameId), false, "unreleased and not coming soon: hidden")
    libPurchased = { status: "ACTIVE", expires_at: new Date("2027-06-01T00:00:00Z") }
    row = (await lib()).games.find((g: { id: string }) => g.id === gameId) as Record<string, unknown>
    assert.equal(row?.access, "owned", "taken off sale: still listed for the account that bought it")
    console.log("PASS tikkies programs: files, signed downloads, RSA game licence, coming soon for testers only, membership/purchase access, device binding")
  } finally { fs.rmSync(temporary, { recursive: true, force: true }) }
}
main().catch((e) => { console.error(e); process.exit(1) })
