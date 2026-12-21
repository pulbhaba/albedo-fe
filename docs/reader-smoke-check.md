# Reader smoke check

Use this checklist with the local auth and novels services running, a reader
account (`ROLE_USER`), and a writer account (`ROLE_EDITOR`) that has published
at least one novel with three or more chapters. Behaviour is described in
[routes and roles](routes-and-roles.md#reading); the screenshots there use
mocked API data.

## Catalog (`/novels`)

1. Sign in as the reader. The catalog shows a card per published novel: cover
   (or a generated cover with the title's initials when there is no cover URL
   or the image fails to load), title, author, genres, status, chapter count,
   and "Updated … ago". While loading, grey card placeholders appear.
2. Type in **Search**; after a short pause the URL gains `?q=` and the list
   narrows (title, author name, or tag). Press Enter to search at once.
3. Choose a **Genre**, a **Status**, and **Sort by**. Each change adds to the
   URL. Reload: the same filters and results come back. Use Back: the previous
   filters return (typing in the search box replaces the current history entry
   rather than adding one per keystroke).
4. With more than 24 matching novels, **Next** and **Previous** change
   `?page=`; a page past the end shows "No novels on this page" with a way back.
5. Search for text that matches nothing: "No novels match these filters" with
   **Clear filters**.
6. Tab to a card and press Enter: the novel page opens.
7. Open `/novels?genre=not-a-genre`: the genre is dropped and the full list
   shows. Stop the novels service and reload: an error with **Try again**.
8. If `GET /api/genres` fails, the genre filter is hidden and the catalog
   still works.

## Novel page (`/novels/:novelId`)

1. The page shows the cover, title, author, genres, tags (each links to a
   catalog search), status, chapter count, "In libraries" count, last update,
   and the synopsis with its line breaks. No HTML in the synopsis is rendered.
2. Before reading, the primary action is **Start reading** and opens chapter 1.
3. **Add to library** changes to **✓ In library** and the count updates from
   the server; choosing it again removes the novel. Reload: the state matches
   `/library`. In the browser's network panel the page loads `GET
   /api/novels/{id}` and its chapters, never `GET /api/library`.
4. The table of contents lists published chapters with the service's numbers
   (drafts take no number) and their publication dates. As the writer, put a
   draft between two published chapters: the reader's numbers do not change.
5. Open `/novels/does-not-exist`, or a novel that is not published: "Novel not
   found" with links to the catalog and library.

## Chapter reader (`/novels/:novelId/chapters/:chapterId`)

1. Open chapter 1. The header shows "Chapter 1 of N" and the chapter title; the
   text is split into paragraphs at blank lines, keeps single line breaks, and
   shows any `<tags>` as text.
2. **Next** and **Previous** appear above and below the text; on chapter 1
   Previous is disabled. Each move scrolls to the top and focuses the title.
3. Press → and ←: the reader moves between chapters. With the **Contents**
   drawer or **Reader settings** open, or while typing in a field, the arrows
   do nothing. With a drawer open, Tab and Shift+Tab cycle through the
   drawer's controls only (never the header or the page behind it); Escape
   closes the drawer and returns focus to the button that opened it.
   In **Reader settings**, press **A+** until the largest size: the button
   stays focused and reports itself as unavailable.
4. **Contents** lists every published chapter with the current one marked;
   choosing one opens it and closes the drawer.
5. **Reader settings**: change theme (Dark, Light, Sepia), text size, font
   (Serif, Sans), line spacing, and width. The page updates at once; reload and
   open another chapter: the settings stay (stored in this browser). Serif
   shows Literata and Sans shows Inter on every device; Sinhala text uses Noto
   Serif Sinhala or Noto Sans Sinhala. The network panel shows the fonts served
   from the app (`/fonts/...`), never from an external font host.
6. On the latest chapter, "End of published chapters — check back soon"
   appears and Next is disabled.
7. Click through several chapters quickly (or throttle the network): the page
   always ends on the last chapter chosen.
8. Open a chapter ID that does not exist, or unpublish a chapter as the writer
   and reload it as the reader: "Chapter not available" with a link to the
   table of contents.
9. Return to the novel page: the primary action is now **Continue reading ·
   Chapter N** for the chapter last opened, and the table of contents marks it
   "Last read". Sign in as another reader: that reader sees **Start reading**
   (progress is stored per user and novel).
10. Progress saving, in the network panel: opening a chapter other than the
    saved one sends `PUT /api/novels/{id}/progress` with `position` 0;
    opening the saved chapter sends nothing until you scroll; scrolling sends at most one
    `PUT` every 15 seconds with the scroll fraction; moving to the next chapter
    first sends the old chapter's last position; switching tabs or closing the
    page sends a last `PUT`.
11. Scroll halfway through a chapter, wait 15 seconds, open the same novel in
    another browser, and choose **Continue reading**: the chapter opens at the
    same place. Reload the page, or open the chapter again from the table of
    contents or with Back: it still opens at that place and no `PUT` is sent
    until you scroll. Other chapters open at the top. With the progress
    request failing (block `/api/novels/*/progress` in the browser), the
    chapter opens at the top and nothing is saved until you scroll.
12. Migration: as a reader with progress saved by the earlier reader (a
    `albedo.reader.lastRead:<username>:<novelId>` entry in `localStorage`) and
    none on the server, open the novel page or `/library`: one `PUT` moves it
    to the server and the entry is deleted. When the server already has
    progress, the entry is only deleted. Reading never writes that key again;
    `albedo.reader.settings` stays. Accepted edge case: if the server's
    progress chapter was unpublished, the service reports no progress, so an
    older browser entry replaces it.

## Library (`/library`)

1. The library lists the novels added from novel pages, with status, chapter
   count, "Read up to chapter N of M" and an "X unread chapters" badge (or
   "Caught up"), and the latest chapter with its age. Novels without progress
   say "Not started" and show **View novel**.
2. **Continue reading** opens the progress chapter at the saved scroll
   position.
3. Read to the latest chapter of a novel, then publish a new chapter as the
   writer: the library shows **New chapter** and "1 unread chapter" for it.
   Novels whose unread chapters were already out when you last read show the
   count without the badge.
4. **Remove from library** removes the card and shows "Removed … from your
   library" with **Undo**; Undo puts it back. Reload to confirm both.
5. With an empty library: "Your library is empty" with **Browse novels**.

## Access

1. As the writer without `ROLE_USER`, open `/novels`, a novel page, a chapter
   URL, and `/library`: each shows the forbidden page.
2. Signed out, open a chapter URL: the sign-in page opens and returns to the
   chapter after signing in.
3. Open an old `/books/<novelId>` link: it redirects to the novel page.
