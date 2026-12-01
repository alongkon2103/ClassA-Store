import { getLatestStableTikkiesRelease } from '@/lib/tikkiesRelease'

export const runtime = 'nodejs'

// GET handlers are uncached by default. Never let a browser/CDN pin the redirect
// to one version; only the upstream GitHub metadata has a short data cache.
export async function GET() {
  try {
    const release = await getLatestStableTikkiesRelease()
    if (release) return new Response(null, {
      status: 307,
      headers: { Location: release.url, 'Cache-Control': 'no-store, max-age=0', 'X-Tikkies-Version': release.version },
    })
  } catch { /* Fail closed when the local publication directory is unreadable. */ }
  return Response.json({ error: 'stable_release_unavailable' }, {
    status: 503, headers: { 'Cache-Control': 'no-store, max-age=0', 'Retry-After': '60' },
  })
}

export async function HEAD() {
  const response = await GET()
  return new Response(null, { status: response.status, headers: response.headers })
}
