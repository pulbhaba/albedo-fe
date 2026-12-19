# Admin moderation smoke check

Use this checklist with the local auth and novels services running (the novels
service must include the `/moderation` routes) and these accounts: `admin1`
with `ROLE_ADMIN` only, `writer` with `ROLE_EDITOR` who owns at least one
novel with a published chapter and one draft chapter, and `reader` with
`ROLE_USER` who has that novel in their library. See
[routes and roles](routes-and-roles.md); its screenshots use mocked API data.

## Access

1. Sign in as `reader` and open `/admin/novels` and `/admin/genres`. Confirm
   the forbidden page.
2. Sign in as `admin1`, choose **Admin**, and confirm the **Novels** and
   **Genres** tabs next to **Users** and **Writer requests**.

## Novels list

1. Open **Novels**. Confirm every published novel shows with cover, title,
   author, state, chapters, favorites, and last update, newest first. A
   novel that was never published does not appear.
2. Type part of a title. After a short pause the URL gains `?q=...` and the
   list narrows. Reload; the search and results stay. Search for the novel's
   ID and its author ID and confirm exact matches.
3. Choose **Taken down** and then **Published**; the URL gains `state=`.
   Press Back and confirm the previous filter returns.
4. With more than 20 novels, choose **Next**; the URL gains `page=2`.
5. Narrow the window below 768 px and confirm each novel shows as a card.

## One novel

1. Open the writer's novel. Confirm the metadata, the line "No administrator
   has acted on this novel", and the published chapters only (no drafts).
2. Open a chapter. Confirm the published text, **Next →** and **← Previous**,
   and that no `/progress` request is sent (browser network panel).
3. Back on the novel, choose **Take down** and submit an empty reason: the
   dialog says a reason is required and sends nothing. Type more than 500
   characters and confirm the counter turns red and the dialog refuses it.
4. Enter a reason and take the novel down. The badge, the line "Taken down by
   admin1 on …", and the reason come from the server's answer.
5. As `reader`, confirm the novel is gone from the catalog and the library,
   and its page and chapters return "Novel not found".
6. As `admin1`, choose **Change reason**, edit the reason, and save; the new
   reason replaces the old one. Then choose **Restore**, confirm, and check
   "Restored by admin1". As `reader`, the novel, library entry, and reading
   position are back.
7. Open `/admin/novels/no-such-novel` and confirm "Novel not found".

## Writer notice

1. Take the novel down again. As `writer`, open `/write/<novelId>`: the
   "Taken down" badge and the notice with the reason appear, and every
   **Publish** / **Publish changes** button is disabled. Open a chapter in
   the editor and confirm the same notice and a disabled **Publish**.
2. Keep the writer's dashboard open, restore the novel as `admin1`, take it
   down again, then publish a draft from the stale dashboard. The publish is
   refused with the takedown message, the notice appears, and the buttons
   become disabled. Restore the novel and confirm publishing works again.

## Genres

1. Open **Genres** and confirm each genre's slug, name, retired switch, and
   usage count.
2. Type the name "Space Opera" and confirm the slug `space-opera` is
   suggested. Edit the slug to `Space Opera` and submit: the slug error
   appears and nothing is sent. Restore a valid slug and add the genre; it
   appears at the end of the list.
3. Add a genre whose slug already exists and confirm the "already exists"
   message under the slug.
4. Rename a genre (Enter saves, Escape cancels). Confirm the new name.
5. Turn **Retired** on for a genre with novels: a warning explains that
   existing novels keep it and writers can no longer choose it. **Cancel**
   leaves it active; **Retire genre** retires it. As `writer`, the genre is
   missing from the genre picker for a new novel but still shown on novels
   that have it. Turn **Retired** off again.
6. Retire an unused genre and confirm it changes without a warning.
