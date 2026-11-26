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

The app is built so it can be published to the App Store and Google Play later (account deletion, privacy policy), even if it's only used privately at first.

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
- **Implementation:**
  - Use `supabase.auth.verifyOtp({ email, token, type })`, with `type: 'email'` for sign-up and `type: 'recovery'` for password reset.
  - The Supabase email templates must contain `{{ .Token }}` instead of the link.
  - This replaces the current link/deep-link flow in `src/features/auth/api.ts`.
- Resend buttons have a cooldown (e.g. 60s). Show friendly messages for expired or wrong codes and for rate limits.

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
| About | App version, privacy policy link, account deletion info link | |

Settings are stored per user in the `profiles` table, so they follow the account.

### 3.3 Account deletion (iOS + Android)

**Store requirements this must meet:**
- **Apple (App Store Review Guideline 5.1.1(v)):** users must be able to *start* account deletion from inside the app, and it must delete the account and its data, not just deactivate it. It must be easy to find (Settings → Account).
- **Google Play (User Data policy):** the same in-app deletion, **plus** a public web page where users can request deletion without the app installed. Its URL goes in the Play Console Data safety form. The page must say what data is deleted and what, if anything, is kept and for how long.

**In-app flow:**
1. Settings → Account → Delete account.
2. Explanation screen: "This permanently deletes your account, programs, workouts, notes and custom exercises. This can't be undone."
3. Confirm by re-entering the password (re-authentication).
4. The app calls the `delete-account` Supabase Edge Function.
   - The function checks the caller's JWT, then calls `auth.admin.deleteUser(userId)` with the service role key. That key lives only in the Edge Function, never in the app.
   - All user tables reference `auth.users` with `on delete cascade`, so the data goes with it.
5. The app clears the React Query cache and the local SQLite data, signs out and returns to the login screen.

**Web deletion page:**
- A simple static page (e.g. GitHub Pages or a Supabase-hosted page) explaining how to delete in the app, plus a way to request deletion without it, such as a contact email or a small form.
- Requests made this way are handled manually or with the same Edge Function logic.

**Privacy policy:**
- Must state what's stored (email, workout data), why, and how deletion works.
- Required by both stores. Link it in Settings → About.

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
- **Custom exercises:** the user can create one with a name, muscle group, equipment and tracking type. Only that user can see it.
  - Custom exercises are archived rather than hard-deleted when they have history, so the history stays intact.
- **Exercise notes:** one long-lived note per user per exercise, e.g. "I prefer high bar over low bar". Works for premade and custom exercises. Shown on the exercise detail screen and at the top of that exercise during a workout.
- **Exercise library screen:**
  - search by name
  - filter by muscle group
  - "Recently used" section at the top
  - tap an exercise → detail: notes, history, chart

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
- **Custom splits:** the user can build their own template (days, exercises, sets, reps, rest). Only that user can see it.
- The premade exercise choices are drafted in the seed migration and must be reviewed by the owner before release.

### 3.6 Programs (my copy of a split)

Starting a split creates a **program**: the user's own copy that can be changed freely.

- **Start a program:**
  1. Choose a split.
  2. Choose a schedule mode:
     - **Fixed weekdays:** assign each day to a weekday. This is the default, with the template's suggested days.
     - **Next in sequence:** always do the next day not yet done.
  3. Choose the number of weeks (6 / 8 / 10 / 12 / custom).
  4. Choose a start date.
- **Customize:**
  - swap an exercise (choose from the same muscle group)
  - add or remove exercises
  - reorder
  - change sets, rep range and rest
  - edit set progression
  - rename days
  - change weekdays
- **Program notes:** a free-text note on the program.
- **Revert to original:** replaces the program's days and exercises with a fresh copy from its template. Before reverting, the app asks: *"Save a copy of your current version first?"*
- **Duplicate / saved copies:** any program can be duplicated with a name ("My PPL – SLDL version"). Saved copies are listed under the template and can be activated later.
- **Extend:** add weeks to the active program at any time.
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

### 3.9 History

- **Program history:** all programs (active, finished, saved) with dates and the number of workouts.
- **Workout history:** a list by date, filterable by program. Workout detail shows every exercise, set and note, plus skipped and swapped exercises.
- **Exercise history**, from the exercise detail screen:
  - **Chart:** best set per session (heaviest weight, or estimated 1RM using the Epley formula), with toggles for total volume and reps.
  - **Time range:** 1M / 3M / 6M / All.
  - **List below the chart:** every session with all its sets and notes.

