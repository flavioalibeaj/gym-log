# TODO

Tasks the owner has to do by hand: things in dashboards or accounts that code (or Claude) can't do.

---

## [ ] Switch the Supabase auth emails to 6-digit codes

**Status:** Not blocked. Doesn't need Gmail or SMTP, so it can be done right away.
**Needed before:** Registering or resetting a password on the real (remote) project. Until this is done, Supabase sends the old "click the link" email, and the app (since phase 1) only accepts codes.

### Why this is needed

- The app asks for a **6-digit code**. The email templates live in the Supabase dashboard, not in the repo, so they have to be changed by hand.
- `supabase/templates/` only changes the **local** stack (`npx supabase start`), not the real project.

### Steps

**1. Open the templates**
- Go to https://supabase.com/dashboard → open the Gym Log project.
- Left menu → **Authentication** → **Emails** → **Templates** tab.

**2. Edit "Confirm signup"**
- Click **Confirm signup**.
- **Subject:** `Your Gym Log code`
- **Message body:** delete everything (including `{{ .ConfirmationURL }}`) and paste:
  ```html
  <h2>Confirm your email</h2>
  <p>Your Gym Log code is:</p>
  <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">{{ .Token }}</p>
  <p>Enter it in the app to finish creating your account. It expires in 1 hour.</p>
  <p>If you didn't sign up for Gym Log, you can ignore this email.</p>
  ```
- Click **Save**.

**3. Edit "Reset password"**
- Click **Reset password** (sometimes called "Reset Password" or "Recovery").
- **Subject:** `Your Gym Log password reset code`
- **Message body:** delete everything and paste:
  ```html
  <h2>Reset your password</h2>
  <p>Your Gym Log password reset code is:</p>
  <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">{{ .Token }}</p>
  <p>Enter it in the app to choose a new password. It expires in 1 hour.</p>
  <p>If you didn't ask to reset your password, you can ignore this email.</p>
  ```
- Click **Save**.

**4. Check the email settings**
- Left menu → **Authentication** → **Sign In / Providers** → click **Email**.
- **Confirm email** is ON (otherwise sign-up logs in straight away and no code is sent).
- **Email OTP length** is **6**. The app only accepts 6 digits.
- **Email OTP expiration** is **3600** seconds (1 hour), which the email text promises.
- If there's a **Minimum interval per user** / **between emails** setting, set it to **60** seconds, to match the app's resend cooldown.
- Click **Save**.
- Setting names move around in the dashboard. If one isn't where described, search the Authentication pages for it, or skip it and note which one.

**5. Test it (with your own email)**
- In the app, register or press **Resend code** on the code screen.
- The email should now show a 6-digit code, not a link.
- Without Gmail SMTP (task below), Supabase only delivers to emails on your Supabase team, and only a few per hour. If resend says "Too many requests", wait and try later.

**Optional cleanup:** **Authentication** → **URL Configuration** → redirect URLs for the old email links (e.g. `gymlog://...`) are no longer needed.

### Done when

- [ ] "Confirm signup" template shows `{{ .Token }}`, with no link
- [ ] "Reset password" template shows `{{ .Token }}`, with no link
- [ ] Confirm email ON, OTP length 6, OTP expiry 3600s, minimum interval 60s (if available)
- [ ] A registration email with a 6-digit code arrived at your own (team) email

---

## [ ] Set up Gmail SMTP for Supabase auth emails

**Status:** Blocked. The Gmail App Password couldn't be created yet.
**Needed before:** Phase 1's final check (codes reaching an email outside the Supabase team), and before any friend can create an account. The phase 1 code itself is finished. See `SPEC.md` → section 3.1, "Email sending (custom SMTP)".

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

**5. Test it**
- Do the "Switch the Supabase auth emails to 6-digit codes" task above first.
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
- [ ] Registration code received on a non-team email address and verified
- [ ] Forgot-password code received and password changed

### Later (optional)

If the app ever outgrows Gmail (about 500 emails/day) or emails land in spam often: buy a domain, set up a transactional email provider such as Resend or Postmark with that domain, and replace the SMTP settings in step 3. No code changes are needed.

---

## [ ] Test the rest timer notification on a real build (not Expo Go)

**Status:** Not blocked.
**Needed before:** Trusting the rest timer notification's timing (phase 6). Expo Go ignores the app's own Android permissions, so exact alarms only work in a build of this app.

