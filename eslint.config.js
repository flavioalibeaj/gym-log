// https://docs.expo.dev/guides/using-eslint/
const { defineConfig } = require('eslint/config');
const expoConfig = require('eslint-config-expo/flat');

module.exports = defineConfig([
  expoConfig,
  {
    // Edge Functions are Deno code with their own imports (supabase/functions/*/deno.json).
    ignores: ['dist/*', 'supabase/functions/**'],
  },
]);
