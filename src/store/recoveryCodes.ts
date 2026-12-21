import { defineStore } from 'pinia'

/**
 * Recovery codes the service has just shown once, kept until the user says
 * they saved them. They live only in memory (never in storage) and outside
 * the account page, so a route change or an ended session does not lose them.
 */
export const useRecoveryCodesStore = defineStore('recoveryCodes', {
  state: () => ({
    codes: [] as string[],
    /** The account the codes belong to, for the saved file and the next sign-in. */
    username: '',
    /** True when the codes follow turning two-step sign-in on, which ends with signing out. */
    afterEnable: false
  }),
  getters: {
    pending: (state): boolean => state.codes.length > 0
  },
  actions: {
    show (codes: readonly string[], options: { username: string, afterEnable: boolean }): void {
      this.codes = [...codes]
      this.username = options.username
      this.afterEnable = options.afterEnable
    },
    clear (): void {
      this.codes = []
      this.username = ''
      this.afterEnable = false
    }
  }
})
