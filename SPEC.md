# Gym Log: Product Spec

Read this together with `CLAUDE.md` before building any feature. `CLAUDE.md` says **how** to write code; this file says **what** to build. If something here is unclear or seems wrong, ask before guessing.

## 1. Purpose

A personal gym logging app that replaces notes. It must make it fast to:
- find the right exercise,
- see my own tips for that exercise,
- see what I did last time,
- log today's sets,
- look back at my history and progress.

The most important screen is the **active workout** screen. Every design decision should make logging at the gym fast and reliable, even with bad signal.

The app is for personal use and is shared privately with a few friends on **Android** (installable APK, not published to any store). Each person has their own account. See section 8 for distribution.

## 2. Core rules

1. **History is never rewritten.** Logged workouts store what was actually done, including a copy of names and planned values. Editing, swapping, reverting or deleting anything in a program never changes past logs.
2. **One active program per user.**
3. **Premade content is shared and read-only.** Custom exercises and splits belong to one user and are only visible to that user.
4. **Weights are stored in kg.** They're converted to lb for display only.
5. **Logging works offline.** The workout in progress lives on the device and syncs when there's a connection.
6. **A workout in progress survives the app closing.** Reopening the app offers to resume it.

## 3. Features

### 3.1 Auth (email + 6-digit code)

- **Register:** email + password → Supabase sends a 6-digit code → the user enters the code → account verified and logged in. The user can't log in until verified.
- **Login:** email + password. An unverified account is sent to the code screen, with a "resend code" button.
- **Forgot password:** enter email → 6-digit code is emailed → enter code → set new password → logged in.
  - Always show "If an account exists, we sent a code" so the app doesn't reveal which emails are registered.
  - The same `verify-code` screen handles both flows (`type=signup` or `type=recovery`). After a correct recovery code the user has a session, but stays in "recovery mode" (kept in local storage, so it survives an app restart) and only reaches the app after choosing a new password.
  - Choosing the same password as before is rejected with a field error.
- **Implementation:**
  - Use `supabase.auth.verifyOtp({ email, token, type })`, with `type: 'email'` for sign-up and `type: 'recovery'` for password reset.
  - The Supabase email templates must contain `{{ .Token }}` instead of the link.
  - The old link/deep-link flow has been removed; the app no longer handles auth URLs.
