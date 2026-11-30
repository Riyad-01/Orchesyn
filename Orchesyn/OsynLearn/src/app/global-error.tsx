'use client';

/**
 * Last-resort boundary — catches crashes in the root layout itself, where no
 * styled shell exists any more. Inline styles only (globals.css may be gone).
 * The error joins the same U6 group store the admin scoreboard reads.
 */
export default function GlobalError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  try {
    // record into U6 error groups without importing app code into a dead tree
    const KEY = 'osyn:obs:errors';
    const raw = window.localStorage.getItem(KEY);
    const groups = raw ? (JSON.parse(raw) as { signature: string; count: number; firstAt: number; lastAt: number; sample: string }[]) : [];
    const signature = `boundary:${(error.message || 'unknown').slice(0, 80)}`;
    const hit = groups.find((g) => g.signature === signature);
    if (hit) { hit.count += 1; hit.lastAt = Date.now(); }
    else groups.unshift({ signature, count: 1, firstAt: Date.now(), lastAt: Date.now(), sample: (error.message || 'unknown').slice(0, 160) });
    window.localStorage.setItem(KEY, JSON.stringify(groups.slice(0, 50)));
  } catch { /* storage may be the thing that broke */ }
  return (
    <html lang="en">
      <body style={{ margin: 0, minHeight: '100vh', display: 'grid', placeItems: 'center', background: '#17152A', color: '#F7F5FF', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ maxWidth: 420, padding: 24, textAlign: 'center' }}>
          <p style={{ fontSize: 40, margin: 0 }} aria-hidden>🧯</p>
          <h1 style={{ fontSize: 20, margin: '12px 0 4px', fontWeight: 800 }}>OsynLearn hit a hard snag</h1>
          <p style={{ fontSize: 14, opacity: 0.75, lineHeight: 1.5 }}>
            Your practice history is safe on this device — nothing is lost. Reload to continue where you left off.
          </p>
          <button
            onClick={() => reset()}
            style={{ marginTop: 16, padding: '12px 24px', borderRadius: 14, border: 0, background: '#7046E8', color: '#fff', fontWeight: 800, fontSize: 14, cursor: 'pointer' }}
          >
            Reload the app
          </button>
          {error.digest && <p style={{ marginTop: 14, fontSize: 11, opacity: 0.45 }}>ref: {error.digest}</p>}
        </div>
      </body>
    </html>
  );
}
