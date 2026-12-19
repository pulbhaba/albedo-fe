import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createManuscript,
  createManuscriptChapter,
  deleteManuscript,
  deleteManuscriptChapter,
  getFieldError,
  getManuscript,
  getManuscriptChapter,
  isConflictError,
  isRetryableError,
  listManuscriptChapters,
  listManuscriptChapterVersions,
  renameManuscriptChapter,
  reorderManuscriptChapters,
  saveManuscriptChapter,
  unpublishManuscriptChapter,
  updateManuscript,
  getNovelChapterApiError,
  getNovelChapterContent,
  getReadingProgress,
  saveReadingProgress,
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

  it('uses the service message for chapter conflicts and explains missing chapters', () => {
    const error = { response: { status: 409, data: { message: 'The chapter changed since it was loaded.' } } }

    expect(getChapterApiError(error)).toBe('The chapter changed since it was loaded.')
    expect(getChapterApiError({ response: { status: 404 } })).toMatch(/could not be found/)
    expect(getChapterApiError({ response: { status: 403 } })).toMatch(/your own novels/)
  })

  it('reads the field of a validation error', () => {
    const error = { response: { status: 400, data: { error: 'validation_error', message: 'title must not be blank.', field: 'title' } } }

    expect(getFieldError(error)).toEqual({ field: 'title', message: 'title must not be blank.' })
    expect(getFieldError({ response: { status: 400, data: { message: 'x' } } })).toBeNull()
    expect(getFieldError({ response: { status: 409, data: { field: 'title' } } })).toBeNull()
  })

  it('separates conflicts from retryable failures', () => {
    expect(isConflictError({ response: { status: 409 } })).toBe(true)
    expect(isRetryableError({ message: 'Network Error' })).toBe(true)
    expect(isRetryableError({ response: { status: 503 } })).toBe(true)
    expect(isRetryableError({ response: { status: 429 } })).toBe(true)
    expect(isRetryableError({ response: { status: 400 } })).toBe(false)
    expect(isRetryableError({ response: { status: 409 } })).toBe(false)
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

  it('returns chapter numbers and neighbours from the chapter content', async () => {
    const data = {
      novelId: 'n1',
      novelTitle: 'Tide',
      chapterId: 'c2',
      title: 'Two',
      number: 2,
      totalPublishedChapters: 3,
      previousChapterId: 'c1',
      nextChapterId: 'c3',
      body: 'Text'
    }
    vi.spyOn(axios, 'get').mockResolvedValue({ data } as never)

    const content = await getNovelChapterContent('n1', 'c2')

    expect(content).toMatchObject({ number: 2, totalPublishedChapters: 3, previousChapterId: 'c1', nextChapterId: 'c3' })
  })

  it('loads reading progress and treats 404 as no progress', async () => {
    const progress = { novelId: 'n1', chapterId: 'c2', chapterNumber: 2, position: 0.5, updatedAt: '2026-12-20T00:00:00Z' }
    const get = vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: progress } as never)

    await expect(getReadingProgress('book/1')).resolves.toEqual(progress)
    expect(get).toHaveBeenCalledWith('/api/novels/book%2F1/progress')

    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(getReadingProgress('n1')).resolves.toBeNull()

    const failure = { response: { status: 500 } }
    get.mockRejectedValueOnce(failure)
    await expect(getReadingProgress('n1')).rejects.toBe(failure)
  })

  it('saves reading progress with PUT, using keepalive for a final save', async () => {
    const put = vi.spyOn(axios, 'put').mockResolvedValue({ data: { chapterId: 'c1' } } as never)

    await saveReadingProgress('book/1', { chapterId: 'c1', position: 0.25 })
    expect(put).toHaveBeenLastCalledWith('/api/novels/book%2F1/progress', { chapterId: 'c1', position: 0.25 })

    await saveReadingProgress('n1', { chapterId: 'c1', position: 1 }, { keepalive: true })
    expect(put).toHaveBeenLastCalledWith(
      '/api/novels/n1/progress',
      { chapterId: 'c1', position: 1 },
      { adapter: 'fetch', fetchOptions: { keepalive: true } }
    )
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

describe('manuscript routes', () => {
  function mock (method: 'get' | 'post' | 'put' | 'patch' | 'delete', data: unknown = {}) {
    return vi.spyOn(axios, method).mockResolvedValue({ data } as never)
  }

  it('creates, loads, updates, and deletes a novel', async () => {
    const post = mock('post', { id: 'n1' })
    await createManuscript({ title: 'Vell', genres: ['fantasy'], tags: [], completionStatus: 'ongoing' })
    expect(post).toHaveBeenCalledWith('/api/manuscripts', { title: 'Vell', genres: ['fantasy'], tags: [], completionStatus: 'ongoing' })

    const get = mock('get', { id: 'n1' })
    await getManuscript('n/1')
    expect(get).toHaveBeenCalledWith('/api/manuscripts/n%2F1')

    const patch = mock('patch', { id: 'n1' })
    await updateManuscript('n1', { coverUrl: null })
    expect(patch).toHaveBeenCalledWith('/api/manuscripts/n1', { coverUrl: null })

    const remove = mock('delete')
    await deleteManuscript('n1')
    expect(remove).toHaveBeenCalledWith('/api/manuscripts/n1')
  })

  it('lists, creates, reorders, renames, and deletes chapters', async () => {
    const get = mock('get', { items: [] })
    await listManuscriptChapters('n1')
    expect(get).toHaveBeenCalledWith('/api/manuscripts/n1/chapters')

    const post = mock('post', { chapterId: 'c1' })
    await createManuscriptChapter('n1')
    expect(post).toHaveBeenCalledWith('/api/manuscripts/n1/chapters', {})

    const put = mock('put', { items: [] })
    await reorderManuscriptChapters('n1', ['c2', 'c1'])
    expect(put).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/order', { chapterIds: ['c2', 'c1'] })

    const patch = mock('patch', { chapterId: 'c1' })
    await renameManuscriptChapter('n1', 'c1', 'Night Watch')
    expect(patch).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c1', { title: 'Night Watch' })

    const remove = mock('delete')
    await deleteManuscriptChapter('n1', 'c/1')
    expect(remove).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c%2F1')
  })

  it('loads and saves the working draft with the conflict token', async () => {
    const get = mock('get', { body: '' })
    await getManuscriptChapter('n1', 'c1')
    expect(get).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c1')

    const put = mock('put', { body: 'Text' })
    await saveManuscriptChapter('n1', 'c1', { body: 'Text', baseUpdatedAt: '2026-12-20T10:00:00Z' })
    expect(put).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c1', { body: 'Text', baseUpdatedAt: '2026-12-20T10:00:00Z' })
  })

  it('unpublishes a chapter and lists its versions', async () => {
    const post = mock('post', { status: 'draft' })
    await unpublishManuscriptChapter('n1', 'c1')
    expect(post).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c1/unpublish')

    const get = mock('get', { items: [] })
    await listManuscriptChapterVersions('n1', 'c1')
    expect(get).toHaveBeenCalledWith('/api/manuscripts/n1/chapters/c1/versions')
  })
})
