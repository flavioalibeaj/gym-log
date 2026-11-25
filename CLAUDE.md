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
- Regenerate DB types: `npx supabase gen types typescript --project-id <id> > src/types/database.ts`
- Health check after dependency changes: `npx expo-doctor`

Run type check and lint before saying a task is done.

## Folder structure

```
app/                    Expo Router routes only (screens + layouts). Keep thin.
  (auth)/               Unauthenticated routes
  (app)/                Authenticated routes
src/
  components/           Reusable UI components
  features/<feature>/   Feature code: api.ts, queries.ts, schemas.ts, components/
  lib/
    supabase.ts         The single Supabase client
    queryClient.ts      The single QueryClient
  hooks/                Shared hooks
  types/database.ts     Generated Supabase types (never edit by hand)
```

- Route files in `app/` render screens and wire things together. Business logic, data fetching, and validation live in `src/features/`.
- Use the `@/` path alias for imports from `src/`.

## Supabase

- Create **one** client in `src/lib/supabase.ts`, typed with the generated `Database` type: `createClient<Database>(url, anonKey, {...})`.
- Read config from `process.env.EXPO_PUBLIC_SUPABASE_URL` and `process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY`.
- **Never** put the service role key or any secret in the app. Anything in `EXPO_PUBLIC_*` ships to users. Secret operations go in Supabase Edge Functions.
- Auth config: `persistSession: true`, `autoRefreshToken: true`, `detectSessionInUrl: false`, with AsyncStorage (or a SecureStore-backed adapter for encrypted storage) as `storage`.
- Register an `AppState` listener that calls `supabase.auth.startAutoRefresh()` when the app is active and `stopAutoRefresh()` when it is backgrounded.
- Rely on **Row Level Security** for authorization. Every new table must have RLS enabled with policies. Never assume client-side checks protect data.
- Always handle the `{ data, error }` result: if `error` exists, **throw it** so TanStack Query can catch it. Never silently ignore errors.
- Select only the columns you need. Avoid `select('*')` in production code.
- Schema changes go through migrations in `supabase/migrations/`. Regenerate types after every schema change.
- Components never call `supabase` directly. All calls go through functions in `src/features/<feature>/api.ts`.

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
- Clear the query cache (`queryClient.clear()`) on sign-out.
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
- Check the installed NativeWind version before writing config: NativeWind v4 pairs with Tailwind CSS v3 (`tailwind.config.js`), NativeWind v5 pairs with Tailwind CSS v4 (CSS-first config in `global.css`). Follow the setup that matches; don't mix them.
- Required setup (don't remove): `global.css` with the Tailwind directives, imported once in the root `app/_layout.tsx`; `withNativeWind` in `metro.config.js`; the NativeWind preset/plugin in the Tailwind and Babel config; `nativewind-env.d.ts` for `className` types.
- Make sure the Tailwind `content` paths include `app/**/*` and `src/**/*`, or classes won't be generated.
- Define colors, spacing, fonts, and radii as **theme tokens** in the Tailwind config (e.g. `bg-primary`, `text-muted`). Don't hard-code hex values or use arbitrary values like `bg-[#3b82f6]` when a token exists or should exist.
- Support dark mode with `dark:` variants, using NativeWind's `useColorScheme` when logic needs the current scheme.
- Combine conditional classes with a `cn()` helper (`clsx` + `tailwind-merge`) in `src/lib/utils.ts`. Don't build class strings with template-literal concatenation of fragments, since Tailwind can't detect dynamically constructed class names. Always write full class names (`bg-red-500`, not `` `bg-${color}-500` ``).
- Reusable components accept a `className` prop and merge it with `cn()` so callers can extend styles.
- For component variants (size, intent), use a variant map or `class-variance-authority` rather than long ternary chains.
- Remember React Native differences: no CSS cascade (text styles don't inherit from a parent `View`, so put text classes on `Text`), flexbox defaults to `flex-col`, and some web-only utilities (e.g. `grid`, many `hover:` styles) don't apply on native.
- Third-party components that don't accept `className` need `cssInterop` / `remapProps` (NativeWind v4) or their own `style` prop.

## React Native & UI

- Functional components and hooks only. Named exports.
- Use `FlatList` / `FlashList` for lists, never `.map()` inside a `ScrollView` for long or unbounded data. Provide `keyExtractor`.
- Respect safe areas (`react-native-safe-area-context`) and handle the keyboard on form screens (`KeyboardAvoidingView` or a keyboard-aware scroll view).
- Use `expo-image` for images.
- Accessibility: add `accessibilityLabel` / `accessibilityRole` to interactive elements; keep touch targets at least 44×44.
- Test on both iOS and Android. Use `Platform.select` only when behavior must actually differ.
- Avoid inline anonymous objects/functions in hot list items; memoize only when there's a measured need.
- Protect authenticated routes in the `(app)/_layout.tsx` by redirecting when there's no session.

## Error handling & security

- Never log tokens, passwords, or personal data.
- Show friendly messages to users; log technical details only in development.
- Validate all input on the server too (RLS policies, database constraints, Edge Functions). Client validation is for UX only.
- Store sensitive values with `expo-secure-store`, not AsyncStorage.

## Testing

- Test hooks and components with React Native Testing Library. Query by role/text, not test IDs, where possible.
- Mock the Supabase API layer (`api.ts`), not TanStack Query.
- Wrap tests in a fresh `QueryClient` with `retry: false`.
- Add or update tests for every behavior change.

## Workflow

1. Before coding, read related files and follow existing patterns in the codebase.
2. For anything non-trivial, briefly outline the plan first.
3. Keep changes small and focused. Don't refactor unrelated code.
4. Don't add new dependencies without asking first.
5. When done: run `npx tsc --noEmit` and lint, and summarize what changed and anything left unverified.

## Don't

- Don't edit `src/types/database.ts` by hand.
- Don't use `useEffect` for data fetching.
- Don't call `supabase` directly in components.
- Don't use `any` or `// @ts-ignore` (use `// @ts-expect-error` with a reason if truly unavoidable).
- Don't commit `.env` files or secrets.
- Don't eject or add native config without asking. Prefer Expo config plugins.
