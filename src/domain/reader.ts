import type {
  Chapter,
  ChapterContent,
  ChapterList,
  Novel
} from '@/api/novels'

export interface ReaderNovelApi {
  getNovel: (novelId: string | number) => Promise<Novel>
  listNovelChapters: (novelId: string | number) => Promise<ChapterList>
  getNovelChapterContent: (
    novelId: string | number,
    chapterId: string
  ) => Promise<ChapterContent>
}

export interface LoadedReaderNovel {
  novel: Novel
  chapters: Chapter[]
  chapterContent: ChapterContent | null
}

export async function loadReaderNovel (
  novelId: string | number,
  api: ReaderNovelApi
): Promise<LoadedReaderNovel> {
  const [novel, chapterList] = await Promise.all([
    api.getNovel(novelId),
    api.listNovelChapters(novelId)
  ])
  const chapters = chapterList.items || []
  const firstChapter = chapters[0]
  const chapterContent = firstChapter
    ? await api.getNovelChapterContent(novelId, firstChapter.chapterId)
    : null

  return { novel, chapters, chapterContent }
}
