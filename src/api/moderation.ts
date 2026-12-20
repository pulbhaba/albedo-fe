import axios from 'axios'

import { getNovelsApiUrl } from '../config/runtime'
import { listField, readObject, readPage } from '../domain/listState'
import type { ChapterContent, Novel } from './novels'

/**
 * Novel moderation and genre management (`/moderation/**` on the novels
 * service). Every call needs `ROLE_ADMIN`. Administrators see only novels that
 * have been published at least once, and only their published chapters.
 */

export type ModerationState = 'published' | 'taken_down'

export interface NovelModeration {
  state: ModerationState
  /** The takedown reason while taken down, else `null`. */
  reason: string | null
  /** Time of the last takedown or restore; `null` if no administrator has acted. */
  at: string | null
  /** Token subject of the administrator who acted last. */
  by: string | null
}

/** The reader novel fields plus the moderation state. */
export interface ModeratedNovel extends Omit<Novel, 'moderation' | 'inLibrary' | 'progress' | 'chapterCount' | 'draftChapterCount'> {
  moderation: NovelModeration
}

export interface ModeratedChapter {
  /** Counts published chapters only, in reading order. */
  number: number
  chapterId: string
  title: string
  publishedAt: string
  lastPublishedAt: string
}

/** `GET /moderation/novels/{id}`: the novel with its published chapters. */
export interface ModeratedNovelDetail extends ModeratedNovel {
  chapters: ModeratedChapter[]
}

export interface ModeratedNovelPage {
  items: ModeratedNovel[]
  total: number
  limit: number
  offset: number
}

export interface ModeratedNovelListParams {
  q?: string
  state?: ModerationState
  limit?: number
  offset?: number
}

export interface AdminGenre {
  slug: string
  name: string
  retired: boolean
  /** Novels of any status classified under the genre. */
  novelCount: number
}

export interface AdminGenreList {
  items: AdminGenre[]
}

export interface CreateGenreInput {
  slug: string
  name: string
}

export interface UpdateGenreInput {
  name?: string
  retired?: boolean
}

function endpoint (path: string): string {
  return `${getNovelsApiUrl()}/moderation${path}`
}

function encoded (value: string | number): string {
  return encodeURIComponent(String(value))
}

function novelPath (novelId: string | number, suffix = ''): string {
  return endpoint(`/novels/${encoded(novelId)}${suffix}`)
}

/** Drops empty values so the service applies its defaults. */
function listParams (params: ModeratedNovelListParams): Record<string, string | number> {
  const result: Record<string, string | number> = {}
  const q = params.q?.trim()

  if (q) {
    result.q = q
  }

  if (params.state) {
    result.state = params.state
  }

  if (typeof params.limit === 'number') {
    result.limit = params.limit
  }

  if (typeof params.offset === 'number') {
    result.offset = params.offset
  }

  return result
}

export async function listModeratedNovels (params: ModeratedNovelListParams = {}): Promise<ModeratedNovelPage> {
  const response = await axios.get<ModeratedNovelPage>(endpoint('/novels'), { params: listParams(params) })
  return readPage<ModeratedNovel, Omit<ModeratedNovelPage, 'items'>>(response, (items) => ({
    total: items.length,
    limit: params.limit ?? items.length,
    offset: params.offset ?? 0
  }))
}

export async function getModeratedNovel (novelId: string | number): Promise<ModeratedNovelDetail> {
  const response = await axios.get<ModeratedNovelDetail>(novelPath(novelId))
  const novel = readObject<ModeratedNovelDetail>(response, 'novel')
  return { ...novel, chapters: listField<ModeratedChapter>(novel.chapters) }
}

/** The published body of a published chapter, also while the novel is taken down. */
export async function getModeratedChapter (novelId: string | number, chapterId: string): Promise<ChapterContent> {
  const response = await axios.get<ChapterContent>(novelPath(novelId, `/chapters/${encoded(chapterId)}`))
  return response.data
}

/** Hides the novel from readers; taking down again replaces the reason. */
export async function takeDownNovel (novelId: string | number, reason: string): Promise<ModeratedNovel> {
  const response = await axios.post<ModeratedNovel>(novelPath(novelId, '/takedown'), { reason })
  return response.data
}

/** Shows the novel to readers again; a visible novel is left unchanged. */
export async function restoreNovel (novelId: string | number): Promise<ModeratedNovel> {
  const response = await axios.post<ModeratedNovel>(novelPath(novelId, '/restore'))
  return response.data
}

/** Every genre, retired ones included, in display order. */
export async function listAdminGenres (): Promise<AdminGenreList> {
  const response = await axios.get<AdminGenreList>(endpoint('/genres'))
  return readPage<AdminGenre, object>(response, () => ({}))
}

/** Appends a genre; an existing slug returns `409`. */
export async function createGenre (input: CreateGenreInput): Promise<AdminGenre> {
  const response = await axios.post<AdminGenre>(endpoint('/genres'), input)
  return response.data
}

/** Renames and/or retires a genre. Slugs never change. */
export async function updateGenre (slug: string, input: UpdateGenreInput): Promise<AdminGenre> {
  const response = await axios.patch<AdminGenre>(endpoint(`/genres/${encoded(slug)}`), input)
  return response.data
}