### 3.10 Offline & sync

- **Active workout:**
  - Stored in local SQLite (`expo-sqlite`, already installed).
  - All IDs are UUIDs generated on the device, so retries never create duplicates (upsert by id).
  - Synced to Supabase when the workout ends and whenever a connection is available.
  - A sync queue retries failed uploads.
- **Everything else:** read through TanStack Query, with the cache persisted on the device so the app opens and shows the program, exercises and history offline.
- **Offline changes:** program edits and notes made offline are queued as mutations and sent when back online. If this is too complex for v1, those screens show "You're offline", and only workout logging works offline.
- Show a small offline indicator and an unsynced-workouts count.

## 4. Navigation

```
(auth)        login, register, verify-code, forgot-password, reset-password
(tabs)
  index       Dashboard
  program     Active program, customize, saved copies, choose split
  exercises   Library, exercise detail (notes, history, chart), new exercise
  history     Workouts list, workout detail, programs list
  settings    Settings, account, delete account, about
workout/[id]  Active workout (full screen, outside tabs)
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
- `weight_kg` (numeric, null), `reps`, `duration_seconds`, `distance_m`, `rir` (null), `set_type` ('warmup' | 'working' | 'drop' | 'failure', null), `note` (null)
- `completed_at`

### Database functions (RPC, run in a transaction)

- `start_program(template_id, schedule_mode, total_weeks, start_date, weekdays)`: copies the template into a new active program.
- `revert_program(program_id)`: deletes the program's days and exercises and copies them again from the template.
- `duplicate_program(program_id, name)`: copies the program as status 'saved'.
- `activate_program(program_id)`: marks the current active program completed and activates this one.

The child tables (`template_days`, `template_exercises`, `program_days`, `program_exercises`, `workout_exercises`, `workout_sets`) have RLS policies that check ownership through their parent row. Add indexes on every foreign key, plus `(user_id, started_at desc)` on `workouts` and `(exercise_id)` on `workout_exercises` for history queries.

### Premade content

Muscle groups, premade exercises and the 3 premade splits are inserted by **migrations** (`supabase/migrations/`), so they reach production. Use fixed UUIDs or slugs so later migrations can update them safely.

## 6. Build phases

Build one phase at a time. At the end of each phase, typecheck, lint and test must pass, the app must run on a phone, and the work is committed.

| # | Phase | Done when |
|---|---|---|
| 0 | **Supabase foundation:** Supabase CLI setup, schema migrations, RLS, profile trigger, generated types | Tables exist with RLS, and `src/types/database.types.ts` is generated |
| 1 | **Auth with codes:** register + verify code, login, unverified handling, forgot/reset password with code, log out | Full auth works on a phone with real emails |
| 2 | **Premade content:** muscle groups, exercises, PPL / Upper-Lower / Full Body templates | Owner has reviewed the exercise choices |
| 3 | **Exercise library:** browse, search, recent, custom exercises, exercise notes | Can find any exercise in a few taps and save a note |
| 4 | **Programs:** choose split, schedule mode, weeks, start; customize; notes; revert; duplicate and saved copies; extend; activate | All program actions work, and history is untouched by edits |
| 5 | **Dashboard:** today's workout, week X of Y, last session, start/resume, missed-day handling, end-of-program prompt | Correct for both schedule modes |
| 6 | **Active workout:** SQLite storage, logging, last time, swap (today/permanent), skip, set notes, rest timer + notifications, workout timer, resume, end/discard, sync | A full workout can be logged in airplane mode, app killed mid-workout, resumed, then synced |
| 7 | **History:** programs, workouts, workout detail, exercise history + chart | Charts show real logged data |
| 8 | **Settings + account deletion:** all settings, `delete-account` Edge Function, web deletion page, privacy policy | Account deletion removes all data, tested end to end |
| 9 | **Polish & release prep:** empty and error states, accessibility, icons/splash, EAS build profiles, store listings | Builds install on iOS and Android test devices |

## 7. Later (not in v1)

- Workout-level notes in the UI (the column already exists)
- Personal records and estimated 1RM highlights
- Suggestions to add weight once the top of the rep range is reached
- Secondary muscle groups per exercise
- Supersets
- Plate calculator
- CSV export
- Body weight tracking
