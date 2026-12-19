# Routes and roles

## Roles

Roles are independent permissions. No role implies another, so a person needs
every role whose area they use.

| Role | Area | Home page |
| --- | --- | --- |
| `ROLE_USER` | Reader: catalog, novels, chapters, library | `/novels` |
| `ROLE_EDITOR` | Writer: the user's own novels and chapters | `/write` |
| `ROLE_ADMIN` | Administration: users and writer requests (later novels, genres) | `/admin/users` |

Registration grants `ROLE_USER`. An administrator grants `ROLE_EDITOR` by
approving a writer request, and can grant or revoke any role or disable an
account in user management. Role changes and disabling apply after the user's
next sign-in or token refresh; access tokens already issued keep working until
they expire. Reading requires sign-in.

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
| `/admin` | Redirects to `/admin/users` | `ROLE_ADMIN` |
| `/admin/users` | `admin/AdminUsersView` ("Users") | `ROLE_ADMIN` |
| `/admin/users/:username` | `admin/AdminUserDetailView` (one account) | `ROLE_ADMIN` |
| `/admin/requests` | `PromotionApprovalsView` ("Writer requests") | `ROLE_ADMIN` |

The `/admin/...` pages render inside `admin/AdminLayout`, which adds the
"Users" and "Writer requests" sub-navigation.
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

## User management

`/admin/users` lists accounts from `GET /api/admin/users`, ordered by username,
20 per page. The search text (`q`), role (`role`), account state
(`enabled=enabled|disabled`), and one-based page (`page`) live in the URL, so
reload, back, and shared links keep the view. Typing in the search box updates
the URL after a short pause. Wide screens show a table; narrow screens show one
card per account.

`/admin/users/:username` shows one account with a switch per role (Reader
`ROLE_USER`, Writer `ROLE_EDITOR`, Administrator `ROLE_ADMIN`) and an
"Account enabled" switch. Each switch sends one request and then shows the
account the server returns; nothing changes on screen before the server
answers. Removing the administrator role and disabling the account ask for
confirmation first. When the change would leave no enabled administrator, the
service answers 409 and its message appears under the switch. Editing your own
account shows a warning.

The client is `src/api/adminUsers.ts`; URL and filter helpers are in
`src/domain/adminUsers.ts`. A manual check list is in
[admin-users-smoke-check.md](admin-users-smoke-check.md).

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
| Admin: users | ![Users](screenshots/admin-users-desktop.png) | ![Users, mobile](screenshots/admin-users-mobile.png) |
| Admin: one user | ![User detail](screenshots/admin-user-detail-desktop.png) | ![User detail, mobile](screenshots/admin-user-detail-mobile.png) |
| Admin: last-administrator conflict | ![409 message](screenshots/admin-user-conflict-desktop.png) | |
| Admin: writer requests | ![Writer requests](screenshots/admin-requests-desktop.png) | ![Writer requests, mobile](screenshots/admin-requests-mobile.png) |
