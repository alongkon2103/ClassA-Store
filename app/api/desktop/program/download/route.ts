// GET → one file of an engine-based desktop program (Godot game). Authenticated ONLY by the signed
// query (program + file + account + version + exp + HMAC sig) from /api/integrations/tikkies/program —
// short-lived and account-bound. Files are streamed from disk (outside public/).
import fs from "node:fs"
import { Readable } from "node:stream"
import { NextRequest, NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { isProgramKey, programFilePath, readProgramRelease, verifyProgramDownload } from "@/lib/integrations/tikkiesPrograms"

export const runtime = "nodejs"
export const dynamic = "force-dynamic"

const TYPES: Record<string, string> = { exe: "application/vnd.microsoft.portable-executable", pck: "application/octet-stream", json: "application/json" }

export async function GET(req: NextRequest) {
  const sp = new URL(req.url).searchParams
  const program = sp.get("program") ?? "", file = sp.get("file") ?? "", account = sp.get("account") ?? "", version = sp.get("v") ?? ""
  const exp = Number(sp.get("exp")), sig = sp.get("sig") ?? ""
  if ([...sp.keys()].some(k => !["program", "file", "account", "v", "exp", "sig"].includes(k)) || !isProgramKey(program) ||
      !verifyProgramDownload(account, program, version, file, exp, sig)) {
    return NextResponse.json({ error: "Invalid or expired link" }, { status: 403 })
  }
  const user = await prisma.users.findUnique({ where: { id: account }, select: { nativeStatus: true } })
  if (!user || user.nativeStatus === "KICKED") return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  const release = readProgramRelease(program)
  const entry = release?.version === version ? release.files.find(f => f.name === file) : undefined
  const fullPath = entry ? programFilePath(program, version, file) : null
  if (!entry || !fullPath) return NextResponse.json({ error: "Not found" }, { status: 404 })
  const stream = Readable.toWeb(fs.createReadStream(fullPath)) as ReadableStream<Uint8Array>
  return new NextResponse(stream, {
    status: 200,
    headers: {
      "Content-Type": TYPES[file.split(".").pop() || ""] || "application/octet-stream",
      "Content-Disposition": `attachment; filename="${file}"`,
      "Content-Length": String(entry.size),
      "Cache-Control": "no-store, private",
      "X-Content-Type-Options": "nosniff",
    },
  })
}
