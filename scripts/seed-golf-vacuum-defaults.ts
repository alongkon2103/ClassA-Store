// Golf Vacuum Live (Godot): first store defaults for "คำสั่งและเหตุการณ์" — the same gift -> game event
// mappings the game shipped in its spec.json, as canonical game defaults (platform "godot"), so admins edit
// them on the product page like every other game. Run on the server from the release directory:
//   node --env-file=.env --import tsx scripts/seed-golf-vacuum-defaults.ts [--execute] [--images /uploads/golf-vacuum-]
// Without --execute it only prints the document. It never overwrites defaults an admin already saved.
import { createHash } from "node:crypto"
import { prisma } from "../lib/prisma"
import { readAdminGameDefaults, saveAdminGameDefaults } from "../lib/integrations/tikkiesGameDefaults"
import { validateGameDefaults, type GameDefaultsDocument } from "../lib/tikkiesGameDefaults"
import { godotCatalog } from "../lib/integrations/godotCatalog"

const PRODUCT_ID = "5b0c3f7e-2a61-4d8e-9c3b-7f4e1a2d6c90"
const ORIGIN = "https://aclassstore.com"
const args = process.argv.slice(2), execute = args.includes("--execute")
const imagePrefix = args.includes("--images") ? args[args.indexOf("--images") + 1] : null

// A stable UUID (v4 layout) per event, so re-running the plan gives the same document.
function stableId(seed: string) {
  const hex = createHash("sha256").update("golf_vacuum:" + seed).digest("hex").slice(0, 32).split("")
  hex[12] = "4"; hex[16] = "89ab"[parseInt(hex[16], 16) % 4]
  const h = hex.join("")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const catalog = godotCatalog("golf_vacuum")   // the published game version's own events (its spec.json)
if (!catalog) throw Error("no published golf_vacuum spec.json")
const commands = catalog.commands
const effect = (key: string, times = 1) => {
  const command = commands.find(row => row.key === key)!
  return { id: stableId(key + "x" + times), key: times > 1 ? `${key}_x${times}` : key, name: times > 1 ? `${command.name} ×${times}` : command.name,
    imageUrl: imagePrefix ? `${imagePrefix}${key}.webp` : null, category: command.category, responses: Array.from({ length: times }, () => ({ type: "gameEffect", event: key })) }
}
const effects = [...commands.map(row => effect(row.key)), effect("staff", 3), effect("truck_dump", 3), effect("black_hole", 3)]
const byKey = (key: string) => effects.find(row => row.key === key)!
const gift = (giftId: number, giftName: string, key: string) => ({ id: `golf-gift-${giftId}`, effectId: byKey(key).id, name: byKey(key).name, enabled: true, cooldownSec: 0,
  trigger: { type: "gift", giftId: String(giftId), giftName, minDiamonds: 0, minRepeat: 0, repeatCombo: true, triggerThreshold: 1, waitForCombo: false } })
const actions = [
  gift(5655, "Rose", "random_remove"), gift(5269, "TikTok", "random_add"), gift(5487, "Finger Heart", "staff"), gift(8913, "Rosa", "sky_drop"),
  gift(5879, "Doughnut", "staff_x3"), gift(5659, "Paper Crane", "trap"), gift(6427, "Hat and Mustache", "tractor"), gift(6267, "Corgi", "truck_dump"),
  gift(7168, "Money Gun", "black_hole"), gift(11046, "Galaxy", "truck_dump_x3"), gift(6369, "Lion", "black_hole_x3"),
  { id: "golf-like-100", effectId: byKey("random_remove").id, name: byKey("random_remove").name, enabled: true, cooldownSec: 0, trigger: { type: "like", likeThreshold: 100, likeMode: "total" } },
  { id: "golf-follow", effectId: byKey("staff").id, name: byKey("staff").name, enabled: true, cooldownSec: 0, trigger: { type: "follow" } },
  { id: "golf-share", effectId: byKey("random_add").id, name: byKey("random_add").name, enabled: true, cooldownSec: 0, trigger: { type: "share" } },
]
const document: GameDefaultsDocument = validateGameDefaults({ schemaVersion: 1, platform: "godot", effects, actions }, { godotCommands: commands })

async function main() {
  try {
    const current = await readAdminGameDefaults(prisma, PRODUCT_ID, ORIGIN)
    if (current.platform !== "godot") throw Error("product is not a Godot game: " + current.platform)
    if (current.published) { console.log(JSON.stringify({ skipped: "defaults already saved by an admin", revision: current.revision, effects: current.document.effects.length, actions: current.document.actions.length })); return }
    if (!execute) { console.log(JSON.stringify({ mode: "dry-run", effects: document.effects.length, actions: document.actions.length, document }, null, 2)); return }
    const saved = await saveAdminGameDefaults(prisma, PRODUCT_ID, { expectedRevision: current.revision, document }, ORIGIN)
    console.log(JSON.stringify({ mode: "execute", published: saved.published, revision: saved.revision, effects: saved.document.effects.length, actions: saved.document.actions.length }))
  } finally { await prisma.$disconnect() }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "seed_failed"); process.exitCode = 1 })
