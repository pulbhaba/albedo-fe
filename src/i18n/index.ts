import { createI18n } from 'vue-i18n'

import en from './en.json'
import si from './si.json'

// English is the default. Sinhala strings are kept for the pages that have
// them; missing Sinhala keys fall back to English.
const i18n = createI18n({
  locale: 'en',
  fallbackLocale: 'en',
  missingWarn: false,
  fallbackWarn: false,
  messages: {
    en,
    si
  }
})

export default i18n
