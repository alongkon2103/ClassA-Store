// Creates (once) the Golf Vacuum Live product: a Godot desktop program that is part of Tikkies membership.
// It stays is_active=false so it never appears on the store pages or checkout; Tikkies lists it through
// TIKKIES_COMING_SOON_PRODUCT_IDS (coming soon) or TIKKIES_MEMBERSHIP_PROGRAM_KEYS (released to members).
// Run on the server: node --import tsx scripts/provision-golf-vacuum.ts [--image /uploads/<cover>.png] [--check]
import assert from "node:assert/strict"
import { prisma } from "../lib/prisma"

const PRODUCT_ID = "5b0c3f7e-2a61-4d8e-9c3b-7f4e1a2d6c90"
const SLUG = "golf-vacuum-live"

async function main() {
  const imageArg = process.argv.indexOf("--image"), image = imageArg > 0 ? process.argv[imageArg + 1] : null
  if (image !== null) assert.match(image, /^(\/uploads\/[A-Za-z0-9._-]{1,120}|https:\/\/[^\s]{1,500})$/, "image must be an uploaded /uploads/ path or https URL")
  const result = await prisma.$transaction(async tx => {
    const existing = await tx.products.findMany({ where: { OR: [{ id: PRODUCT_ID }, { slug: SLUG }, { program_key: "golf_vacuum" }] },
      select: { id: true, slug: true, type: true, is_active: true, program_key: true } })
    let created = false
    if (existing.length) {
      assert.equal(existing.length, 1, "golf_vacuum product rows conflict")
      assert.deepEqual(existing[0], { id: PRODUCT_ID, slug: SLUG, type: "desktop_program", is_active: false, program_key: "golf_vacuum" }, "existing product was changed by hand; not touching it")
    } else if (!process.argv.includes("--check")) {
      await tx.products.create({ data: {
        id: PRODUCT_ID, slug: SLUG, type: "desktop_program", program_key: "golf_vacuum", is_active: false, is_featured: false, price: 0,
        name_th: "Golf Vacuum Live (ดูดลูกกอล์ฟ)", name_en: "Golf Vacuum Live",
        description_th: "เกม TikTok LIVE แนวดูดลูกกอล์ฟ (Godot) สำหรับสมาชิก Tikkies — ผู้ชมส่งของขวัญมาช่วยหรือแกล้ง ลูกกอล์ฟได้ถึง 1 ล้านลูก เล่นและตั้งค่าผ่านโปรแกรม Tikkies",
        description_en: "A TikTok LIVE golf-ball vacuum game (Godot) for Tikkies members — viewers' gifts help or prank, up to a million balls. Play and configure it from Tikkies.",
      } })
      created = true
    }
    if (image && !process.argv.includes("--check")) {
      const images = await tx.product_images.findMany({ where: { product_id: PRODUCT_ID }, select: { url: true } })
      if (!images.some(i => i.url === image)) await tx.product_images.create({ data: { product_id: PRODUCT_ID, url: image, sort_order: 0, alt_text: "Golf Vacuum Live" } })
    }
    const bundles = await tx.products.findMany({ where: { OR: [{ bundle_all_ac_games: true }, { bundle_includes_tikkies: true }] }, select: { bundle_product_ids: true } })
    assert.ok(bundles.every(b => !b.bundle_product_ids.includes(PRODUCT_ID)), "membership access comes from TIKKIES_MEMBERSHIP_PROGRAM_KEYS, not bundle children")
    return { created, productId: PRODUCT_ID, slug: SLUG, active: false }
  }, { isolationLevel: "Serializable", timeout: 15000 })
  console.log(JSON.stringify(result))
}
main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1 }).finally(() => prisma.$disconnect())
