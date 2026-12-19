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
container runs `npm install` and proxies relative API requests to `auth-api`
and `novels-api` on the Compose network.

## Contributing

Changes follow an issue-to-pull-request workflow. Create or claim a GitHub issue,
branch from `dev`, validate the change, and open a pull request back to `dev`.
See [CONTRIBUTING.md](CONTRIBUTING.md) for the branch naming, commit, and pull
request requirements.

## Local backend configuration

By default, local development uses the Vue dev-server proxy. Frontend code calls
relative API paths, and the dev server routes auth endpoints (`/oauth2`,
`/public`, `/user`, `/admin`, and `/actuator`) to the auth service and novel
endpoints (`/novels`, `/manuscripts`, and `/library`) to the novels service.

The host-port values below apply when running `npm run serve` directly on the
host. In the shared Compose stack, the container proxies to
`http://auth-api:8080` and `http://novels-api:8000`.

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
service directly instead of using the local dev proxy.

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

Book listings use the authenticated novel service at `GET /novels`, manuscript
operations use `/manuscripts`, and library operations use `/library`. Local
development proxies those paths to `VUE_NOVELS_PROXY_TARGET`; set
`VUE_NOVELS_API_URL` when the novels service is hosted separately.

The reader loads book metadata from `GET /novels/{novelId}`, published chapter
metadata from `GET /novels/{novelId}/chapters`, and each selected chapter body
from `GET /novels/{novelId}/chapters/{chapterId}`. Chapter bodies are not part
of the book response.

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

### Books and manuscripts

`/books` is the common catalog available to every signed-in user. It renders
the API's popularity order and contains no draft-management controls.

Editors and administrators see a separate **Manuscripts** navigation item at
`/writing/manuscripts`. That page lists books authored by the current user and
opens the chapter workspace at `/writing/manuscripts/:novelId`. Each chapter is
rendered as a card with its publication status. Draft chapters can be created,
edited, saved, and published from their cards; published chapters are read-only.

The page and API deliberately use different paths. `/writing/manuscripts` is the
Vue route, while `/manuscripts` is proxied to the novels service, so a direct
page load cannot be mistaken for an API request.

See [the manual smoke check](docs/manuscript-editor-smoke-check.md) for catalog,
role, chapter creation, content-before-publish, and publication checks.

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
`this.$route`. Preserve the existing relative API paths and explicit loading,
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

### Customize configuration
See [Configuration Reference](https://cli.vuejs.org/config/).
