// AC Diamond: first store defaults for "คำสั่งและเหตุการณ์" — one game event per effect of the uploaded plugin's
// tikkies-spec.json, and the gift/like/follow Actions from its defaultActions, as canonical game defaults (platform
// "godot": the game's own spec events + per-Action values, like AC Car Wash / AC Golfee), so admins then edit them
// on the product page like every other game. It never overwrites defaults an admin already saved.
// Needs: the AC Diamond product (scripts/provision-ac-diamond.ts) and its base JAR uploaded (Admin > Desktop plugin).
// Run on the server from the release directory that has this script (DESKTOP_PLUGIN_DIR as the live store uses it):
//   node --env-file=/var/www/ClassA-Store/.env --import tsx scripts/seed-ac-diamond-defaults.ts [--images /uploads/ac-diamond-] [--execute]
// --images <prefix>: each event's picture is <prefix><event>.webp (files you uploaded); default none.
import { createHash } from "node:crypto"
import { parseArgs } from "node:util"
import { prisma } from "../lib/prisma"
import { readAdminGameDefaults, saveAdminGameDefaults } from "../lib/integrations/tikkiesGameDefaults"
import { validateGameDefaults, type GameDefaultsDocument } from "../lib/tikkiesGameDefaults"
import { godotCatalog } from "../lib/integrations/godotCatalog"
import { getBasePlugin } from "../lib/desktopPlugin"

const PROGRAM_KEY = "ac_diamond"
const ORIGIN = new URL(process.env.NEXT_PUBLIC_APP_URL || process.env.NEXTAUTH_URL || "https://aclassstore.com").origin
const { values } = parseArgs({ options: { execute: { type: "boolean", default: false }, images: { type: "string" } } })
if (values.images !== undefined && !/^\/uploads\/[A-Za-z0-9._-]*$/.test(values.images)) throw Error("--images must look like /uploads/ac-diamond-")

// A stable UUID (v4 layout) per event, so re-running the plan gives the same document.
function stableId(seed: string) {
  const hex = createHash("sha256").update(PROGRAM_KEY + ":" + seed).digest("hex").slice(0, 32).split("")
  hex[12] = "4"; hex[16] = "89ab"[parseInt(hex[16], 16) % 4]
  const h = hex.join("")
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
type SpecAction = { trigger?: Record<string, unknown>; effect?: string; count?: number }

function plan(): { document: GameDefaultsDocument; skipped: string[]; version: string } {
  const catalog = godotCatalog(PROGRAM_KEY)   // the uploaded plugin's own events (its tikkies-spec.json)
  const spec = getBasePlugin(PROGRAM_KEY)?.spec
  if (!catalog || !spec) throw Error("no uploaded ac_diamond plugin with a valid tikkies-spec.json (check DESKTOP_PLUGIN_DIR)")
  const commands = catalog.commands, effects: GameDefaultsDocument["effects"] = []
  const effect = (key: string, times = 1) => {
    const command = commands.find(row => row.key === key)
    if (!command) throw Error("the plugin has no event " + key)
    const id = stableId(key + "x" + times)
    if (!effects.some(row => row.id === id)) effects.push({ id, key: times > 1 ? `${key}_x${times}` : key, name: times > 1 ? `${command.name} ×${times}` : command.name,
      imageUrl: values.images ? `${values.images}${key}.webp` : null, category: command.category, responses: Array.from({ length: times }, () => ({ type: "gameEffect", event: key })) })
    return effects.find(row => row.id === id)!
  }
  for (const command of commands) effect(command.key)
  // the plugin's defaultActions, mapped the way Tikkies maps them for its own store defaults (godotGameCenter storeDefaults)
  const actions: GameDefaultsDocument["actions"] = [], skipped: string[] = [], ids = new Set<string>()
  for (const raw of (Array.isArray(spec.defaultActions) ? spec.defaultActions : []) as SpecAction[]) {
    const t = raw.trigger || {}, key = String(raw.effect || "")
    let trigger: Record<string, unknown>, id: string
    if (t.type === "gift" && /^[1-9]\d{0,19}$/.test(String(t.giftId || ""))) {
      trigger = { type: "gift", giftId: String(t.giftId), giftName: typeof t.giftName === "string" ? t.giftName : "", minDiamonds: 0, minRepeat: 0, repeatCombo: true, triggerThreshold: 1, waitForCombo: false }
      id = `diamond-gift-${t.giftId}`
    } else if (t.type === "like") {
      const likes = Number.isInteger(t.likeThreshold) && (t.likeThreshold as number) > 0 ? t.likeThreshold as number : 100
      trigger = { type: "like", likeThreshold: likes, likeMode: "total" }; id = `diamond-like-${likes}`
    } else if (t.type === "follow" || t.type === "share" || t.type === "subscribe") { trigger = { type: t.type }; id = `diamond-${t.type}` }
    else { skipped.push(JSON.stringify(raw)); continue }
    for (let n = 2, base = id; ids.has(id); n++) id = `${base}-${n}`
    ids.add(id)
    const count = Number.isInteger(raw.count) && (raw.count as number) > 1 ? Math.min(raw.count as number, 32) : 1, target = effect(key, count)
    actions.push({ id, effectId: target.id, name: target.name, enabled: true, cooldownSec: 0, trigger })
  }
  const document = validateGameDefaults({ schemaVersion: 1, platform: "godot", effects, actions }, { godotCommands: commands })
  return { document, skipped, version: catalog.version }
}

async function main() {
  try {
    const product = await prisma.products.findFirst({ where: { program_key: PROGRAM_KEY, type: "desktop_program" }, select: { id: true, slug: true, is_active: true } })
    if (!product) throw Error("no ac_diamond product yet: run scripts/provision-ac-diamond.ts first")
    const { document, skipped, version } = plan()
    const current = await readAdminGameDefaults(prisma, product.id, ORIGIN)
    if (current.platform !== "godot") throw Error("ac_diamond is not on spec events in this release: " + current.platform)
    if (current.published) { console.log(JSON.stringify({ skipped: "defaults already saved by an admin", revision: current.revision, effects: current.document.effects.length, actions: current.document.actions.length })); return }
    const summary = { productId: product.id, pluginVersion: version, effects: document.effects.map(e => [e.key, e.name, e.category, e.imageUrl]),
      actions: document.actions.map(a => [a.trigger.type, (a.trigger as { giftName?: string; likeThreshold?: number }).giftName ?? (a.trigger as { likeThreshold?: number }).likeThreshold ?? "", a.name]), skippedDefaultActions: skipped }
    if (!values.execute) { console.log(JSON.stringify({ mode: "dry-run", ...summary }, null, 1)); return }
    const saved = await saveAdminGameDefaults(prisma, product.id, { expectedRevision: current.revision, document }, ORIGIN)
    console.log(JSON.stringify({ mode: "execute", published: saved.published, revision: saved.revision, effects: saved.document.effects.length, actions: saved.document.actions.length, skippedDefaultActions: skipped }))
  } finally { await prisma.$disconnect() }
}
main().catch(error => { console.error(error instanceof Error ? error.message : "seed_failed"); process.exitCode = 1 })
