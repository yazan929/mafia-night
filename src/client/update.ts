// "A new version is ready": open phones check /version.json now and then (on load, every
// minute, and whenever the phone comes back to the page), and offer a Refresh button when the
// site has been updated since this page loaded. Refreshing mid-game is safe: the phone
// reconnects to the same seat.
import { useEffect, useState } from 'preact/hooks';

let ready = false;
const subs = new Set<() => void>();
let checking = false;

async function check() {
  if (ready || checking || __BUILD_ID__ === 'dev' || document.visibilityState === 'hidden') return;
  checking = true;
  try {
    const r = await fetch(`/version.json?t=${Date.now()}`, { cache: 'no-store' });
    if (r.ok) {
      const { build } = (await r.json()) as { build?: string };
      if (build && build !== __BUILD_ID__) {
        ready = true;
        subs.forEach((f) => f());
      }
    }
  } catch {
    /* offline: try again later */
  }
  checking = false;
}

export function initUpdateCheck() {
  setTimeout(check, 5000);
  setInterval(check, 60_000);
  document.addEventListener('visibilitychange', () => void check());
  window.addEventListener('online', () => void check());
  window.addEventListener('focus', () => void check());
}

export function useUpdateReady(): boolean {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return ready;
}
