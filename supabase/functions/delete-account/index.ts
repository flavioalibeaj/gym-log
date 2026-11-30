// delete-account (SPEC 3.3): permanently deletes the caller's account.
//
// 1. `withSupabase({ auth: 'user' })` validates the caller's JWT (and handles CORS).
// 2. The password in the body is checked against the account (re-authentication),
//    so a stolen session alone can't delete an account.
// 3. `auth.admin.deleteUser` removes the auth user. Every user table references
//    `auth.users` with `on delete cascade`, so all their data goes with it.
//
// The service role / secret key only exists here, in the function's environment.
// Never log the password or the token.

import '@supabase/functions-js/edge-runtime.d.ts';
import { withSupabase } from '@supabase/server';
import { createContextClient } from '@supabase/server/core';
import { z } from 'zod';

// Mirrors deleteAccountSchema in src/features/account/schemas.ts.
const bodySchema = z.object({
  password: z.string().min(1).max(72),
});

type ErrorCode = 'method_not_allowed' | 'invalid_body' | 'invalid_password' | 'delete_failed';

function fail(code: ErrorCode, status: number) {
  return Response.json({ error: code }, { status });
}

export default {
  fetch: withSupabase({ auth: 'user' }, async (req, ctx) => {
    if (req.method !== 'POST') return fail('method_not_allowed', 405);

    const userId = ctx.userClaims?.id;
    const email = ctx.userClaims?.email;
    if (!userId || !email) return fail('invalid_password', 401);

    let body: unknown;
    try {
      body = await req.json();
    } catch {
      return fail('invalid_body', 400);
    }
    const parsed = bodySchema.safeParse(body);
    if (!parsed.success) return fail('invalid_body', 400);

    // A fresh anonymous client: signing in here doesn't touch the caller's session.
    const { data: signIn, error: signInError } = await createContextClient().auth.signInWithPassword(
      { email, password: parsed.data.password }
    );
    if (signInError || signIn.user?.id !== userId) return fail('invalid_password', 401);

    const { error: deleteError } = await ctx.supabaseAdmin.auth.admin.deleteUser(userId);
    if (deleteError) {
      console.error('[delete-account] deleteUser failed', { status: deleteError.status });
      return fail('delete_failed', 500);
    }

    return Response.json({ deleted: true });
  }),
};