### Why this is needed

- Phase 6 added native config in `app.json`: the `SCHEDULE_EXACT_ALARM` and `USE_EXACT_ALARM` permissions and the `expo-notifications` plugin. Native config only takes effect in a build made from this project.
- In Expo Go everything else works, but the "rest is over" notification may arrive a little late.

### Steps (pick one)

**A. Development build on your phone with EAS (no Android Studio needed)**
1. `npx eas-cli@latest login` (create a free Expo account if needed).
2. `npx eas-cli@latest build:configure` once, which creates `eas.json`. Ask Claude to review it before committing.
3. A development build needs the `expo-dev-client` package. Ask Claude to add it (new dependency), or use option B.
4. `npx eas-cli@latest build --profile development --platform android`, install the APK from the link, then `npx expo start` and open the project in it.

**B. Preview APK (what friends will install, see SPEC section 8)**
1. `eas.json` with the `preview` profile exists since phase 9. Follow the task "Set up EAS and build the first APK" below; that APK covers this check too.

**C. Local build (needs Android Studio + SDK installed)**
1. `npx expo run:android` with the phone connected by USB.

### Check

- Start a workout, complete a set, lock the phone. The notification arrives right when the rest ends.
- Android → Settings → Apps → Gym Log → **Alarms & reminders** is on.
- Turn it off, start a new workout: the app explains once and offers to open the setting.

### Done when

- [ ] A build of this app is installed on the phone
- [ ] The rest notification arrives on time with the phone locked

---

## [ ] Deploy the delete-account Edge Function

**Status:** Not blocked.
**Needed before:** Deleting an account from the app on the real project (phase 8). Until it's deployed, **Delete account** shows "Your account couldn't be deleted. Try again."

### Why this is needed

- Deleting a user needs the service role (secret) key. That key must never be in the app, so the deletion runs in a Supabase Edge Function (`supabase/functions/delete-account/`).
- Edge Functions in the repo don't reach the real project by themselves. They have to be deployed once, and again after every change to the function.

### Steps

