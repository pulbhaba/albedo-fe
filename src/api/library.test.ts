import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { addToLibrary, getLibraryAddError, listLibrary, removeFromLibrary } from './library'
import { translate } from '@/i18n/message'

/** The message as the user sees it. */
function shownError (message: Parameters<typeof translate>[0]): string {
  return translate(message)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('library API', () => {
  it('lists the library with each entry time', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({
      data: { items: [{ novel: { id: 'n1', title: 'Tide', status: 'published' }, favoritedAt: '2026-12-01T00:00:00Z' }] }
    } as never)

    const page = await listLibrary()

    expect(get).toHaveBeenCalledWith('/api/library')
    expect(page.items[0].favoritedAt).toBe('2026-12-01T00:00:00Z')
  })

  it('returns progress, the latest chapter, and the unread count of each entry', async () => {
    const item = {
      novel: { id: 'n1', title: 'Tide', status: 'published' },
      favoritedAt: '2026-12-01T00:00:00Z',
      progress: { novelId: 'n1', chapterId: 'c2', chapterNumber: 2, position: 0.4, updatedAt: '2026-12-10T00:00:00Z' },
      latestChapter: { chapterId: 'c5', number: 5, title: 'Five', publishedAt: '2026-12-12T00:00:00Z' },
      unreadChapterCount: 3
    }
    vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [item] } } as never)

    const page = await listLibrary()

    expect(page.items[0]).toEqual(item)
  })

  it('adds a novel with PUT on its favorite resource', async () => {
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ data: {} } as never)

    await addToLibrary('book/1')

    expect(put).toHaveBeenCalledWith('/api/library/book%2F1/favorite')
  })

  it('removes a novel with DELETE on its favorite resource', async () => {
    const del = vi.spyOn(axios, 'delete').mockResolvedValue({ status: 204 } as never)

    await removeFromLibrary('book-1')

    expect(del).toHaveBeenCalledWith('/api/library/book-1/favorite')
  })

  it('falls back to a library message when adding fails without details', () => {
    expect(shownError(getLibraryAddError({ response: { status: 400, data: { message: 'novelId is invalid' } } }))).toBe('Could not add this novel to your library.')
    expect(shownError(getLibraryAddError({ response: { status: 502 } }))).toBe('Could not add this novel to your library.')
  })
})
