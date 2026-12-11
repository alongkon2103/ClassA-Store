// Creates (once) the AC Diamond product: a second managed Minecraft program next to AC Pig Panic, program_key
// ac_diamond, sold the same way (price, packages and category copied from the live AC Pig Panic row at run time,
// never typed here). It starts is_active=false (not on the store pages / checkout); Tikkies lists it only to the
// testers in TIKKIES_TESTER_EMAILS once its id is in TIKKIES_COMING_SOON_PRODUCT_IDS, until the owner opens it.
//
// Dry run (default) changes nothing: it prints the AC Pig Panic row it copies from (descriptions included, to
// compare the wording) and the exact rows it would create. --execute creates them in one transaction.
// Run on the server from the release directory that has this script:
//   node --env-file=/var/www/ClassA-Store/.env --import tsx scripts/provision-ac-diamond.ts [--image /uploads/ac-diamond-cover.webp ...] [--execute]
// Afterwards (by hand): add PRODUCT_ID to TIKKIES_COMING_SOON_PRODUCT_IDS in .env AND the AClassStore PM2 env,
// `pm2 restart AClassStore --update-env`, `pm2 save`; upload the plugin (Admin > Desktop plugin, program ac_diamond);
// then scripts/seed-ac-diamond-defaults.ts.
import assert from "node:assert/strict"
import { parseArgs } from "node:util"
import { prisma } from "../lib/prisma"

const PRODUCT_ID = "d22f8a50-67e4-42e9-b851-5775e682a780"
const SLUG = "ac-diamond"
const PROGRAM_KEY = "ac_diamond"
const NAME = "AC Diamond"
// Same pattern as the other AC games (AC Car Wash / AC Golfee); the dry run prints AC Pig Panic's to compare.
const DESCRIPTION_TH = "<p>AC Diamond เป็นเกม Minecraft แนว Interactive ที่ผู้เล่นต้องขุดเหมืองหาเพชรในโลก Minecraft ปกติ เก็บเพชรให้ครบตามเป้าเพื่อคว้าชัยชนะในแต่ละรอบ แล้วเริ่มรอบใหม่ในพื้นที่ใหม่ทุกครั้ง โดยระหว่างเล่น ผู้ชมไลฟ์สามารถส่งของขวัญเพื่อช่วยหาเพชร หรือกลั่นแกล้งผู้เล่นได้ตลอดเวลา</p>"
const DESCRIPTION_EN = "<p><strong>AC Diamond</strong> is an interactive Minecraft game where the player mines for diamonds in a normal Minecraft world. Collect enough diamonds to reach the goal and win each round, then start again in a fresh area. During gameplay, live viewers can send gifts to help find diamonds or prank the player at any time, creating an exciting and unpredictable game.</p>"

const { values } = parseArgs({ options: { execute: { type: "boolean", default: false }, image: { type: "string", multiple: true, default: [] } } })
const images = values.image as string[]
for (const url of images) assert.match(url, /^\/uploads\/[A-Za-z0-9._-]+\.(webp|png|jpe?g)$/, "--image must be a /uploads/<file> path: " + url)

async function main() {
  const result = await prisma.$transaction(async tx => {
    // the product to mirror: the live AC Pig Panic row
    const pig = await tx.products.findFirst({ where: { program_key: "ac_pig_panic", type: "desktop_program" }, include: { product_variants: { orderBy: [{ sort_order: "asc" }, { created_at: "asc" }] } } })
    assert.ok(pig, "AC Pig Panic product (program_key ac_pig_panic) not found")
    const packages = pig.product_variants.filter(v => v.is_active !== false)
    assert.ok(packages.length, "AC Pig Panic has no active package to copy")
    const plan = {
      product: { id: PRODUCT_ID, slug: SLUG, type: "desktop_program", program_key: PROGRAM_KEY, is_active: false, is_featured: false,
        price: pig.price, category_id: pig.category_id, name_th: NAME, name_en: NAME, description_th: DESCRIPTION_TH, description_en: DESCRIPTION_EN },
      variants: packages.map((v, i) => ({ duration_type: v.duration_type, duration_days: v.duration_days, label_th: v.label_th, label_en: v.label_en,
        price: v.price, premium_addon_price: v.premium_addon_price, variant_type: v.variant_type ?? "normal", is_active: true, sort_order: v.sort_order ?? i })),
      images,
    }
    const existing = await tx.products.findMany({ where: { OR: [{ id: PRODUCT_ID }, { slug: SLUG }, { program_key: PROGRAM_KEY }] },
      select: { id: true, slug: true, type: true, program_key: true, is_active: true } })
    if (existing.length) {
      assert.equal(existing.length, 1, "ac_diamond product rows conflict (id / slug / program_key used by different rows); not touching them")
      assert.deepEqual({ id: existing[0].id, slug: existing[0].slug, type: existing[0].type, program_key: existing[0].program_key },
        { id: PRODUCT_ID, slug: SLUG, type: "desktop_program", program_key: PROGRAM_KEY }, "an ac_diamond row exists but differs; not touching it")
      return { created: false, productId: PRODUCT_ID, alreadyExists: true, active: existing[0].is_active }
    }
    const show = {
      copiedFrom: { id: pig.id, slug: pig.slug, name_th: pig.name_th, name_en: pig.name_en, is_active: pig.is_active, price: String(pig.price), category_id: pig.category_id,
        description_th: pig.description_th, description_en: pig.description_en,
        packages: packages.map(v => ({ duration_type: v.duration_type, duration_days: v.duration_days, label_th: v.label_th, label_en: v.label_en, price: String(v.price), variant_type: v.variant_type })) },
      plan: { ...plan, product: { ...plan.product, price: String(plan.product.price) },
        variants: plan.variants.map(v => ({ ...v, price: String(v.price), premium_addon_price: v.premium_addon_price === null ? null : String(v.premium_addon_price) })) },
    }
    if (!values.execute) return { mode: "dry-run", created: false, ...show }
    await tx.products.create({ data: plan.product })
    for (const variant of plan.variants) await tx.product_variants.create({ data: { product_id: PRODUCT_ID, ...variant } })
    for (const [i, url] of images.entries()) await tx.product_images.create({ data: { product_id: PRODUCT_ID, url, sort_order: i, alt_text: NAME } })
    // AC Diamond is sold on its own like AC Pig Panic; a bundle that lists product ids must not have it yet
    const bundles = await tx.products.findMany({ where: { bundle_product_ids: { has: PRODUCT_ID } }, select: { id: true } })
    assert.equal(bundles.length, 0, "no bundle may list AC Diamond yet")
    return { mode: "execute", created: true, productId: PRODUCT_ID, slug: SLUG, programKey: PROGRAM_KEY, active: false, price: String(plan.product.price), packages: plan.variants.length, images: images.length }
  }, { isolationLevel: "Serializable", timeout: 15000 })
  // only whether the id is already listed, never the env value itself
  const listed = (process.env.TIKKIES_COMING_SOON_PRODUCT_IDS ?? "").split(",").map(id => id.trim().toLowerCase()).includes(PRODUCT_ID)
  console.log(JSON.stringify({ ...result, comingSoonListed: listed, next: listed ? [] : ["add " + PRODUCT_ID + " to TIKKIES_COMING_SOON_PRODUCT_IDS (.env and AClassStore PM2 env), then pm2 restart AClassStore --update-env && pm2 save"] }, null, 1))
}
main().catch(error => { console.error(error instanceof Error ? error.message : String(error)); process.exitCode = 1 }).finally(() => prisma.$disconnect())
