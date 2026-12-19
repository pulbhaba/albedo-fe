import axios, { AxiosError } from 'axios'

import { getNovelsApiUrl } from '../config/runtime'

export type CompletionStatus = 'ongoing' | 'completed' | 'hiatus'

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
  coverUrl?: string | null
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

export interface ChapterList {
  items: Chapter[]
}

/**
 * Published chapter content for readers. Newer services also return the
 * chapter `title`, `displayOrder`, and publication times; older ones only the
 * body and version, so those fields are optional.
 */
export interface ChapterContent {
  novelId: string | number
  chapterId: string
  body: string
  title?: string
  displayOrder?: number
  version?: number
  publishedAt?: string | null
  lastPublishedAt?: string | null
  wordCount?: number
  createdAt?: string
  createdBy?: string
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
  return response.data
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

export async function listNovels (params: CatalogParams = {}): Promise<NovelsPage> {
  const response = await axios.get<NovelsPage>(endpoint('/novels'), { params })
  return response.data
}

export async function listGenres (): Promise<GenreList> {
  const response = await axios.get<GenreList>(endpoint('/genres'))
  return response.data
}

export async function listManuscripts (params: ListNovelsParams = {}): Promise<NovelsPage> {
  const response = await axios.get<NovelsPage>(endpoint('/manuscripts'), { params })
  return response.data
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

function chapterPath (novelId: string | number, chapterId?: string, suffix = ''): string {
  const base = `/manuscripts/${encoded(novelId)}/chapters`
  return endpoint(chapterId === undefined ? `${base}${suffix}` : `${base}/${encoded(chapterId)}${suffix}`)
}

export async function listManuscriptChapters (novelId: string | number): Promise<ManuscriptChapterList> {
  const response = await axios.get<ManuscriptChapterList>(chapterPath(novelId))
  return response.data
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
  return response.data
}

function getApiErrorMessage (error: unknown): string | undefined {
  const responseMessage = (error as { response?: { data?: unknown } } | undefined)?.response?.data
  if (typeof responseMessage === 'object' && responseMessage !== null && 'message' in responseMessage) {
    return String(responseMessage.message)
  }

  if (axios.isAxiosError(error)) {
    return error.message
  }

  return error instanceof Error ? error.message : undefined
}

function responseStatus (error: unknown): number | undefined {
  return (error as AxiosError | undefined)?.response?.status
}

export function getNovelApiError (error: unknown, fallbackMessage = 'Could not load this novel.'): string {
  const status = responseStatus(error)

  if (status === 403) {
    return 'You do not have permission to access this novel.'
  }

  if (status === 404) {
    return 'This novel could not be found.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function getNovelsApiError (error: unknown, fallbackMessage = 'Could not load the novels.'): string {
  if (responseStatus(error) === 403) {
    return 'You do not have permission to view these novels.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function getNovelChapterApiError (
  error: unknown,
  fallbackMessage = 'Could not load this chapter.'
): string {
  const status = responseStatus(error)

  if (status === 403) {
    return 'You do not have permission to read this chapter.'
  }

  if (status === 404) {
    return 'This chapter could not be found.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function getManuscriptApiError (error: unknown, fallbackMessage = 'Could not load this novel.'): string {
  if (responseStatus(error) === 403) {
    return 'You do not have permission to edit this novel.'
  }

  if (responseStatus(error) === 404) {
    return 'This novel could not be found.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function getChapterApiError (error: unknown, fallbackMessage = 'Could not complete this chapter action.'): string {
  if (responseStatus(error) === 403) {
    return 'You can change chapters only in your own novels.'
  }

  if (responseStatus(error) === 404) {
    return 'This chapter could not be found. It may have been deleted.'
  }

  if (responseStatus(error) === 409) {
    return getApiErrorMessage(error) || 'This chapter changed somewhere else. Reload it and try again.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

/** A `400 validation_error` with the request field it concerns. */
export interface FieldError {
  field: string
  message: string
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

  return { field: data.field, message: typeof data.message === 'string' ? data.message : 'This value is not valid.' }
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
