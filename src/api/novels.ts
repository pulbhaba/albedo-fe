import axios, { AxiosError } from 'axios'

import { getNovelsApiUrl } from '../config/runtime'
import { readPage } from '../domain/listState'
import { Message, msg } from '../i18n/message'
import { errorMessageFor, serverMessage } from '../i18n/serverErrors'

export type CompletionStatus = 'ongoing' | 'completed' | 'hiatus'

/**
 * A reader's place in one novel, stored by the novels service. Progress on a
 * chapter that is no longer published reads as no progress.
 */
export interface ReadingProgress {
  novelId: string | number
  chapterId: string
  /** The chapter's current number among the published chapters. */
  chapterNumber: number
  /** Scroll fraction within the chapter, 0 to 1; `null` when not saved. */
  position: number | null
  updatedAt: string
}

/** Body of `PUT /novels/{id}/progress`. */
export interface SaveProgressInput {
  chapterId: string
  /** Scroll fraction 0 to 1; `null` or absent when unknown. */
  position?: number | null
}

/** A takedown as the author sees it (without the administrator's identity). */
export interface ManuscriptModeration {
  state: 'taken_down'
  reason: string
  at: string
}

/**
 * A novel as the novels service returns it. Reader views (`/novels`,
 * `/novels/{id}`, `/library`) carry every field below except the
 * manuscript-only counts.
 */
export interface Novel {
  id: string | number
  title: string
  status: string
  authorId?: string
  /** Pen name, else the author's subject. */
  authorName?: string
  isbn?: string | null
  createdAt?: string
  updatedAt?: string
  /** Plain text; `""` when unset. */
  synopsis?: string
  /** External cover the author pasted (`http`/`https`). */
  coverUrl?: string | null
  /**
   * Uploaded cover, `/covers/{novelId}/{sha256}.{ext}` relative to the novels
   * service, or `null`. It wins over `coverUrl`; see `resolveCoverSource`.
   */
  coverImageUrl?: string | null
  /** Genre slugs from `GET /genres`. */
  genres?: string[]
  tags?: string[]
  completionStatus?: CompletionStatus
  publishedChapterCount?: number
  latestChapterPublishedAt?: string | null
  favoriteCount?: number
  /** Manuscript views only. */
  chapterCount?: number
  draftChapterCount?: number
  /** `GET /novels/{id}` only: whether the caller has the novel in their library. */
  inLibrary?: boolean
  /** `GET /novels/{id}` only: the caller's reading progress, `null` when there is none. */
  progress?: ReadingProgress | null
  /**
   * Manuscript views only: `null`, or the takedown while an administrator has
   * taken the novel down. Publishing returns `409` until it is restored.
   */
  moderation?: ManuscriptModeration | null
}

export interface NovelsPage {
  items: Novel[]
  total?: number
  limit?: number
  offset?: number
}

export type CatalogSort = 'updated' | 'popular' | 'new' | 'title'

/** `GET /novels` query parameters; unset values are left out of the request. */
export interface CatalogParams {
  q?: string
  genre?: string
  status?: CompletionStatus
  sort?: CatalogSort
  limit?: number
  offset?: number
}

export type ListNovelsParams = Record<string, string | number | boolean | undefined>

export interface Genre {
  slug: string
  name: string
}

export interface GenreList {
  items: Genre[]
}

/** Body of `POST /manuscripts`. Omitted fields take the service defaults. */
export interface CreateNovelInput {
  title: string
  isbn?: string | null
  synopsis?: string
  coverUrl?: string | null
  genres?: string[]
  tags?: string[]
  completionStatus?: CompletionStatus
}

/**
 * Body of `PATCH /manuscripts/{id}`: any subset. `null` clears `isbn`,
 * `coverUrl`, and `synopsis`; `status` cannot be changed.
 */
export interface UpdateNovelInput {
  title?: string
  isbn?: string | null
  synopsis?: string | null
  coverUrl?: string | null
  genres?: string[]
  tags?: string[]
  completionStatus?: CompletionStatus
}

export type ChapterStatus = 'draft' | 'published'

