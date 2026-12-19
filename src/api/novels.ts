import axios, { AxiosError } from 'axios'

import { getNovelsApiUrl } from '../config/runtime'

export interface NovelAuthor {
  displayName?: string
}

export interface Novel {
  id: string | number
  title: string
  status: string
  isbn?: string | null
  author?: string | NovelAuthor
  authorId?: string
  summary?: string
  coverImageUrl?: string
  favoriteCount?: number
  createdAt?: string
  updatedAt?: string
}

export interface NovelsPage {
  items: Novel[]
  total?: number
  limit?: number
  offset?: number
}

export type ListNovelsParams = Record<string, string | number | boolean | undefined>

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
}

export interface ChapterList {
  items: Chapter[]
}

export interface ChapterContent {
  novelId: string | number
  chapterId: string
  body: string
  version?: number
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

export async function listNovels (params: ListNovelsParams = {}): Promise<NovelsPage> {
  const response = await axios.get<NovelsPage>(endpoint('/novels'), { params })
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

export function getNovelsApiError (error: unknown, fallbackMessage = 'Could not load the books.'): string {
  if (responseStatus(error) === 403) {
    return 'You do not have permission to view these books.'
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

export function getManuscriptApiError (error: unknown, fallbackMessage = 'Could not load this manuscript.'): string {
  if (responseStatus(error) === 403) {
    return 'You do not have permission to manage manuscripts.'
  }

  if (responseStatus(error) === 404) {
    return 'This manuscript could not be found.'
  }

  return getApiErrorMessage(error) || fallbackMessage
}

export function getChapterApiError (error: unknown, fallbackMessage = 'Could not complete this chapter action.'): string {
  if (responseStatus(error) === 403) {
    return 'Only editors and administrators can publish chapters.'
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
