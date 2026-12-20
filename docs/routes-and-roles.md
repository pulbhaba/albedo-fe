# Routes and roles

## Roles

Roles are independent permissions. No role implies another, so a person needs
every role whose area they use.

| Role | Area | Home page |
| --- | --- | --- |
| `ROLE_USER` | Reader: catalog, novels, chapters, library | `/novels` |
| `ROLE_EDITOR` | Writer: the user's own novels and chapters | `/write` |
| `ROLE_ADMIN` | Administration: users, writer requests, novel moderation, genres | `/admin/users` |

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
| `/novels/:novelId` | `NovelView` (novel page and table of contents) | `ROLE_USER` |
| `/novels/:novelId/chapters/:chapterId` | `ChapterReaderView` (chapter reader) | `ROLE_USER` |
| `/library` | `LibraryView` | `ROLE_USER` |
| `/dashboard` | `DashboardView` ("Become a writer") | `ROLE_USER` |
| `/write` | `WriterHomeView` ("My novels") | `ROLE_EDITOR` |
| `/write/new` | `NovelCreateView` (new novel) | `ROLE_EDITOR` |
| `/write/:novelId` | `NovelDashboardView` (chapters; `?tab=settings` for novel details) | `ROLE_EDITOR` |
| `/write/:novelId/chapters/:chapterId` | `ChapterEditorView` (full page, no app header) | `ROLE_EDITOR` |
| `/admin` | Redirects to `/admin/users` | `ROLE_ADMIN` |
| `/admin/users` | `admin/AdminUsersView` ("Users") | `ROLE_ADMIN` |
| `/admin/users/:username` | `admin/AdminUserDetailView` (one account) | `ROLE_ADMIN` |
| `/admin/requests` | `PromotionApprovalsView` ("Writer requests") | `ROLE_ADMIN` |
| `/admin/novels` | `admin/AdminNovelsView` ("Novels": moderation list) | `ROLE_ADMIN` |
| `/admin/novels/:novelId` | `admin/AdminNovelDetailView` (one novel, take down, restore) | `ROLE_ADMIN` |
| `/admin/novels/:novelId/chapters/:chapterId` | `admin/AdminChapterView` (published chapter text) | `ROLE_ADMIN` |
| `/admin/genres` | `admin/AdminGenresView` ("Genres") | `ROLE_ADMIN` |
| `/account` | `AccountView` ("Your account") | signed in, any roles |
| `/forbidden` | `ForbiddenView` | signed in |
| any other path | `NotFoundView` | none |

The `/admin/...` pages render inside `admin/AdminLayout`, which adds the
"Users", "Writer requests", "Novels", and "Genres" sub-navigation.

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

Sign-up (`/signup`) checks the username with the auth service rule before
sending: 3 to 32 characters of ASCII letters, digits, `_`, `-`, or `.`,
starting with a letter or digit, without `..`, and not ending with `.`;
`me`, `api`, `user`, `users`, `public`, `oauth2`, `login`, `logout`, `null`,
and `undefined` (any case) are "not available". The messages match the
service's, and any error the service returns is still shown on its field.

On narrow screens the items move into a menu opened from the header button;
Escape or choosing a page closes it.

The right side of the header shows the user's pen name and links to
`/account`. The name comes from the access token's `name` claim (the pen name,
or the username when there is none) and falls back to the username for tokens
without the claim. On narrow screens the menu shows "Signed in as <name>" with
a "Your account" link.

## Reading

