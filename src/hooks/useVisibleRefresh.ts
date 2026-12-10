import { useEffect } from 'react';

export function useVisibleRefresh(refresh: () => Promise<void>, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    let busy = false;
    const reconcile = async () => {
      if (busy || document.visibilityState !== 'visible' || !navigator.onLine) return;
      busy = true;
      try {
        await refresh();
      } finally {
        busy = false;
      }
    };
    const schedule = () => { void reconcile(); };
    const interval = window.setInterval(schedule, 60_000);
    document.addEventListener('visibilitychange', schedule);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', schedule);
    };
  }, [enabled, refresh]);
}
