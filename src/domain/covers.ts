import type { Novel } from '@/api/novels'
import { getNovelsApiUrl } from '@/config/runtime'
import { isPublishedNovel } from '@/domain/manuscripts'
import { isTakenDown } from '@/domain/moderation'
import { safeCoverUrl } from '@/domain/novelFormat'
import { t } from '@/i18n'
import { formatNumber } from '@/i18n/format'
import { Message, msg } from '@/i18n/message'

/** Image types the novels service accepts for `PUT /manuscripts/{id}/cover`. */
export const COVER_MEDIA_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const

export type CoverMediaType = typeof COVER_MEDIA_TYPES[number]

/** The service limit: 2 MiB (2 097 152 bytes). */
export const MAX_COVER_BYTES = 2 * 1024 * 1024

/** Each side must be between these sizes, in pixels. */
export const MIN_COVER_SIDE = 200
export const MAX_COVER_SIDE = 4000

/** `accept` attribute for the file picker. */
export const COVER_ACCEPT = COVER_MEDIA_TYPES.join(',')

/** The shape the service uses: `/covers/{novelId}/{sha256}.{ext}`. */
const COVER_IMAGE_PATH = /^\/covers\/[A-Za-z0-9_-]+\/[A-Za-z0-9_-]+\.(?:jpe?g|png|webp)$/

/** What the cover upload field offers the cover preview. */
export interface CoverPreview {
  url: string | null
  /** The URL shows a chosen image that is not uploaded yet. */
  chosen: boolean
  /** The current uploaded cover is still being fetched. */
  loading: boolean
}

export type CoverSourceNovel = Pick<Novel, 'coverImageUrl' | 'coverUrl'>

/**
 * The URL of an uploaded cover (`coverImageUrl`), prefixed with the novels API
 * base (`/api` by default), or `null` when there is none or it is not a
 * service cover path.
 */
export function uploadedCoverUrl (coverImageUrl?: string | null, apiBase = getNovelsApiUrl()): string | null {
  if (!coverImageUrl || !COVER_IMAGE_PATH.test(coverImageUrl)) {
    return null
  }

  return `${apiBase.replace(/\/$/, '')}${coverImageUrl}`
}

/**
 * The image to show for a novel: an uploaded cover wins, then an external
 * `coverUrl` (http or https only); `null` means the generated cover.
 */
export function resolveCoverSource (novel: CoverSourceNovel, apiBase = getNovelsApiUrl()): string | null {
  return uploadedCoverUrl(novel.coverImageUrl, apiBase) ?? safeCoverUrl(novel.coverUrl)
}

export type OwnerCoverNovel = Pick<Novel, 'coverImageUrl' | 'status' | 'moderation'>

/**
 * Whether the public `/covers/...` URL serves this novel's uploaded cover:
 * only while the novel is published and not taken down. Otherwise it answers
 * `404` and only the author's `/manuscripts/{id}/cover` route has the image.
 */
export function isCoverPubliclyVisible (novel: Pick<Novel, 'status' | 'moderation'>): boolean {
  return isPublishedNovel(novel) && !isTakenDown(novel)
}

/**
 * Whether the author should load the uploaded cover straight from the
 * authenticated manuscript route, skipping a public URL that would `404`.
 */
export function loadsOwnerCoverDirectly (novel: OwnerCoverNovel, apiBase = getNovelsApiUrl()): boolean {
  return uploadedCoverUrl(novel.coverImageUrl, apiBase) !== null && !isCoverPubliclyVisible(novel)
}

export function isCoverMediaType (type: string): type is CoverMediaType {
  return (COVER_MEDIA_TYPES as readonly string[]).includes(type)
}

/**
 * `1.4 MB`, `820 KB`: binary units, matching the 2 MiB limit shown as "2 MB".
 * Rounded up, so a file just over the limit never reads as "2 MB".
 */
/** `formatFileSize` as a message, so a kept error shows the size in the current language. */
export function fileSize (bytes: number): Message {
  return bytes >= 1024 * 1024
    ? msg('format.megabytes', { size: Math.ceil(bytes / (1024 * 1024) * 10) / 10 })
    : msg('format.kilobytes', { size: Math.max(1, Math.ceil(bytes / 1024)) })
}

export function formatFileSize (bytes: number): string {
  if (bytes >= 1024 * 1024) {
    return t('format.megabytes', { size: formatNumber(Math.ceil(bytes / (1024 * 1024) * 10) / 10, { maximumFractionDigits: 1 }) })
  }

  return t('format.kilobytes', { size: formatNumber(Math.max(1, Math.ceil(bytes / 1024))) })
}

/**
 * Checks what can be known without decoding: type and size. Returns a message
 * for the writer, or `null` when the file may be uploaded.
 */
export function validateCoverFile (file: { type: string, size: number }): Message | null {
  if (!isCoverMediaType(file.type)) {
    return msg('covers.errors.type')
  }

  if (file.size === 0) {
    return msg('covers.errors.empty')
  }

  if (file.size > MAX_COVER_BYTES) {
    return msg('covers.errors.tooLarge', { size: fileSize(file.size), max: fileSize(MAX_COVER_BYTES) })
  }

  return null
}

/** Checks decoded image dimensions against the service bounds. */
export function validateCoverDimensions (width: number, height: number): Message | null {
  if (width < MIN_COVER_SIDE || height < MIN_COVER_SIDE) {
    return msg('covers.errors.tooSmall', { width: width, height: height, min: MIN_COVER_SIDE })
  }

  if (width > MAX_COVER_SIDE || height > MAX_COVER_SIDE) {
    return msg('covers.errors.tooBig', { width: width, height: height, max: MAX_COVER_SIDE })
  }

  return null
}

/** Covers display at 2:3; tell the writer when the image will be cropped. */
export function isPortraitCover (width: number, height: number): boolean {
  return Math.abs(width / height - 2 / 3) <= 0.05
}

/**
 * Decodes an image in the browser and returns its size, or rejects when the
 * browser cannot decode it.
 */
export function readImageSize (url: string): Promise<{ width: number, height: number }> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve({ width: image.naturalWidth, height: image.naturalHeight })
    image.onerror = () => reject(new Error('The image could not be read.'))
    image.src = url
  })
}
