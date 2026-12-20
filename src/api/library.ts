import axios, { AxiosError } from 'axios'

import { getNovelsApiUrl } from '../config/runtime'
import { readPage } from '../domain/listState'
import { Message, msg } from '../i18n/message'
import { errorMessageFor } from '../i18n/serverErrors'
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

export function getLibraryApiError (error: unknown, fallbackKey = 'library.errors.load'): Message {
  if ((error as AxiosError | undefined)?.response?.status === 403) {
    return msg('library.errors.forbidden')
  }

  return getErrorMessage(error, fallbackKey)
}

export function getLibraryRemovalError (error: unknown, fallbackKey = 'library.errors.remove'): Message {
  return getErrorMessage(error, fallbackKey)
}

export function getLibraryAddError (error: unknown, fallbackKey = 'library.errors.add'): Message {
  return getErrorMessage(error, fallbackKey)
}

/** A localised message for a failed library request; the service text is not shown. */
function getErrorMessage (error: unknown, fallbackKey: string): Message {
  return errorMessageFor(error, fallbackKey)
}
