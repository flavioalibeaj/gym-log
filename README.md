# Welcome to your Expo app 👋

This is an [Expo](https://expo.dev) project created with [`create-expo-app`](https://www.npmjs.com/package/create-expo-app).

## Get started

1. Install dependencies

   ```bash
   npm install
   ```

2. Start the app

   ```bash
   npx expo start
   ```

In the output, you'll find options to open the app in a

- [development build](https://docs.expo.dev/develop/development-builds/introduction/)
- [Android emulator](https://docs.expo.dev/workflow/android-studio-emulator/)
- [iOS simulator](https://docs.expo.dev/workflow/ios-simulator/)
- [Expo Go](https://expo.dev/go), a limited sandbox for trying out app development with Expo

You can start developing by editing the files inside the **src/app** directory. This project uses [file-based routing](https://docs.expo.dev/router/introduction).

## Supabase configuration

1. Open your Supabase project and select **Connect**.
2. Copy the Project URL and publishable key into a local `.env` file using `.env.example` as the template. Never use a secret or service-role key in the mobile app.
3. Restart Expo after changing environment variables:

   ```bash
   npx expo start --clear
   ```

In development, app startup performs a safe Auth health check and logs a sanitized `[Supabase]` result. It does not require a signed-in user or any application tables. The check is disabled in production.

Once a database schema exists, replace `src/types/database.types.ts` with generated types:

```bash
npx supabase gen types typescript --project-id YOUR_PROJECT_REF --schema public > src/types/database.types.ts
```

### Supabase Auth and deep links

The app uses the `gymlog` custom scheme and these callback routes:

- `gymlog:///verify-email` for email confirmation
- `gymlog:///reset-password` for password recovery

In **Supabase Dashboard → Authentication → URL Configuration**, add this Additional Redirect URL:

```text
gymlog://**
```

Keep email confirmation enabled under the email provider settings if users must verify their
address before signing in. The app uses PKCE, so confirmation and recovery links must be opened on
the same device and app installation that requested them.

Custom-scheme behavior in Expo Go differs from development and production builds. Test email links
with an Android or iOS development build:

```bash
npx eas-cli@latest build --profile development --platform android
npx eas-cli@latest build --profile development --platform ios
```

After installing the build, start Metro with `npx expo start --dev-client`, request a confirmation
or recovery email in the app, and open the received link on that device. Expired and reused links
should show the invalid-link state. Client-side route guards are navigation UX only; protect future
database tables with Supabase Row Level Security policies.

## Get a fresh project

When you're ready, run:

```bash
npm run reset-project
```

This command will move the starter code to the **example** directory and create a blank **src/app** directory where you can start developing.

### Other setup steps

- To set up ESLint for linting, run `npx expo lint`, or follow our guide on ["Using ESLint and Prettier"](https://docs.expo.dev/guides/using-eslint/)
- If you'd like to set up unit testing, follow our guide on ["Unit Testing with Jest"](https://docs.expo.dev/develop/unit-testing/)
- Learn more about the TypeScript setup in this template in our guide on ["Using TypeScript"](https://docs.expo.dev/guides/typescript/)

## Learn more

To learn more about developing your project with Expo, look at the following resources:

- [Expo documentation](https://docs.expo.dev/): Learn fundamentals, or go into advanced topics with our [guides](https://docs.expo.dev/guides).
- [Learn Expo tutorial](https://docs.expo.dev/tutorial/introduction/): Follow a step-by-step tutorial where you'll create a project that runs on Android, iOS, and the web.

## Join the community

Join our community of developers creating universal apps.

- [Expo on GitHub](https://github.com/expo/expo): View our open source platform and contribute.
- [Discord community](https://chat.expo.dev): Chat with Expo users and ask questions.
