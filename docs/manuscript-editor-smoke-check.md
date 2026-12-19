# Novels and writing smoke check

Use this checklist with the local auth and novels services running, a reader
account (`ROLE_USER`), and a writer account (`ROLE_EDITOR`). Roles are
independent; see [routes and roles](routes-and-roles.md). The screenshots use
mocked API data and predate the `/novels` and `/write` route names.

## Novel catalog

1. Open `/novels` as a reader. Confirm the catalog loads and that no novel
   creation or publish controls appear. Open `/novels` as a writer or
   administrator without `ROLE_USER` and confirm the forbidden page.
2. Confirm novels are shown in the API's popularity order and draft novels or
   novels without published chapters are absent.
3. Open a novel and confirm its reader route loads.

![Novel catalog](screenshots/books.png)

## Novel reader

1. Open a novel with at least two published chapters. Confirm the reader lists
   only published chapters in display order and loads the first chapter body.
2. Choose another chapter and confirm its title, display order, and body update
   without reloading the page.
3. Confirm a chapter content failure appears in the reading pane and can be
   retried while the published chapter list remains available.

![Novel reader](screenshots/novel-reader.png)

## Writing list and role boundary

1. Sign in as a reader and confirm **My novels** is absent from the navigation
   and `/write` shows the forbidden page.
2. Sign in as a writer and open **My novels**. Confirm only novels authored by
   that account are listed and each card opens its chapters.
3. Choose **New novel**, create a novel, and confirm its chapter workspace
   opens at `/write/<novelId>`.
4. Reload the page directly and confirm the Vue page loads. API calls use
   `/api/manuscripts`, so page and API paths never collide.

![My novels list](screenshots/manuscripts.png)

## Chapter creation and publication

1. Change the novel title and ISBN and save. Reload and confirm the new
   values remain.
2. Add a chapter. Confirm it appears as a draft card and opens in the chapter
   editor.
3. Choose **Publish chapter** before saving content. Confirm the API rejection
   explains that chapter content must be saved.
4. Enter and save chapter content. Publish it from the chapter card and confirm
   the card changes to **Published**, the editor becomes read-only, and the
   success message names the chapter.
5. Confirm the first published chapter makes the novel eligible for the common
   catalog. Check another draft chapter remains private.
6. Make the novels API unavailable and attempt a publish. Confirm the error is
   shown against that chapter card and the action can be retried after the
   service recovers.

![Chapter cards and publication action](screenshots/chapter-publishing.png)
