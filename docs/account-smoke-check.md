# Account page smoke check

Use this checklist with the local auth service running (it must include
`GET`/`PATCH /user/me`, `PUT /user/me/password`, and the `/user/me/mfa`
endpoints), an authenticator app (any TOTP app), and these accounts: `reader`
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

## Two-step sign-in (MFA)

Use `reader`, with the authenticator app's clock correct.

1. The **Two-step sign-in** card shows **Off** and a **Turn on** button.
2. Choose **Turn on**, enter a wrong current password, and confirm the wrong
   password message under the field. **Cancel** returns to **Off**.
3. Choose **Turn on** with the right password. Scan the QR code with the app
   (also try a password manager that reads QR codes from the screen, such as
   the Bitwarden or 1Password browser extension), or type the grouped setup
   key. On a phone, **Open in an authenticator app on this device** offers the
   account to the installed authenticator or password manager. Enter a wrong 6-digit code: the wrong-code
   message appears under the field. Enter the code the app shows now.
4. The ten recovery codes appear once, in a dialog, with the "save these now"
   warning. Escape and clicking outside do not close it, and reloading the tab
   asks for confirmation. Wait until the access token expires (or navigate
   with the browser's back button): the dialog stays open over the sign-in
   page. **Copy codes** and **Download as text** each give the ten codes, one
   per line. Keep one code for step 7. Choose **I've saved them** and confirm
   the sign-in page opens with the MFA notice and the username filled in.
5. Check browser storage (local and session storage): no secret or recovery
   code is stored.
6. Sign in with the password: the sign-in asks for a code. Enter the app's code
   and confirm you reach your home page. The card shows **On**, the date it was
   turned on, and 10 recovery codes left.
7. Sign out and sign in again, this time with the recovery code you kept. It
   works once; signing in with it again is refused. The card shows 9 left.
8. Choose **New recovery codes**, enter the password and an app code. Ten new
   codes appear in the dialog; **I've saved them** closes it, the card shows
   10 left, and you stay signed in. An old recovery code no longer works.
9. Choose **Turn off** and enter the password and a recovery code (or an app
   code). The card shows **Off**, and the next sign-in asks only for the
   password.
10. In two browsers, turn MFA on in one, then submit **Turn on** in the other:
    the conflict message appears and the card shows the current status.
