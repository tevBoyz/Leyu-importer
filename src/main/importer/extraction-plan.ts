import fs from 'fs'
import path from 'path'
import type { ExtractionPlan, Manifest } from '@shared/types'
import {
  deriveEpisodeSlugFromZipFilename,
  isUnsafeExtractionPath
} from '@shared/path-utils'
import { isFolderNotEmpty } from '../zip/extract'

export function buildExtractionPlan(
  zipPath: string,
  preferredRoot: string,
  manifest?: Manifest
): ExtractionPlan {
  const episodeSlug =
    manifest?.episode?.slug || deriveEpisodeSlugFromZipFilename(zipPath)

  const episodeRoot = preferredRoot.trim() || 'C:\\LeyuTune\\Episodes'
  const unsafe = isUnsafeExtractionPath(episodeRoot)
  if (unsafe) throw new Error(unsafe)

  const extractionPath = path.join(episodeRoot, episodeSlug)
  const extractionUnsafe = isUnsafeExtractionPath(extractionPath)
  if (extractionUnsafe) throw new Error(extractionUnsafe)

  const folderExists = fs.existsSync(extractionPath)
  const folderNotEmpty = folderExists && isFolderNotEmpty(extractionPath)

  return {
    episodeSlug,
    episodeRoot,
    extractionPath,
    folderExists,
    folderNotEmpty
  }
}
