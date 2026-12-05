// Godot desktop programs (Tikkies "PC games"): the in-game events each game understands. Pure data, safe in
// client components. The game exports the same keys in its spec.json (GolfVacuum game/bridge/export_spec.gd);
// Tikkies checks every key against the spec of the game version it runs.
export type GodotCommand = { key: string; name: string; nameTh: string; category: "help" | "troll" }

export const GODOT_PROGRAMS: Record<string, { commands: GodotCommand[] }> = {
  golf_vacuum: {
    commands: [
      { key: "sky_drop", name: "Ball Rain", nameTh: "ลูกกอล์ฟตกจากฟ้า", category: "troll" },
      { key: "truck_dump", name: "Dump Truck", nameTh: "รถเทลูกกอล์ฟ", category: "troll" },
      { key: "trap", name: "Trap the Player", nameTh: "ขังผู้เล่น", category: "troll" },
      { key: "random_add", name: "Random −", nameTh: "สุ่ม −", category: "troll" },
      { key: "staff", name: "Helper Staff", nameTh: "พนักงานมาช่วยเก็บ", category: "help" },
      { key: "tractor", name: "Vacuum Tractor", nameTh: "รถไถมาดูด", category: "help" },
      { key: "black_hole", name: "Black Hole", nameTh: "หลุมดำ", category: "help" },
      { key: "random_remove", name: "Random +", nameTh: "สุ่ม +", category: "help" },
    ],
  },
}

export const isGodotProgram = (programKey: unknown): boolean => typeof programKey === "string" && Object.hasOwn(GODOT_PROGRAMS, programKey)
// Every Godot event key (validation does not need to know which program a document belongs to).
export const GODOT_COMMANDS: GodotCommand[] = Object.values(GODOT_PROGRAMS).flatMap(program => program.commands)
