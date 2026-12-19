import { defineStore } from 'pinia'

import { Genre, listGenres } from '@/api/novels'
import { genreName } from '@/domain/novelFormat'

let loading: Promise<void> | null = null

/**
 * The genre list from `GET /genres`, loaded once per session. When it cannot
 * be loaded, genre slugs are shown in words and the catalog hides its genre
 * filter.
 */
export const useGenresStore = defineStore('genres', {
  state: () => ({
    items: [] as Genre[],
    loaded: false,
    failed: false
  }),
  getters: {
    nameFor: (state) => (slug: string) => genreName(slug, state.items)
  },
  actions: {
    load (): Promise<void> {
      if (this.loaded) {
        return Promise.resolve()
      }

      if (!loading) {
        this.failed = false
        loading = listGenres()
          .then((list) => {
            this.items = list.items || []
            this.loaded = true
          })
          .catch(() => {
            this.failed = true
          })
          .finally(() => {
            loading = null
          })
      }

      return loading
    }
  }
})
