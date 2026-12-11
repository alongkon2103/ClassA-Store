// Godot desktop programs (Tikkies "PC games"): the in-game events a game understands and the values a default
// Action may set for its event ("Rosa -> Ball Rain 250,000 balls", its own random range). Nothing here is
// written per game: every event, name and value comes from the spec.json the game exports next to its build
// (GolfVacuum game/bridge/export_spec.gd) — lib/integrations/godotCatalog.ts reads the published one, so a new
// event (e.g. Meteor) shows up in the admin as soon as that game version is published. Pure functions, safe in
// client components. Tikkies also checks every key against the spec of the game version it runs.
import { MINECRAFT_SPEC_PROTOCOL } from "./minecraftPrograms"
export type GodotParam = { name: string; label: string; labelEn: string; unit: string; unitEn: string; type: "int" | "float"; min: number; value: number }
export type GodotCommand = { key: string; name: string; nameTh: string; category: "help" | "troll"; params: GodotParam[] }

export const GODOT_PROTOCOL = "tikkies-godot-v1"
export const GODOT_EVENT_KEY = /^[a-z][a-z0-9_]{0,39}$/
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value)
const words = (value: unknown, max = 200) => typeof value === "string" && value.trim() && value.length <= max ? value.trim() : null

// "ลูกกอล์ฟตกจากฟ้า: จำนวนลูก (ลูก)" -> { label: "จำนวนลูก", unit: "ลูก" } (the event name before ":" is dropped)
function labelParts(text: string): { label: string; unit: string } {
  const own = text.includes(": ") ? text.slice(text.indexOf(": ") + 2) : text
  const unit = /^(.*?)\s*\(([^()=]+)\)\s*$/.exec(own)
  const label = (unit ? unit[1] : own).trim()
  return { label: label.charAt(0).toUpperCase() + label.slice(1), unit: unit ? unit[2].trim() : "" }
}

// spec.json -> the game's events with the values an Action may set for each ("events.<event>.<value>" settings).
// A Minecraft plugin's tikkies-spec.json (AC Diamond, protocol tikkies-minecraft-v1) has the same events/settings.
export function godotCommandsFromSpec(spec: unknown): GodotCommand[] {
  if (!record(spec) || spec.protocol !== GODOT_PROTOCOL && spec.protocol !== MINECRAFT_SPEC_PROTOCOL || !Array.isArray(spec.effects)) return []
  const settings = Array.isArray(spec.settings) ? spec.settings.filter(record) : []
  const out: GodotCommand[] = []
  for (const effect of spec.effects) {
    if (!record(effect) || typeof effect.key !== "string" || !GODOT_EVENT_KEY.test(effect.key) || out.some(row => row.key === effect.key)) continue
    const nameTh = words(effect.name) || effect.key, name = words(effect.name_en) || nameTh
    const params: GodotParam[] = []
    for (const field of settings) {
      const parts = typeof field.key === "string" ? field.key.split(".") : []
      if (parts.length !== 3 || parts[0] !== "events" || parts[1] !== effect.key || !GODOT_EVENT_KEY.test(parts[2]) || !["int", "float"].includes(String(field.type))) continue
      const min = typeof field.min === "number" && Number.isFinite(field.min) ? field.min : 0, value = typeof field.default === "number" && Number.isFinite(field.default) ? field.default : min
      const th = labelParts(words(field.label) || parts[2]), en = labelParts(words(field.label_en) || words(field.label) || parts[2])
      params.push({ name: parts[2], label: th.label, labelEn: en.label, unit: th.unit, unitEn: en.unit, type: field.type === "int" ? "int" : "float", min, value })
    }
    out.push({ key: effect.key, name, nameTh, category: effect.category === "help" ? "help" : "troll", params })
  }
  return out
}

// The one game event a game effect runs (an event, or the same event repeated); null for a mix.
export function godotBaseKey(responses: Record<string, unknown>[]): string | null {
  const events = responses.filter(row => row.type === "gameEffect").map(row => String(row.event))
  if (!events.length || events.length !== responses.length || events.some(event => event !== events[0])) return null
  return events[0]
}
export function godotBaseEvent(responses: Record<string, unknown>[], commands: GodotCommand[]): GodotCommand | null {
  const key = godotBaseKey(responses)
  return key ? commands.find(command => command.key === key) || null : null
}

// "250,000 ลูก · 8 วินาที" / "500–5,000 ลูก" for the values an Action sets (empty when it uses the game's own)
export function godotParamSummary(command: GodotCommand | null, params: Record<string, number> | undefined, th: boolean): string {
  if (!command || !params) return ""
  const fmt = (value: number) => value.toLocaleString("en-US", { maximumFractionDigits: 3 }), out: string[] = [], done = new Set<string>()
  for (const param of command.params) {
    if (done.has(param.name)) continue
    const low = /^(.*)_min$/.exec(param.name), high = low && command.params.find(item => item.name === low[1] + "_max")
    if (high) {
      done.add(high.name)
      if (params[param.name] !== undefined || params[high.name] !== undefined) out.push(`${fmt(params[param.name] ?? param.value)}–${fmt(params[high.name] ?? high.value)} ${th ? high.unit : high.unitEn}`)
    } else if (params[param.name] !== undefined) out.push(`${fmt(params[param.name])} ${th ? param.unit : param.unitEn}`)
  }
  return out.join(" · ")
}
