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

export interface CreateNovelInput {
  title: string
  isbn?: string
}

export interface UpdateNovelInput {
  title?: string
  isbn?: string | null
}

export type ChapterStatus = 'draft' | 'published'

export interface Chapter {
  novelId: string | number
  chapterId: string
  title: string
  displayOrder: number
  status: ChapterStatus
  /** Present when the service includes chapter publication times. */
  publishedAt?: string | null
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

export async function listManuscriptChapters (novelId: string | number): Promise<ChapterList> {
  const response = await axios.get<ChapterList>(
    endpoint(`/manuscripts/${encoded(novelId)}/chapters`)
  )
  return response.data
}

export async function createManuscriptChapter (
  novelId: string | number,
  title: string
): Promise<Chapter> {
  const response = await axios.post<Chapter>(
    endpoint(`/manuscripts/${encoded(novelId)}/chapters`),
    { title }
  )
  return response.data
}

export async function getManuscriptChapterContent (
  novelId: string | number,
  chapterId: string
): Promise<ChapterContent> {
  const response = await axios.get<ChapterContent>(
    endpoint(`/manuscripts/${encoded(novelId)}/chapters/${encoded(chapterId)}`)
  )
  return response.data
}

export async function saveManuscriptChapterContent (
  novelId: string | number,
  chapterId: string,
  body: string
): Promise<ChapterContent> {
  const response = await axios.put<ChapterContent>(
    endpoint(`/manuscripts/${encoded(novelId)}/chapters/${encoded(chapterId)}`),
    { body }
  )
  return response.data
}

export async function publishManuscriptChapter (
  novelId: string | number,
  chapterId: string
): Promise<Chapter> {
  const response = await axios.post<Chapter>(
    endpoint(`/manuscripts/${encoded(novelId)}/chapters/${encoded(chapterId)}/publish`)
  )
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
    return 'Only writers can publish chapters.'
  }

  if (responseStatus(error) === 409) {
    return getApiErrorMessage(error) || 'Save the chapter content before publishing it.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function isNovelForbiddenError (error: unknown): boolean {
  return responseStatus(error) === 403
}

export function isNovelNotFoundError (error: unknown): boolean {
  return responseStatus(error) === 404
}
