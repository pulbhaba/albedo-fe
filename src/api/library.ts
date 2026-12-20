import axios, { AxiosError } from 'axios'

import { getNovelsApiUrl } from '../config/runtime'
import { readPage } from '../domain/listState'
import type { Novel, ReadingProgress } from './novels'

/** The last published chapter of a novel; its `number` is the published chapter count. */
export interface LatestChapter {
  chapterId: string
  number: number
  title: string
  publishedAt: string
}

/**
 * A novel in the reader's library. The UI calls these "Library" entries; the
 * service names the relation a favorite (`/library/{novelId}/favorite`).
 */
export interface LibraryItem {
  novel: Novel
  favoritedAt?: string
  /** The reader's place in the novel, or `null` before they start. */
  progress: ReadingProgress | null
  latestChapter: LatestChapter | null
  /** Published chapters after the progress chapter, or all of them without progress. */
  unreadChapterCount: number
}

export interface LibraryPage {
  items: LibraryItem[]
}

function endpoint (path: string): string {
  return `${getNovelsApiUrl()}${path}`
}

function favoritePath (novelId: string | number): string {
  return endpoint(`/library/${encodeURIComponent(novelId)}/favorite`)
}

export async function listLibrary (): Promise<LibraryPage> {
  const response = await axios.get<LibraryPage>(endpoint('/library'))
  return readPage<LibraryItem, object>(response, () => ({}))
}

/** Adds a novel to the library. Repeating the call is harmless. */
export async function addToLibrary (novelId: string | number): Promise<void> {
  await axios.put(favoritePath(novelId))
}

/** Removes a novel from the library. Repeating the call is harmless. */
export async function removeFromLibrary (novelId: string | number): Promise<void> {
  await axios.delete(favoritePath(novelId))
}

export function getLibraryApiError (error: unknown, fallbackMessage = 'Could not load your library.'): string {
  if ((error as AxiosError | undefined)?.response?.status === 403) {
    return 'You do not have permission to view your library.'
  }

  return getErrorMessage(error, fallbackMessage)
}

export function getLibraryRemovalError (error: unknown, fallbackMessage = 'Could not remove this novel from your library.'): string {
  return getErrorMessage(error, fallbackMessage)
}

export function getLibraryAddError (error: unknown, fallbackMessage = 'Could not add this novel to your library.'): string {
  return getErrorMessage(error, fallbackMessage)
}

function getErrorMessage (error: unknown, fallbackMessage: string): string {
  if (!axios.isAxiosError(error)) {
    return error instanceof Error ? error.message : fallbackMessage
  }

  const responseData = error.response?.data
  return typeof responseData === 'object' && responseData !== null && 'message' in responseData
    ? String(responseData.message)
    : error.message || fallbackMessage
}