**1. Deploy**
- Run this in the project folder:
  ```
  npx supabase functions deploy delete-account
  ```
  - On CLI v3, `functions deploy` always targets the linked project, so it doesn't need `--remote`.
  - If it complains about Docker, add `--use-api` (the bundle is then built on Supabase's servers).
- The function reads `SUPABASE_URL` and the API keys from the environment Supabase gives every function. You don't set any secrets yourself.

**2. Check it in the dashboard**
- Supabase Dashboard → **Edge Functions** → `delete-account` exists.
- **Verify JWT** is **on** (the default; `supabase/config.jsonc` sets `verify_jwt: true`).

**3. Test it on the phone with a throwaway account**
- Register a test account (a Supabase team address works without Gmail SMTP), start a program, log a workout, save a note and create a custom exercise.
- Settings → Account → **Delete account**:
  - Enter a wrong password → "That password is incorrect." under the field, and nothing is deleted.
  - Enter the right password → confirm → you land on the login screen.
- Signing in with that account now fails.
- Dashboard → **Authentication → Users**: the user is gone.
- Dashboard → **Table Editor**: no rows with that user's id in `profiles`, `exercises` (custom), `exercise_notes`, `split_templates`, `programs` or `workouts`.

### Done when

- [ ] `delete-account` deployed, Verify JWT on
- [ ] Wrong password is rejected and nothing is deleted
- [ ] A test account deleted from the phone, with its auth user and data gone

---

## [ ] Set up email change with a 6-digit code

**Status:** Not blocked, but codes only reach Supabase team addresses until Gmail SMTP is set up (task above).
**Needed before:** Settings → Account → **Change email** on the real project (phase 8).

### Why this is needed

- The app asks for a 6-digit code sent to the **new** address. The Supabase dashboard templates send a link by default, and "Secure email change" also asks the **old** address to confirm, which the app doesn't support.
- `supabase/config.jsonc` and `supabase/templates/email_change.html` only change the **local** stack.

### Steps

**1. Turn off "Secure email change"**
- Supabase Dashboard → **Authentication** → **Sign In / Providers** → **Email**.
- Turn **Secure email change** **OFF**. Then only the new address has to confirm. The app always asks for the password before changing the email.
- Click **Save**.

**2. Edit the "Change email address" template**
- **Authentication** → **Emails** → **Templates** → **Change Email Address**.
- **Subject:** `Your Gym Log email change code`
- **Message body:** delete everything (including `{{ .ConfirmationURL }}`) and paste:
  ```html
  <h2>Confirm your new email</h2>
  <p>Your Gym Log code is:</p>
  <p style="font-size: 28px; font-weight: bold; letter-spacing: 6px;">{{ .Token }}</p>
  <p>Enter it in the app to change your email to {{ .NewEmail }}. It expires in 1 hour.</p>
  <p>If you didn't ask to change your email, you can ignore this email.</p>
  ```
- Click **Save**.

**3. Test it on the phone**
- Settings → Account → **Change email** → enter a new address (a team address while Gmail SMTP isn't set up) and your password → **Send code**.
- The email arrives at the **new** address with a 6-digit code. The old address gets nothing.
- Enter the code → "Email changed". Log out and sign in with the new address.

### Done when

- [ ] Secure email change OFF
- [ ] "Change Email Address" template shows `{{ .Token }}`, with no link
- [ ] Email changed from the phone, and you signed in with the new address

---

## [ ] Set up EAS and build the first APK

**Status:** Not blocked for the build itself. The friend test at the end needs the Gmail SMTP and the 6-digit code template tasks above.
**Needed before:** Sharing the app with friends (phase 9, SPEC section 8).

### Why this is needed

- EAS builds the APK in the cloud and hosts the download link. It needs your Expo account, which only you can log in to.
- `.env` isn't in git, so the cloud build can't see the Supabase URL and key. They're stored in EAS instead.
- EAS Update (shipping JS changes without a reinstall) needs the project id that `eas init` creates.

### Steps

Run everything in the project folder.

**1. Log in**
```
npx eas-cli@latest login
```
Create a free account at https://expo.dev/signup if you don't have one.

**2. Create the EAS project**
```
npx eas-cli@latest init
```
- Accept creating the project `gym-log`.
- It adds `extra.eas.projectId` (and maybe `owner`) to `app.json`.

**3. Point EAS Update at the project**
```
npx eas-cli@latest update:configure
```
- It adds `updates.url` (`https://u.expo.dev/<projectId>`) to `app.json`. `runtimeVersion` is already set (`appVersion` policy); if it asks to change it, keep `appVersion`.
- Commit the `app.json` change (`chore(eas): project id and updates url`), or tell Claude to.

**4. Store the Supabase values in EAS**
Copy the values from your local `.env`:
```
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_URL --value <url from .env> --environment preview --visibility plaintext
npx eas-cli@latest env:set --name EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY --value <key from .env> --environment preview --visibility plaintext
```
- Use `plaintext` or `sensitive`, **not** `secret`: `EXPO_PUBLIC_` values are bundled into the app and must be readable at build time. They're public anyway.
- Never add the service role / secret key here.
- Check with `npx eas-cli@latest env:list --environment preview`.

**5. Build the APK**
```
npx eas-cli@latest build --profile preview --platform android
```
- The first time, let EAS generate the Android keystore (answer yes). EAS keeps it; always build from this same EAS project so new APKs install over old ones.
- When it finishes (10–20 min), open the link or scan the QR code on your phone and install. Android asks to allow installs from the browser once.

**6. Check the build on your phone**
- The launcher shows "Gym Log" with the dumbbell icon; the splash is white (dark in dark mode) with no Expo logo.
- Log in, start a workout, log a set, lock the phone: the rest notification arrives on time (also closes the rest-timer task above).

**7. Test an update over the air**
- Make a tiny visible JS change (or ask Claude for one), commit it, then:
  ```
  npx eas-cli@latest update --channel preview --environment preview --message "test update"
  ```
- Close the app fully and open it (the update downloads), close and open it again: the change shows.

**8. Friend test** (needs Gmail SMTP + code templates)
- Send the build link to a friend. They install, register with their own email, get the 6-digit code, and log a workout.

### Rules for later

- JS-only change → `eas update` (step 7).
- New native library, plugin, permission, icon or splash change → bump `version` and `android.versionCode` in `app.json`, then build again (step 5).

### Done when

- [ ] `eas init` and `update:configure` done, `app.json` committed
- [ ] Both `EXPO_PUBLIC_SUPABASE_*` variables set for `preview`
- [ ] Preview APK installed on your phone from the link, icon and splash correct
- [ ] An over-the-air update arrived
- [ ] A friend installed the APK, created an account and logged a workout
