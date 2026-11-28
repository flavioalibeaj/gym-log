import { useEffect, useState } from 'react';

export const RESEND_COOLDOWN_SECONDS = 60;

/**
 * Countdown for "Resend code" buttons. Stores the time the cooldown ends (not a
 * counter), so it stays correct if the JS thread is paused while backgrounded.
 */
export function useResendCooldown(startActive: boolean, seconds = RESEND_COOLDOWN_SECONDS) {
  const [endsAt, setEndsAt] = useState<number | null>(() =>
    startActive ? Date.now() + seconds * 1000 : null
  );
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (endsAt === null) return;

    const interval = setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= endsAt) {
        setEndsAt(null);
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [endsAt]);

  const remainingSeconds = endsAt === null ? 0 : Math.max(0, Math.ceil((endsAt - now) / 1000));

  return {
    remainingSeconds,
    isCoolingDown: remainingSeconds > 0,
    start: () => {
      const current = Date.now();
      setNow(current);
      setEndsAt(current + seconds * 1000);
    },
  };
}
