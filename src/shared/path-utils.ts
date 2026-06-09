import path from 'path'

const WINDOWS_ABSOLUTE = /^[a-zA-Z]:[\\/]/
const UNIX_ABSOLUTE = /^\//

export function isAbsoluteMediaPath(value: string): boolean {
  const normalized = value.trim().replace(/\\/g, '/')
  return WINDOWS_ABSOLUTE.test(normalized) || UNIX_ABSOLUTE.test(normalized)
}

export function hasPathTraversal(value: string): boolean {
  const normalized = value.trim().replace(/\\/g, '/')
  const segments = normalized.split('/')
  return segments.some((seg) => seg === '..' || seg.includes('..'))
}

export function normalizeZipEntryPath(entryPath: string): string {
  return entryPath.replace(/\\/g, '/').replace(/^\/+/, '')
}

export function isUnsafeExtractionPath(targetPath: string): string | null {
  const trimmed = targetPath.trim()
  if (!trimmed) return 'Extraction path must not be empty'
  const parsed = path.parse(trimmed)
  if (!parsed.root || trimmed === parsed.root) return 'Extraction path must not be a drive root'
  if (/[<>:"|?*]/.test(trimmed)) return 'Extraction path contains unsafe characters'
  return null
}

export function deriveEpisodeSlugFromZipFilename(zipPath: string): string {
  const base = path.basename(zipPath, path.extname(zipPath))
  const match = base.match(/^LeyuTune_Episode_(.+)$/i)
  return match ? match[1] : base
}

export function resolveMediaPath(extractionRoot: string, relativePath: string): string {
  const normalized = relativePath.trim().replace(/\\/g, '/')
  if (isAbsoluteMediaPath(normalized)) {
    throw new Error(`Absolute media path not allowed: ${relativePath}`)
  }
  if (hasPathTraversal(normalized)) {
    throw new Error(`Path traversal not allowed: ${relativePath}`)
  }
  const absolute = path.resolve(extractionRoot, ...normalized.split('/'))
  const rootResolved = path.resolve(extractionRoot)
  if (!absolute.startsWith(rootResolved)) {
    throw new Error(`Resolved path escapes extraction root: ${relativePath}`)
  }
  return absolute
}

export function generateArchiveBatchId(episodeSlug: string, date = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const yyyy = date.getFullYear()
  const mm = pad(date.getMonth() + 1)
  const dd = pad(date.getDate())
  const hh = pad(date.getHours())
  const min = pad(date.getMinutes())
  const ss = pad(date.getSeconds())
  const safeSlug = episodeSlug.replace(/[^a-zA-Z0-9_-]/g, '_')
  return `archive_${yyyy}-${mm}-${dd}_${hh}${min}${ss}_${safeSlug}`
}
