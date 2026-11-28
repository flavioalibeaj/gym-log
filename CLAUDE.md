# Project Guidelines

Read this file before writing any code. Follow these rules unless the user explicitly says otherwise. If a rule conflicts with existing code, follow the existing pattern and point out the conflict.

## Stack

- **React Native + Expo** (managed workflow, Expo Router for navigation)
- **TypeScript** in strict mode. No `any`; use `unknown` and narrow it.
- **Supabase** for auth, database, storage, and edge functions (`@supabase/supabase-js` v2)
- **TanStack Query** (`@tanstack/react-query` v5) for all server state
- **React Hook Form** + **Zod** (`@hookform/resolvers/zod`) for all forms and validation
- **NativeWind** + **Tailwind CSS** for all styling (`className` on React Native components)

## Commands

- Install a package: `npx expo install <pkg>`. Never plain `npm install` for native/Expo packages, so versions stay compatible with the SDK.
- Start: `npx expo start`
- Type check: `npx tsc --noEmit`
- Lint: `npx expo lint`
- Test: `npm test` (jest-expo + React Native Testing Library)
- Health check after dependency changes: `npx expo-doctor`

Supabase CLI (v3, already linked to the project). It targets the **local** stack by default, so pass `--remote` to act on the linked project:

- Local stack (needs Docker Desktop running): `npx supabase start` / `npx supabase stop`
- Apply all migrations locally from scratch: `npx supabase db reset`
- Database tests (pgTAP, `supabase/tests/`): `npx supabase test db`
- Database lint: `npx supabase db lint --level warning` (add `--remote` for the linked project)
- Push migrations to the linked project: `npx supabase db push --remote` (production, so confirm first)
- Regenerate DB types (run from Bash, not PowerShell, so the file isn't written as UTF-16): `npx supabase gen types typescript --remote --schema public > src/types/database.types.ts`

Run type check and lint before saying a task is done. After schema changes, also run `npx supabase db reset` and `npx supabase test db`.

## Folder structure

```
src/
  app/                    Expo Router routes only (screens + layouts). Keep thin.
    _layout.tsx           Root layout: providers, global.css import, route protection
    (auth)/               Unauthenticated routes
    (tabs)/               Authenticated routes (tab navigator)
  components/             Reusable components
    ui/                   Base UI primitives (button, card, input, text, ...)
  features/<feature>/     Feature code: api.ts, queries.ts, schemas.ts,
                          components/, hooks/, providers/, __tests__/, test-utils.tsx
  lib/
    supabase.ts           The single Supabase client
    queryClient.ts        The single QueryClient
    utils.ts              cn() helper
    theme.ts              Navigation theme
  hooks/                  Shared hooks
  constants/              Shared constants
  types/database.types.ts Generated Supabase types (never edit by hand)
  global.css              Tailwind directives + CSS variables for theme tokens
supabase/
  migrations/             Schema migrations (the only way to change the schema)
  tests/                  pgTAP database tests
```

- Route files in `src/app/` render screens and wire things together. Business logic, data fetching, and validation live in `src/features/`.
- Use the `@/` path alias for imports from `src/` (and `@/assets/*` for `assets/`).

## Supabase

- Create **one** client in `src/lib/supabase.ts`, typed with the generated `Database` type from `@/types/database.types`: `createClient<Database>(url, publishableKey, {...})`.
- Read config from `process.env.EXPO_PUBLIC_SUPABASE_URL` and `process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (see `.env.example`).
- **Never** put the service role key, secret key or any other secret in the app. Anything in `EXPO_PUBLIC_*` ships to users. Secret operations go in Supabase Edge Functions.
- Auth config: `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: false`, `flowType: 'pkce'`, with `expo-sqlite`'s localStorage (`import 'expo-sqlite/localStorage/install'`, then `globalThis.localStorage`) as `storage`.
- An `AppState` listener in `src/features/auth/providers/AuthProvider.tsx` calls `authService.startAutoRefresh()` when the app is active and `stopAutoRefresh()` when it is backgrounded. Don't add a second one.
- Rely on **Row Level Security** for authorization. Every new table must have RLS enabled with policies. Never assume client-side checks protect data.
- Always handle the `{ data, error }` result: if `error` exists, **throw it** so TanStack Query can catch it. Never silently ignore errors.
- Select only the columns you need. Avoid `select('*')` in production code.
- Schema changes go through **new** migrations in `supabase/migrations/`. Never edit a migration that has already been pushed. Regenerate types after every schema change.
- Components never call `supabase` directly. All calls go through functions in `src/features/<feature>/api.ts`.

### Database conventions (follow the existing migrations)

- Policies are `to authenticated` and use `(select auth.uid())`. `anon` has no table access.
- **Table privileges are explicit.** Default privileges don't grant tables to `anon`/`authenticated` (hosted Supabase doesn't, and `20261130130000_table_grants.sql` makes local match). Every new table needs `grant select[, insert, update, delete] on ... to authenticated` matching its policies, or the API returns 42501 even when a policy allows the row. Never grant `truncate`, `references` or `trigger`. `supabase/tests/04_table_grants.test.sql` fails if a public table has no grant.
- Ownership patterns: user-owned tables have `user_id ... default auth.uid() references auth.users on delete cascade`. Shared + owned tables use `user_id is null` for premade rows. Child tables check ownership through their parent row with `exists (...)`.
- Write policies that reference an exercise also check `private.can_use_exercise(...)`, so users can't point at another user's custom exercise.
- Helper functions go in the `private` schema (not exposed by the API). RPCs in `public` are `security invoker` with `set search_path = ''`, and execute is granted to `authenticated` only.
- Use Postgres enums for fixed value sets, so generated types are string unions.
- FKs to `exercises` are `deferrable initially deferred` (NO ACTION): history blocks hard deletes, but account deletion still cascades.
- Add pgTAP tests in `supabase/tests/` for new tables, policies and RPCs.

## TanStack Query

- All server data goes through TanStack Query. Never fetch in `useEffect` + `useState`.
- Don't copy server data into local state or a global store. The query cache is the source of truth.
- Define query keys with a **key factory** per feature:
  ```ts
  export const todoKeys = {
    all: ["todos"] as const,
    lists: () => [...todoKeys.all, "list"] as const,
    list: (filters: TodoFilters) => [...todoKeys.lists(), filters] as const,
    detail: (id: string) => [...todoKeys.all, "detail", id] as const,
  };
  ```
- Use `queryOptions()` to define reusable queries, and wrap them in custom hooks (`useTodos`, `useTodo(id)`) in `queries.ts`.
- Mutations live in custom hooks (`useCreateTodo`). In `onSuccess`, invalidate or update the affected keys. Use optimistic updates only where the UX clearly benefits, and always roll back in `onError`.
- Include every variable the query depends on in its key.
- Use `enabled` for dependent queries, e.g. `enabled: !!userId`.
- React Native setup (in `src/lib/queryClient.ts` / root layout):
  - `focusManager` wired to `AppState` so queries refetch when the app returns to the foreground.
  - `onlineManager` wired to network state (`expo-network` or `@react-native-community/netinfo`).
  - Set a sensible default `staleTime` (e.g. 30–60s) instead of `0` everywhere.
- Clear the query cache (`queryClient.clear()`) on sign-out (done in `AuthProvider`).
- Always render loading, error, and empty states. Use `isPending` / `isError` (v5 naming).

## Forms: React Hook Form + Zod

- Every form has a Zod schema in `src/features/<feature>/schemas.ts`. Derive types from it: `type FormValues = z.infer<typeof schema>`. Never write the type separately.
- `useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: {...} })`. Always provide `defaultValues`.
- React Native inputs aren't native HTML inputs, so use `Controller` (or a reusable `ControlledTextInput` component built on `useController`). Never use `register`.
- Show field errors from `formState.errors` under each field. Disable the submit button and show a spinner while `isSubmitting` or while the mutation is pending.
- On submit, call a TanStack Query mutation. Map server errors back to fields with `setError` where possible, otherwise show a general error message.
- Reuse the same Zod schemas to validate untrusted data (e.g. Edge Function inputs, deep-link params).
- Keep error messages user-friendly, set in the schema: `z.string().email('Enter a valid email')`.

## Styling: NativeWind + Tailwind CSS

- Style everything with Tailwind classes via `className`. Don't use `StyleSheet.create` or inline `style` objects, except for values Tailwind can't express (e.g. dynamic values from animations or measured layout).
- The project uses **NativeWind v4 + Tailwind CSS v3**, configured in `tailwind.config.js`. Don't add NativeWind v5 / Tailwind v4 CSS-first config.
- Required setup (don't remove): `src/global.css` with the Tailwind directives, imported once in `src/app/_layout.tsx`; `withNativeWind(config, { input: './src/global.css' })` in `metro.config.js`; the NativeWind preset in `tailwind.config.js` and `jsxImportSource: 'nativewind'` + `nativewind/babel` in `babel.config.js`; `nativewind-env.d.ts` for `className` types.
- The Tailwind `content` path is `./src/**/*.{js,jsx,ts,tsx}`, which covers routes too. Keep all styled code under `src/`, or classes won't be generated.
- Colors are **theme tokens** (`bg-background`, `text-foreground`, `bg-primary`, `text-muted-foreground`, ...) backed by CSS variables in `src/global.css` and mapped in `tailwind.config.js`. Add new tokens there. Don't hard-code hex values or use arbitrary values like `bg-[#3b82f6]` when a token exists or should exist.
- Dark mode uses `darkMode: 'class'` with `dark:` variants. Use the `useColorScheme` hook from `@/hooks/use-color-scheme` when logic needs the current scheme.
- Combine conditional classes with a `cn()` helper (`clsx` + `tailwind-merge`) in `src/lib/utils.ts`. Don't build class strings with template-literal concatenation of fragments, since Tailwind can't detect dynamically constructed class names. Always write full class names (`bg-red-500`, not `` `bg-${color}-500` ``).
- Reusable components accept a `className` prop and merge it with `cn()` so callers can extend styles.
- For component variants (size, intent), use a variant map or `class-variance-authority` rather than long ternary chains.
- Remember React Native differences: no CSS cascade (text styles don't inherit from a parent `View`, so put text classes on `Text`), flexbox defaults to `flex-col`, and some web-only utilities (e.g. `grid`, many `hover:` styles) don't apply on native.
- Third-party components that don't accept `className` need `cssInterop` / `remapProps` (NativeWind v4) or their own `style` prop.

## React Native & UI

- Functional components and hooks only. Named exports, except route files in `src/app/`, which must `export default` their screen or layout (Expo Router requires it).
- Use `FlatList` / `FlashList` for lists, never `.map()` inside a `ScrollView` for long or unbounded data. Provide `keyExtractor`.
- Respect safe areas (`react-native-safe-area-context`) and handle the keyboard on form screens (`KeyboardAvoidingView` or a keyboard-aware scroll view).
- Use `expo-image` for images.
- Accessibility: add `accessibilityLabel` / `accessibilityRole` to interactive elements; keep touch targets at least 44×44.
- Test on both iOS and Android. Use `Platform.select` only when behavior must actually differ.
- Avoid inline anonymous objects/functions in hot list items; memoize only when there's a measured need.
- Authenticated routes are protected in the root `src/app/_layout.tsx` with `Stack.Protected` guards driven by `useAuth()`. New authenticated route groups go inside the guarded group, not behind their own redirect logic.

## Error handling & security

- Never log tokens, passwords, or personal data.
- Show friendly messages to users; log technical details only in development.
- Validate all input on the server too (RLS policies, database constraints, Edge Functions). Client validation is for UX only.
- Store sensitive values with `expo-secure-store`, not AsyncStorage.

## Testing

- Test hooks and components with React Native Testing Library. Query by role/text, not test IDs, where possible.
- Mock the Supabase API layer (`api.ts`, e.g. `jest.spyOn(authService, ...)`), not TanStack Query. Stub the client itself with `jest.mock('@/lib/supabase', () => ({ supabase: {} }))`.
- Wrap tests in a fresh `QueryClient` with `retry: false`. Use the feature's `test-utils.tsx` helpers (`createTestQueryClient`, `createWrapper`) where they exist.
- Test files live in `src/features/<feature>/__tests__/`. Database behavior is tested with pgTAP in `supabase/tests/`.
- Add or update tests for every behavior change.

## Workflow

1. Before coding, read related files and follow existing patterns in the codebase.
2. For anything non-trivial, briefly outline the plan first.
3. Keep changes small and focused. Don't refactor unrelated code.
4. Don't add new dependencies without asking first.
5. When done: run `npx tsc --noEmit` and lint, and summarize what changed and anything left unverified.

## Don't

- Don't edit `src/types/database.types.ts` by hand.
- Don't edit migrations that have already been pushed to the remote project.
- Don't use `useEffect` for data fetching.
- Don't call `supabase` directly in components.
- Don't use `any` or `// @ts-ignore` (use `// @ts-expect-error` with a reason if truly unavoidable).
- Don't commit `.env` files or secrets.
- Don't eject or add native config without asking. Prefer Expo config plugins.
