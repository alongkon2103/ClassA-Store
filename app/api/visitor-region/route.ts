import { NextResponse } from "next/server"
import { isThaiVisitor } from "@/lib/agencyPromo"

// Tells client components (the Navbar) whether to show Thailand-only promotions.
// Only a boolean leaves the server; the response is per-visitor and never cached.
export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  return NextResponse.json(
    { thai: isThaiVisitor(req.headers) },
    { headers: { "Cache-Control": "private, no-store" } },
  )
}