/** A chapter as reader lists return it. */
export interface Chapter {
  novelId: string | number
  chapterId: string
  title: string
  displayOrder: number
  status: ChapterStatus
  /** Present when the service includes chapter publication times. */
  publishedAt?: string | null
}

/** The author's chapter model from `/manuscripts/{id}/chapters`. */
export interface ManuscriptChapter extends Chapter {
  createdAt: string
  /** Moves on every draft save, rename, publish, and unpublish; the conflict check token. */
  updatedAt: string
  publishedAt: string | null
  lastPublishedAt: string | null
  wordCount: number
  /** Published, and the working draft differs from what readers see. */
  hasUnpublishedChanges: boolean
  /** Version readers see; `null` while the chapter is a draft. */
  publishedVersion: number | null
  /** Working-draft version; `0` means no stored body yet. */
  latestVersion: number
}

/** The working draft: the chapter model plus its latest body. */
export interface ChapterDraft extends ManuscriptChapter {
  version: number
  body: string
}

export interface SaveChapterInput {
  /** The whole body on every save; may be empty. */
  body: string
  /** Renames the chapter when present. */
  title?: string
  /** `updatedAt` of the last loaded or saved draft; a stale value returns `409`. */
  baseUpdatedAt?: string
}

/** One stored body version, newest first in the list. */
export interface ChapterVersion {
  novelId: string | number
  chapterId: string
  version: number
  createdAt: string
  updatedAt: string
  createdBy: string
}

export interface ManuscriptChapterList {
  items: ManuscriptChapter[]
}

/**
 * A published chapter in the reader's table of contents. `number` counts
 * published chapters only (1, 2, 3, …) in reading order.
 */
export interface PublishedChapter extends Chapter {
  number: number
  publishedAt: string
  lastPublishedAt: string
  /** Words in the published body. */
  wordCount: number
}

export interface ChapterList {
  items: PublishedChapter[]
}

/** Published chapter content with its place among the published chapters. */
export interface ChapterContent {
  novelId: string | number
  novelTitle: string
  chapterId: string
  title: string
  displayOrder: number
  number: number
  totalPublishedChapters: number
  /** Adjacent published chapters in reading order; `null` at either end. */
  previousChapterId: string | null
  nextChapterId: string | null
  version: number
  publishedAt: string
  lastPublishedAt: string
  wordCount: number
  body: string
}

function endpoint (path: string): string {
  return `${getNovelsApiUrl()}${path}`
}

function encoded (value: string | number): string {
  return encodeURIComponent(String(value))
}

export async function getNovel (novelId: string | number): Promise<Novel> {
  const response = await axios.get<Novel>(endpoint(`/novels/${encoded(novelId)}`))
  return response.data
}

export async function listNovelChapters (novelId: string | number): Promise<ChapterList> {
  const response = await axios.get<ChapterList>(
    endpoint(`/novels/${encoded(novelId)}/chapters`)
  )
  return readPage<PublishedChapter, object>(response, () => ({}))
}

export async function getNovelChapterContent (
  novelId: string | number,
  chapterId: string
): Promise<ChapterContent> {
  const response = await axios.get<ChapterContent>(
    endpoint(`/novels/${encoded(novelId)}/chapters/${encoded(chapterId)}`)
  )
  return response.data
}

/**
 * The caller's reading progress in a novel, or `null` when there is none:
 * `204 No Content`, or `404` from services that predate the `204` answer.
 */
export async function getReadingProgress (novelId: string | number): Promise<ReadingProgress | null> {
  try {
    const response = await axios.get<ReadingProgress | ''>(endpoint(`/novels/${encoded(novelId)}/progress`))
    return response.status === 204 || !response.data ? null : response.data
  } catch (error) {
    if (responseStatus(error) === 404) {
      return null
    }
    throw error
  }
}

export interface SaveProgressOptions {
  /**
   * Lets the request outlive the page (`fetch` with `keepalive`), for the
   * last save when the reader leaves or hides the tab. `sendBeacon` cannot
   * carry the bearer token, so this is the best-effort alternative.
   */
  keepalive?: boolean
}

