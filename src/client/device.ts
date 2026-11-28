// A short description of this phone for the host ("Samsung SM-S918B · Chrome",
// "iPhone 393×852 · Safari"), so they can tell whose phone is whose.
// iPhones don't say their model, so the screen size stands in for it.

type UAData = { getHighEntropyValues?: (hints: string[]) => Promise<{ model?: string }> };

function browserName(ua: string): string {
  if (/SamsungBrowser/.test(ua)) return 'Samsung Internet';
  if (/EdgA?\/|EdgiOS/.test(ua)) return 'Edge';
  if (/OPR\/|OPiOS/.test(ua)) return 'Opera';
  if (/FxiOS|Firefox\//.test(ua)) return 'Firefox';
  if (/CriOS|Chrome\//.test(ua)) return 'Chrome';
  if (/Safari\//.test(ua)) return 'Safari';
  return 'browser';
}

function brand(model: string): string {
  if (/^SM-/i.test(model)) return `Samsung ${model}`;
  if (/^Pixel/i.test(model)) return `Google ${model}`;
  return model;
}

let cached: Promise<string> | null = null;
// Dev builds only: ?device=… stands in for the real phone (the demo recorder's phones are all one browser).
const FORCED = import.meta.env.DEV ? new URLSearchParams(location.search).get('device') : null;

export function deviceName(): Promise<string> {
  if (FORCED) return Promise.resolve(FORCED);
  cached ??= (async () => {
    const ua = navigator.userAgent;
    let model = '';
    try {
      const uad = (navigator as unknown as { userAgentData?: UAData }).userAgentData;
      model = (await uad?.getHighEntropyValues?.(['model']))?.model ?? '';
    } catch {
      /* not offered */
    }
    const size = `${Math.min(screen.width, screen.height)}×${Math.max(screen.width, screen.height)}`;
    let dev: string;
    if (/iPhone/.test(ua)) dev = `iPhone ${size}`;
    else if (/iPad/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) dev = `iPad ${size}`;
    else if (/Android/.test(ua)) {
      // Older Android browsers still put the model in the user agent ("Android 13; SM-A536B").
      const fromUa = ua.match(/Android [\d.]+; (?:[a-z]{2}-[a-z]{2}; )?([^;)]+?)(?: Build\/[^;)]*)?[;)]/)?.[1] ?? '';
      const m = model || (fromUa && fromUa !== 'K' ? fromUa : '');
      dev = m ? brand(m) : `Android ${size}`;
    } else if (/Macintosh/.test(ua)) dev = 'Mac';
    else if (/Windows/.test(ua)) dev = 'Windows PC';
    else if (/CrOS/.test(ua)) dev = 'Chromebook';
    else if (/Linux/.test(ua)) dev = 'Linux';
    else dev = 'Unknown device';
    return `${dev} · ${browserName(ua)}`;
  })();
  return cached;
}
