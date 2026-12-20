import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import {
  createGenre,
  getModeratedChapter,
  getModeratedNovel,
  listAdminGenres,
  listModeratedNovels,
  restoreNovel,
  takeDownNovel,
  updateGenre
} from './moderation'

const NOVEL = {
  id: 7,
  title: 'Salt',
  status: 'published',
  moderation: { state: 'taken_down', reason: 'Spam', at: '2026-12-20T10:00:00Z', by: 'admin1' }
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('moderation API', () => {
  it('lists novels with only the filters that are set', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [], total: 0, limit: 20, offset: 0 } } as never)

    await listModeratedNovels({ q: '  salt ', state: 'taken_down', limit: 20, offset: 40 })
    await listModeratedNovels({ q: '   ' })

    expect(get).toHaveBeenNthCalledWith(1, '/api/moderation/novels', {
      params: { q: 'salt', state: 'taken_down', limit: 20, offset: 40 }
    })
    expect(get).toHaveBeenNthCalledWith(2, '/api/moderation/novels', { params: {} })
  })

  it('loads one novel and one published chapter by encoded id', async () => {
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: NOVEL } as never)

    await expect(getModeratedNovel('a/b')).resolves.toEqual({ ...NOVEL, chapters: [] })
    await getModeratedChapter(7, 'c 1')

    expect(get).toHaveBeenNthCalledWith(1, '/api/moderation/novels/a%2Fb')
    expect(get).toHaveBeenNthCalledWith(2, '/api/moderation/novels/7/chapters/c%201')
  })

  it('takes a novel down with the reason and returns the server copy', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: NOVEL } as never)

    await expect(takeDownNovel(7, 'Spam')).resolves.toEqual(NOVEL)
    expect(post).toHaveBeenCalledWith('/api/moderation/novels/7/takedown', { reason: 'Spam' })
  })

  it('restores a novel without a body', async () => {
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: NOVEL } as never)

    await restoreNovel(7)

    expect(post).toHaveBeenCalledWith('/api/moderation/novels/7/restore')
  })

  it('lists, creates, and updates genres', async () => {
    const genre = { slug: 'cozy', name: 'Cozy', retired: false, novelCount: 0 }
    const get = vi.spyOn(axios, 'get').mockResolvedValue({ data: { items: [genre] } } as never)
    const post = vi.spyOn(axios, 'post').mockResolvedValue({ data: genre } as never)
    const patch = vi.spyOn(axios, 'patch').mockResolvedValue({ data: { ...genre, retired: true } } as never)

    await expect(listAdminGenres()).resolves.toEqual({ items: [genre] })
    await createGenre({ slug: 'cozy', name: 'Cozy' })
    await expect(updateGenre('sci fi', { retired: true })).resolves.toMatchObject({ retired: true })

    expect(get).toHaveBeenCalledWith('/api/moderation/genres')
    expect(post).toHaveBeenCalledWith('/api/moderation/genres', { slug: 'cozy', name: 'Cozy' })
    expect(patch).toHaveBeenCalledWith('/api/moderation/genres/sci%20fi', { retired: true })
  })

  it('passes service errors through', async () => {
    const error = Object.assign(new Error('conflict'), { response: { status: 409 } })
    vi.spyOn(axios, 'post').mockRejectedValue(error)

    await expect(createGenre({ slug: 'fantasy', name: 'Fantasy' })).rejects.toBe(error)
  })
})
