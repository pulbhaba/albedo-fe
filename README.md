# siththara

## Project setup
```
npm ci
```

Use Node.js 22. CI and the shared Compose stack use the same major version.

## Local full stack

From the Albedo workspace root, run the frontend with the auth and novels
services from the `infrastructure` repository:

```sh
cd infrastructure
docker compose up --build
```

The frontend is served at `http://localhost:8081`. The Compose frontend
container runs `npm install` and proxies `/api` requests to `auth-api`
and `novels-api` on the Compose network.

## Contributing

Changes follow an issue-to-pull-request workflow. Create or claim a GitHub issue,
branch from `dev`, validate the change, and open a pull request back to `dev`.
See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch naming, commit, and pull
request requirements.

## Local backend configuration

Frontend code calls same-origin API paths under `/api/...`. The Vue dev server
strips the prefix and forwards auth paths (`/api/oauth2`, `/api/public`,
`/api/user`, `/api/admin`) to the auth service and novel paths (`/api/novels`,
`/api/genres`, `/api/library`, `/api/manuscripts`, `/api/moderation`,
`/api/covers`) to the novels service. Page routes never
start with `/api`, so reloading a page such as `/library` always loads the app.
See [the API proxy contract](docs/api-proxy.md), which also describes the rules
the production Nginx configuration must follow.

The host-port values below apply when running `npm run serve` directly on the
host. In the shared Compose stack, the container proxies to
`http://auth-api:8080` and `http://novels-api:8000`. Restart the dev server
after changing proxy settings.

```
VUE_AUTH_API_URL=
VUE_NOVELS_API_URL=
VUE_AUTH_PROXY_TARGET=http://localhost:8080
VUE_NOVELS_PROXY_TARGET=http://localhost:8000
VUE_APP_CLIENT_ID=albedo-client
VUE_APP_CLIENT_SECRET=albedo-secret
```

Copy `.env.sample` to `.env` if you need to override these values. Set
`VUE_AUTH_API_URL` or `VUE_NOVELS_API_URL` only when the frontend should call a
service directly instead of using the `/api` prefix.

### Runtime configuration

`public/config.js` loads before the application bundle and exposes
`window.__ALBEDO_CONFIG__`. Runtime values take precedence over the build-time
`VUE_*` values above and the defaults in the application:

```js
window.__ALBEDO_CONFIG__ = {
  authApiUrl: '',
  novelsApiUrl: '',
  clientId: 'albedo-client',
  clientSecret: 'replace-with-the-deployment-client-secret'
}
```

Production images can replace `config.js` when the image is built, allowing a
versioned frontend release archive to run with deployment-specific OAuth
settings. The browser OAuth client secret is delivered to the browser and is
not a private server credential; keep this client limited to the home-server
deployment until web authentication moves to authorization code with PKCE.

The catalog uses the novels service at `GET /novels`, writing operations use
`/manuscripts`, and library operations use `/library` (all reached through
`/api/...`). Set `VUE_NOVELS_API_URL` when the novels service is hosted
separately.

The reader loads novel metadata from `GET /novels/{novelId}`, published chapter
metadata from `GET /novels/{novelId}/chapters`, and each selected chapter body
from `GET /novels/{novelId}/chapters/{chapterId}`. Chapter bodies are not part
of the novel response.

## CI and releases

CI runs on pull requests targeting `dev`, pushes to `dev`, and semver tags.
It uses Node.js 22, installs from `package-lock.json` with `npm ci`, and runs the
automated tests, lint, and production build.

Release tags use `vX.Y.Z` and must match the `version` field in `package.json`.
A tag build publishes two assets to the GitHub Release:

- `albedo-fe-<tag>.tar.gz` containing the production `dist/` files at the
  archive root.
- `albedo-fe-<tag>.tar.gz.sha256` for checksum verification.

Download and verify a release from a shell with:

```sh
gh release download v0.1.0 \
  --repo pulbhaba/albedo-fe \
  --pattern 'albedo-fe-v0.1.0.tar.gz*'
sha256sum -c albedo-fe-v0.1.0.tar.gz.sha256
```

### Routes, roles, and sessions

Roles are independent: `ROLE_USER` reads (`/novels`, `/library`), `ROLE_EDITOR`
writes (`/write`), and `ROLE_ADMIN` administers (`/admin/...`). No role implies
another, and the navigation shows only the areas a user's roles allow. Routes
declare `meta.requiresRoles`; the user needs every listed role. Unknown paths
show a 404 page, and the earlier `/books`, `/writing/manuscripts`, and
`/promotions` paths redirect to their replacements.

