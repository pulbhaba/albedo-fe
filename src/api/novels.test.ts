import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  getNovelChapterApiError,
  getNovelChapterContent,
  getChapterApiError,
  getNovelApiError,
  getNovelsApiError,
  isNovelForbiddenError,
  isNovelNotFoundError,
  listGenres,
  listNovelChapters,
  listManuscripts,
  listNovels,
  publishManuscriptChapter
} from './novels'

afterEach(() => {
  vi.restoreAllMocks()
})

describe('novel API error handling', () => {
  it('provides a permission message for a forbidden novel request', () => {
    const error = { response: { status: 403 } }

    expect(getNovelApiError(error)).toBe('You do not have permission to access this novel.')
    expect(isNovelForbiddenError(error)).toBe(true)
    expect(isNovelNotFoundError(error)).toBe(false)
  })

  it('provides a not-found message for a missing novel', () => {
    const error = { response: { status: 404 } }

    expect(getNovelApiError(error)).toBe('This novel could not be found.')
    expect(isNovelNotFoundError(error)).toBe(true)
  })

  it('uses the supplied fallback when a books request has no useful error message', () => {
    expect(getNovelsApiError({}, 'Could not load books.')).toBe('Could not load books.')
  })

  it('explains that a chapter needs saved content when publishing conflicts', () => {
    const error = { response: { status: 409, data: { message: 'Save the chapter before publishing it.' } } }

    expect(getChapterApiError(error)).toBe('Save the chapter before publishing it.')
  })

  it('provides a reader-specific message when chapter content is missing', () => {
    expect(getNovelChapterApiError({ response: { status: 404 } })).toBe(
      'This chapter could not be found.'
    )
  })
})

describe('novel and manuscript API routes', () => {
  it('loads common books from the catalog without applying a client-side scope', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [] } } as never)

    await listNovels({ limit: 100 })

    expect(get).toHaveBeenCalledWith('/api/novels', { params: { limit: 100 } })
  })

  it('passes catalog filters as query parameters', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [], total: 0 } } as never)

    await listNovels({ q: 'tide', genre: 'fantasy', status: 'ongoing', sort: 'popular', limit: 24, offset: 24 })

    expect(get).toHaveBeenCalledWith('/api/novels', {
      params: { q: 'tide', genre: 'fantasy', status: 'ongoing', sort: 'popular', limit: 24, offset: 24 }
    })
  })

  it('loads the genre list', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [{ slug: 'fantasy', name: 'Fantasy' }] } } as never)

    const genres = await listGenres()

    expect(get).toHaveBeenCalledWith('/api/genres')
    expect(genres.items[0].name).toBe('Fantasy')
  })

  it('loads manuscripts from the protected manuscript collection', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [] } } as never)

    await listManuscripts({ limit: 100 })

    expect(get).toHaveBeenCalledWith('/api/manuscripts', { params: { limit: 100 } })
  })

  it('loads published chapters for a visible novel', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [] } } as never)

    await listNovelChapters('book/1')

    expect(get).toHaveBeenCalledWith('/api/novels/book%2F1/chapters')
  })

  it('loads a chapter body from the public chapter content route', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { body: 'Opening' } } as never)

    await getNovelChapterContent('book-1', 'chapter/1')

    expect(get).toHaveBeenCalledWith('/api/novels/book-1/chapters/chapter%2F1')
  })

  it('publishes a specific chapter through its manuscript route', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({
      data: {
        novelId: 'book-1',
        chapterId: 'chapter/1',
        title: 'Opening',
        displayOrder: 1,
        status: 'published'
      }
    } as never)

    await publishManuscriptChapter('book-1', 'chapter/1')

    expect(post).toHaveBeenCalledWith('/api/manuscripts/book-1/chapters/chapter%2F1/publish')
  })
})
