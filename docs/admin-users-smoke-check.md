# Admin user management smoke check

Use this checklist with the local auth service running (it must include the
`/admin/users` API) and these accounts: `admin1` and `admin2` with
`ROLE_ADMIN`, and `reader` with `ROLE_USER` only. Roles are independent; see
[routes and roles](routes-and-roles.md). The screenshots there use mocked API
data.

## Access

1. Sign in as `reader` and open `/admin/users`. Confirm the forbidden page.
2. Sign in as `admin1`, choose **Admin** in the header, and confirm `/admin`
   opens `/admin/users` with the **Users** and **Writer requests** tabs.

## Users list

1. Type part of a username in the search box. After a short pause the URL gains
   `?q=...` and the list narrows. Reload the page; the search text and results
   stay.
2. Choose a role and then an account state. The URL gains `role=` and
   `enabled=`. Press Back and confirm the previous filters and results return.
3. With more than 20 accounts, choose **Next**; the URL gains `page=2`. Reload
   and confirm the same page.
4. Search for text that matches nothing and confirm the empty state and
   **Clear filters**.
5. Narrow the window below 768 px and confirm each account shows as a card.

## One account

1. Open `reader`. Turn on **Writer**; the switch shows a spinner and then the
   server's answer. Reload and confirm the role is still granted.
2. Turn **Administrator** on and then off; confirm that removing it asks for
   confirmation and that **Cancel** leaves it on.
3. Turn **Account enabled** off, confirm, and check that `reader` can no longer
   sign in. Turn it back on.
4. Open your own account (`admin1`) and confirm the "This is your account"
   warning. Disable `admin2` (or remove its administrator role), then try to
   remove your own administrator role: the service refuses with 409 and the
   message appears under the switch, which stays on.
5. Open `/admin/users/no-such-user` and confirm "Account not found".
6. Sign in as `reader` in another browser before a role change and confirm the
   change applies only after that session refreshes or signs in again.

## Writer requests

1. Open **Writer requests**, approve a pending request, and confirm its status
   changes to Approved and the pending count drops.
