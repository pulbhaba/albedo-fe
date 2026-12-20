# Writer smoke check

Use this checklist with the local auth and novels services running, a writer
account (`ROLE_EDITOR`), and a reader account (`ROLE_USER`). Behaviour is
described in [routes and roles](routes-and-roles.md#writing); the reading side
has its own [reader smoke check](reader-smoke-check.md).

## Access

1. As a reader without `ROLE_EDITOR`, confirm **My novels** is absent and
   `/write`, `/write/new`, and `/write/<id>/chapters/<cid>` show the forbidden page.
2. As a writer, open `/write/<id>` for another writer's novel and confirm
   "You cannot edit this novel".
3. Confirm `/writing/manuscripts` and `/writing/manuscripts/<id>` redirect to
   `/write` and `/write/<id>`.

## My novels and the novel form

1. With no novels, confirm the empty state explains the three steps and offers
   **New novel**.
2. Choose **New novel**. Submit empty and confirm "Enter a title." Fill the
   title and synopsis (watch the counter), paste a cover URL (the preview
   updates; an invalid address keeps the generated cover), pick three genres
   (a fourth is disabled), add tags with Enter and commas, set the completion
   status, and enter an ISBN under **More**.
3. Enter an ISBN the service refuses and confirm the message appears under the
   ISBN field. Clear it and create the novel; the dashboard opens.
4. In **Settings**, clear the cover and change the synopsis; save and reload.
   Confirm the changes remained and the title was not resent.
5. See [Cover images](#cover-images) for uploads.
6. **Delete novel** stays disabled until the exact title is typed; deleting
   returns to **My novels**.

## Chapters

1. On the dashboard choose **New chapter**. The editor opens with the title
   selected. Type a title, press Enter, type text; within about two seconds the
   status shows "Saved HH:MM".
2. Back on the dashboard, publish the draft from its row. The dialog explains
   what readers see; after publishing the badge says Published and the novel
   says Published with **View as reader**.
3. Edit a published chapter. The badge becomes "Changes not published" and the
   reader view still shows the old text until **Publish changes**.
4. Publishing an empty chapter shows "Write some text in this chapter before
   publishing it."
5. Reorder with ↑/↓ and by dragging; reload and confirm the order remained.
   Stop the novels service, move a chapter, and confirm the order rolls back
   with a message.
6. **Unpublish** a chapter and confirm readers get "not found"; publish it again.
7. **Delete** a chapter and confirm later chapters move up.

## Cover images

Needs the novels service with cover uploads (albedo-novels#83) and, behind
Nginx, the `covers` location (albedo-infrastructure#28).

1. In **Settings**, choose a GIF, a 3 MB PNG, a text file renamed `.png`, and a
   150 × 220 image in turn; each shows its own message and nothing uploads.
2. Drop a 2:3 JPEG on the drop area: the preview shows it with its size.
   **Upload cover** shows progress; on a throttled connection, **Cancel upload**
   stops it with "Upload cancelled.".
3. Upload again: "Cover uploaded.", the preview and the dashboard header show
   the image for the unpublished novel (loaded with the token), and the cover
   URL field notes that it is not shown.
4. Publish a chapter, open the novel as a reader and in the catalog: the cover
   loads from `/api/covers/...` (no `Authorization` header in the request).
5. **Remove uploaded cover**, confirm: the cover URL (or the generated cover)
   returns everywhere after a reload.
6. On **New novel**, choose an image and create: the dashboard shows the cover.
   With the novels service rejecting the upload, or after **Cancel cover
   upload** on a throttled connection, the novel is still created and its
   **Settings** tab explains that the cover was not uploaded. Following a
   header link during the upload asks first; leaving stops the upload and
   does not bring you back.

## Editor safety

1. Type, then press Ctrl/Cmd+S: the status shows "Saving…" then "Saved".
2. Open the same chapter in two tabs. Save in one, then type in the other: the
   conflict dialog opens. Try **Keep my text** (saved without the conflict
   check) and **Load the saved version** (your text is offered for restoring).
3. Stop the novels service (or go offline) and type: the status shows
   "Offline – retrying". Reload the page while still offline, restart the
   service, and confirm "Unsaved text found in this browser" with **Restore it**.
4. With an unsaved change, follow the previous/next link: the text saves first.
   With the service down, leaving asks for confirmation; closing the tab warns.
5. Rename a chapter and confirm the note that readers see title changes at once.
6. Open **History** and confirm the published version is marked "Readers see
   this" and the working draft "Working draft".

## Screenshots

See [routes and roles](routes-and-roles.md#screenshots) (rows starting with
"My novels", "Novel dashboard", "Chapter editor", and "Editor").
