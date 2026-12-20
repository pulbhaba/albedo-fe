import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createManuscript,
  createManuscriptChapter,
  deleteManuscriptCover,
  getCoverApiError,
  getManuscriptCover,
  isCancelledRequest,
  uploadManuscriptCover,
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
  getManuscriptApiError,
  isDuplicateIsbnError,
  getNovelsApiError,
  isNovelForbiddenError,
  isNovelNotFoundError,
  listGenres,
  listNovelChapters,
  listManuscripts,
  listNovels,
  publishManuscriptChapter
} from './novels'
import { translate } from '@/i18n/message'

/** The message as the user sees it. */
function shownError (message: Parameters<typeof translate>[0]): string {
  return translate(message)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('novel API error handling', () => {
  it('provides a permission message for a forbidden novel request', () => {
    const error = { response: { status: 403 } }

    expect(shownError(getNovelApiError(error))).toBe('You do not have permission to access this novel.')
    expect(isNovelForbiddenError(error)).toBe(true)
    expect(isNovelNotFoundError(error)).toBe(false)
  })

  it('provides a not-found message for a missing novel', () => {
    const error = { response: { status: 404 } }

    expect(shownError(getNovelApiError(error))).toBe('This novel could not be found.')
    expect(isNovelNotFoundError(error)).toBe(true)
  })

  it('uses the supplied fallback when a books request has no useful error message', () => {
    expect(shownError(getNovelsApiError({ response: { status: 400 } }, 'Could not load books.'))).toBe('Could not load books.')
    expect(shownError(getNovelsApiError({ response: { status: 400, data: { message: 'limit must be positive' } } }))).toBe('Could not load the novels.')
    expect(shownError(getNovelsApiError({}))).toBe('Could not reach the server. Check your connection and try again.')
  })

  it('explains chapter conflicts and missing chapters without the service text', () => {
    const error = { response: { status: 409, data: { message: 'The chapter changed since it was loaded.' } } }

    expect(shownError(getChapterApiError(error))).toBe('This chapter changed somewhere else. Reload it and try again.')
    expect(shownError(getChapterApiError({ response: { status: 404 } }))).toMatch(/could not be found/)
    expect(shownError(getChapterApiError({ response: { status: 403 } }))).toMatch(/your own novels/)
  })

  it('reads the field of a validation error', () => {
    const error = { response: { status: 400, data: { error: 'validation_error', message: 'title must not be blank.', field: 'title' } } }

    expect(translate(getFieldError(error)?.message)).toBe('Enter a value.')
    expect(getFieldError(error)?.field).toBe('title')
    // The novels service's own wording (metadata.py, strategies.py).
    const shownField = (field: string, message: string) => translate(getFieldError({ response: { status: 400, data: { field, message } } })?.message)

    expect(shownField('synopsis', 'synopsis must be 4000 characters or fewer.')).toBe('Use at most 4,000 characters.')
    expect(shownField('title', 'title must be 200 characters or fewer.')).toBe('Use at most 200 characters.')
    expect(shownField('tags', 'each tag must be 30 characters or fewer.')).toBe('Use at most 30 characters.')
    expect(shownField('isbn', 'isbn must be null or a string of 20 characters or fewer.')).toBe('Use at most 20 characters.')
    expect(shownField('body', 'body must be 200000 characters or fewer.')).toBe('Use at most 200,000 characters.')
    expect(shownField('genres', 'genres must contain at most 5 genres.')).toBe('Choose up to 5 genres.')
    expect(shownField('tags', 'tags must contain at most 10 tags.')).toBe('Use up to 10 tags.')
    expect(shownField('title', 'title is required and must be a non-empty string.')).toBe('Enter a value.')
    expect(shownField('tags', 'tags must not be blank.')).toBe('Enter a value.')
    expect(translate(getFieldError({ response: { status: 400, data: { field: 'slug', message: 'slug is odd.' } } })?.message))
      .toBe('Check this value.')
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

  it('names a duplicate ISBN instead of a generic save failure', () => {
    const error = { response: { status: 409, data: { message: 'Another novel already uses this ISBN.' } } }

    expect(isDuplicateIsbnError(error)).toBe(true)
    expect(shownError(getManuscriptApiError(error, 'dashboard.errors.saveDetails'))).toBe('Another novel already uses this ISBN.')
  })

  it('provides a reader-specific message when chapter content is missing', () => {
    expect(shownError(getNovelChapterApiError({ response: { status: 404 } }))).toBe(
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

  it('loads reading progress and treats 204 and 404 as no progress', async () => {
    const progress = { novelId: 'n1', chapterId: 'c2', chapterNumber: 2, position: 0.5, updatedAt: '2026-12-20T00:00:00Z' }
    const get = vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: progress } as never)

    await expect(getReadingProgress('book/1')).resolves.toEqual(progress)
    expect(get).toHaveBeenCalledWith('/api/novels/book%2F1/progress')

    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(getReadingProgress('n1')).resolves.toBeNull()

    get.mockResolvedValueOnce({ status: 204, data: '' } as never)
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

describe('cover API', () => {
  it('uploads the file as the raw body with its own content type and reports progress', async () => {
    const novel = { id: 7, title: 'Moon', status: 'draft', coverImageUrl: '/covers/7/abc.png' }
    const put = vi.spyOn(axios, 'put').mockImplementation(async (_url, _body, config) => {
      config?.onUploadProgress?.({ loaded: 50, total: 200 } as never)
      config?.onUploadProgress?.({ loaded: 10, total: undefined } as never)
      return { data: novel }
    })
    const file = new Blob(['png'], { type: 'image/png' })
    const controller = new AbortController()
    const progress: number[] = []

    await expect(uploadManuscriptCover('a/b', file, { signal: controller.signal, onProgress: (value) => progress.push(value) }))
      .resolves.toEqual(novel)

    expect(put).toHaveBeenCalledWith('/api/manuscripts/a%2Fb/cover', file, expect.objectContaining({
      headers: { 'Content-Type': 'image/png' },
      signal: controller.signal
    }))
    expect(progress).toEqual([0.25])
  })

  it('removes the uploaded cover', async () => {
    const del = vi.spyOn(axios, 'delete').mockResolvedValue({ status: 204 } as never)

    await deleteManuscriptCover(7)

    expect(del).toHaveBeenCalledWith('/api/manuscripts/7/cover')
  })

  it('loads the owner preview as a blob and returns null without a cover', async () => {
    const blob = new Blob(['x'], { type: 'image/webp' })
    const get = vi.spyOn(axios, 'get').mockResolvedValueOnce({ data: blob } as never)

    await expect(getManuscriptCover(7)).resolves.toBe(blob)
    expect(get).toHaveBeenCalledWith('/api/manuscripts/7/cover', { responseType: 'blob', signal: undefined })

    get.mockRejectedValueOnce({ response: { status: 404 } })
    await expect(getManuscriptCover(7)).resolves.toBeNull()

    get.mockRejectedValueOnce({ response: { status: 500 } })
    await expect(getManuscriptCover(7)).rejects.toEqual({ response: { status: 500 } })
  })

  it('maps upload failures to messages', () => {
    expect(shownError(getCoverApiError({ response: { status: 415, data: { field: 'Content-Type' } } })))
      .toBe('Covers must be JPEG, PNG, or WebP images.')
    expect(shownError(getCoverApiError({ response: { status: 413, data: { field: 'body' } } })))
      .toBe('This image is larger than 2 MB. Choose a smaller one.')
    expect(shownError(getCoverApiError({ response: { status: 400, data: { field: 'body', message: 'The image could not be decoded.' } } })))
      .toBe('This image cannot be used. Choose another JPEG, PNG, or WebP file.')
    expect(shownError(getCoverApiError({ response: { status: 400, data: '<html>' } })))
      .toBe('This image cannot be used. Choose another JPEG, PNG, or WebP file.')
    expect(shownError(getCoverApiError({ response: { status: 403 } }))).toBe('You need writer access to change covers.')
    expect(shownError(getCoverApiError({ response: { status: 404 } }))).toBe('This novel could not be found.')
    expect(shownError(getCoverApiError({ message: 'Network Error' }))).toBe('Could not reach the server. Check your connection and try again.')
    expect(shownError(getCoverApiError({ response: { status: 500 } }, 'Could not remove the cover.'))).toBe('Could not remove the cover.')
  })

  it('recognizes a cancelled upload', () => {
    const cancelled = new axios.CanceledError()

    expect(isCancelledRequest(cancelled)).toBe(true)
    expect(shownError(getCoverApiError(cancelled))).toBe('Upload cancelled.')
    expect(isCancelledRequest({ response: { status: 400 } })).toBe(false)
  })
})
