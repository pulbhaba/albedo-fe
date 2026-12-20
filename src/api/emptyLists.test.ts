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
import { MalformedResponseError } from '../domain/listState'
import { listMyRoleRequests, listPromotionRequests } from './roleRequests'

afterEach(() => {
  vi.restoreAllMocks()
})

function answer (data: unknown, status = 200): void {
  vi.spyOn(axios, 'get').mockResolvedValue({ status, data } as never)
}

function listCalls () {
  return [
    () => listNovels(),
    () => listGenres(),
    () => listManuscripts(),
    () => listNovelChapters('n1'),
    () => listManuscriptChapters('n1'),
    () => listManuscriptChapterVersions('n1', 'c1'),
    () => listLibrary(),
    () => listAdminGenres(),
    () => listAdminUsers(),
    () => listModeratedNovels()
  ]
}

describe('empty list responses', () => {
  it.each([
    ['an empty page', { items: [] }, 200],
    ['no body', null, 200],
    ['204 No Content', '', 204]
  ])('reads %s as an empty list on every list call', async (_label, data, status) => {
    answer(data, status)

    for (const call of listCalls()) {
      expect((await call()).items).toEqual([])
    }
  })

  it('gives paged lists explicit defaults when the body has none', async () => {
    answer(null)

    expect(await listAdminUsers({ page: 2, size: 20 })).toEqual({ items: [], total: 0, page: 2, size: 20 })
    expect(await listModeratedNovels({ limit: 20, offset: 40 })).toEqual({ items: [], total: 0, limit: 20, offset: 40 })
    expect(await listNovels()).toEqual({ items: [], total: 0 })
  })

  it('keeps the total the service sends', async () => {
    answer({ items: [], total: 41, limit: 20, offset: 60 })

    expect(await listModeratedNovels({ offset: 60 })).toEqual({ items: [], total: 41, limit: 20, offset: 60 })
  })

  it.each([
    ['an HTML page', '<!doctype html><html><body>App</body></html>'],
    ['an empty string with 200', ''],
    ['an object without items', {}],
    ['items that are not a list', { items: null }],
    ['a bare array', []]
  ])('rejects %s instead of showing an empty list', async (_label, data) => {
    answer(data)

    for (const call of listCalls()) {
      await expect(call()).rejects.toBeInstanceOf(MalformedResponseError)
    }
  })

  it('reads a missing chapter list of a moderated novel as empty', async () => {
    answer({ id: 'n1', title: 'Tide' })

    expect((await getModeratedNovel('n1')).chapters).toEqual([])
  })

  it.each([null, '', '<html></html>', []])('rejects the moderated novel body %j', async (data) => {
    answer(data)

    await expect(getModeratedNovel('n1')).rejects.toBeInstanceOf(MalformedResponseError)
  })
})

describe('writer request lists', () => {
  it('reads an empty array or no body as no requests', async () => {
    for (const data of [[], null]) {
      answer(data)
      expect(await listMyRoleRequests()).toEqual([])
      expect(await listPromotionRequests()).toEqual([])
    }
  })

  it.each(['', '<!doctype html><html></html>', { items: [{ id: 1, status: 'PENDING' }] }, { message: 'ok' }])(
    'rejects the malformed body %j so the page shows its error state',
    async (data) => {
      answer(data)

      await expect(listMyRoleRequests()).rejects.toBeInstanceOf(MalformedResponseError)
      await expect(listPromotionRequests()).rejects.toBeInstanceOf(MalformedResponseError)
    }
  )
})
