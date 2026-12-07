// users.tikkies_hwid: the PC a Tikkies-delivered game (Godot program, Minecraft plugin) is bound to — Tikkies'
// 32-hex machine id — kept apart from users.hwid, the store Desktop Program's own device id, so neither app
// locks the other out. One PC holds one account (unique), one account plays on one PC (admin reset moves it).
//
// The column was added in production (2026-12-07) with
//   ALTER TABLE users ADD COLUMN tikkies_hwid varchar;
//   CREATE UNIQUE INDEX users_tikkies_hwid_key ON users (tikkies_hwid);
// and is read/written with SQL here because every release shares one generated Prisma client (the verified
// deploy path never changes prisma/schema.prisma). At the next dependency/schema release add
//   tikkies_hwid String? @unique @db.VarChar      (model users)
// to the schema — and never let `prisma db push` drop the column.
import type { Prisma } from "@prisma/client"
import { TikkiesError } from "./tikkies"

type Db = Pick<Prisma.TransactionClient, "$queryRaw" | "$executeRaw">

export async function readTikkiesDevice(db: Db, userId: string): Promise<string | null> {
  const rows = await db.$queryRaw<{ tikkies_hwid: string | null }[]>`SELECT tikkies_hwid FROM users WHERE id = ${userId}::uuid`
  return rows[0]?.tikkies_hwid ?? null
}

/** Every bound Tikkies PC, for the admin users table. */
export async function readTikkiesDevices(db: Pick<Prisma.TransactionClient, "$queryRaw">): Promise<Map<string, string>> {
  const rows = await db.$queryRaw<{ id: string; tikkies_hwid: string }[]>`SELECT id, tikkies_hwid FROM users WHERE tikkies_hwid IS NOT NULL`
  return new Map(rows.map(row => [row.id, row.tikkies_hwid]))
}

const uniqueViolation = (error: unknown) => {
  const e = error as { code?: string; meta?: { code?: string }; cause?: { code?: string }; message?: string }
  return e?.code === "P2002" || e?.meta?.code === "23505" || e?.cause?.code === "23505" || /23505|users_tikkies_hwid_key/.test(String(e?.message ?? ""))
}

/** First play binds the account to this PC. Another account already on this PC: <kind>_device_in_use. */
export async function claimTikkiesDevice(db: Db, userId: string, machineId: string, kind: "program" | "minecraft") {
  let claimed: number
  try {
    claimed = await db.$executeRaw`UPDATE users SET tikkies_hwid = ${machineId} WHERE id = ${userId}::uuid AND tikkies_hwid IS NULL`
  } catch (error) {
    if (uniqueViolation(error)) throw new TikkiesError(`${kind}_device_in_use`, 409)
    throw error
  }
  if (claimed !== 1 && (await readTikkiesDevice(db, userId)) !== machineId) throw new TikkiesError(`${kind}_device_mismatch`, 409)
}
