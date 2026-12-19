# Books and manuscripts smoke check

Use this checklist with the local auth and novels services running and an
editor or administrator account. The screenshots use mocked API data.

## Books catalog

1. Open `/books` as a reader, editor, and administrator. Confirm all three roles
   can see the common catalog and that no manuscript creation or publish
   controls appear.
2. Confirm books are shown in the API's popularity order and draft books or
   books without published chapters are absent.
3. Open a book and confirm its reader route loads.

![Books catalog](screenshots/books.png)

## Novel reader

1. Open a book with at least two published chapters. Confirm the reader lists
   only published chapters in display order and loads the first chapter body.
2. Choose another chapter and confirm its title, display order, and body update
   without reloading the page.
3. Confirm a chapter content failure appears in the reading pane and can be
   retried while the published chapter list remains available.

![Novel reader](screenshots/novel-reader.png)

## Manuscript list and role boundary

1. Sign in as a reader and confirm **Manuscripts** is absent from the navigation
   and `/writing/manuscripts` redirects to the forbidden page.
2. Sign in as an editor or administrator and open **Manuscripts**. Confirm only
   books authored by that account are listed and chapter work is reachable from
   each card.
3. Choose **New manuscript**, create a book, and confirm its chapter workspace
   opens at `/writing/manuscripts/<novelId>`.
4. Reload the page directly and confirm the Vue page, rather than the
   `/manuscripts` API response, loads.

![Manuscripts list](screenshots/manuscripts.png)

## Chapter creation and publication

1. Change the manuscript title and ISBN and save. Reload and confirm the new
   values remain.
2. Add a chapter. Confirm it appears as a draft card and opens in the chapter
   editor.
3. Choose **Publish chapter** before saving content. Confirm the API rejection
   explains that chapter content must be saved.
4. Enter and save chapter content. Publish it from the chapter card and confirm
   the card changes to **Published**, the editor becomes read-only, and the
   success message names the chapter.
5. Confirm the first published chapter makes the book eligible for the common
   catalog. Check another draft chapter remains private.
6. Make the novels API unavailable and attempt a publish. Confirm the error is
   shown against that chapter card and the action can be retried after the
   service recovers.

![Chapter cards and publication action](screenshots/chapter-publishing.png)
