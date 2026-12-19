import { describe, expect, it, vi } from 'vitest'

import { loadReaderNovel } from './reader'

describe('reader loading', () => {
  it('loads the first published chapter body from the chapter content route', async () => {
    const getNovel = vi.fn().mockResolvedValue({
      id: 'book-1',
      title: 'A Map for Forgetting',
      status: 'draft'
    })
    const listNovelChapters = vi.fn().mockResolvedValue({
      items: [
        {
          novelId: 'book-1',
          chapterId: 'chapter-1',
          title: 'Opening',
          displayOrder: 1,
          status: 'published'
        }
      ]
    })
    const getNovelChapterContent = vi.fn().mockResolvedValue({
      novelId: 'book-1',
      chapterId: 'chapter-1',
      version: 1,
      body: 'The first published chapter.',
      createdAt: '2026-12-20T00:00:00+00:00',
      createdBy: 'editor-1'
    })

    const result = await loadReaderNovel('book-1', {
      getNovel,
      listNovelChapters,
      getNovelChapterContent
    })

    expect(result.chapterContent?.body).toBe('The first published chapter.')
    expect(result.chapters[0].title).toBe('Opening')
    expect(getNovelChapterContent).toHaveBeenCalledWith('book-1', 'chapter-1')
  })
})
