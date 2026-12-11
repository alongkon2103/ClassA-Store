// Managed Minecraft programs (a Paper plugin Tikkies runs on a local server), one row per program_key.
// Used by the Tikkies manifest (lib/integrations/tikkiesMinecraft.ts), plugin storage/upload/download
// (lib/desktopPlugin.ts, /api/admin/desktop/plugin, /api/desktop/plugin/download) and the library.
// The Tikkies auth backend keeps the same table (src/minecraftRoutes.js) to check what it forwards.
//
// * server: what Tikkies needs to run it (sent as manifest.server, exactly these four fields).
// * licenceProgram: the signed licence carries "program=<key>" so a token for another game cannot start
//   this one (AC Diamond's Licence.java requires it). AC Pig Panic keeps its original payload.
// * spec: the plugin ships tikkies-spec.json at the JAR root (its events and settings). The store reads it
//   when the base JAR is uploaded, keeps it in meta.json and hands it out in the manifest. Pure module:
//   no Node APIs, safe to import anywhere.
export const MINECRAFT_PROGRAMS = {
  ac_pig_panic: { server: { minecraftVersion: "1.21.4", javaMajor: 21, pluginFilename: "ACPigPanic.jar", pluginFolder: "ACPigPanic" }, licenceProgram: false, spec: false },
  ac_diamond: { server: { minecraftVersion: "1.21.4", javaMajor: 21, pluginFilename: "ACDiamond.jar", pluginFolder: "ACDiamond" }, licenceProgram: true, spec: true },
} as const satisfies Record<string, { server: { minecraftVersion: string; javaMajor: number; pluginFilename: string; pluginFolder: string }; licenceProgram: boolean; spec: boolean }>
export type MinecraftProgramKey = keyof typeof MINECRAFT_PROGRAMS
export const isMinecraftProgram = (key: string | null | undefined): key is MinecraftProgramKey => !!key && Object.prototype.hasOwnProperty.call(MINECRAFT_PROGRAMS, key)
/** The "program=" line a licence for this program carries, or undefined to keep the original payload. */
export const licenceProgramFor = (key: string | null | undefined): string | undefined => isMinecraftProgram(key) && MINECRAFT_PROGRAMS[key].licenceProgram ? key : undefined
/** A Minecraft program whose plugin ships tikkies-spec.json (AC Diamond). */
export const isMinecraftSpecProgram = (key: string | null | undefined): key is MinecraftProgramKey => isMinecraftProgram(key) && MINECRAFT_PROGRAMS[key].spec

// ── tikkies-spec.json ──────────────────────────────────────────────────────────
// Same shape as a Godot game's spec.json (Tikkies godotSpec.parseSpec), with protocol "tikkies-minecraft-v1"
// and no "entry". Setting keys are config.yml paths (camelCase allowed: "player.miningArea"), at most 3 parts.
export const MINECRAFT_SPEC_FILE = "tikkies-spec.json"
export const MINECRAFT_SPEC_PROTOCOL = "tikkies-minecraft-v1"
export const MINECRAFT_SPEC_MAX_BYTES = 256 * 1024
export type MinecraftSpec = Record<string, unknown>

export class MinecraftSpecError extends Error {
  constructor(public reason: string) { super("invalid " + MINECRAFT_SPEC_FILE + ": " + reason) }
}
const KEY = /^[a-z][a-z0-9_]{0,39}$/
const SETTING_KEY = /^[a-z][A-Za-z0-9_]{0,39}(\.[a-z][A-Za-z0-9_]{0,39}){0,2}$/
const record = (value: unknown): value is Record<string, unknown> => !!value && typeof value === "object" && !Array.isArray(value)
const words = (value: unknown, max = 300) => value === undefined || typeof value === "string" && value.length <= max && !/[\u0000-\u001f\u007f]/.test(value)
const num = (value: unknown): value is number => typeof value === "number" && Number.isFinite(value)

/**
 * The raw tikkies-spec.json of an uploaded plugin version -> the parsed object, unchanged. Throws
 * MinecraftSpecError when it is too big, not JSON, for another program/version, or its events/settings
 * are not what Tikkies can use (checked like Tikkies' own spec parser, so a bad JAR is refused on upload).
 */
