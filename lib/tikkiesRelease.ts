import { readdir, stat } from 'node:fs/promises'
import path from 'node:path'

const PUBLIC_REPOSITORY = 'https://github.com/alongkon2103/Tikkies'
const RELEASES_API = 'https://api.github.com/repos/alongkon2103/Tikkies/releases?per_page=100'
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/
const INSTALLER = /^Tikkies-Tools-Setup-(\d+\.\d+\.\d+)\.exe$/

export type TikkiesRelease = { version: string; url: string }

function versionParts(value: string) {
  if (!VERSION.test(value)) return null
  const parts = value.split('.').map(Number)
  return parts.every(Number.isSafeInteger) ? parts : null
}

function newer(candidate: TikkiesRelease, current: TikkiesRelease | null) {
  if (!current) return true
  const a = versionParts(candidate.version)!, b = versionParts(current.version)!
  for (let i = 0; i < 3; i++) if (a[i] !== b[i]) return a[i] > b[i]
  return false
}

/** Local installers are already public through nginx. GitHub's Latest label
 * can point to an older tag, so compare actual stable versions across both. */
export function selectLatestStableTikkiesRelease(files: readonly string[], releases: unknown): TikkiesRelease | null {
  let latest: TikkiesRelease | null = null
  for (const filename of files) {
    const version = INSTALLER.exec(filename)?.[1]
    if (!version || !versionParts(version)) continue
    const candidate = { version, url: `https://aclassstore.com/downloads/${filename}` }
    if (newer(candidate, latest)) latest = candidate
  }
  for (const value of Array.isArray(releases) ? releases : []) {
    if (!value || typeof value !== 'object') continue
    const release = value as Record<string, unknown>
    if (release.draft !== false || release.prerelease !== false || typeof release.published_at !== 'string' || !Number.isFinite(Date.parse(release.published_at)) || typeof release.tag_name !== 'string') continue
    const version = release.tag_name.replace(/^v/, '')
    if (!versionParts(version) || !Array.isArray(release.assets)) continue
    const filename = `Tikkies-Tools-Setup-${version}.exe`
    const url = `${PUBLIC_REPOSITORY}/releases/download/${encodeURIComponent(release.tag_name)}/${filename}`
    const uploaded = release.assets.some(asset => asset && typeof asset === 'object' && asset.name === filename && asset.state === 'uploaded' && Number.isSafeInteger(asset.size) && asset.size > 0 && asset.browser_download_url === url)
    if (uploaded && newer({ version, url }, latest)) latest = { version, url }
  }
  return latest
}

async function publishedLocalFiles(directory: string) {
  try {
    const entries = await readdir(directory, { withFileTypes: true })
    const files = await Promise.all(entries.filter(entry => entry.isFile() && INSTALLER.test(entry.name)).map(async entry => {
      try {
        const file = await stat(path.join(directory, entry.name))
        // Give a file uploaded directly to its final name a short quiet period.
        return file.size > 0 && Date.now() - file.mtimeMs >= 30_000 ? entry.name : null
      }
      catch (error) { if ((error as NodeJS.ErrnoException).code === 'ENOENT') return null; throw error }
    }))
    return files.filter((file): file is string => file !== null)
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw error
  }
}

async function publishedGithubReleases(): Promise<unknown> {
  try {
    const releases: unknown[] = []
    // Beta-heavy release histories can push the latest stable onto later pages.
    // Build each URL ourselves rather than following arbitrary Link destinations.
    for (let page = 1; page <= 20; page++) {
      const response = await fetch(page === 1 ? RELEASES_API : `${RELEASES_API}&page=${page}`, {
        headers: { Accept: 'application/vnd.github+json', 'User-Agent': 'AClassStore/1.0' },
        next: { revalidate: 300 }, signal: AbortSignal.timeout(5000),
      })
      if (!response.ok) return []
      const data: unknown = await response.json()
      if (!Array.isArray(data)) return []
      releases.push(...data)
      if (!/;\s*rel="next"/.test(response.headers.get('link') ?? '')) return releases
    }
    return []
  } catch { return [] }
}

export async function getLatestStableTikkiesRelease(directory = process.env.NODE_ENV === 'production' ? '/var/www/uploads/downloads' : path.join(process.cwd(), 'public', 'downloads')) {
  const [files, releases] = await Promise.all([publishedLocalFiles(directory), publishedGithubReleases()])
  return selectLatestStableTikkiesRelease(files, releases)
}