New readers register at `/signup`; there is no self-service password reset, so
the sign-in page tells users to ask an administrator. Expired sessions without a
refresh token are signed out at startup, concurrent 401 responses share one
token refresh, and a failed refresh returns the user to
`/login?redirect=<path>`.

See [routes and roles](docs/routes-and-roles.md) for the route table, navigation
rules, and screenshots, [the reader smoke check](docs/reader-smoke-check.md) for
the catalog, novel page, chapter reader, and library, and
[the writer smoke check](docs/writer-smoke-check.md) for the writing area
(novels, chapters, autosave, and publication), and
[the admin moderation smoke check](docs/admin-moderation-smoke-check.md) for
novel takedowns and genre management.

### UI components and styles

Shared components live in `src/components/`: `AppButton`, `AppCard` (a whole
card becomes one keyboard-accessible link when given `to`), `AppAlert`,
`AppSpinner`, `LoadingState`, `EmptyState`, `PageHeader`, `FormField`, and
`AuthLayout`. Reader components: `NovelCover` (cover image with a generated
fallback), `NovelCard`, `NovelCardSkeleton`, `CompletionBadge`, `ChapterList`
(table of contents), `ChapterNav`, and `ReaderSettingsPanel`. Writer
components: `NovelMetadataForm`, `ChapterStatusBadge`, and `AppDialog` (a
modal on the native `<dialog>` element). Colour tokens (`black-1`…`black-5`, `gray-1`/`gray-2`,
`blue-1`…`blue-3`, `red-1`, `green-1`, `amber-1`) are defined in
`tailwind.config.js`; the dark theme is the default. Every focusable element
shows a visible focus outline.

### Languages

The app is in English and Sinhala. A language menu in the header (and on the
sign-in and sign-up pages) switches between them; the choice is kept in
`localStorage` (`siththara.locale`). Without a saved choice the app starts in
Sinhala when the browser's preferred language is Sinhala, otherwise in English.
`<html lang>` follows the selected language.

- Text lives in `src/i18n/en.json` and `src/i18n/si.json`. Templates use
  `$t('key')`; TypeScript modules call `t()` from `@/i18n` when the text is
  needed, never at module load, so it follows the current language. Counts use
  vue-i18n plural forms (`"one | many"`), called with `t(key, { ... }, count)`.
- Text kept in component state (validation errors, notices, request errors)
  is stored as a `Message` (`msg(key, params)` from `src/i18n/message.ts`)
  and shown with `translate()`, so it follows a language switch. Domain rules
  return `Message` values. A page that shows its own browser tab title sets
  `pageTitle` from `@/i18n`.
- Numbers and dates use the helpers in `src/i18n/format.ts`, which format with
  `Intl` in the selected language rather than the browser default.
- Service error text is English and is never shown. Map statuses and fields to
  localised messages with `src/i18n/serverErrors.ts`.
- Sinhala uses the terms shared with the Android and iOS apps, for example
  "ඇතුළු වන්න" (sign in), "ඇතුළත් කරන්න" (enter a value), "කතෘ නාමය" (pen
  name), "කතෘ" (author), "ලේඛකයින්" (writers), "පාඨකයන්" (readers),
  "සෙවුම් පාඨ" (search text) and "පළ කරන්න" (publish).
- `src/i18n/locales.test.ts` checks that every locale file has the keys and
  placeholders of `en.json`. `src/i18n/hardcoded.test.ts` fails when a
  component template has text that does not come from the locale files.

### TypeScript migration

The project uses `tsconfig.json` and the Vue CLI TypeScript plugin. The
configuration enables strict checking, the `@/*` source alias, and JSON module
imports for the locale files. Source migration is incremental: shared modules
and focused Vue components should use TypeScript, while unrelated JavaScript
can be migrated in subsequent focused changes.

### Vue component conventions

New components and focused migrations should use the Composition API with
`<script setup>`. Keep component-local state in `ref` values, derive display
state with `computed`, and use lifecycle hooks such as `onMounted` for setup
work. Access Pinia stores with `useStore()` and `storeToRefs()` for reactive
state, and use Vue Router composables instead of `this.$router` or
`this.$route`. Build API URLs from `src/config/runtime.ts` and keep explicit loading,
empty, error, and forbidden states when migrating a component.

### Compiles and hot-reloads for development
```
npm run serve
```

### Compiles and minifies for production
```
npm run build
```

### Lints and fixes files
```
npm run lint
```

Use `npm run lint -- --no-fix` to check without rewriting files.

### Runs unit tests
```
npm test
```

### Customize configuration
See [Configuration Reference](https://cli.vuejs.org/config/).
