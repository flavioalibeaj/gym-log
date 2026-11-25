import { supabase } from '@/lib/supabase';

export type SupabaseConnectionResult =
  | { ok: true; skipped?: false; message: string }
  | { ok: true; skipped: true; message: string }
  | { ok: false; skipped?: false; message: string };

let connectionCheck: Promise<SupabaseConnectionResult> | undefined;

async function runConnectionCheck(): Promise<SupabaseConnectionResult> {
  if (!__DEV__) {
    return {
      ok: true,
      skipped: true,
      message: 'Connection verification is disabled in production.',
    };
  }

  const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey = process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    return {
      ok: false,
      message: 'Supabase environment variables are missing. Check your local .env file.',
    };
  }

  try {
    // The Auth health endpoint verifies the remote project without requiring a user session or table.
    const response = await fetch(`${supabaseUrl.replace(/\/$/, '')}/auth/v1/health`, {
      headers: {
        apikey: supabasePublishableKey,
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        message: `Supabase responded with HTTP ${response.status}. Check the Project URL and publishable key.`,
      };
    }

    // Accessing auth confirms the singleton client and persistent storage adapter initialized.
    const { error } = await supabase.auth.getSession();

    if (error) {
      return {
        ok: false,
        message: `Supabase initialized, but session storage could not be read: ${error.message}`,
      };
    }

    return {
      ok: true,
      message: 'Supabase client, remote endpoint, and session storage are ready.',
    };
  } catch {
    return {
      ok: false,
      message: 'Unable to reach Supabase. Check the network connection and Project URL.',
    };
  }
}

export function verifySupabaseConnection() {
  connectionCheck ??= runConnectionCheck();
  return connectionCheck;
}