/** Replaces the caller's reading progress in a novel (last write wins). */
export async function saveReadingProgress (
  novelId: string | number,
  input: SaveProgressInput,
  options: SaveProgressOptions = {}
): Promise<ReadingProgress> {
  const url = endpoint(`/novels/${encoded(novelId)}/progress`)
  const response = options.keepalive
    ? await axios.put<ReadingProgress>(url, input, { adapter: 'fetch', fetchOptions: { keepalive: true } })
    : await axios.put<ReadingProgress>(url, input)
  return response.data
}

export async function listNovels (params: CatalogParams = {}): Promise<NovelsPage> {
  const response = await axios.get<NovelsPage>(endpoint('/novels'), { params })
  return readPage<Novel, { total: number }>(response, (items) => ({ total: items.length }))
}

export async function listGenres (): Promise<GenreList> {
  const response = await axios.get<GenreList>(endpoint('/genres'))
  return readPage<Genre, object>(response, () => ({}))
}

export async function listManuscripts (params: ListNovelsParams = {}): Promise<NovelsPage> {
  const response = await axios.get<NovelsPage>(endpoint('/manuscripts'), { params })
  return readPage<Novel, { total: number }>(response, (items) => ({ total: items.length }))
}

export async function createManuscript (input: CreateNovelInput): Promise<Novel> {
  const response = await axios.post<Novel>(endpoint('/manuscripts'), input)
  return response.data
}

export async function getManuscript (novelId: string | number): Promise<Novel> {
  const response = await axios.get<Novel>(endpoint(`/manuscripts/${encoded(novelId)}`))
  return response.data
}

export async function updateManuscript (
  novelId: string | number,
  input: UpdateNovelInput
): Promise<Novel> {
  const response = await axios.patch<Novel>(endpoint(`/manuscripts/${encoded(novelId)}`), input)
  return response.data
}

/** Deletes the novel with its chapters, versions, and favorites. */
export async function deleteManuscript (novelId: string | number): Promise<void> {
  await axios.delete(endpoint(`/manuscripts/${encoded(novelId)}`))
}

export interface CoverUploadOptions {
  /** Upload progress from 0 to 1, when the browser knows the total. */
  onProgress?: (fraction: number) => void
  /** Aborts the upload ("Cancel upload"). */
  signal?: AbortSignal
}

function coverPath (novelId: string | number): string {
  return endpoint(`/manuscripts/${encoded(novelId)}/cover`)
}

/**
 * Uploads a cover as the raw request body with the file's own `Content-Type`
 * (JPEG, PNG, or WebP, at most 2 MiB). The service re-encodes it and returns
 * the manuscript with its new `coverImageUrl`.
 */
export async function uploadManuscriptCover (
  novelId: string | number,
  file: Blob,
  options: CoverUploadOptions = {}
): Promise<Novel> {
  const response = await axios.put<Novel>(coverPath(novelId), file, {
    headers: { 'Content-Type': file.type },
    signal: options.signal,
    onUploadProgress: (event) => {
      if (options.onProgress && event.total) {
        options.onProgress(Math.min(1, event.loaded / event.total))
      }
    }
  })
  return response.data
}

/** Removes the uploaded cover; the novel falls back to `coverUrl`. Idempotent. */
export async function deleteManuscriptCover (novelId: string | number): Promise<void> {
  await axios.delete(coverPath(novelId))
}

/**
 * The author's current uploaded cover as image bytes, or `null` without one.
 * Public cover URLs return `404` until the novel is publicly visible, so
 * authors preview through this authenticated route.
 */
export async function getManuscriptCover (
  novelId: string | number,
  signal?: AbortSignal
): Promise<Blob | null> {
  try {
    const response = await axios.get<Blob>(coverPath(novelId), { responseType: 'blob', signal })
    return response.data
  } catch (error) {
    if (responseStatus(error) === 404) {
      return null
    }
    throw error
  }
}

function chapterPath (novelId: string | number, chapterId?: string, suffix = ''): string {
  const base = `/manuscripts/${encoded(novelId)}/chapters`
  return endpoint(chapterId === undefined ? `${base}${suffix}` : `${base}/${encoded(chapterId)}${suffix}`)
}

export async function listManuscriptChapters (novelId: string | number): Promise<ManuscriptChapterList> {
  const response = await axios.get<ManuscriptChapterList>(chapterPath(novelId))
  return readPage<ManuscriptChapter, object>(response, () => ({}))
}