- Resend buttons have a 60s cooldown, matching Supabase's minimum interval between emails per user. The cooldown starts right away when a code was just sent (register, forgot password), but not when an unverified user arrives from login, so they can request a fresh code immediately. Show friendly messages for expired or wrong codes and for rate limits.
- Local development: `supabase/config.jsonc` enables email confirmation and uses `supabase/templates/` (code templates), so the whole flow can be tested with `npx supabase start` and Mailpit (http://127.0.0.1:54324).

**Email sending (custom SMTP):**
- Supabase's built-in email service only delivers to the project's own team members and has very low limits, so friends would never receive their codes. The project must use **custom SMTP**.
- **Current choice: a dedicated Gmail account with an App Password.** It's free, needs no domain, can send to any address, and allows about 500 emails a day, which is plenty for a few users.
  1. Create a Gmail account just for the app, e.g. `gymlog.app@gmail.com`.
  2. Turn on 2-Step Verification, then create an **App Password** (Google Account → Security → App passwords).
  3. Supabase Dashboard → Authentication → Emails → SMTP settings:
     - host `smtp.gmail.com`, port `587`
     - username: the Gmail address; password: the App Password
     - sender name: "Gym Log"
  4. Supabase Dashboard → Authentication → Rate limits: set the email limit to something reasonable, e.g. 30 per hour.
  5. Edit the "Confirm signup" and "Reset password" email templates to show `{{ .Token }}` (the 6-digit code) instead of a link.
- **If the app grows:** buy a domain and switch to a transactional email provider (e.g. Resend or Postmark) with that domain verified, for better deliverability. Only the SMTP settings change, not the code.
- The SMTP password is entered only in the Supabase dashboard. It never goes in the app or the repository.

### 3.2 Settings

| Group | Setting | Default |
|---|---|---|
| Workout | Units: kg / lb | kg |
| Workout | Default rest time | 90s |
| Workout | Weight step for +/- buttons | 2.5 kg / 5 lb |
| Workout | Show RIR field | off |
| Workout | Show set type field | off |
| Workout | Keep screen on during workout | on |
| Workout | Rest timer alert: sound / vibration / both | both |
| Appearance | Theme: light / dark / system | system |
| Account | Change password, change email, log out, delete account | |
| About | App version | |

Settings are stored per user in the `profiles` table, so they follow the account.

**Rules (decided in phase 8, `src/features/profile/`, `src/features/account/`):**
- **Settings tab** (5th tab). Every change is saved as soon as it's tapped (chips and switches, no Save button): it shows right away and is rolled back with a message if saving fails. Settings aren't queued offline: offline the change fails fast with "You're offline. Check your connection and try again."
- **Choices:** default rest 30s–5:00 (30, 45, 60, 75, 90, 120, 150, 180, 240, 300 s); weight step 1 / 1.25 / 2.5 / 5 kg or 2.5 / 5 / 10 lb. The step is stored in the current unit, so changing the unit resets it to 2.5 kg / 5 lb.
- **Default rest time** is the rest time of exercises added to a day (programs and custom splits). Template copies and existing exercises keep their own rest.
- **Theme:** light / dark / system, applied with NativeWind's `colorScheme.set`. Signed out, or before the profile has loaded, the app follows the system. The profile is cached on the phone, so the chosen theme also applies offline after a restart.
- **About** is a row in Settings showing the app version (`version` in `app.json`), not a separate screen.
- **Account** screen (Settings → Account): email, Change password, Change email, Log out, Delete account. Log out moved here from the dashboard and keeps its warning about unsynced or in-progress workouts.
- **Change password:** current password + new password + confirm. The app re-checks the current password by signing in again, then calls `updateUser({ password })`. A wrong current password, or the same password, is shown as a field error.
- **Change email:** new email + password → the password is re-checked → `updateUser({ email })` emails a 6-digit code to the **new** address only ("Secure email change" is off) → `verifyOtp({ type: 'email_change' })`. Resend has the usual 60s cooldown. The email changes only once the code is entered.

### 3.3 Account deletion

Friends have their own accounts, so each user can delete their account and all their data from inside the app. This also matches what both app stores require, if the app is ever published.

**In-app flow:**
1. Settings → Account → Delete account.
2. Explanation screen: "This permanently deletes your account, programs, workouts, notes and custom exercises. This can't be undone."
3. Confirm by re-entering the password (re-authentication).
4. The app calls the `delete-account` Supabase Edge Function.
   - The function checks the caller's JWT, then calls `auth.admin.deleteUser(userId)` with the service role key. That key lives only in the Edge Function, never in the app.
   - All user tables reference `auth.users` with `on delete cascade`, so the data goes with it.
5. The app clears the React Query cache and the local SQLite data, signs out and returns to the login screen.

**Implementation (phase 8):**
- `supabase/functions/delete-account/index.ts` uses `withSupabase({ auth: 'user' })` from `@supabase/server` (JWT check + CORS), with `verify_jwt` on. Body `{ password }`, validated with Zod.
- The password is checked **on the server** by signing in with a fresh anonymous client, so a stolen session alone can't delete an account. Only then does it call `auth.admin.deleteUser` with the admin client from the function's environment.
- Responses: `200 { deleted: true }`, `401 { error: 'invalid_password' }` (shown under the password field), `400 invalid_body`, `500 delete_failed`. The password and token are never logged.
- The screen explains what is deleted (and warns when workouts on the phone haven't synced), asks for the password, and confirms once more in an alert.
- After success the app removes this user's workouts from SQLite (`local_workouts`, including in-progress and unsynced ones) and their recently viewed exercises, then signs out **locally** (`signOut({ scope: 'local' })`, the server session is already gone). That clears the query cache and its saved copy, and the route guard shows the login screen. Other accounts on the same phone keep their data.
- Tests: `supabase/tests/09_account_deletion.test.sql` checks that deleting the auth user removes the rows in every user table (the deferred exercise FKs included) and leaves other users and premade content alone. The function itself was tested end to end on the local stack (`npx supabase functions serve`): no session → 401, wrong password → 401 with nothing deleted, right password → every row and the auth user gone, other user untouched.

**Only needed if the app is published to a store later** (see section 7):
- **Apple (App Store Review Guideline 5.1.1(v)):** in-app deletion, which the flow above already covers.
- **Google Play (User Data policy):** a public web page where users can request deletion without the app installed.
- **Both stores:** a privacy policy.

### 3.4 Muscle groups & exercises

- **Muscle groups** (premade, fixed): Chest, Back, Shoulders, Biceps, Triceps, Forearms, Quads, Hamstrings, Glutes, Calves, Abs.
- **Premade exercises:** each has one primary muscle group, equipment, and a tracking type.
- **Tracking types:**
  - `weight_reps`: weight + reps, e.g. squat
  - `bodyweight_reps`: reps, with optional added weight, e.g. pull-up
  - `assisted_reps`: assistance weight + reps
  - `time`: duration, e.g. plank
  - `distance_time`: distance + duration, for cardio

  The logging screen shows the input fields that match the exercise's tracking type.
- **Cardio:** not in the premade seed for now. None of the fixed muscle groups fit cardio, so `distance_time` exists in the schema but no premade exercise uses it yet.
- **Custom exercises:** the user can create one with a name, muscle group, equipment (one of the equipment values in section 5, or none) and tracking type. Only that user can see it.
  - They can be edited and deleted. Premade exercises can't.
  - **Delete or Archive** (decided in phase 6): the exercise screen shows **Delete** only when nothing uses the exercise, and **Archive** otherwise. It counts as used if any of these is true:
    - a split or program contains it,
    - a logged workout on the server has it (also as the exercise swapped away from), checked with `custom_exercise_in_use`,
    - a workout on this phone has it, in progress or not synced yet.
  - **Delete** (`delete_custom_exercise` RPC) removes it for good, along with its note. As a safety net, the RPC still archives instead if the server finds it in use (e.g. used on another device in the meantime), and the app says so.
  - **Archive** sets `archived_at`: hidden from the library and swaps, while programs and history keep showing it. Its name can be reused.
  - **Archived exercises** (link at the bottom of the library) lists them; opening one offers **Restore**. Restoring fails with a friendly message when an active exercise already has that name.
  - Without a connection the screen can't check, so neither button is available (both need the server anyway).
  - The **tracking type** can't change once the exercise appears in a logged workout, because the old sets would lose their meaning. A database trigger enforces this, and the form shows it as a field error.
  - A custom exercise may have the same name as a premade one. Custom exercises carry a "Custom" badge in the list. Two of your own active exercises can't share a name (case and spaces ignored).
- **Exercise notes:** one long-lived note per user per exercise, e.g. "I prefer high bar over low bar". Works for premade and custom exercises. Shown on the exercise detail screen and at the top of that exercise during a workout. Saving an empty note removes it.
- **Exercise library screen** (Exercises tab):
  - search by name: every word must appear in the name, in any order, ignoring case and punctuation ("pull up" finds "Pull-up"). The whole list is cached, so search and filtering run on the device and work offline.
  - filter by muscle group (chips; "All" clears the filter)
  - "Recently used" section at the top, hidden while searching or filtering. It merges, newest first, up to 8 exercises from:
    - the user's completed workouts (`recent_exercises` RPC), and
    - exercises the user opened recently, stored **on the device** (the last 10 per user, not synced), so the section is useful before any workout is logged.
  - the library grouped by muscle group
  - "New" button. When a search finds nothing, the app offers to create an exercise with that name.
  - tap an exercise → detail: info, notes, history and chart (section 3.9)

### 3.5 Splits (templates)

- **Premade splits** (each defaults to 8 weeks):
  - **Push/Pull/Legs:** 6 days. Push A, Pull A, Legs A, Push B, Pull B, Legs B. Default days Mon–Sat.
  - **Upper/Lower:** 4 days. Upper A, Lower A, Upper B, Lower B. Default days Mon, Tue, Thu, Fri.
  - **Full Body:** 3 days. Full Body A, B, C. Default days Mon, Wed, Fri.
- **Each template exercise has:**
  - an exercise
  - an order
  - sets
  - a rep range (min–max)
  - rest time
  - an optional **set progression**, e.g. weeks 1–3: 3 sets, weeks 4–6: 4 sets, weeks 7+: 5 sets
- **Custom splits:** the user can build their own template (days, exercises, sets, reps, rest). Only that user can see it. Built in phase 4:
  - **New split:** name, optional description, suggested weeks. Then the builder: add, rename, reorder (up/down buttons) and remove days, set a suggested weekday per day (optional), and edit each day's exercises with the same day editor as programs.
  - New exercises in a day start at 3 × 8–12 with the **default rest time** from Settings (90s unless changed); the user adjusts them afterwards.
  - A split needs at least one day before it can be started. In fixed-weekday mode, the start screen asks for a weekday for every day that has none.
  - **Delete split:** programs started from it keep working, but lose their template link, so they can't be reverted anymore.
  - Premade splits are read-only (RLS); the user customizes their program copy instead.
- The exercise lists below have been reviewed by the owner. The seed migration must match them.

#### Premade split contents

**Guidelines for the defaults:**
- Use only basic equipment found in most gyms: barbell, dumbbells, bench, pull-up/dip station, cable stack, and common machines (leg press, leg curl, leg extension, lat pulldown, calf raise). Users with different equipment use **swap**.
- **No conventional deadlift** in any premade split. Erectors and hamstrings are trained with Romanian deadlift, stiff-leg deadlift and back extensions. Conventional deadlift still exists in the library as a swap option.
- **Rest:** 150s for the first, heavy compound lift of each day; 90s for other compounds; 75s for isolation exercises.
- **Set progression:** every isolation exercise gets +1 set from week 4. Compounds stay the same.
- **Compound vs isolation** (decided in phase 2):
  - **Isolation:** lateral raises, triceps pushdown, overhead cable triceps extension, skull crusher, cable chest fly, face pull, rear delt fly, straight-arm pulldown, all curls, leg curls, leg extension, calf raises, hanging leg raise, cable crunch and 45° back extension.
  - **Compound:** everything else, including Hip Thrust and Dips.
  - Every day starts with a compound, so the first exercise always gets 150s.
- Notation: sets × rep range.
- Day names in Full Body are "Full Body A", "Full Body B" and "Full Body C".

**Push / Pull / Legs** (6 days, default Mon–Sat)

| Push A | Pull A | Legs A |
|---|---|---|
| Barbell Bench Press 4×5–8 | Barbell Row 4×6–10 | Back Squat 4×5–8 |
| Overhead Press 3×6–10 | Lat Pulldown 3×8–12 | Romanian Deadlift 3×8–10 |
| Incline Dumbbell Press 3×8–12 | Seated Cable Row 3×10–12 | Leg Press 3×10–12 |
| Cable Lateral Raise 3×12–15 | Face Pull 3×12–15 | Lying Leg Curl 3×10–12 |
| Triceps Pushdown 3×10–15 | Barbell Curl 3×8–12 | Standing Calf Raise 4×10–15 |
| Overhead Cable Triceps Extension 3×10–15 | Hammer Curl 3×10–12 | Hanging Leg Raise 3×10–15 |

| Push B | Pull B | Legs B |
|---|---|---|
| Incline Barbell Bench Press 4×6–10 | Pull-up 4×6–10 | Bulgarian Split Squat 3×8–12 |
| Seated Dumbbell Shoulder Press 3×8–12 | One-Arm Dumbbell Row 3×8–12 | Stiff-Leg Deadlift 3×6–10 |
| Cable Chest Fly 3×12–15 | Straight-Arm Pulldown 3×12–15 | Hip Thrust 3×8–12 |
| Dumbbell Lateral Raise 4×12–20 | Rear Delt Fly 3×12–15 | 45° Back Extension 3×10–15 |
| Dips 3×8–12 | Incline Dumbbell Curl 3×10–12 | Leg Extension 3×12–15 |
| Skull Crusher 3×10–12 | Cable Curl 3×12–15 | Seated Leg Curl 3×10–12 |
| | | Seated Calf Raise 4×12–15 |

**Upper / Lower** (4 days, default Mon, Tue, Thu, Fri)

| Upper A | Lower A | Upper B | Lower B |
|---|---|---|---|
| Barbell Bench Press 4×5–8 | Back Squat 4×5–8 | Incline Dumbbell Press 4×8–12 | Bulgarian Split Squat 3×8–12 |
| Barbell Row 4×6–10 | Romanian Deadlift 3×8–10 | Pull-up 4×6–10 | Stiff-Leg Deadlift 3×6–10 |
| Overhead Press 3×6–10 | Leg Press 3×10–12 | Seated Dumbbell Shoulder Press 3×8–12 | Hip Thrust 3×8–12 |
| Lat Pulldown 3×8–12 | Lying Leg Curl 3×10–12 | Seated Cable Row 3×10–12 | 45° Back Extension 3×10–15 |
| Dumbbell Lateral Raise 3×12–15 | Standing Calf Raise 4×10–15 | Cable Chest Fly 3×12–15 | Leg Extension 3×12–15 |
| Barbell Curl 2×10–12 | Cable Crunch 3×10–15 | Hammer Curl 3×10–12 | Seated Leg Curl 3×10–12 |
| Triceps Pushdown 2×10–15 | | Overhead Cable Triceps Extension 3×10–12 | Seated Calf Raise 4×12–15 |

**Full Body** (3 days, default Mon, Wed, Fri)

| Day A | Day B | Day C |
|---|---|---|
| Back Squat 3×5–8 | Stiff-Leg Deadlift 3×6–10 | Bulgarian Split Squat 3×8–12 |
| Barbell Bench Press 3×5–8 | Overhead Press 3×6–10 | Incline Dumbbell Press 3×8–12 |
| Barbell Row 3×6–10 | Lat Pulldown 3×8–12 | Seated Cable Row 3×10–12 |
| Lying Leg Curl 2×10–12 | Leg Press 3×10–12 | Romanian Deadlift 3×8–10 |
| Dumbbell Lateral Raise 2×12–15 | Barbell Curl 2×10–12 | Face Pull 2×12–15 |
| Triceps Pushdown 2×10–15 | Standing Calf Raise 3×10–15 | Cable Crunch 2×10–15 |

**Exercise library:** besides every exercise above, each muscle group gets enough alternatives (about 6–10) for useful swaps, including machine, dumbbell and bodyweight versions. Examples:
- **Hamstrings/erectors:** Conventional Deadlift, Good Morning, Nordic Curl, Glute-Ham Raise, Single-Leg RDL
- **Quads:** Hack Squat, Front Squat, Goblet Squat, Walking Lunge
- **Back:** Chest-Supported Row, T-Bar Row, Machine Row, Chin-up

### 3.6 Programs (my copy of a split)

Starting a split creates a **program**: the user's own copy that can be changed freely.

- **Start a program:**
  1. Choose a split.
  2. Choose a schedule mode:
     - **Fixed weekdays:** assign each day to a weekday. This is the default, with the template's suggested days. Every day needs its own weekday (no repeats).
     - **Next in sequence:** always do the next day not yet done.
  3. Choose the number of weeks (6 / 8 / 10 / 12 / custom, 1–104).
  4. Choose a start date: **Today / Tomorrow / Next Monday** plus −/+ one-day buttons (not before today). No native date picker, so no extra dependency.
  5. Optional program name (defaults to the split name).
  - If a program is already active, the app asks "End your current program?" first. It's then marked completed.
- **Customize:**
  - swap an exercise (choose from the same muscle group). Sets, reps, rest and progression stay the same.
  - add or remove exercises
  - reorder exercises with up/down buttons (saved through the `reorder_*` RPCs; the new order shows right away and rolls back if saving fails)
  - change sets, rep range and rest
  - edit set progression (a list of "from week N: S sets" steps; before the first step, the exercise's sets apply)
  - rename days
  - change weekdays, the schedule mode and the day order (Schedule screen, `set_program_schedule`)
- **Program notes:** a free-text note on the program, edited together with the program name.
- **Revert to original:** replaces the program's days and exercises with a fresh copy from its template. Before reverting, the app asks: *"Save a copy of your current version first?"* (Save copy & revert / Revert / Cancel). The copy is named "<name> (before revert)". Only shown while the template still exists.
- **Duplicate / saved copies:** any program can be duplicated with a name ("My PPL – SLDL version"). Saved copies are listed under the template (split screen) and on the Saved copies screen (with completed programs), and can be activated later. Activating starts it today.
- **Delete:** saved and completed programs can be deleted after a confirmation. The active program can't (enforced by an RLS policy). Workouts logged with a deleted program stay in history, with their snapshots.
- **Extend:** add weeks (+1 / +2 / +4, up to 104) to a program at any time.
- **End of program:** when the last week is done, the dashboard offers **Extend**, **Finish**, or **Start a new program**.
- Only one active program at a time. Activating another program asks to end the current one.

### 3.7 Dashboard

- **Today's workout:**
  - **Fixed weekdays:** the workout for today's weekday, or "Rest day".
    - If a scheduled workout from earlier this week was missed, show "You missed Pull A on Tuesday", with **Do it now** and **Skip** buttons.
  - **Next in sequence:** the next day not yet done.
- **Program progress:** "Week 3 of 8" plus the program name.
- **Last session:** date, day name, duration, number of sets.
- **Start workout** button. If a workout is already in progress, it says **Resume workout**.
- No active program → a call to action to choose a split.
- **Rules (decided in phase 5, `src/features/dashboard/today.ts`):**
  - **Program week:** week 1 is the 7 days from `start_date`, week 2 the next 7, and so on. "Earlier this week" means earlier in the current program week, so a program started on a Thursday has Thursday–Wednesday weeks. Each weekday occurs once per week.
  - **Done:** a day is done for the week when a completed workout of the program has its `program_day_id` and the same `program_week`. A missed day done later in the week (via **Do it now**) counts too.
  - **Missed** (fixed weekdays only): a day whose weekday falls earlier in the current week, never before `start_date`, that isn't done and wasn't skipped. Each missed day gets its own row, oldest first.
  - **Skip** stores a row in `program_day_skips` (day + program week). It follows the account.
  - **Next in sequence:** the day after the most recent completed workout of the program, by position, wrapping around. If there's none, or that day was deleted, the first day. If that workout was today, the card says "You did Push A today. Up next:".
  - **Before `start_date`:** "Starts <date> · N weeks" plus the first workout. **After the last week** (week > `total_weeks`, both modes): the end-of-program card offers **Extend** (+1 / +2 / +4), **Finish** (marks it completed; it then appears under Saved copies) and **Start a new program** (choose a split).
  - **Last session:** the newest completed workout from any program: date (Today / Yesterday / date), day name, duration and the number of completed sets.
  - Planned sets shown on the dashboard follow the set progression for the current week.
  - **Start workout** / **Do it now** open `workout/new?dayId=…&week=…`, which creates the workout on the device and replaces itself with `workout/<id>`. While a workout is in progress, the today card says **Resume workout** and a **Resume / Discard** banner sits at the top (phase 6).
  - Completed workouts still on the device (not synced yet) count everywhere on the dashboard: done days, next in sequence and last session (`src/features/dashboard/local.ts`).
  - The offline indicator and the unsynced-workouts count sit under the date. Signing out with unsynced or in-progress workouts asks first; they stay on the phone for that account.
  - **Log out** lives in Settings → Account since phase 8 (no longer on the dashboard).

### 3.8 Active workout (most important screen)

- **Start workout:**
  - Creates the workout on the device (local SQLite) with a copy of the planned exercises for this day and week, including set counts from the set progression.
  - Starts the workout timer.
- **Each exercise card shows:**
  - name and the user's exercise note
  - planned sets × rep range
  - **"Last time":** the sets from the most recent completed session of this exercise **in the current program**. If there's none, it shows "First time in this program".
  - set rows pre-filled with last time's weight and reps
- **Logging a set:**
  - Enter weight (in the user's units) and reps, or the fields for the exercise's tracking type.
  - Optional RIR and set type, if enabled in Settings.
  - Optional set note.
  - **Rep markers:** two small toggle buttons next to the reps field, always visible:
    - **F (failed):** "I attempted this rep number and failed it." Entering 10 + F means 9 reps were completed and the 10th failed. Shown as **10f**.
    - **? (unsure):** "I don't remember exactly how many reps I did." The number is a best guess. Shown as **8?**.
    - Both can be on at once, shown as **10f?**.
    - Typing `10f`, `8?` or `10f?` directly in the reps field also works: the letters are stripped and the toggles set.
  - **How markers affect numbers:**
    - Failed sets count as `reps − 1` completed reps for volume, estimated 1RM and charts.
    - Unsure sets are included in charts but drawn as hollow points, and are labeled "unsure" in history.
    - Markers are shown everywhere sets appear: "Last time", workout history and exercise history. When the fields are pre-filled from last time, the markers are **not** copied over.
  - Tap ✓ to complete the set.
  - Add or remove set rows.
- **Rest timer:**
  - Starts automatically when a set is completed, using the exercise's rest time.
  - Buttons: −15s, +15s, skip.
  - Stores the time it **ends**, not a countdown, so it stays correct after the app is backgrounded or killed.
  - Schedules a local notification for the end time. The notification is cancelled if the timer is skipped or changed.
- **Workout timer:** runs from **Start workout** to **End workout**. It's stored as `started_at`, so it's always correct.
- **Swap exercise:**
  - Shows exercises with the same primary muscle group, premade and the user's own, with search.
  - After choosing, the app asks: **Just today** or **Make permanent**.
    - **Just today:** changes only this workout.
    - **Make permanent:** also updates the program.
  - The logged exercise records which exercise it replaced.
- **Skip exercise:** marks it as skipped. It shows as "Skipped" in history.
- **End workout:**
  - Shows a summary: duration, sets, exercises, skipped.
  - Confirm → marks it completed and syncs.
  - Also offers **Discard workout**, with confirmation.
- **Persistence & resume:**
  - Every change is written to SQLite immediately.
  - On app open, if a workout is in progress, a **Resume / Discard** banner is shown.
  - If a workout has been open for more than 4 hours, ask whether the user forgot to end it, and let them set the end time.
- Keep the screen on during a workout, if enabled in Settings.
- **Rules (decided in phase 6, `src/features/workout/session.ts`):**
  - One workout in progress per device. Starting another opens the one in progress.
  - Set rows start from last time per row (row 1 from set 1, and so on; extra rows copy the last set). Only weight, reps, duration and distance are copied: no markers, RIR, set type or note. Added rows copy the row above.
  - "f" needs at least one rep; setting reps below 1 turns it off. Typed markers only ever switch the toggles on.
  - Sets are done in order: in each exercise only the ticked sets and the first unticked one can be edited. Later rows are shown dimmed and can't be typed in, ticked or given a note until the sets before them are ticked.
  - A set can only be ticked once its fields are filled in: weight + reps (`weight_reps`, `assisted_reps`), reps (`bodyweight_reps`, added weight optional), duration (`time`), distance + duration (`distance_time`). Zero counts as entered. Otherwise ✓ outlines the empty fields and says what's missing.
  - Un-ticking a set is allowed, with a **long press** on its ✓, but only while the rest that set started is running. Once that rest is over, skipped, or replaced by another set's tick, the set is locked (its values stay editable). Un-ticking also ends that rest. An exercise without rest time can't be un-ticked. Tapping a done ✓ does nothing, so a double tap can't untick and re-tick a set and restart the rest. Ticking a set of a skipped exercise un-skips it.
  - Rest uses the exercise's rest time. A new completed set replaces a running rest. ±15s changes the end time; a rest that's over is cleared.
  - **Swap:** sets, rep range and rest stay; the rows are pre-filled from the new exercise's last time, and logged sets of the old exercise are removed (the confirmation says so). Swapping back to the planned exercise clears `swapped_from_exercise_id`. **Make permanent** also calls the program swap; if that fails (e.g. offline), today's swap stays and the screen says the program didn't change.
  - **End:** only completed sets are saved. An exercise without a completed set is saved as skipped. The summary's numbers follow the same rule.
  - **Forgot to end:** after 4 hours, a card offers *End at last set (time)*, *End now* or *I'm still going*. No date picker.
  - **Minimize** leaves the workout running; the dashboard resumes it.
  - Rest notifications are scheduled for the end time on a per-alert-setting Android channel (sound / vibration / both), with `delivery: 'alarmClock'` so Android never delays them.
    - `app.json` declares `SCHEDULE_EXACT_ALARM` and `USE_EXACT_ALARM` (granted automatically on Android 13+, on by default on Android 12). If exact alarms are off anyway, the app explains once and opens the system setting; without them, notifications fall back to best effort. The in-app timer is always exact.
    - The `expo-notifications` plugin runs with `enableRemoteNotifications: false`: local notifications only, so iOS needs no push entitlement. iOS delivers scheduled local notifications on time without extra config.
    - `USE_EXACT_ALARM` is fine for a private APK. Google Play only allows it for alarm/calendar apps, so drop it (keep `SCHEDULE_EXACT_ALARM`) if the app is ever published there.
    - Native config: Expo Go ignores these permissions, so exact timing needs a development or preview build.

### 3.9 History

- **Program history:** all programs (active, finished, saved) with dates and the number of workouts.
- **Workout history:** a list by date, filterable by program. Workout detail shows every exercise, set and note, plus skipped and swapped exercises.
- **Exercise history**, from the exercise detail screen:
  - **Chart:** best set per session (heaviest weight, or estimated 1RM using the Epley formula), with toggles for total volume and reps.
  - **Time range:** 1M / 3M / 6M / All.
  - **List below the chart:** every session with all its sets and notes.
- **Rules (decided in phase 7, `src/features/history/`):**
  - **History tab** (4th tab): the workout list (newest first, 25 per page, program filter chips for programs that have workouts) with a **Programs** button. Tapping a program opens the list filtered by it (`history?programId=…`).
  - Only completed workouts are shown. Completed workouts still on the phone (not synced yet) are included everywhere in history, marked **Not synced** in the list, and open from the phone.
  - **Workout detail:** date and start time, program and week, duration, sets and skipped count; per exercise: planned sets × reps, "Swapped from X", **Skipped**, and every set with its markers (10f, 8?), "unsure", RIR, set type and note.
  - **Program history:** active first, then finished, then saved copies. Active and finished show "Started <date> · N weeks"; saved copies show "Saved copy · N weeks". The count is completed workouts, plus unsynced ones on the phone.
  - **Chart values per tracking type** (first one is the default):
    - `weight_reps`: **Est. 1RM** (best set, Epley `w × (1 + reps/30)`, a single rep is the weight itself), **Heaviest**, **Volume** (Σ weight × reps), **Total reps**
    - `bodyweight_reps`: Total reps, Added weight. `assisted_reps`: Total reps, Assistance.
    - `time`: Longest set. `distance_time`: total Distance, Longest set.
  - Failed sets count as `reps − 1` for est. 1RM, volume and reps (a failed single has no est. 1RM). Weight values are shown in the user's unit.
  - **Hollow points:** for best-set values the point is hollow when the set that gave the value is unsure (on a tie a sure set wins); for volume and total reps when any set of the session is unsure. A legend explains it.
  - The chart is drawn with `react-native-svg`: one point per session, x by date, with the highest/lowest value and the first/last date as labels. The time range filters both the chart and the list (default **All**). The list shows 10 sessions at a time (**Show more**); tapping one opens the workout.
  - All reads are plain table selects under the existing RLS, no new RPCs or migrations. History is refreshed after every sync and cached on the phone like the rest of the app.

### 3.10 Offline & sync

- **Active workout:**
  - Stored in local SQLite (`expo-sqlite`): table `local_workouts` in `gymlog.db`, one row per workout with the whole workout as JSON, written on every change and validated with Zod when read. Rows are scoped by user id.
  - All IDs are UUIDs generated on the device, so retries never create duplicates (upsert by id).
  - **Only finished workouts are uploaded** (decided in phase 6). The workout in progress stays on the device; discarded workouts never reach the server.
  - A sync queue (`src/features/workout/sync.ts`) uploads completed workouts with the `sync_workout` RPC, oldest first: on sign-in / app start, when the connection comes back, when the app returns to the foreground, after ending a workout, and from **Sync now**. Network errors keep the workout queued silently; a workout the server refuses keeps its error ("couldn't sync") and is retried on every run. Synced rows are removed on the next app start.
- **Everything else:** read through TanStack Query, with the cache persisted on the device so the app opens and shows the program, exercises and history offline.
  - Phase 6: `PersistQueryClientProvider` with `@tanstack/query-async-storage-persister` on expo-sqlite's async kv-store (`expo-sqlite/kv-store`, key `gymlog:query-cache`), so saving never blocks the screen,, `maxAge` and `gcTime` 7 days, the app version as buster. Sign-out clears it with the query cache.
  - While online, the app prefetches what an offline workout needs: profile settings, exercises, muscle groups, all exercise notes, the active program and its "last time" sets. A program must have been loaded online once before a workout can start offline.
- **Offline changes:** program edits and notes made offline are queued as mutations and sent when back online. If this is too complex for v1, those screens show "You're offline", and only workout logging works offline.
  - **v1 decision (phase 4):** program and split edits aren't queued. A failed save shows "You're offline. Check your connection and try again." Reading uses the query cache.
- Show a small offline indicator and an unsynced-workouts count.

### 3.11 App-wide states & accessibility (decided in phase 9)

- **Shared state views** in `src/components/state-views.tsx`: `LoadingView` (spinner + label, also the accessibility label), `ErrorView` (message + **Try again**), `NotFoundView` (message + **Go back**), `EmptyView` (muted message + optional action) and `InlineError` (mutation errors). Screens use these instead of their own; small inline states inside a card (a note, a chart, a form field) stay inline but always have a label and a retry.
- An offline query that is paused shows "You're offline…" without a retry: it resumes by itself once the connection is back.
- **Root error boundary** (`ErrorBoundary` export in `src/app/_layout.tsx`, `src/components/app-error-boundary.tsx`): a render crash shows "Something went wrong" with **Try again** instead of a red or blank screen. Technical details only in development. Workouts in progress are in SQLite, so nothing logged is lost.
- **Touch targets:** every `Button` size and `Input` is at least 44pt tall. The set row's −/+ buttons reach 44pt with `hitSlop` on their outer side. The F / ? toggles share a 64pt column, so each gets about 40pt (extra hit area only on the outer side, so they never steal each other's taps).
- **Screen readers:** the rest timer only announces "Rest is over", not every second. A `Chip` without `selected` is a plain action (the "+N weeks" chips), so it isn't read as "not selected".
- **Splash & icon:** dumbbell icon, white on `#0A0A0A`. The native splash (white, or `#0A0A0A` in dark mode) stays up until the session is restored, at most 3s, then the "Restoring your session…" screen shows.

## 4. Navigation

```
(auth)        login, register, verify-code, forgot-password, reset-password
(tabs)
  index       Dashboard
  program     Active program, customize, saved copies, choose split, custom splits
              (index, splits/, splits/new, splits/[templateId]/{index,edit,details,start},
               [programId]/{index,edit,schedule,duplicate}, day, slot, pick-exercise, saved)
  exercises   Library, exercise detail (notes, history, chart), new exercise, archived
  history     Workouts list (index, ?programId= filter), workout detail ([workoutId]), programs list (programs)
  settings    Settings with About (index), account, change-password, change-email, delete-account
workout/[id]  Active workout (full screen, outside tabs). id=new&dayId&week starts one.
```

## 5. Database (Supabase / Postgres)

All tables have RLS enabled. "User-owned" means `user_id uuid not null references auth.users on delete cascade` with policies `user_id = auth.uid()`. "Shared + owned" means `user_id` is nullable: rows with `user_id is null` are premade and readable by every authenticated user, and only the owner can read or write their own rows.

### Reference & content

**`profiles`** (user-owned, `id = auth.users.id`; created by a trigger on sign-up)
- `unit` ('kg' | 'lb'), `default_rest_seconds`, `weight_step`, `show_rir`, `show_set_type`, `keep_awake`, `timer_alert`, `theme`, `created_at`, `updated_at`

**`muscle_groups`** (read-only for users)
- `id`, `slug`, `name`, `sort_order`

**`exercises`** (shared + owned)
- `id`, `user_id` (null = premade), `name`, `muscle_group_id`, `equipment`, `tracking_type`, `default_rest_seconds` (null), `archived_at`, `created_at`

**`exercise_notes`** (user-owned, primary key `(user_id, exercise_id)`)
- `note`, `updated_at`

### Templates (splits)

**`split_templates`** (shared + owned)
- `id`, `user_id` (null = premade), `slug`, `name`, `description`, `default_weeks`, `created_at`

**`template_days`**
- `id`, `template_id`, `position`, `name`, `default_weekday` (0–6, null)

**`template_exercises`**
- `id`, `template_day_id`, `exercise_id`, `position`, `sets`, `rep_min`, `rep_max`, `rest_seconds`, `set_progression` (jsonb, e.g. `[{"from_week":1,"sets":3},{"from_week":4,"sets":4}]`, validated by Zod in the app and a check constraint)

### Programs

**`programs`** (user-owned)
- `id`, `template_id` (null if built from scratch), `name`, `status` ('active' | 'saved' | 'completed')
- `schedule_mode` ('fixed_weekdays' | 'sequence'), `total_weeks`, `start_date`, `notes`
- `created_at`, `updated_at`
- Partial unique index on `(user_id) where status = 'active'`, which enforces one active program.

**`program_days`**
- `id`, `program_id`, `position`, `name`, `weekday` (0–6, null)

**`program_exercises`**
- `id`, `program_day_id`, `exercise_id`, `position`, `sets`, `rep_min`, `rep_max`, `rest_seconds`, `set_progression`

**`program_day_skips`** (added in phase 5, `20261202120000_program_day_skips.sql`)
- `id`, `program_day_id` (`on delete cascade`), `program_week` (1–104), `created_at`
- Unique `(program_day_id, program_week)`. RLS through the day's program; select / insert / delete only (no update).
- A missed fixed-weekday day the user chose to **Skip** on the dashboard. Part of the program, not the logs.

### Logs (snapshots, never rewritten)

**`workouts`** (user-owned)
- `id` (uuid from device), `program_id` (null), `program_day_id` (null, `on delete set null`), `day_name` (snapshot), `program_week`
- `status` ('in_progress' | 'completed' | 'discarded'), `started_at`, `ended_at`, `notes` (future), `created_at`

**`workout_exercises`**
- `id`, `workout_id`, `exercise_id`, `exercise_name` (snapshot), `position`
- `status` ('done' | 'skipped'), `swapped_from_exercise_id` (null)
- `planned_sets`, `rep_min`, `rep_max`, `rest_seconds`

**`workout_sets`**
- `id`, `workout_exercise_id`, `set_number`
- `weight_kg` (numeric, null), `reps` (the number as entered, e.g. 10 for "10f"), `duration_seconds`, `distance_m`, `rir` (null), `set_type` ('warmup' | 'working' | 'drop', null), `note` (null)
- `failed_last_rep` (boolean, default false): the "f" marker. Completed reps = `reps − 1`. Check constraint: only allowed when `reps >= 1`.
- `reps_uncertain` (boolean, default false): the "?" marker
- `completed_at`

### Database functions (RPC, run in a transaction)

- `start_program(template_id, schedule_mode, total_weeks, start_date, weekdays)`: copies the template into a new active program.
- `revert_program(program_id)`: deletes the program's days and exercises and copies them again from the template.
- `duplicate_program(program_id, name)`: copies the program as status 'saved'.
- `activate_program(program_id)`: marks the current active program completed and activates this one.
- `delete_custom_exercise(exercise_id)`: returns `'deleted'` or `'archived'` (see section 3.4). Only the caller's own custom exercises.
- `custom_exercise_in_use(exercise_id)`: true when a template, program or workout references the caller's own custom exercise (P0002 otherwise). Decides Delete vs Archive. Added in phase 6 (`20261204120000_exercise_in_use.sql`).
- `recent_exercises(limit)`: `(exercise_id, last_used_at)` from the caller's completed workouts (`done` exercises only), newest first.
- `reorder_program_days(program_id, ids[])`, `reorder_program_exercises(program_day_id, ids[])`, `reorder_template_days(template_id, ids[])`, `reorder_template_exercises(template_day_id, ids[])`: set positions to the array order in one transaction. The array must list every child exactly once (22023). Templates: own only. Added in phase 4 (`20261201120000_program_editing.sql`).
- `set_program_schedule(program_id, schedule_mode, weekdays[])`: one weekday (or null) per day in position order, validated like `start_program`. Added in phase 4.
- `sync_workout(workout jsonb)`: inserts one **completed** workout with its exercises and sets in one transaction. Does nothing if the id already exists, so retries are safe. `program_id` / `program_day_id` that the caller can no longer see (deleted, reverted, or a day of another program) become null. Added in phase 6 (`20261203120000_workout_sync.sql`).
- `program_last_sets(program_id)`: for every exercise done in the program, the completed sets of its most recent completed session there (`done` exercises only). Feeds "Last time". Added in phase 6.

`programs` has separate insert / update / delete policies; the delete policy only allows `status <> 'active'` (phase 4).

Trigger `exercises_lock_tracking_type` rejects a `tracking_type` change on an exercise that has `workout_exercises` rows, with errcode `GL001`. Added in phase 3 (`20261130120000_exercise_library.sql`).

The child tables (`template_days`, `template_exercises`, `program_days`, `program_exercises`, `workout_exercises`, `workout_sets`) have RLS policies that check ownership through their parent row. Add indexes on every foreign key, plus `(user_id, started_at desc)` on `workouts` and `(exercise_id)` on `workout_exercises` for history queries.

### Premade content

Muscle groups, premade exercises and the 3 premade splits are inserted by **migrations** (`supabase/migrations/`), so they reach production. Use fixed UUIDs or slugs so later migrations can update them safely.

Seeded in phase 2 (`20261129120000_premade_exercises.sql`, `20261129120100_premade_splits.sql`). `supabase/tests/02_premade_content.test.sql` checks the seed against section 3.5. The IDs follow this scheme:

| Rows | ID / key |
|---|---|
| Muscle groups | `10000000-0000-0000-0000-0000000000NN` (NN = sort order) and a slug (`chest`, `back`, …, `abs`) |
| Exercises (90) | `20000000-0000-0000-00GG-0000000000NN` (GG = muscle group number) |
| Splits | `30000000-0000-0000-0000-00000000000N` and slugs `ppl`, `upper-lower`, `full-body` |
| Template days | (split slug, position) |
| Template exercises | (split slug, day position, position) |

Equipment values: `barbell`, `dumbbell`, `cable`, `machine`, `bodyweight`, `smith_machine`, `ez_bar`, `plate`.

## 6. Build phases

Build one phase at a time. At the end of each phase, typecheck, lint and test must pass, the app must run on a phone, and the work is committed.

| # | Phase | Done when |
|---|---|---|
| 0 | **Supabase foundation:** Supabase CLI setup, schema migrations, RLS, profile trigger, generated types | Tables exist with RLS, and `src/types/database.types.ts` is generated |
| 1 | **Auth with codes:** Gmail SMTP setup (owner does this in the dashboard), register + verify code, login, unverified handling, forgot/reset password with code, log out | Full auth works on a phone with real emails, including an address outside the Supabase team |
| 2 | **Premade content:** muscle groups, exercise library, PPL / Upper-Lower / Full Body templates | Seed data matches the lists in section 3.5 |
| 3 | **Exercise library:** browse, search, recent, custom exercises, exercise notes | Can find any exercise in a few taps and save a note |
| 4 | **Programs:** choose split, schedule mode, weeks, start; customize; notes; revert; duplicate and saved copies; extend; activate; delete saved copies; custom split builder (section 3.5) | All program actions work, and history is untouched by edits |
| 5 | **Dashboard:** today's workout, week X of Y, last session, start/resume, missed-day handling, end-of-program prompt | Correct for both schedule modes |
| 6 | **Active workout:** SQLite storage, logging, rep markers (f / ?), last time, swap (today/permanent), skip, set notes, rest timer + notifications, workout timer, resume, end/discard, sync; TanStack Query cache persisted on the device (section 3.10); offline indicator + unsynced-workouts count | A full workout can be logged in airplane mode, app killed mid-workout, resumed, then synced; the program, exercises and history open offline after an app restart; the offline indicator and unsynced count are correct |
| 7 | **History:** programs, workouts, workout detail, exercise history + chart (with rep markers) | Charts show real logged data; failed sets count reps − 1 |
| 8 | **Settings + account deletion:** all settings, `delete-account` Edge Function | Account deletion removes all data, tested end to end |
| 9 | **Polish & sharing:** empty and error states, accessibility, icon/splash, EAS `preview` profile building an APK, EAS Update channel | A friend installs the APK from a link, creates an account and logs a workout |

## 7. Later (not in v1)

- Workout-level notes in the UI (the column already exists)
- Personal records and estimated 1RM highlights
- Suggestions to add weight once the top of the rep range is reached
- Secondary muscle groups per exercise
- Supersets
- Plate calculator
- CSV export
- Body weight tracking
- **Publishing to the stores**, if ever wanted:
  - privacy policy
  - Google Play's public account deletion web page
  - store listings
  - iOS distribution through TestFlight (needs the $99/year Apple Developer Program)
- A custom domain + transactional email provider, if the Gmail SMTP limits are ever reached

## 8. Distribution (Android, private)

- **App identity (phase 9):** name "Gym Log", Android package `com.gymlog.app` (permanent: a different package is a different app).
- **Build:** `eas.json` profile `preview`: `distribution: "internal"`, `android.buildType: "apk"`, `channel: "preview"`, `environment: "preview"`. Run `npx eas-cli@latest build --profile preview --platform android`. EAS returns a download link and QR code.
- **Config values:** `.env` isn't committed, so `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` live in EAS environment variables for the `preview` environment (visibility plain text or sensitive, never secret, since they ship in the app anyway). Builds and updates read them from there.
- **Install:** send the link to friends. On first install, Android asks them to allow installs from that source (browser or file manager).
- **Updates:**
  - JavaScript/UI changes are shipped with **EAS Update**: `npx eas-cli@latest update --channel preview --environment preview --message "<what changed>"`. Installed apps download it in the background on launch and use it from the next launch, with no reinstall.
  - `runtimeVersion` uses the `appVersion` policy: an update only reaches APKs built with the same `version` in `app.json`.
  - Changes that add or upgrade native libraries, or change native config (`app.json` plugins, permissions, icon, splash), need a new APK: **bump `version`** (e.g. 1.0.0 → 1.1.0) and `android.versionCode`, then build. Forgetting the bump would send a JS update to APKs that lack the native code. Friends install the new APK over the old one, and their data is kept because it lives in Supabase and the app's storage.
- **Signing:** EAS manages the Android keystore. Always build with the same EAS project so new APKs install over old ones.
- **Accounts:** every friend registers with their own email. Data is separated by RLS.
- **Supabase free plan:** projects are paused after about a week with no activity. If that happens, restore the project from the Supabase dashboard.
