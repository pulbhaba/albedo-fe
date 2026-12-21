import { createPinia, setActivePinia } from 'pinia'
import { beforeEach, describe, expect, it } from 'vitest'

import { useRecoveryCodesStore } from './recoveryCodes'

describe('recovery codes store', () => {
  beforeEach(() => {
    setActivePinia(createPinia())
  })

  it('holds the codes until they are cleared', () => {
    const store = useRecoveryCodesStore()
    expect(store.pending).toBe(false)

    const codes = ['abcde-fgh23', 'ijklm-nop45']
    store.show(codes, { username: 'dora', afterEnable: true })
    codes.push('changed')

    expect(store.pending).toBe(true)
    expect(store.codes).toEqual(['abcde-fgh23', 'ijklm-nop45'])
    expect(store.username).toBe('dora')
    expect(store.afterEnable).toBe(true)

    store.clear()
    expect(store.pending).toBe(false)
    expect(store.codes).toEqual([])
    expect(store.username).toBe('')
    expect(store.afterEnable).toBe(false)
  })
})