/** Appends a chapter; without a title the service names it "Untitled chapter". */
export async function createManuscriptChapter (
  novelId: string | number,
  input: { title?: string, body?: string } = {}
): Promise<ManuscriptChapter> {
  const response = await axios.post<ManuscriptChapter>(chapterPath(novelId), input)
  return response.data
}

/** `chapterIds` must list every chapter of the novel exactly once. */
export async function reorderManuscriptChapters (
  novelId: string | number,
  chapterIds: string[]
): Promise<ManuscriptChapterList> {
  const response = await axios.put<ManuscriptChapterList>(chapterPath(novelId, undefined, '/order'), { chapterIds })
  return response.data
}

export async function getManuscriptChapter (
  novelId: string | number,
  chapterId: string
): Promise<ChapterDraft> {
  const response = await axios.get<ChapterDraft>(chapterPath(novelId, chapterId))
  return response.data
}

/** Saves the working draft. Never changes what readers see. */
export async function saveManuscriptChapter (
  novelId: string | number,
  chapterId: string,
  input: SaveChapterInput
): Promise<ChapterDraft> {
  const response = await axios.put<ChapterDraft>(chapterPath(novelId, chapterId), input)
  return response.data
}

/** Renames the chapter; readers see the new title at once. */
export async function renameManuscriptChapter (
  novelId: string | number,
  chapterId: string,
  title: string
): Promise<ManuscriptChapter> {
  const response = await axios.patch<ManuscriptChapter>(chapterPath(novelId, chapterId), { title })
  return response.data
}

export async function deleteManuscriptChapter (novelId: string | number, chapterId: string): Promise<void> {
  await axios.delete(chapterPath(novelId, chapterId))
}

/** Publishes the working draft ("Publish" or "Publish changes"). */
export async function publishManuscriptChapter (
  novelId: string | number,
  chapterId: string
): Promise<ManuscriptChapter> {
  const response = await axios.post<ManuscriptChapter>(chapterPath(novelId, chapterId, '/publish'))
  return response.data
}

/** Hides the chapter from readers; content and history are kept. */
export async function unpublishManuscriptChapter (
  novelId: string | number,
  chapterId: string
): Promise<ManuscriptChapter> {
  const response = await axios.post<ManuscriptChapter>(chapterPath(novelId, chapterId, '/unpublish'))
  return response.data
}

export async function listManuscriptChapterVersions (
  novelId: string | number,
  chapterId: string
): Promise<{ items: ChapterVersion[] }> {
  const response = await axios.get<{ items: ChapterVersion[] }>(chapterPath(novelId, chapterId, '/versions'))
  return readPage<ChapterVersion, object>(response, () => ({}))
}

function responseStatus (error: unknown): number | undefined {
  return (error as AxiosError | undefined)?.response?.status
}

/*
 * Error messages for the novels service. Its text is English and never shown:
 * each helper maps the status to a `Message`, translated when shown, and `fallbackKey` names
 * the message for any other failure. A fallback that is not a locale key is
 * shown as given.
 */

export function getNovelApiError (error: unknown, fallbackKey = 'novelErrors.loadNovel'): Message {
  const status = responseStatus(error)

  if (status === 403) {
    return msg('novelErrors.novelForbidden')
  }

  if (status === 404) {
    return msg('novelErrors.novelNotFound')
  }

  return errorMessageFor(error, fallbackKey)
}

export function getNovelsApiError (error: unknown, fallbackKey = 'novelErrors.loadNovels'): Message {
  if (responseStatus(error) === 403) {
    return msg('novelErrors.novelsForbidden')
  }

  return errorMessageFor(error, fallbackKey)
}

export function getNovelChapterApiError (error: unknown, fallbackKey = 'novelErrors.loadChapter'): Message {
  const status = responseStatus(error)

  if (status === 403) {
    return msg('novelErrors.chapterForbidden')
  }

  if (status === 404) {
    return msg('novelErrors.chapterNotFound')
  }

  return errorMessageFor(error, fallbackKey)
}