Reading needs `ROLE_USER`. The UI calls saved novels the **Library** ("Add to
library", "In library", "Remove from library"); the novels service names the
relation a favorite (`/library/{novelId}/favorite`).

- **Catalog** (`/novels`): a card grid from `GET /api/novels`, 24 per page.
  Search text (`q`), genre (`genre`, a slug from `GET /api/genres`), completion
  status (`status=ongoing|completed|hiatus`), sort
  (`sort=updated|popular|new|title`, default `updated`), and one-based page
  (`page`) live in the URL, so reload, back, and shared links keep the view.
  Typing in the search box updates the URL after a short pause and replaces the
  history entry; other changes add one. A genre or page the service rejects
  (`400` with `field` `genre` or `offset`) is dropped from the URL. If the
  genre list cannot be loaded, the genre filter is hidden. Covers (here and on
  every other page) show the uploaded image (`coverImageUrl`, loaded from
  `/api/covers/...` without a token), else `coverUrl` (absolute `http`/`https`
  only); without either, or when the image fails, a generated cover with the
  title's initials is shown. Public cover URLs return `404` until the novel is
  publicly visible, so the writer pages load an author's unpublished cover
  through `GET /api/manuscripts/{id}/cover` as a blob instead.
- **Novel page** (`/novels/:novelId`): cover, title, author, synopsis (plain
  text with its line breaks), genres, tags (each a catalog search), status,
  chapter count, library count, and the table of contents (chapter `number`
  from the service). The primary action is "Start reading" (chapter 1) or
  "Continue reading · Chapter N" when the reader has server progress
  (`progress` on `GET /api/novels/{novelId}`). The library toggle
  sends `PUT` or `DELETE /api/library/{novelId}/favorite`; its state comes from
  `inLibrary` on the same novel response. After a change the library count is
  reloaded from the novel.
  A `404` shows "Novel not found".
- **Chapter reader** (`/novels/:novelId/chapters/:chapterId`): "Chapter N of
  M" and the title (`number`, `totalPublishedChapters`), the body as plain-text paragraphs (split at blank lines,
  never parsed as HTML), previous/next links above and below the text
  (`previousChapterId`, `nextChapterId`), a table
  of contents drawer (a modal dialog: Tab stays inside it and the page behind
  is inert), and ←/→ shortcuts (ignored while typing or while a
  drawer is open). Opening the chapter that holds the reader's saved progress
  restores its scroll position (from `GET /api/novels/{novelId}/progress`);
  any other chapter opens at the top. An answer for a
  chapter the reader has already left is discarded. The latest published
  chapter ends with "End of published chapters — check back soon". Reader
  settings (theme dark/light/sepia, text size, serif/sans, line spacing,
  width) are stored in `localStorage` under `albedo.reader.settings`.
- **Library** (`/library`): the novels from `GET /api/library` with "Read up
  to chapter N of M", the unread chapter count (`unreadChapterCount`), the
  latest chapter, a "New chapter" badge when an unread chapter was published
  after the reader last saved progress, "Continue reading" (restores the
  scroll position) when there is progress, and "Remove from library" with an
  Undo that adds the novel back.

Reading progress is stored by the novels service, so it follows the reader
across browsers and devices. The reader sends `PUT
/api/novels/{novelId}/progress` with `{chapterId, position}` (`position` is the
scroll fraction, 0 to 1) when a chapter other than the saved one opens
(position 0), at most every 15 seconds while the reader scrolls, when moving
to another chapter or leaving the reader, and when the tab is hidden or closed
(a `fetch` with `keepalive`, since `sendBeacon` cannot send the bearer token;
best effort). Opening the saved chapter (reload, Back, "Continue reading", a
link) sends nothing until the reader scrolls, and only the reader's own
scrolling (after a wheel, touch, key, or pointer input) is saved, so the saved
place is never reset by opening the page. If the progress cannot be loaded
(an error other than `404`), the chapter opens at the top without saving. Earlier versions kept the last-read
chapter in `localStorage` (`albedo.reader.lastRead:<username>:<novelId>`); the
novel page and the library move such an entry to the server once when the
server has no progress for that novel, or just delete it when the server has
progress. Edge case accepted: the service reports progress on an unpublished
chapter as none, so such an older entry replaces it. Nothing new is written
there. Chapter numbers, neighbours, and progress handling live in
`src/domain/reader.ts`. A manual check list is in
[reader-smoke-check.md](reader-smoke-check.md).

## Writing

Writing needs only `ROLE_EDITOR`; writers see and change only their own novels
(the novels service answers `403`/`404` otherwise). All calls go to
`/api/manuscripts/**`; the client is `src/api/novels.ts` and the helpers
(status labels, autosave state, reorder, validation, local copies) are in
`src/domain/manuscripts.ts`.

- **My novels** (`/write`): one card per novel with cover, title, Draft or
  Published, published and draft chapter counts, last update, and quick
  actions (New chapter, Chapters, Settings). Without novels, an empty state
  explains the flow.
- **New novel** (`/write/new`) and **Settings** (`/write/:novelId?tab=settings`)
  share one form: title (required), synopsis (counter, up to 5000), a cover
  image (see below) and cover URL (`http`/`https`, live preview with the
  generated fallback), up to 3 genres
  from `GET /api/genres`, up to 10 tags (Enter or comma), completion status,
  and ISBN under "More". The form checks the service limits first; a `400`
  with `field` appears under that field. Edits send only changed fields, with
  `null` to clear synopsis, cover, or ISBN. The **Danger zone** deletes the
  novel after its title is typed.
