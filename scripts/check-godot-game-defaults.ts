// Godot PC games in canonical defaults: platform "godot" accepts only the game's own events.
// Run: npx tsx scripts/check-godot-game-defaults.ts
import assert from "node:assert/strict"
import { validateGameDefaults, validateGameResponses } from "../lib/tikkiesGameDefaults"
import { GODOT_COMMANDS, GODOT_PROGRAMS, godotParamSummary, godotBaseEvent, isGodotProgram } from "../lib/godotPrograms"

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
assert.equal(isGodotProgram("golf_vacuum"), true)
assert.equal(isGodotProgram("ac_pig_panic"), false)
assert.equal(GODOT_PROGRAMS.golf_vacuum.commands.length, 9)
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
console.log("PASS godot game defaults: platform godot, the game's 9 events (repeatable, Meteor), per-Action values checked per event (GOLFEE 0.2), nothing else")
