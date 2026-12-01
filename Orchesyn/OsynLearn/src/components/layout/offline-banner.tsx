'use client';

import { useEffect, useState } from 'react';
import { WifiOff } from 'lucide-react';

/**
 * Offline practice banner (FUTURE-OPTIONS #5).
 *
 * The app is local-first and the SW precaches every route, so losing the
 * connection loses almost nothing — this banner SAYS so, turning a scary
 * moment (common on BD mobile data) into a product strength. Honesty rules:
 * it names the two things that genuinely need a connection.
 */
export function OfflineBanner() {
  const [offline, setOffline] = useState(false);

  useEffect(() => {
    const sync = () => setOffline(!navigator.onLine);
    sync();
    window.addEventListener('online', sync);
    window.addEventListener('offline', sync);
    return () => {
      window.removeEventListener('online', sync);
      window.removeEventListener('offline', sync);
    };
  }, []);

  if (!offline) return null;
  return (
    <div
      role="status"
      aria-live="polite"
      className="sticky top-0 z-50 flex items-center justify-center gap-2 border-b border-line bg-surface2 px-4 py-2 text-center"
    >
      <WifiOff className="h-3.5 w-3.5 shrink-0 text-brand" aria-hidden />
      <p className="text-xs font-bold text-ink">
        You&apos;re offline — practice still works.
        <span className="ml-1 font-medium text-muted">Speaking drills, SRS and mocks run on-device; AI feedback and sync resume when you reconnect.</span>
      </p>
    </div>
  );
}
