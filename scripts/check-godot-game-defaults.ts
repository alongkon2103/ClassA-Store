// Godot PC games in canonical defaults: platform "godot" accepts only the game's own events.
// Run: npx tsx scripts/check-godot-game-defaults.ts
import assert from "node:assert/strict"
import { validateGameDefaults, validateGameResponses } from "../lib/tikkiesGameDefaults"
import { GODOT_COMMANDS, GODOT_PROGRAMS, isGodotProgram } from "../lib/godotPrograms"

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
assert.equal(GODOT_PROGRAMS.golf_vacuum.commands.length, 8)
for (const command of GODOT_COMMANDS) assert.deepEqual(validateGameResponses([{ type: "gameEffect", event: command.key }], "godot"), [{ type: "gameEffect", event: command.key }])
for (const bad of [[{ type: "gameEffect", event: "addmobs" }], [{ type: "keypress", key: "a" }], [{ type: "robloxEvent", event: "Rose" }], [{ type: "gameEffect", event: "sky_drop", extra: 1 }]])
  assert.throws(() => validateGameResponses(bad, "godot"), "only the game's own events")
assert.throws(() => validateGameResponses([{ type: "gameEffect", event: "sky_drop" }], "minecraft"), "a Godot event is not a Minecraft command")
console.log("PASS godot game defaults: platform godot, the game's 8 events (repeatable), nothing else")
