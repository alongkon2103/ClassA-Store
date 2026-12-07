// Godot desktop programs (Tikkies "PC games"): the in-game events each game understands, and the values a
// default Action may set for its event ("Rosa -> Ball Rain 250,000 balls", its own random range). Pure data,
// safe in client components. The game exports the same keys in its spec.json (GolfVacuum
// game/bridge/export_spec.gd); Tikkies checks every key against the spec of the game version it runs.
export type GodotParam = { name: string; label: string; labelEn: string; unit: string; unitEn: string; type: "int" | "float"; min: number; value: number }
export type GodotCommand = { key: string; name: string; nameTh: string; category: "help" | "troll"; params: GodotParam[] }

const balls = (name: string, label: string, labelEn: string, value: number, min = 1): GodotParam => ({ name, label, labelEn, unit: "ลูก", unitEn: "balls", type: "int", min, value })
const seconds = (name: string, label: string, labelEn: string, value: number, min = 1): GodotParam => ({ name, label, labelEn, unit: "วินาที", unitEn: "s", type: "float", min, value })

export const GODOT_PROGRAMS: Record<string, { commands: GodotCommand[] }> = {
  golf_vacuum: {
    commands: [
      { key: "sky_drop", name: "Ball Rain", nameTh: "ลูกกอล์ฟตกจากฟ้า", category: "troll", params: [balls("strength", "จำนวนลูก", "Balls", 100000)] },
      { key: "truck_dump", name: "Dump Truck", nameTh: "รถเทลูกกอล์ฟ", category: "troll", params: [balls("strength", "จำนวนลูก", "Balls", 500000)] },
      { key: "trap", name: "Trap the Player", nameTh: "ขังผู้เล่น", category: "troll", params: [
        { name: "strength", label: "กด Space กี่ครั้งถึงหลุด", labelEn: "Space presses to escape", unit: "ครั้ง", unitEn: "presses", type: "int", min: 1, value: 30 },
        seconds("duration", "นานสุด", "Longest", 60)] },
      { key: "random_add", name: "Random −", nameTh: "สุ่ม −", category: "troll", params: [balls("strength_min", "เพิ่มลูกน้อยสุด", "Fewest balls added", 500, 0), balls("strength_max", "เพิ่มลูกมากสุด", "Most balls added", 5000, 0)] },
      // GOLFEE 0.2: the helpers take "how many balls within how long" (one worker per sender for staff)
      { key: "staff", name: "Helper Staff", nameTh: "พนักงานมาช่วยเก็บ", category: "help", params: [balls("balls_per_staff", "เก็บคนละกี่ลูก", "Balls per worker", 1500), seconds("suck_seconds", "เก็บให้ครบภายใน", "Done within", 20)] },
      { key: "tractor", name: "Vacuum Tractor", nameTh: "รถไถมาดูด", category: "help", params: [balls("balls_per_tractor", "ดูดคันละกี่ลูก", "Per tractor", 15000), seconds("suck_seconds", "ดูดให้ครบภายใน", "Done within", 20)] },
      { key: "black_hole", name: "Black Hole", nameTh: "หลุมดำ", category: "help", params: [balls("strength", "ดูดกี่ลูก", "Balls", 10000000), seconds("drain_time", "ดูดให้ครบภายใน", "Done within", 10, 0.5)] },
      { key: "random_remove", name: "Random +", nameTh: "สุ่ม +", category: "help", params: [balls("strength_min", "ลดลูกน้อยสุด", "Fewest balls removed", 300, 0), balls("strength_max", "ลดลูกมากสุด", "Most balls removed", 3000, 0)] },
      { key: "meteor", name: "Meteor", nameTh: "อุกกาบาต", category: "troll", params: [balls("strength", "จำนวนลูกที่กระจาย", "Balls scattered", 500000)] },
    ],
  },
}

export const isGodotProgram = (programKey: unknown): boolean => typeof programKey === "string" && Object.hasOwn(GODOT_PROGRAMS, programKey)
// Every Godot event key (validation does not need to know which program a document belongs to).
export const GODOT_COMMANDS: GodotCommand[] = Object.values(GODOT_PROGRAMS).flatMap(program => program.commands)

// The one game event a game effect runs (an event, or the same event repeated); null for a mix.
export function godotBaseEvent(responses: Record<string, unknown>[]): GodotCommand | null {
  const events = responses.filter(row => row.type === "gameEffect").map(row => String(row.event))
  if (!events.length || events.length !== responses.length || events.some(event => event !== events[0])) return null
  return GODOT_COMMANDS.find(command => command.key === events[0]) || null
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
