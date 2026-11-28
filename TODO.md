# TODO

Tasks the owner has to do by hand: things in dashboards or accounts that code (or Claude) can't do.

---

## [ ] Set up Gmail SMTP for Supabase auth emails

**Status:** Blocked. The Gmail App Password couldn't be created yet.
**Needed before:** Phase 1 (Auth with codes) can be finished and tested, and before any friend can create an account. See `SPEC.md` → section 3.1, "Email sending (custom SMTP)".

### Why this is needed

- The app sends a **6-digit code** by email when someone registers and when someone uses "Forgot password".
- Supabase's built-in email service **only delivers to members of the Supabase project team**, and only a few emails per hour. Friends using the app would never receive their codes, so they couldn't verify their account or log in.
- The fix is to make Supabase send emails through the app's own Gmail account, using **custom SMTP**.

### What is already done

- A dedicated Gmail account for the app exists.

### Steps

**1. Turn on 2-Step Verification on the app's Gmail account**
- Sign in to the app's Gmail account, NOT a personal one.
- Go to https://myaccount.google.com → **Security** → **2-Step Verification** and finish the setup, e.g. with a phone number or the Google Authenticator app.
- App Passwords don't exist until this is fully on.

**2. Create an App Password**
- Go to https://myaccount.google.com/apppasswords. The page is often hidden in the menus, so use the direct link, or search "App passwords" in the Google Account search bar.
- Name it `Supabase Gym Log` → **Create**.
- Google shows a 16-character password **only once**. Keep the tab open for the next step.
- If the App passwords page isn't available:
  - 2-Step Verification isn't fully on yet. This is the most common cause.
  - The account uses only security keys / passkeys for 2-Step Verification, or has Advanced Protection on. Add a phone or authenticator app as a second step.
  - It's a work or school account where an admin blocked it. Use a normal @gmail.com account instead.

**3. Enter the SMTP settings in Supabase**
- Supabase Dashboard → your project → **Authentication** → **Emails** → **SMTP Settings** → turn on **Enable custom SMTP**:

  | Field | Value |
  |---|---|
  | Sender email | the app's Gmail address |
  | Sender name | `Gym Log` |
  | Host | `smtp.gmail.com` |
  | Port | `587` |
  | Username | the app's Gmail address |
  | Password | the 16-character App Password (spaces can be left out) |

- Save.

**4. Raise the email rate limit**
- Supabase Dashboard → **Authentication** → **Rate Limits** → set the email limit to about **30 per hour**. The default is very low.

**5. Switch the email templates to show the 6-digit code**
- Supabase Dashboard → **Authentication** → **Emails** → **Templates**.
- In **Confirm signup** and **Reset password**, replace the link (`{{ .ConfirmationURL }}`) with the code: `{{ .Token }}`. The app (since phase 1) only accepts codes; links in these emails no longer work.
  - You can copy the bodies from `supabase/templates/confirmation.html` and `supabase/templates/recovery.html` (the local versions).
  - Suggested subjects: `Your Gym Log code` and `Your Gym Log password reset code`.
- In **Authentication** → **Sign In / Providers** → **Email**, check:
  - **Confirm email** is ON (otherwise sign-up logs in straight away and no code is sent).
  - **Email OTP length** is **6**. The app only accepts 6 digits.
  - **Email OTP expiration** is **3600** seconds (1 hour), which the email text promises.
  - **Minimum interval per user** (between emails) is **60** seconds, matching the app's resend cooldown.
- Optional cleanup: **Authentication** → **URL Configuration** → redirect URLs for the old email links (e.g. `gymlog://...`) are no longer needed.

**6. Test it**
- Register in the app with an email address that is **not** on the Supabase team, e.g. a second personal address or a friend's.
- Check that the code email arrives, including the spam folder, and that the code verifies the account.
- Test **Forgot password** the same way.

### Security rules

- The App Password goes **only** in the Supabase dashboard. Never put it in the app code, `.env`, this repo or a chat.
- If it ever leaks: delete it at https://myaccount.google.com/apppasswords and create a new one, then update Supabase.
- Changing the Gmail account's normal password **revokes all App Passwords**. If emails suddenly stop arriving, create a new App Password and update Supabase (step 3).

### Done when

- [ ] 2-Step Verification is on for the app's Gmail account
- [ ] App Password created
- [ ] Custom SMTP enabled and saved in Supabase
- [ ] Email rate limit raised
- [ ] "Confirm signup" and "Reset password" templates use `{{ .Token }}`
- [ ] Confirm email ON, OTP length 6, OTP expiry 3600s, minimum interval 60s
- [ ] Registration code received on a non-team email address and verified
- [ ] Forgot-password code received and password changed

### Later (optional)

If the app ever outgrows Gmail (about 500 emails/day) or emails land in spam often: buy a domain, set up a transactional email provider such as Resend or Postmark with that domain, and replace the SMTP settings in step 3. No code changes are needed.