/** Create or update refused because another novel has the same ISBN (`DuplicateIsbnError`). */
export function isDuplicateIsbnError (error: unknown): boolean {
  return responseStatus(error) === 409
}

export function getManuscriptApiError (error: unknown, fallbackKey = 'novelErrors.loadNovel'): Message {
  if (isDuplicateIsbnError(error)) {
    return msg('novelErrors.duplicateIsbn')
  }

  if (responseStatus(error) === 403) {
    return msg('novelErrors.manuscriptForbidden')
  }

  if (responseStatus(error) === 404) {
    return msg('novelErrors.novelNotFound')
  }

  return errorMessageFor(error, fallbackKey)
}

export function getChapterApiError (error: unknown, fallbackKey = 'novelErrors.chapterAction'): Message {
  if (responseStatus(error) === 403) {
    return msg('novelErrors.chapterOwnNovelsOnly')
  }

  if (responseStatus(error) === 404) {
    return msg('novelErrors.chapterDeleted')
  }

  if (responseStatus(error) === 409) {
    return msg('novelErrors.chapterConflict')
  }

  return errorMessageFor(error, fallbackKey)
}

/** The request was aborted on purpose (for example "Cancel upload"). */
export function isCancelledRequest (error: unknown): boolean {
  return axios.isCancel(error) || (error as { name?: unknown } | undefined)?.name === 'CanceledError'
}

/** A message for a failed cover upload, removal, or preview. */
export function getCoverApiError (error: unknown, fallbackKey = 'novelErrors.coverUpload'): Message {
  const status = responseStatus(error)

  if (isCancelledRequest(error)) {
    return msg('novelErrors.coverCancelled')
  }

  if (status === 415) {
    return msg('novelErrors.coverType')
  }

  if (status === 413) {
    return msg('novelErrors.coverTooLarge', { size: 2 })
  }

  if (status === 400) {
    return msg('novelErrors.coverUnusable')
  }

  if (status === 403) {
    return msg('novelErrors.coverForbidden')
  }

  if (status === 404) {
    return msg('novelErrors.novelNotFound')
  }

  return errorMessageFor(error, fallbackKey)
}

/**
 * A message for a field the novels service refused, from the shape of its
 * English message (`albedo_novels_core/domain/metadata.py`,
 * `http/strategies.py`): a length limit ("title must be 200 characters or
 * fewer."), a count limit ("genres must contain at most 5 genres."), a
 * missing value, or anything else.
 */
export function fieldErrorMessage (message: string): Message {
  const length = /(\d+) characters or fewer/i.exec(message)

  if (length) {
    return msg('validation.maxLength', { max: Number(length[1]) })
  }

  const count = /contain at most (\d+) (genres|tags)/i.exec(message)

  if (count) {
    return msg(count[2].toLowerCase() === 'genres' ? 'validation.tooManyGenres' : 'validation.tooManyTags', { max: Number(count[1]) })
  }

  if (/blank|required|empty|missing/i.test(message)) {
    return msg('validation.required')
  }

  return msg('validation.invalidValue')
}

/** A `400 validation_error` with the request field it concerns. */
export interface FieldError {
  field: string
  message: Message
}

export function getFieldError (error: unknown): FieldError | null {
  if (responseStatus(error) !== 400) {
    return null
  }

  const data = (error as { response?: { data?: unknown } }).response?.data as
    { field?: unknown, message?: unknown } | undefined

  if (!data || typeof data.field !== 'string' || !data.field) {
    return null
  }

  return { field: data.field, message: fieldErrorMessage(serverMessage(error)) }
}

/** The chapter changed since it was loaded (stale `baseUpdatedAt`). */
export function isConflictError (error: unknown): boolean {
  return responseStatus(error) === 409
}

/**
 * The request never got an answer (offline, DNS, timeout) or the server or
 * proxy failed; worth retrying with the same body.
 */
export function isRetryableError (error: unknown): boolean {
  const status = responseStatus(error)
  return status === undefined || status === 408 || status === 429 || status >= 500
}

export function isNovelForbiddenError (error: unknown): boolean {
  return responseStatus(error) === 403
}

export function isNovelNotFoundError (error: unknown): boolean {
  return responseStatus(error) === 404
}
