# Routes and roles

## Roles

Roles are independent permissions. No role implies another, so a person needs
every role whose area they use.

| Role | Area | Home page |
| --- | --- | --- |
| `ROLE_USER` | Reader: catalog, novels, chapters, library | `/novels` |
| `ROLE_EDITOR` | Writer: the user's own novels and chapters | `/write` |
| `ROLE_ADMIN` | Administration: role requests (later users, novels, genres) | `/admin/requests` |

Registration grants `ROLE_USER`. An administrator grants `ROLE_EDITOR` by
approving a writer request; new roles apply after the next sign-in or token
refresh. Reading requires sign-in.

After signing in, the app opens the `redirect` target when one is present and
the user's roles allow it (only same-origin app paths are accepted), otherwise the first home page in the
table above that the user's roles allow. A user with only `ROLE_ADMIN` sees only
the admin area; a user with only `ROLE_EDITOR` sees only the writing area.

## Routes

Routes are defined in `src/router/routes.ts`. `requiresRoles` lists every role
a route needs; the guard in `src/router/access.ts` checks them, and
`src/router/access.test.ts` runs the role matrix against the real route table. A signed-out visitor is sent to
`/login?redirect=<path>`; a signed-in user without the roles sees `/forbidden`.

| Path | View | Required roles |
| --- | --- | --- |
| `/` | Redirects to the user's home page, or `/login` | none |
| `/login` | `LoginView` | signed out (signed-in users go home) |
| `/signup` | `SignUpView` | signed out (signed-in users go home) |
| `/novels` | `BooksView` (catalog) | `ROLE_USER` |
| `/novels/:novelId` | `NovelReaderView` | `ROLE_USER` |
| `/library` | `LibraryView` | `ROLE_USER` |
| `/dashboard` | `DashboardView` ("Become a writer") | `ROLE_USER` |
| `/write` | `ManuscriptsView` ("My novels") | `ROLE_EDITOR` |
| `/write/:novelId` | `ManuscriptEditorView` | `ROLE_EDITOR` |
| `/admin` | Redirects to `/admin/requests` | `ROLE_ADMIN` |
| `/admin/requests` | `PromotionApprovalsView` ("Writer requests") | `ROLE_ADMIN` |
| `/forbidden` | `ForbiddenView` | signed in |
| any other path | `NotFoundView` | none |

Earlier paths redirect to their replacements:

| Old path | New path |
| --- | --- |
| `/books` | `/novels` |
| `/books/:novelId` | `/novels/:novelId` |
| `/writing/manuscripts` | `/write` |
| `/writing/manuscripts/:novelId` | `/write/:novelId` |
| `/promotions` | `/admin/requests` |

## Navigation

The header shows only the areas the user's roles allow (`navItemsFor` in
`src/router/access.ts`):

| Item | Shown to |
| --- | --- |
| Novels, Library | `ROLE_USER` |
| Become a writer | `ROLE_USER` without `ROLE_EDITOR` |
| My novels | `ROLE_EDITOR` |
| Admin | `ROLE_ADMIN` |

On narrow screens the items move into a menu opened from the header button;
Escape or choosing a page closes it.

## Session handling

- At startup, a stored access token whose `exp` has passed counts as signed out
  unless a refresh token is stored with it.
- When an API call returns 401, one refresh request runs; every request that
  failed meanwhile waits for it and is retried once with the new token.
- When the refresh fails, or there is no refresh token, the session is cleared
  and the app opens `/login?redirect=<current path>&reason=expired`.

## Screenshots

Rendered from the production build with mocked API responses.

| Page | Desktop | Mobile |
| --- | --- | --- |
| Sign in | ![Sign in](screenshots/login-desktop.png) | ![Sign in, mobile](screenshots/login-mobile.png) |
| Sign up | ![Sign up with errors](screenshots/signup-errors-desktop.png) | ![Sign up, mobile](screenshots/signup-mobile.png) |
| Navigation, all roles | ![All roles](screenshots/nav-everything-desktop.png) | ![Mobile menu](screenshots/nav-everything-mobile-menu.png) |
| Navigation, reader | ![Reader](screenshots/nav-reader-desktop.png) | |
| Navigation, writer only | ![Writer only](screenshots/nav-writer-desktop.png) | |
| Navigation, admin only | ![Admin only](screenshots/nav-admin-desktop.png) | |
| Page not found | ![404](screenshots/not-found-desktop.png) | ![404, mobile](screenshots/not-found-mobile.png) |
