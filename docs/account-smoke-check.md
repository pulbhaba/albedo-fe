# Account page smoke check

Use this checklist with the local auth service running (it must include
`GET`/`PATCH /user/me` and `PUT /user/me/password`) and these accounts: `reader`
with `ROLE_USER`, `writer` with `ROLE_EDITOR` only, `admin1` with `ROLE_ADMIN`
only, and a second account whose email address you know. See
[routes and roles](routes-and-roles.md#account). The screenshots there use
mocked API data.

## Access

1. Signed out, open `/account` and confirm the sign-in page with
   `?redirect=/account`.
2. Sign in as each of `reader`, `writer`, and `admin1`. Choose the name on the
   right of the header (or **Your account** in the mobile menu) and confirm
   `/account` opens with the right username, role badges, and member-since date.

## Profile

1. Set a pen name and save. Confirm "Your profile is saved." and that the
   header shows the new pen name without signing in again. Reload; it stays.
2. Clear the pen name and save. The header shows the username.
3. Enter 51 emoji as the pen name: "Use at most 50 characters." Enter exactly
   50 emoji: it saves.
4. Paste a pen name containing a right-to-left override (U+202E) or a
   zero-width space (U+200B) and confirm the invisible-characters message. An
   emoji family such as 👩‍👩‍👧 saves.
5. Clear the email address: "Enter your email address. It cannot be removed."
6. Enter the second account's email address and save: "This email address is
   already used by another account." appears under the field.
7. With no changes, **Save profile** is disabled; after an edit,
   **Discard changes** restores the saved values.
8. As `writer`, open a novel you wrote and confirm the author name uses the new
   pen name (where the novels service shows author names).

## Password

1. Enter a wrong current password: "Current password is incorrect. Repeated
   failed attempts can lock your account." Repeat until the lockout threshold
   and confirm the "cannot change its password right now" message.
2. Enter a weak new password: the sign-up password rule appears under it.
3. Sign in as the same account in a second browser. Change the password in the
   first browser. Confirm it lands on the sign-in page with "Password changed —
   sign in with your new password", the username filled in, and that the old
   password no longer works while the new one does.
4. In the second browser, keep using the app until its access token expires
   and confirm the failed refresh sends it to sign in with "Your session has
   ended".
