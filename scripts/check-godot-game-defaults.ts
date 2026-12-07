// Godot PC games in canonical defaults: platform "godot" accepts only the game's own events — read from the
// spec.json the game exports (fixture: GOLFEE 0.2.2), never from a list in the store's code.
// Run: npx tsx scripts/check-godot-game-defaults.ts
import assert from "node:assert/strict"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"
import { validateGameDefaults as validateAny, validateGameResponses as responsesAny } from "../lib/tikkiesGameDefaults"
import { godotCommandsFromSpec, godotParamSummary, godotBaseEvent as baseEvent } from "../lib/godotPrograms"

const SPEC = JSON.parse(fs.readFileSync(path.join(__dirname, "fixtures", "golfee-0.2.2-spec.json"), "utf8"))
const GODOT_COMMANDS = godotCommandsFromSpec(SPEC)
// what the admin save path does: check against the published game's events
const validateGameDefaults = (value: unknown) => validateAny(value, { godotCommands: GODOT_COMMANDS })
const validateGameResponses = (value: unknown, platform: "godot" | "minecraft" | "roblox") => responsesAny(value, platform, platform === "godot" ? GODOT_COMMANDS : undefined)
const godotBaseEvent = (responses: Record<string, unknown>[]) => baseEvent(responses, GODOT_COMMANDS)

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`
const effect = (n: number, key: string, times = 1) => ({ id: id(n), key: times > 1 ? `${key}_x${times}` : key, name: key + (times > 1 ? ` x${times}` : ""), imageUrl: "/uploads/golf-vacuum-" + key + ".webp", category: "troll", responses: Array.from({ length: times }, () => ({ type: "gameEffect", event: key })) })
const doc = {
  schemaVersion: 1, platform: "godot",
  effects: [effect(1, "sky_drop"), effect(2, "staff", 3)],
  actions: [
    { id: "golf-gift-8913", effectId: id(1), name: "Ball Rain", enabled: true, cooldownSec: 0, trigger: { type: "gift", giftId: "8913", giftName: "Rosa", triggerThreshold: 1 } },
    { id: "golf-follow", effectId: id(2), name: "Helper Staff x3", enabled: true, cooldownSec: 0, trigger: { type: "follow" } },
  ],
}
const ok = validateGameDefaults(doc)
assert.equal(ok.platform, "godot")
assert.equal(ok.effects[1].responses.length, 3)
// the catalog is the game's own: its 9 events, names, sides and the values each takes (labels/units from the spec)
assert.deepEqual(GODOT_COMMANDS.map(command => command.key), ["sky_drop", "truck_dump", "trap", "staff", "tractor", "black_hole", "random_add", "random_remove", "meteor"])
const byKey = (key: string) => GODOT_COMMANDS.find(command => command.key === key)!
assert.deepEqual([byKey("meteor").name, byKey("meteor").nameTh, byKey("meteor").category], ["Meteor", "อุกกาบาต", "troll"])
assert.deepEqual([byKey("random_add").name, byKey("random_add").nameTh, byKey("random_remove").name, byKey("random_remove").nameTh], ["Random +", "สุ่ม +", "Random −", "สุ่ม −"], "+ adds balls, − removes them (0.2.2)")
assert.deepEqual(byKey("meteor").params, [{ name: "strength", label: "จำนวนลูกที่กระจาย", labelEn: "Balls scattered", unit: "ลูก", unitEn: "balls", type: "int", min: 1, value: 500000 }])
assert.deepEqual(byKey("black_hole").params.map(param => [param.name, param.type, param.min, param.value, param.unit, param.unitEn]), [["strength", "int", 1, 10000000, "ลูก", "balls"], ["drain_time", "float", 0.5, 10, "วินาที", "s"]])
assert.deepEqual(byKey("trap").params.map(param => [param.name, param.label, param.unit]), [["strength", "กด Space กี่ครั้งถึงหลุด", "ครั้ง"], ["duration", "นานสุด", "วินาที"]])
assert.deepEqual(godotCommandsFromSpec({ ...SPEC, protocol: "other" }), [], "only a tikkies-godot-v1 spec")
assert.deepEqual(godotCommandsFromSpec({ ...SPEC, effects: [{ key: "Bad Key" }, { key: "__proto__" }, ...SPEC.effects.slice(0, 1)] }).map(command => command.key), ["sky_drop"], "event keys keep their shape")
for (const command of GODOT_COMMANDS) assert.deepEqual(validateGameResponses([{ type: "gameEffect", event: command.key }], "godot"), [{ type: "gameEffect", event: command.key }])
for (const bad of [[{ type: "gameEffect", event: "addmobs" }], [{ type: "keypress", key: "a" }], [{ type: "robloxEvent", event: "Rose" }], [{ type: "gameEffect", event: "sky_drop", extra: 1 }]])
  assert.throws(() => validateGameResponses(bad, "godot"), "only the game's own events")
assert.throws(() => validateGameResponses([{ type: "gameEffect", event: "sky_drop" }], "minecraft"), "a Godot event is not a Minecraft command")
// each default Action may set its own values for its event (Rosa -> Ball Rain 250,000; its own random range)
const withParams = (params: unknown, effectId = id(1)) => validateGameDefaults({ ...doc, actions: [{ ...doc.actions[0], effectId, params }] })
assert.deepEqual(withParams({ strength: 250000 }).actions[0].params, { strength: 250000 })
assert.equal(withParams({}).actions[0].params, undefined, "no values = the game's own")
for (const bad of [{ duration: 5 }, { strength: -1 }, { strength: 1.5 }, { strength: "9" }, [1]]) assert.throws(() => withParams(bad), "values must exist for the event and fit")
const rnd = validateGameDefaults({ schemaVersion: 1, platform: "godot", effects: [effect(3, "random_add")], actions: [{ id: "golf-share", effectId: id(3), name: "Random", enabled: true, cooldownSec: 0, trigger: { type: "share" }, params: { strength_min: 2000, strength_max: 9000 } }] })
assert.deepEqual(rnd.actions[0].params, { strength_min: 2000, strength_max: 9000 })
assert.equal(godotParamSummary(godotBaseEvent(rnd.effects[0].responses), rnd.actions[0].params, true), "2,000–9,000 ลูก")
assert.throws(() => validateGameDefaults({ schemaVersion: 1, platform: "minecraft", effects: [{ id: id(9), key: "addmobs", name: "Mob Rain", imageUrl: null, category: "troll", responses: [{ type: "gameEffect", event: "addmobs" }] }], actions: [{ id: "a", effectId: id(9), name: "x", enabled: true, cooldownSec: 0, trigger: { type: "follow" }, params: { strength: 1 } }] }), "only Godot games have Action values")
// GOLFEE 0.2 (spec.json): Meteor; helpers take "how many balls within how long"; the old fixed times are gone
const golfee = (key: string, params: unknown) => validateGameDefaults({ schemaVersion: 1, platform: "godot", effects: [effect(5, key)], actions: [{ id: "golf-" + key, effectId: id(5), name: key, enabled: true, cooldownSec: 0, trigger: { type: "follow" }, params }] }).actions[0].params
assert.deepEqual(golfee("meteor", { strength: 1000000 }), { strength: 1000000 })
assert.deepEqual(golfee("black_hole", { strength: 200000, drain_time: 0.5 }), { strength: 200000, drain_time: 0.5 })
assert.deepEqual(golfee("tractor", { balls_per_tractor: 100000, suck_seconds: 10 }), { balls_per_tractor: 100000, suck_seconds: 10 })
assert.deepEqual(golfee("staff", { balls_per_staff: 1500, suck_seconds: 20 }), { balls_per_staff: 1500, suck_seconds: 20 })
for (const [key, params] of [["tractor", { duration: 25 }], ["black_hole", { duration: 8 }], ["black_hole", { drain_per_sec: 150000 }], ["black_hole", { drain_time: 0.4 }]] as const)
  assert.throws(() => golfee(key, params), "0.1.x values and values under the floor are refused")
assert.equal(godotParamSummary(godotBaseEvent([{ type: "gameEffect", event: "black_hole" }]), { strength: 200000, drain_time: 8 }, true), "200,000 ลูก · 8 วินาที")
// a new event in a newer game version is accepted once that version is published, and not before
const future = godotCommandsFromSpec({ ...SPEC, effects: [...SPEC.effects, { key: "snowstorm", name: "พายุหิมะ", name_en: "Snowstorm", category: "troll" }] })
const snow = { schemaVersion: 1, platform: "godot", effects: [effect(7, "snowstorm")], actions: [] }
assert.equal(validateAny(snow, { godotCommands: future }).effects[0].responses[0].event, "snowstorm")
assert.throws(() => validateGameDefaults(snow), "an event the published game does not have")
assert.equal(validateAny(snow).effects.length, 1, "a stored document read without the spec keeps its shape check only")
assert.throws(() => validateAny({ ...snow, effects: [effect(7, "Snow Storm")] }), "even without the spec, event keys keep their shape")

// the published version's spec on the server (storage/program/<key>/current.json -> <version>/spec.json)
async function catalogFromStorage() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "godot-catalog-")), dir = path.join(root, "golf_vacuum", "0.2.2")
  fs.mkdirSync(dir, { recursive: true })
  const files = { "GolfVacuum.exe": "exe", "GolfVacuum.pck": "pck", "spec.json": JSON.stringify(SPEC) }
  for (const [name, body] of Object.entries(files)) fs.writeFileSync(path.join(dir, name), body)
  fs.writeFileSync(path.join(dir, "meta.json"), JSON.stringify({ version: "0.2.2", files: Object.entries(files).map(([name, body]) => ({ name, sha256: "a".repeat(64), size: Buffer.byteLength(body) })) }))
  fs.writeFileSync(path.join(root, "golf_vacuum", "current.json"), JSON.stringify({ version: "0.2.2" }))
  process.env.DESKTOP_PROGRAM_DIR = root
  try {
    const { godotCatalog, isGodotProgram } = await import("../lib/integrations/godotCatalog")
    assert.equal(isGodotProgram("golf_vacuum"), true); assert.equal(isGodotProgram("ac_pig_panic"), false)
    const catalog = godotCatalog("golf_vacuum")!
    assert.equal(catalog.version, "0.2.2"); assert.deepEqual(catalog.commands, GODOT_COMMANDS)
    fs.writeFileSync(path.join(root, "golf_vacuum", "current.json"), JSON.stringify({ version: "9.9.9" }))
    assert.equal(godotCatalog("golf_vacuum"), null, "no published version, no events")
  } finally { fs.rmSync(root, { recursive: true, force: true }) }
}
catalogFromStorage().then(() => console.log("PASS godot game defaults: events from the game's spec.json (9 in GOLFEE 0.2.2, Meteor, + adds / − removes), read from the published version, per-Action values checked per event, nothing hardcoded"))