- **Cover image** (same form): choose a file or drop one. The browser checks
  the type (JPEG, PNG, WebP), size (at most 2 MB), and that it decodes with
  each side 200–4000 pixels, then previews it. In **Settings**, **Upload
  cover** sends it (`PUT /api/manuscripts/{id}/cover`, raw body) with a
  progress bar and **Cancel upload**; `400`, `413`, and `415` show a message.
  **Remove uploaded cover** (`DELETE`) asks first. An uploaded image is shown
  instead of the cover URL; the service re-encodes it and may downscale it. On
  **New novel**, the chosen file uploads right after the novel is created,
  with progress and **Cancel cover upload**. If the upload fails or is
  cancelled, the novel stays and its **Settings** tab opens with the reason;
  leaving the page during the upload asks first, then stops it. While an
  uploaded cover exists, the Settings preview shows a loading state, then the
  author's copy (or the generated cover if it cannot load), never the URL.
- **Dashboard** (`/write/:novelId`): chapters in order with number, title,
  status (Draft, Published, or Changes not published), word count, and
  dates. Actions: Edit, Publish or Publish changes, Unpublish, and Delete,
  each confirmed in a dialog that says what readers will see. "New chapter"
  creates a chapter and opens it in the editor. Reorder by drag and drop or
  with the ↑/↓ buttons; the list changes at once, `PUT .../chapters/order`
  saves the full order, and a refused order is rolled back with a message.
  "View as reader" appears for published novels.
- **Chapter editor** (`/write/:novelId/chapters/:chapterId`): title and an
  auto-growing body. The body saves 2 seconds after typing stops, on leaving
  the text, and on Ctrl/Cmd+S, with `baseUpdatedAt` from the last load or
  save. The title saves when it loses focus (Enter moves to the body); readers
  see title changes at once, and the editor says so. Status: "Saving…",
  "Saved 10:42", "Offline – retrying" (network or `5xx`, retried after 2, 4,
  8… up to 30 seconds and when the browser comes back online), "Conflict", or
  "Not saved" (validation). A `409` opens a dialog: load the saved version
  (your text stays restorable) or keep your text (saved again without
  `baseUpdatedAt`). Publish / Publish changes save first and then confirm;
  Unpublish confirms. Previous/next chapter links and "New chapter" save
  before leaving. Leaving with unsaved text tries to save, then asks; closing
  the tab asks too. The history panel lists versions from
  `GET .../versions` (no route returns an older version's text, so they are
  listed only).
- **Local copies**: unsaved text is kept in `localStorage` under
  `albedo.writer.draft.<username>.<novelId>.<chapterId>` and removed after a
  successful save. When the editor opens a chapter whose copy differs from
  the server draft, it offers "Restore it" or "Discard copy"; the offered copy
  waits under the same key with `.offered` appended, so text typed meanwhile
  is still copied.
- **Save queue** (`src/domain/chapterSaver.ts`): at most one save request is
  in flight; later triggers wait and are merged, each request sends the
  `updatedAt` of the previous answer, and unchanged text is not sent. "Keep my
  text" stays in effect until a save succeeds, so offline retries do not
  bring the conflict back. Publish and unpublish wait for pending saves
  (publish refuses when the text could not be saved), and saves requested
  meanwhile wait for the action's answer.

