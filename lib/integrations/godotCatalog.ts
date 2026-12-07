// The events of a Godot PC game, read from the spec.json of the game version the store currently publishes
// (storage/program/<key>/current.json -> <version>/spec.json). Nothing is listed per game in code: publish a game
// version with a new event and the admin defaults page offers it at once. Server only (reads files).
import fs from "node:fs"
import { PROGRAMS, isProgramKey, programFilePath, readProgramRelease } from "./tikkiesPrograms"
import { GODOT_PROTOCOL, godotCommandsFromSpec, type GodotCommand } from "../godotPrograms"

export type GodotCatalog = { programKey: string; version: string; commands: GodotCommand[] }

const MAX_SPEC = 512 * 1024
const cache = new Map<string, { stamp: string; catalog: GodotCatalog }>()

/** A program key the store delivers as a Godot game (the program registry, not its events). */
export const isGodotProgram = (key: string | null | undefined): boolean => isProgramKey(key) && PROGRAMS[key].engine === "godot"

/** The published version's events, or null when no version (or no valid spec) is published. */
export function godotCatalog(key: string | null | undefined): GodotCatalog | null {
  if (!isProgramKey(key) || !isGodotProgram(key)) return null
  const release = readProgramRelease(key)
  const file = release && programFilePath(key, release.version, "spec.json")
  if (!release || !file) return null
  try {
    const stat = fs.statSync(file)
    if (!stat.isFile() || stat.size > MAX_SPEC) return null
    const stamp = `${release.version}:${stat.size}:${stat.mtimeMs}`, hit = cache.get(key)
    if (hit && hit.stamp === stamp) return hit.catalog
    const spec = JSON.parse(fs.readFileSync(file, "utf8")) as { protocol?: unknown; programKey?: unknown; version?: unknown }
    if (spec.protocol !== GODOT_PROTOCOL || spec.programKey !== key || spec.version !== release.version) return null
    const catalog = { programKey: key, version: release.version, commands: godotCommandsFromSpec(spec) }
    if (!catalog.commands.length) return null
    cache.set(key, { stamp, catalog })
    return catalog
  } catch { return null }
}
