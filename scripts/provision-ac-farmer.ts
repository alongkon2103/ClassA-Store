// Creates (once) the AC Farmer product: the third Godot desktop program, sold like AC Golfee / AC Car Wash (price,
// permanent package and category copied from the live GOLFEE row at run time, never typed here), program_key
// ac_farmer, with its cover + screenshots. It starts is_active=false (not on the store pages / checkout); Tikkies
// lists it only to the testers in TIKKIES_TESTER_EMAILS once its id is in TIKKIES_COMING_SOON_PRODUCT_IDS, until
// the owner opens it.
//
// Dry run (default) changes nothing: it prints the rows it would create. --execute creates them in one transaction.
// Run on the server from the release directory that has this script:
//   node --env-file=/var/www/ClassA-Store/.env --import tsx scripts/provision-ac-farmer.ts [--execute]
// Afterwards (by hand): add PRODUCT_ID to TIKKIES_COMING_SOON_PRODUCT_IDS in .env AND the AClassStore PM2 env,
// `pm2 restart AClassStore --update-env`, `pm2 save`; publish the game files (storage/program/ac_farmer/<version>);
// then scripts/seed-ac-farmer-defaults.ts.
import assert from "node:assert/strict"
import { prisma } from "../lib/prisma"

const PRODUCT_ID = "1770ebec-7f68-4759-aed4-7a025d132b37"
const SLUG = "ac-farmer"
const PROGRAM_KEY = "ac_farmer"
const NAME = "AC Farmer"
const GOLFEE = "5b0c3f7e-2a61-4d8e-9c3b-7f4e1a2d6c90"
const IMAGES = ["/uploads/ac-farmer-cover.webp", "/uploads/ac-farmer-play.webp", "/uploads/ac-farmer-gifts.webp"]
const execute = process.argv.includes("--execute")

async function main() {
  const golfee = await prisma.products.findUnique({ where: { id: GOLFEE }, include: { product_variants: true } })
  assert.ok(golfee && golfee.type === "desktop_program", "GOLFEE product to mirror")
  const package0 = golfee.product_variants.find(v => v.is_active !== false && (v.variant_type ?? "normal") === "normal")
  assert.ok(package0, "GOLFEE has an active package")
  const plan = {
    product: { id: PRODUCT_ID, slug: SLUG, type: "desktop_program", program_key: PROGRAM_KEY, is_active: false, is_featured: false,
      price: golfee.price, category_id: golfee.category_id,
      name_th: NAME, name_en: NAME,
      description_th: "<p>AC Farmer เป็นเกมแนว Interactive ที่ผู้เล่นรับบทชาวนาไทย ถือเคียวเดินลุยทุ่งนาเกี่ยวข้าวให้หมดนาเพื่อคว้าชัยชนะในแต่ละรอบ โดยระหว่างเล่น ผู้ชมไลฟ์สามารถส่งของขวัญเพื่อแกล้งให้ข้าวงอกกลับ (หุ่นไล่กา ถุงปุ๋ย ต้นไม้ศักดิ์สิทธิ์) หรือช่วยเกี่ยว (อีกา รถแทรกเตอร์ UFO อุกกาบาต) ได้ตลอดเวลา พร้อมรูปโปรไฟล์และชื่อคนส่งของขวัญในเกม</p>",
      description_en: "<p><strong>AC Farmer</strong> is an interactive game where the player is a Thai rice farmer, walking through the paddy with a sickle to harvest the whole field and win each round. During gameplay, live viewers can send gifts to make the rice grow back (a scarecrow, a fertilizer sack, a sacred tree) or to help with the harvest (crows, a tractor, a UFO, a meteor shower) at any time, with each sender's profile picture and name shown in the game.</p>" },
    variant: { duration_type: package0.duration_type, duration_days: package0.duration_days, label_th: package0.label_th, label_en: package0.label_en,
      price: package0.price, is_active: true, sort_order: 0, variant_type: "normal" },
    images: IMAGES,
  }
  const result = await prisma.$transaction(async tx => {
    const existing = await tx.products.findMany({ where: { OR: [{ id: PRODUCT_ID }, { slug: SLUG }, { program_key: PROGRAM_KEY }] },
      select: { id: true, slug: true, type: true, program_key: true } })
    if (existing.length) {
      assert.equal(existing.length, 1, "ac_farmer product rows conflict")
      assert.deepEqual(existing[0], { id: PRODUCT_ID, slug: SLUG, type: "desktop_program", program_key: PROGRAM_KEY }, "existing product was changed by hand; not touching it")
      return { created: false, productId: PRODUCT_ID }
    }
    if (!execute) return { created: false, dryRun: true, plan: { ...plan, product: { ...plan.product, price: String(plan.product.price) }, variant: { ...plan.variant, price: String(plan.variant.price) } } }
    await tx.products.create({ data: plan.product })
    await tx.product_variants.create({ data: { product_id: PRODUCT_ID, ...plan.variant } })
    for (const [i, url] of IMAGES.entries()) await tx.product_images.create({ data: { product_id: PRODUCT_ID, url, sort_order: i, alt_text: NAME } })
    const bundles = await tx.products.findMany({ where: { bundle_includes_tikkies: true }, select: { bundle_product_ids: true } })
    assert.ok(bundles.every(b => !b.bundle_product_ids.includes(PRODUCT_ID)), "membership access comes from TIKKIES_MEMBERSHIP_PROGRAM_KEYS, not bundle children")
    return { created: true, productId: PRODUCT_ID, slug: SLUG, active: false, price: String(plan.product.price), images: IMAGES.length }
  }, { isolationLevel: "Serializable", timeout: 15000 })
  console.log(JSON.stringify(result, null, 1))
}
main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1 }).finally(() => prisma.$disconnect())