- **Takedown**: while an administrator has taken the novel down
  (`moderation.state` is `taken_down` on the manuscript), the dashboard shows
  a "Taken down" badge and both the dashboard and the editor show a notice
  with the reason and time, saying that publishing is disabled until an
  administrator restores it. Every Publish and Publish changes button is
  disabled; editing, unpublishing, and deleting still work. If the novel is
  taken down after the page loaded, the service answers a publish with `409`;
  the page then reloads the novel, shows the notice, and explains why the
  chapter was not published (the editor's text stays saved).

A manual check list is in [writer-smoke-check.md](writer-smoke-check.md).

## Account

`/account` is open to every signed-in user, including accounts with only
`ROLE_ADMIN` or only `ROLE_EDITOR`. It loads `GET /api/user/me` and shows the
username (read-only), role badges, and the member-since date.

- **Profile**: pen name ("Shown as the author name on your novels"), first
  name, last name, and email address. The form checks the auth service rules
  before sending: values are trimmed; the pen name is up to 50 characters and
  first/last names up to 100, counted in Unicode code points; line breaks,
  control characters, and invisible formatting characters (bidi controls,
  zero-width spaces) are refused, except a zero-width joiner between two
  visible characters; the email address is required and cannot be removed.
  `PATCH /api/user/me` receives only the changed fields; a cleared pen name or
  name is sent as `null`. Service errors appear under their field (409: the
  email address is used by another account). After the pen name changes, the
  app refreshes the access token so the header shows the new `name` claim.
- **Password**: current, new, and confirmation, checked with the sign-up
  password rule (`src/domain/registration.ts`). `PUT /api/user/me/password`
  answers 403 for a wrong current password (shown as "Current password is
  incorrect", with a warning that repeated failures can lock the account) or a
  locked/disabled account, and 400 for a password the policy refuses.
- **After a password change** the service revokes every refresh token and
  other login session of the account. The current access token would keep
  working until it expires, but the next refresh would fail and end the
  session at an unpredictable moment. The app therefore signs out at once and
  opens `/login?reason=password-changed`, which says "Password changed — sign
  in with your new password" and that other devices were signed out.

The client is `src/api/account.ts`; validation and error mapping are in
`src/domain/account.ts`. A manual check list is in
[account-smoke-check.md](account-smoke-check.md).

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

## Novel moderation

All moderation pages call `/api/moderation/**` on the novels service
(`src/api/moderation.ts`; filters, labels, and genre rules in
`src/domain/moderation.ts`). Administrators see only novels that have been
published at least once, and only their published chapters.

- **Novels** (`/admin/novels`): `GET /api/moderation/novels`, newest update
  first, 20 per page. The search text (`q`: title or author, or an exact novel
  or author ID), state (`state=published|taken_down`), and one-based page
  (`page`, sent as `offset`) live in the URL; typing updates it after a short
  pause. Each row shows the cover, title, author, state, published chapters,
  favorites, and last update; narrow screens show cards.
- **Novel** (`/admin/novels/:novelId`): metadata, the last administrator
  action ("Taken down by admin1 on …" with the reason, "Restored by …", or
  that nobody has acted), and the published chapters. **Take down** opens a
  dialog with a required reason (trimmed, 1–500 characters, with a counter);
  on a taken-down novel the same dialog is **Change reason**. **Restore** asks
  for confirmation. Both show the novel the server returns; nothing changes
  on screen before it answers, and errors stay in the dialog. Unknown or
  never-published novels show "Novel not found".
- **Chapter** (`/admin/novels/:novelId/chapters/:chapterId`): the published
  text as plain paragraphs with previous/next links, also while the novel is
  taken down. No reading progress is loaded or saved.
- **Genres** (`/admin/genres`): `GET /api/moderation/genres`, every genre
  with its slug, name, retired switch, and the number of novels using it.
  The add form suggests the slug from the name until the slug is edited and
  checks it with the service pattern (`^[a-z0-9]+(-[a-z0-9]+)*$`, at most 40
  characters; names at most 60 after collapsing spaces); an existing slug
  (`409`) is shown under the slug field. Names are renamed inline (Enter
  saves, Escape cancels). Retiring a genre that novels use asks first,
  explaining that existing novels keep it and readers can still filter by it,
  but writers can no longer choose it; an unused genre is retired at once.

Lengths (reason, genre name, search text) are counted in Unicode code points
after trimming, as the service counts them, so an emoji counts as one
character.

A manual check list is in
[admin-moderation-smoke-check.md](admin-moderation-smoke-check.md).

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
| My novels | ![My novels](screenshots/writer-home-desktop.png) | ![My novels, mobile](screenshots/writer-home-mobile.png) |
| My novels: empty | ![No novels yet](screenshots/writer-empty-desktop.png) | |
| New novel with a field error | ![New novel](screenshots/writer-create-desktop.png) | ![New novel, mobile](screenshots/writer-create-mobile.png) |
| Novel dashboard | ![Dashboard](screenshots/writer-dashboard-desktop.png) | ![Dashboard, mobile](screenshots/writer-dashboard-mobile.png) |
| Dashboard: publish, settings, delete | ![Publish dialog](screenshots/writer-dashboard-publish-dialog-desktop.png) | ![Settings](screenshots/writer-settings-desktop.png) |
| Delete novel | ![Typed-title confirmation](screenshots/writer-delete-dialog-desktop.png) | |
| Cover: chosen image before upload | ![Cover preview](screenshots/cover-settings-preview-desktop.png) | ![Cover preview, mobile](screenshots/cover-settings-preview-mobile.png) |
| Cover: uploaded, owner preview | ![Uploaded cover](screenshots/cover-settings-uploaded-desktop.png) | ![Uploaded cover, mobile](screenshots/cover-settings-uploaded-mobile.png) |
| Cover: too small | ![Dimension error](screenshots/cover-settings-error-desktop.png) | ![Dimension error, mobile](screenshots/cover-settings-error-mobile.png) |
| Cover: remove confirmation, My novels | ![Remove dialog](screenshots/cover-remove-confirm-desktop.png) | ![My novels with covers](screenshots/writer-covers-home-desktop.png) |
| Chapter editor, saved | ![Editor](screenshots/writer-editor-desktop.png) | ![Editor, mobile](screenshots/writer-editor-mobile.png) |
| Editor: history, publish changes | ![History](screenshots/writer-editor-history-desktop.png) | ![Publish changes](screenshots/writer-editor-publish-dialog-desktop.png) |
| Editor: save conflict | ![Conflict](screenshots/writer-conflict-desktop.png) | ![Conflict, mobile](screenshots/writer-conflict-mobile.png) |
| Editor: offline, restore | ![Offline](screenshots/writer-offline-desktop.png) | ![Restore a local copy](screenshots/writer-restore-desktop.png) |
| Account | ![Account](screenshots/account-desktop.png) | ![Account, mobile](screenshots/account-mobile.png) |
| Account: errors | ![Account errors](screenshots/account-errors-desktop.png) | ![Account link in the mobile menu](screenshots/account-mobile-menu.png) |
| Account: admin only, no pen name | ![Admin account](screenshots/account-admin-desktop.png) | |
| After a password change | ![Password changed](screenshots/login-password-changed-desktop.png) | |
| Catalog | ![Catalog](screenshots/catalog-desktop.png) | ![Catalog, mobile](screenshots/catalog-mobile.png) |
| Catalog: filtered, loading | ![Filtered catalog](screenshots/catalog-filtered-desktop.png) | ![Loading catalog](screenshots/catalog-loading-desktop.png) |
| Novel page | ![Novel page](screenshots/novel-desktop.png) | ![Novel page, mobile](screenshots/novel-mobile.png) |
| Novel not found | ![Novel not found](screenshots/novel-not-found-desktop.png) | |
| Reader, dark | ![Reader, dark](screenshots/reader-dark-desktop.png) | ![Reader, dark, mobile](screenshots/reader-dark-mobile.png) |
| Reader, sepia | ![Reader, sepia](screenshots/reader-sepia-desktop.png) | ![Reader, sepia, mobile](screenshots/reader-sepia-mobile.png) |
| Reader: contents, settings | ![Contents drawer](screenshots/reader-contents-desktop.png) | ![Reader settings, mobile](screenshots/reader-settings-mobile.png) |
| Reader: latest chapter | ![End of published chapters](screenshots/reader-end-desktop.png) | |
| Library: progress, unread counts, new chapters | ![Library with unread counts and a New chapter badge](screenshots/library-desktop.png) | ![Library, mobile](screenshots/library-mobile.png) |
| Library: empty | ![Empty library](screenshots/library-empty-desktop.png) | |
| Page not found | ![404](screenshots/not-found-desktop.png) | ![404, mobile](screenshots/not-found-mobile.png) |
| Admin: users | ![Users](screenshots/admin-users-desktop.png) | ![Users, mobile](screenshots/admin-users-mobile.png) |
| Admin: one user | ![User detail](screenshots/admin-user-detail-desktop.png) | ![User detail, mobile](screenshots/admin-user-detail-mobile.png) |
| Admin: last-administrator conflict | ![409 message](screenshots/admin-user-conflict-desktop.png) | |
| Admin: writer requests | ![Writer requests](screenshots/admin-requests-desktop.png) | ![Writer requests, mobile](screenshots/admin-requests-mobile.png) |
| Admin: novels | ![Novels list](screenshots/admin-novels-desktop.png) | ![Novels list, mobile](screenshots/admin-novels-mobile.png) |
| Admin: novel | ![Novel detail](screenshots/admin-novel-detail-desktop.png) | ![Taken-down novel, mobile](screenshots/admin-novel-detail-mobile.png) |
| Admin: take down | ![Takedown dialog](screenshots/admin-novel-takedown-desktop.png) | ![Change reason, mobile](screenshots/admin-novel-takedown-mobile.png) |
| Admin: chapter | ![Published chapter](screenshots/admin-chapter-desktop.png) | |
| Admin: genres | ![Genres with a retire confirmation](screenshots/admin-genres-desktop.png) | ![Genres, mobile](screenshots/admin-genres-mobile.png) |
| Writer: taken down | ![Dashboard notice](screenshots/writer-takedown-desktop.png) | ![Dashboard notice, mobile](screenshots/writer-takedown-mobile.png) |
| Writer: editor while taken down | ![Editor notice](screenshots/writer-editor-takedown-desktop.png) | |
