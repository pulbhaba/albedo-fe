import axios from 'axios'
import { afterEach, describe, expect, it, vi } from 'vitest'

import { listAdminUsers } from './adminUsers'
import { listLibrary } from './library'
import { getModeratedNovel, listAdminGenres, listModeratedNovels } from './moderation'
import {
  listGenres,
  listManuscriptChapters,
  listManuscriptChapterVersions,
  listManuscripts,
  listNovelChapters,
  listNovels
} from './novels'
import { listMyRoleRequests, listPromotionRequests } from './roleRequests'

afterEach(() => {
  vi.restoreAllMocks()
})

function answer (data: unknown): void {
  vi.spyOn(axios, 'get').mockResolvedValue({ status: 200, data } as never)
}

describe('empty list responses', () => {
  it.each([null, '', {}, { items: null }])('reads %j as an empty list on every list call', async (data) => {
    answer(data)

    const calls = [
      listNovels(),
      listGenres(),
      listManuscripts(),
      listNovelChapters('n1'),
      listManuscriptChapters('n1'),
      listManuscriptChapterVersions('n1', 'c1'),
      listLibrary(),
      listAdminGenres()
    ]

    for (const page of await Promise.all(calls)) {
      expect(page.items).toEqual([])
    }
  })

  it('gives paged admin lists a total of zero when the body has none', async () => {
    answer({ items: null })

    expect(await listAdminUsers()).toMatchObject({ items: [], total: 0 })
    expect(await listModeratedNovels()).toMatchObject({ items: [], total: 0 })
  })

  it('keeps the total the service sends', async () => {
    answer({ items: [], total: 41, limit: 20, offset: 60 })

    expect(await listModeratedNovels({ offset: 60 })).toEqual({ items: [], total: 41, limit: 20, offset: 60 })
  })

  it('reads a missing chapter list of a moderated novel as empty', async () => {
    answer({ id: 'n1', title: 'Tide' })

    expect((await getModeratedNovel('n1')).chapters).toEqual([])
  })

  it.each([null, '', { items: [] }])('reads writer requests %j as none', async (data) => {
    answer(data)

    expect(await listMyRoleRequests()).toEqual([])
    expect(await listPromotionRequests()).toEqual([])
  })
})