export function parseMinecraftSpec(bytes: Uint8Array, programKey: string, version: string): MinecraftSpec {
  if (!bytes.length) throw new MinecraftSpecError("empty")
  if (bytes.length > MINECRAFT_SPEC_MAX_BYTES) throw new MinecraftSpecError("larger than 256 KB")
  let spec: unknown
  try { spec = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes).replace(/^﻿/, "")) } catch { throw new MinecraftSpecError("not UTF-8 JSON") }
  const fail = (reason: string): never => { throw new MinecraftSpecError(reason) }
  if (!record(spec)) return fail("not a JSON object")
  if (spec.schemaVersion !== 1) fail("schemaVersion must be 1")
  if (spec.protocol !== MINECRAFT_SPEC_PROTOCOL) fail("protocol must be " + MINECRAFT_SPEC_PROTOCOL)
  if (spec.programKey !== programKey) fail("programKey must be " + programKey)
  if (spec.version !== version) fail(`version ${JSON.stringify(spec.version)} is not the uploaded version ${JSON.stringify(version)}`)
  if (!words(spec.name) || !words(spec.name_en)) fail("name")
  if (!Array.isArray(spec.effects) || !spec.effects.length || spec.effects.length > 100) fail("effects must list 1-100 events")
  const effects = new Set<string>()
  for (const effect of spec.effects as unknown[]) {
    if (!record(effect) || typeof effect.key !== "string" || !KEY.test(effect.key)) fail("effect key")
    const e = effect as Record<string, unknown>
    if (effects.has(e.key as string)) fail("duplicate effect " + e.key)
    if (!words(e.name) || !words(e.name_en) || e.category !== undefined && !["help", "troll", "neutral"].includes(e.category as string)) fail("effect " + e.key)
    effects.add(e.key as string)
  }
  if (spec.groups !== undefined && (!Array.isArray(spec.groups) || spec.groups.length > 50 || spec.groups.some(g => !record(g) || typeof g.id !== "string" || !KEY.test(g.id)))) fail("groups")
  if (!Array.isArray(spec.settings) || spec.settings.length > 200) fail("settings must be a list of at most 200")
  const settings = new Set<string>()
  for (const field of spec.settings as unknown[]) {
    if (!record(field) || typeof field.key !== "string" || !SETTING_KEY.test(field.key) || settings.has(field.key)) fail("setting key " + (record(field) ? String(field.key) : ""))
    const f = field as Record<string, unknown>, key = f.key as string, parts = key.split(".")
    settings.add(key)
    // events.<event>.<value>: a value one Action sets for its event, so the event must exist
    if (parts[0] === "events" && (parts.length !== 3 || !effects.has(parts[1]))) fail("setting " + key + " names no event")
    if (!words(f.label) || !words(f.label_en) || !words(f.help) || !words(f.help_en)) fail("setting " + key + " text")
    if (f.type === "int" || f.type === "float") {
      const hasMax = f.max !== undefined && f.max !== null
      if (!num(f.min) || hasMax && (!num(f.max) || f.min > (f.max as number)) || !num(f.default) || f.default < f.min || hasMax && f.default > (f.max as number)) fail("setting " + key + " range")
    } else if (f.type === "bool") {
      if (typeof f.default !== "boolean") fail("setting " + key + " default")
    } else if (f.type === "select") {
      if (!Array.isArray(f.options) || !f.options.length || f.options.length > 50 || f.options.some(o => !record(o) || typeof o.value !== "string" || !o.value || o.value.length > 60)) fail("setting " + key + " options")
      if (!(f.options as Record<string, unknown>[]).some(o => o.value === f.default)) fail("setting " + key + " default")
    } else fail("setting " + key + " type")
  }
  if (spec.defaultActions !== undefined) {
    if (!Array.isArray(spec.defaultActions) || spec.defaultActions.length > 200) fail("defaultActions")
    for (const action of spec.defaultActions as unknown[]) {
      if (!record(action) || !record(action.trigger) || typeof action.effect !== "string" || !effects.has(action.effect) ||
          action.count !== undefined && (!Number.isInteger(action.count) || (action.count as number) < 1 || (action.count as number) > 50)) fail("defaultActions entry")
    }
  }
  if (spec.hud !== undefined && !record(spec.hud)) fail("hud")
  return spec
}
