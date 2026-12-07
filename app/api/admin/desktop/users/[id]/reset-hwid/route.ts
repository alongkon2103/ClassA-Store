import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { revalidatePath } from "next/cache"
import { validateAdmin } from "@/lib/adminAuth"

export async function POST(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const admin = await validateAdmin(["admin"])
  if (!admin.isValid) return admin.response

  const { id } = await params

  // Unbind both devices — the store Desktop Program's (hwid) and the Tikkies games' (tikkies_hwid) — AND
  // kill any active desktop sessions so the old machine can't keep using its tokens (verifyAccessToken also
  // rejects on the hwid mismatch, but revoking makes the intent explicit and clears the UI).
  const [user] = await prisma.$transaction([
    prisma.users.update({ where: { id }, data: { hwid: null, isOnlineDesktop: false } }),
    prisma.$executeRaw`UPDATE users SET tikkies_hwid = NULL WHERE id = ${id}::uuid`,   // see lib/integrations/tikkiesDevice.ts
    prisma.desktop_tokens.updateMany({ where: { user_id: id, revoked: false }, data: { revoked: true } }),
  ])

  revalidatePath("/admin/desktop/users")
  return NextResponse.json(user)
}
