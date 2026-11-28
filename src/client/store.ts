// App state + the WebSocket connection. The connection is built to survive phones
// sleeping, tab switching and flaky Wi-Fi: it pings, notices silence, and reconnects
// with the saved player ID so the server hands back the exact same seat.
import { useEffect, useRef, useState } from 'preact/hooks';
import type { ClientMsg, ServerMsg, View } from '../shared/types';
import { deviceName } from './device';
import { t } from './i18n';
import { onView, ringNow } from './sound';

export type Screen = 'home' | 'join' | 'connecting' | 'pending' | 'room' | 'gone';

export interface AppState {
  screen: Screen;
  code: string | null;
  view: View | null;
  status: 'open' | 'connecting' | 'offline';
  /** serverTime - clientTime, for accurate timers */
  offset: number;
  toast: { text: string; id: number } | null;
  goneReason: string | null;
  joinError: string | null;
  /** When the host last rang this phone (local time), to flash it on screen. */
  ringAt: number | null;
}

let state: AppState = {
  screen: 'home',
  code: null,
  view: null,
  status: 'connecting',
  offset: 0,
  toast: null,
  goneReason: null,
  joinError: null,
  ringAt: null,
};
const subs = new Set<() => void>();

export const getState = () => state;
export function setState(patch: Partial<AppState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export function useApp(): AppState {
  const [, setTick] = useState(0);
  const rendered = useRef(state);
  rendered.current = state;
  useEffect(() => {
    const f = () => setTick((x) => x + 1);
    subs.add(f);
    // An update may have landed between this render and the subscription (e.g. the
    // server's first snapshot right after a reload). Catch up instead of missing it.
    if (rendered.current !== state) f();
    return () => {
      subs.delete(f);
    };
  }, []);
  return state;
}

/** Shows a short message. English text is translated here (server messages included). */
export function toast(text: string) {
  text = t(text);
  const id = Date.now() + Math.random();
  setState({ toast: { text, id } });
  setTimeout(() => {
    if (getState().toast?.id === id) setState({ toast: null });
  }, 2800);
}

/* ---------- saved identity (per room) ---------- */

// ?slot=2 lets you open several players in one browser while testing.
const SLOT = new URLSearchParams(location.search).get('slot') || '';
const idKey = (code: string) => `mafia.id.${code}${SLOT ? '.' + SLOT : ''}`;
interface Ident {
  pid: string;
  tok: string;
}

function loadIdent(code: string): Ident | null {
  try {
    const raw = localStorage.getItem(idKey(code)) ?? sessionStorage.getItem(idKey(code));
    return raw ? (JSON.parse(raw) as Ident) : null;
  } catch {
    return null;
  }
}
function saveIdent(code: string, id: Ident) {
  const raw = JSON.stringify(id);
  try {
    localStorage.setItem(idKey(code), raw);
  } catch {
    /* private mode */
  }
  try {
    sessionStorage.setItem(idKey(code), raw);
  } catch {
    /* ignore */
  }
}
function clearIdent(code: string) {
  try {
    localStorage.removeItem(idKey(code));
    sessionStorage.removeItem(idKey(code));
  } catch {
    /* ignore */
  }
}
export function lastName(): string {
  try {
    return localStorage.getItem('mafia.name' + SLOT) || '';
  } catch {
    return '';
  }
}
export function saveName(n: string) {
  try {
    localStorage.setItem('mafia.name' + SLOT, n);
  } catch {
    /* ignore */
  }
}

/* ---------- connection ---------- */

const BACKOFF = [250, 600, 1200, 2500, 4000];

// Clock offset to the server, NTP style: the round trip with the least delay wins.
const samples: { rtt: number; off: number }[] = [];
function addSample(c: number, server: number) {
  const now = Date.now();
  samples.push({ rtt: now - c, off: server - (c + now) / 2 });
  if (samples.length > 12) samples.shift();
  const best = samples.reduce((a, b) => (b.rtt < a.rtt ? b : a));
  setState({ offset: Math.round(best.off) });
}

class Conn {
  private ws: WebSocket | null = null;
  private lastMsg = 0;
  private openedAt = 0;
  private retries = 0;
  private retryT = 0;
  private beatT = 0;
  private beats = 0;
  private stopped = false;
  /** The socket this phone last described itself on (the host sees the device name). */
  private described: WebSocket | null = null;
  leaving = false;

  constructor(
    readonly code: string,
    private joinName: string | null,
  ) {}

  start() {
    this.open();
    this.beatT = window.setInterval(this.beat, 5000);
    document.addEventListener('visibilitychange', this.wake);
    window.addEventListener('focus', this.wake);
    window.addEventListener('online', this.wake);
    window.addEventListener('pageshow', this.wake);
  }

  stop() {
    this.stopped = true;
    clearInterval(this.beatT);
    clearTimeout(this.retryT);
    document.removeEventListener('visibilitychange', this.wake);
    window.removeEventListener('focus', this.wake);
    window.removeEventListener('online', this.wake);
    window.removeEventListener('pageshow', this.wake);
    const ws = this.ws;
    this.ws = null;
    if (ws) {
      ws.onclose = ws.onmessage = ws.onopen = null;
      try {
        ws.close();
      } catch {
        /* ignore */
      }
    }
  }

  private open = () => {
    if (this.stopped) return;
    clearTimeout(this.retryT);
    const old = this.ws;
    if (old) {
      old.onclose = old.onmessage = old.onopen = null;
      try {
        old.close();
      } catch {
        /* ignore */
      }
    }
    setState({ status: 'connecting' });
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/api/room/${this.code}/ws`);
    this.ws = ws;
    this.openedAt = Date.now();
    ws.onopen = () => {
      this.retries = 0;
      this.lastMsg = Date.now();
      this.auth();
      for (let i = 0; i < 4; i++) setTimeout(() => this.ws === ws && this.raw({ t: 'time', c: Date.now() }), 150 + i * 350);
    };
    ws.onmessage = (e) => {
      this.lastMsg = Date.now();
      if (e.data === 'pong') return;
      let m: ServerMsg;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      this.handle(m);
    };
    ws.onclose = () => {
      if (this.ws !== ws) return;
      this.ws = null;
      setState({ status: 'offline' });
      if (this.stopped) return;
      const d = BACKOFF[Math.min(this.retries++, BACKOFF.length - 1)];
      this.retryT = window.setTimeout(this.open, d);
    };
  };

  private auth() {
    const id = loadIdent(this.code);
    if (id) this.raw({ t: 'hello', pid: id.pid, tok: id.tok });
    else if (this.joinName) this.raw({ t: 'join', name: this.joinName });
    else setState({ screen: 'join', status: 'open' });
  }

  join(name: string) {
    this.joinName = name;
    if (this.ws?.readyState === 1) this.raw({ t: 'join', name });
    else this.open();
  }

  private handle(m: ServerMsg) {
    switch (m.t) {
      case 'state': {
        const offset = samples.length ? getState().offset : m.v.serverNow - Date.now();
        setState({ view: m.v, offset, screen: 'room', status: 'open', joinError: null });
        onView(m.v, offset);
        const ws = this.ws;
        if (ws && this.described !== ws) {
          this.described = ws;
          void deviceName().then((name) => this.ws === ws && this.raw({ t: 'device', name }));
        }
        break;
      }
      case 'ring':
        ringNow();
        setState({ ringAt: Date.now() });
        break;
      case 'info':
        toast(m.msg);
        break;
      case 'time':
        addSample(m.c, m.s);
        break;
      case 'welcome':
        saveIdent(this.code, { pid: m.pid, tok: m.tok });
        this.joinName = null;
        setState({ status: 'open' });
        break;
      case 'pending':
        setState({ screen: 'pending', status: 'open' });
        break;
      case 'denied':
        this.joinName = null;
        setState({ screen: 'join', status: 'open', joinError: 'The host declined your request.' });
        break;
      case 'auth_failed':
        clearIdent(this.code);
        if (this.joinName) this.raw({ t: 'join', name: this.joinName });
        else setState({ screen: 'join', status: 'open', view: null });
        break;
      case 'no_room':
        this.stop();
        setState({ screen: 'gone', goneReason: "This room doesn't exist (or it expired).", view: null });
        break;
      case 'kicked':
        clearIdent(this.code);
        this.stop();
        setState({
          screen: 'gone',
          goneReason: this.leaving ? 'You left the room.' : 'The host removed you from the room.',
          view: null,
        });
        break;
      case 'err':
        if (getState().screen === 'join' || getState().screen === 'pending') {
          setState({ joinError: m.msg, screen: 'join' });
          this.joinName = null;
        } else toast(m.msg);
        break;
    }
  }

  send(m: ClientMsg) {
    if (this.ws?.readyState === 1) this.ws.send(JSON.stringify(m));
    else {
      toast('Reconnecting… try again in a second.');
      this.wake();
    }
  }

  private raw(m: ClientMsg) {
    try {
      this.ws?.send(JSON.stringify(m));
    } catch {
      /* ignore */
    }
  }

  /** Heartbeat: ping every 5s, and treat 16s of silence as a dead connection. */
  private beat = () => {
    const ws = this.ws;
    if (this.stopped || !ws) return;
    if (ws.readyState === 0 && Date.now() - this.openedAt > 8000) return this.open();
    if (ws.readyState !== 1) return;
    if (Date.now() - this.lastMsg > 16000) return this.open();
    if (++this.beats % 6 === 0) this.raw({ t: 'time', c: Date.now() });
    try {
      ws.send('ping');
    } catch {
      /* ignore */
    }
  };

  /** Phone woke up / tab came back: check the socket right away instead of waiting. */
  private wake = () => {
    if (this.stopped || document.visibilityState === 'hidden') return;
    const ws = this.ws;
    if (!ws || ws.readyState > 1) return this.open();
    if (ws.readyState === 1) {
      const t = Date.now();
      try {
        ws.send('ping');
      } catch {
        /* ignore */
      }
      setTimeout(() => {
        if (this.ws === ws && this.lastMsg < t) this.open();
      }, 2000);
    }
  };
}

let conn: Conn | null = null;

export function enterRoom(code: string, name: string | null) {
  conn?.stop();
  conn = new Conn(code, name);
  setState({ code, screen: 'connecting', view: null, goneReason: null, joinError: null });
  conn.start();
}

export const send = (m: ClientMsg) => conn?.send(m);

export function joinWithName(name: string) {
  saveName(name);
  setState({ joinError: null });
  conn?.join(name);
}

export async function createRoom(name: string) {
  const r = await fetch('/api/create', { method: 'POST' });
  if (!r.ok) throw new Error('create failed');
  const { code } = (await r.json()) as { code: string };
  history.pushState(null, '', '/' + code + location.search);
  enterRoom(code, name);
}

export function leaveRoom() {
  if (conn) conn.leaving = true;
  send({ t: 'leave' });
}

export function goHome() {
  conn?.stop();
  conn = null;
  history.pushState(null, '', '/' + location.search);
  setState({ screen: 'home', code: null, view: null, goneReason: null });
}

export function bootFromUrl() {
  const m = location.pathname.match(/^\/([A-Za-z]{4})\/?$/);
  if (m) enterRoom(m[1]!.toUpperCase(), null);
  else {
    conn?.stop();
    conn = null;
    setState({ screen: 'home', code: null, view: null });
  }
}

export const roomUrl = (code: string) => `${location.origin}/${code}`;

// Dev-only: lets scripts/record-demo.mjs read each phone's state. Not in production builds.
if (import.meta.env.DEV) (window as unknown as { __mafia: unknown }).__mafia = { getState };
