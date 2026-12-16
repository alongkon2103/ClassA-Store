// AC Farmer (Godot): first store defaults for "คำสั่งและเหตุการณ์" — one game event per effect of the published
// game's spec.json (each with its picture /uploads/ac-farmer-<event>.webp) and the gift / like / follow / share
// Actions from the game's own defaults (game/bridge/export_spec.gd DEFAULT_GIFTS), as canonical game defaults
// (platform "godot", like AC Car Wash / AC Golfee), so admins then edit them on the product page like every other
// game. It never overwrites defaults an admin already saved.
// Needs: the product (scripts/provision-ac-farmer.ts) and the game files published (storage/program/ac_farmer).
// Run on the server from the release directory that has this script (DESKTOP_PROGRAM_DIR as the live store uses it):
//   node --env-file=/var/www/ClassA-Store/.env --import tsx scripts/seed-ac-farmer-defaults.ts [--execute]
// Without --execute it only prints the document.
import { createHash } from "node:crypto"
import { prisma } from "../lib/prisma"
import { readAdminGameDefaults, saveAdminGameDefaults } from "../lib/integrations/tikkiesGameDefaults"
import { validateGameDefaults, type GameDefaultsDocument } from "../lib/tikkiesGameDefaults"
import { godotCatalog } from "../lib/integrations/godotCatalog"

const PRODUCT_ID = "1770ebec-7f68-4759-aed4-7a025d132b37"
const ORIGIN = "https://aclassstore.com"
const IMAGES = "/uploads/ac-farmer-"
const execute = process.argv.includes("--execute")

// A stable UUID (v4 layout) per event, so re-running the plan gives the same document.
function stableId(seed: string) {
  const hex = createHash("sha256").update("ac_farmer:" + seed).digest("hex").slice(0, 32).split("")
  hex[12] = "4"; hex[16] = "89ab"[parseInt(hex[16], 16) % 4]
  const h = hex.join("")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}

async function main() {
  try {
    const catalog = godotCatalog("ac_farmer")   // the published game version's own events (its spec.json)
    if (!catalog) throw Error("no published ac_farmer spec.json")
    const commands = catalog.commands
    // times > 1: one Action runs the event that many times (e.g. Finger Heart = 5 crows, Lion = 5 meteor showers)
    const effect = (key: string, times = 1) => {
      const command = commands.find(row => row.key === key)
      if (!command) throw Error("the game has no event " + key)
      return { id: stableId(key + "x" + times), key: times > 1 ? `${key}_x${times}` : key, name: times > 1 ? `${command.name} ×${times}` : command.name,
        imageUrl: `${IMAGES}${key}.webp`, category: command.category, responses: Array.from({ length: times }, () => ({ type: "gameEffect", event: key })) }
    }
    const effects = [...commands.map(row => effect(row.key)), effect("crow", 3), effect("crow", 5), effect("tractor", 3), effect("meteor", 5)]
    const byKey = (key: string) => {
      const row = effects.find(e => e.key === key)
      if (!row) throw Error("no effect " + key)
      return row
    }
    const gift = (giftId: number, giftName: string, key: string) => ({ id: `farmer-gift-${giftId}`, effectId: byKey(key).id, name: byKey(key).name, enabled: true, cooldownSec: 0,
      trigger: { type: "gift", giftId: String(giftId), giftName, minDiamonds: 0, minRepeat: 0, repeatCombo: true, triggerThreshold: 1, waitForCombo: false } })
    // game/bridge/export_spec.gd DEFAULT_GIFTS + like / follow / share
    const actions = [
      gift(5655, "Rose", "sprout"), gift(5269, "TikTok", "crow"), gift(5487, "Finger Heart", "crow_x5"), gift(8913, "Rosa", "scarecrow"),
      gift(5879, "Doughnut", "tractor"), gift(5659, "Paper Crane", "fertilizer"), gift(6427, "Hat and Mustache", "ufo"), gift(6267, "Corgi", "meteor"),
      gift(7168, "Money Gun", "tractor_x3"), gift(11046, "Galaxy", "sacred_tree"), gift(6369, "Lion", "meteor_x5"),
      { id: "farmer-like-100", effectId: byKey("sprout").id, name: byKey("sprout").name, enabled: true, cooldownSec: 0, trigger: { type: "like", likeThreshold: 100, likeMode: "total" } },
      { id: "farmer-follow", effectId: byKey("crow_x3").id, name: byKey("crow_x3").name, enabled: true, cooldownSec: 0, trigger: { type: "follow" } },
      { id: "farmer-share", effectId: byKey("crow").id, name: byKey("crow").name, enabled: true, cooldownSec: 0, trigger: { type: "share" } },
    ]
    const document: GameDefaultsDocument = validateGameDefaults({ schemaVersion: 1, platform: "godot", effects, actions }, { godotCommands: commands })
    const current = await readAdminGameDefaults(prisma, PRODUCT_ID, ORIGIN)
    if (current.platform !== "godot") throw Error("product is not a Godot game: " + current.platform)
    if (current.published) { console.log(JSON.stringify({ skipped: "defaults already saved by an admin", revision: current.revision, effects: current.document.effects.length, actions: current.document.actions.length })); return }
    if (!execute) { console.log(JSON.stringify({ mode: "dry-run", version: catalog.version, effects: document.effects.map(e => [e.key, e.name, e.imageUrl]), actions: document.actions.map(a => [a.trigger.type, (a.trigger as { giftName?: string }).giftName ?? "", a.name]) }, null, 1)); return }
    const saved = await saveAdminGameDefaults(prisma, PRODUCT_ID, { expectedRevision: current.revision, document }, ORIGIN)
    console.log(JSON.stringify({ mode: "execute", published: saved.published, revision: saved.revision, effects: saved.document.effects.length, actions: saved.document.actions.length }))
  } finally { await prisma.$disconnect() }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "seed_failed"); process.exitCode = 1 })
