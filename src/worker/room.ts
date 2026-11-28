// One Durable Object per room. It holds the game state, talks to every phone over
// WebSockets (with hibernation, so idle rooms cost nothing) and runs the timers.
import { DurableObject } from 'cloudflare:workers';
import { defaultSettings, type ClientMsg, type ServerMsg } from '../shared/types';
import { act, joinPlayer, newState, onTimer, type GameState } from './game';
import { viewFor } from './view';

interface Att {
  pid?: string;
  req?: string;
  at: number;
}

const IDLE_MS = 24 * 3600_000; // delete rooms untouched for a day
const PRESENCE_MS = 40_000; // phones ping every ~5s; 40s of silence = "away"
const SWEEP_MS = 30_000;

export class Room extends DurableObject<Env> {
  private s: GameState | null = null;
  private lastOnlineKey = '';

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered by Cloudflare without waking this object up.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
    ctx.blockConcurrencyWhile(async () => {
      this.s = (await ctx.storage.get<GameState>('s')) ?? null;
      // Rooms saved by an older version may lack newer settings.
      if (this.s) this.s.settings = { ...defaultSettings(), ...this.s.settings };
    });
  }

  /** Called by the Worker when creating a room. Returns false if the code is in use. */
  async init(code: string): Promise<boolean> {
    const now = Date.now();
    if (this.s && now - this.s.lastActivity < IDLE_MS) return false;
    this.s = newState(code, now);
    await this.commit();
    return true;
  }

  async fetch(_req: Request): Promise<Response> {
    const pair = new WebSocketPair();
    const client = pair[0];
    const server = pair[1];
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ at: Date.now() } satisfies Att);
    if (!this.s) this.sendTo(server, { t: 'no_room' });
    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, data: string | ArrayBuffer) {
    if (typeof data !== 'string' || data.length > 4000) return;
    let msg: ClientMsg;
    try {
      msg = JSON.parse(data);
    } catch {
      return;
    }
    // Clock sync for the narrator: every phone starts each sound at the same moment.
    if (msg.t === 'time') return this.sendTo(ws, { t: 'time', c: Number(msg.c) || 0, s: Date.now() });
    const s = this.s;
    if (!s) return this.sendTo(ws, { t: 'no_room' });
    const now = Date.now();
    const att = (ws.deserializeAttachment() as Att | null) ?? { at: now };

    if (!att.pid) return this.auth(ws, att, msg, now);

    const p = s.players[att.pid];
    if (!p) {
      this.sendTo(ws, { t: 'kicked' });
      this.safeClose(ws);
      return;
    }
    p.lastSeen = now;
    s.lastActivity = now;
    const res = act(s, att.pid, msg, now, this.online(now));
    if (res.error) this.sendTo(ws, { t: 'err', msg: res.error });
    if (res.info) this.sendTo(ws, { t: 'info', msg: res.info });
    if (res.ring) {
      // The host finding out whose phone is whose: only that phone rings.
      const name = s.players[res.ring]?.name ?? 'Their';
      const targets = this.socketsOf(res.ring).filter((w) => w.readyState === 1);
      for (const w of targets) this.sendTo(w, { t: 'ring' });
      this.sendTo(ws, {
        t: 'info',
        msg: targets.length ? `Ringing ${name}’s phone…` : `${name}’s phone isn’t connected right now.`,
      });
    }
    for (const id of res.approve ?? []) this.approve(id);
    for (const id of res.deny ?? []) this.deny(id);
    for (const id of res.kicked ?? []) {
      for (const w of this.socketsOf(id)) {
        this.sendTo(w, { t: 'kicked' });
        this.safeClose(w);
      }
    }
    await this.commit();
  }

  async webSocketClose(ws: WebSocket) {
    const s = this.s;
    this.safeClose(ws);
    if (!s) return;
    const att = ws.deserializeAttachment() as Att | null;
    if (att?.req) s.rejoins = s.rejoins.filter((r) => r.id !== att.req);
    if (att?.pid && s.players[att.pid]) s.players[att.pid]!.lastSeen = Date.now();
    await this.commit(ws);
  }

  async webSocketError(ws: WebSocket) {
    await this.webSocketClose(ws);
  }

  async alarm() {
    const s = this.s;
    if (!s) return;
    const now = Date.now();
    if (now - s.lastActivity >= IDLE_MS && this.ctx.getWebSockets().length === 0) {
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.s = null;
      return;
    }
    let changed = false;
    if (s.timer && s.timer.endsAt !== null && !s.paused && now >= s.timer.endsAt - 30) {
      onTimer(s, now);
      s.lastActivity = now;
      changed = true;
    }
    if (this.onlineKey(this.online(now)) !== this.lastOnlineKey) changed = true;
    if (changed) await this.commit();
    else await this.scheduleAlarm();
  }

  /* ---------- auth ---------- */

  private async auth(ws: WebSocket, att: Att, msg: ClientMsg, now: number) {
    const s = this.s!;
    if (msg.t === 'hello') {
      const p = s.players[msg.pid];
      if (!p || p.token !== msg.tok) return this.sendTo(ws, { t: 'auth_failed' });
      att.pid = p.id;
      ws.serializeAttachment(att);
      p.lastSeen = now;
      s.lastActivity = now;
      return this.commit();
    }
    if (msg.t === 'join') {
      const r = joinPlayer(s, msg.name, now, this.online(now));
      if ('error' in r) return this.sendTo(ws, { t: 'err', msg: r.error });
      s.lastActivity = now;
      if ('rejoin' in r) {
        att.req = r.rejoin.id;
        ws.serializeAttachment(att);
        this.sendTo(ws, { t: 'pending' });
        if (r.auto) this.approve(r.rejoin.id);
        return this.commit();
      }
      att.pid = r.player.id;
      ws.serializeAttachment(att);
      this.sendTo(ws, { t: 'welcome', pid: r.player.id, tok: r.player.token });
      return this.commit();
    }
  }

  private approve(reqId: string) {
    const s = this.s!;
    const req = s.rejoins.find((r) => r.id === reqId);
    s.rejoins = s.rejoins.filter((r) => r.id !== reqId);
    const p = req && s.players[req.pid];
    if (!req || !p) return;
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Att | null;
      if (att?.req !== reqId) continue;
      ws.serializeAttachment({ pid: p.id, at: Date.now() } satisfies Att);
      this.sendTo(ws, { t: 'welcome', pid: p.id, tok: p.token });
    }
  }

  private deny(reqId: string) {
    const s = this.s!;
    s.rejoins = s.rejoins.filter((r) => r.id !== reqId);
    for (const ws of this.ctx.getWebSockets()) {
      const att = ws.deserializeAttachment() as Att | null;
      if (att?.req !== reqId) continue;
      ws.serializeAttachment({ at: Date.now() } satisfies Att);
      this.sendTo(ws, { t: 'denied' });
    }
  }

  /* ---------- presence & broadcast ---------- */

  private online(now: number, exclude?: WebSocket): Set<string> {
    const set = new Set<string>();
    const s = this.s;
    if (!s) return set;
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude || ws.readyState !== 1) continue;
      const att = ws.deserializeAttachment() as Att | null;
      if (!att?.pid) continue;
      const p = s.players[att.pid];
      if (!p) continue;
      const ping = this.ctx.getWebSocketAutoResponseTimestamp(ws)?.getTime() ?? 0;
      const last = Math.max(ping, att.at, p.lastSeen);
      if (last > p.lastSeen) p.lastSeen = last;
      if (now - last < PRESENCE_MS) set.add(att.pid);
    }
    return set;
  }

  private onlineKey(set: Set<string>) {
    return [...set].sort().join(',');
  }

  private socketsOf(pid: string): WebSocket[] {
    return this.ctx.getWebSockets().filter((ws) => (ws.deserializeAttachment() as Att | null)?.pid === pid);
  }

  private broadcast(exclude?: WebSocket) {
    const s = this.s;
    if (!s) return;
    const now = Date.now();
    const online = this.online(now, exclude);
    this.lastOnlineKey = this.onlineKey(online);
    const cache = new Map<string, string>();
    for (const ws of this.ctx.getWebSockets()) {
      if (ws === exclude || ws.readyState !== 1) continue;
      const att = ws.deserializeAttachment() as Att | null;
      if (!att?.pid || !s.players[att.pid]) continue;
      let str = cache.get(att.pid);
      if (!str) {
        str = JSON.stringify({ t: 'state', v: viewFor(s, att.pid, online, now) } satisfies ServerMsg);
        cache.set(att.pid, str);
      }
      try {
        ws.send(str);
      } catch {
        /* socket died; close handler will clean up */
      }
    }
  }

  private async commit(exclude?: WebSocket) {
    if (!this.s) return;
    await this.ctx.storage.put('s', this.s);
    this.broadcast(exclude);
    await this.scheduleAlarm();
  }

  private async scheduleAlarm() {
    const s = this.s;
    if (!s) return;
    const now = Date.now();
    let t = s.lastActivity + IDLE_MS;
    if (s.timer && s.timer.endsAt !== null && !s.paused) t = Math.min(t, s.timer.endsAt);
    if (this.ctx.getWebSockets().length) t = Math.min(t, now + SWEEP_MS);
    await this.ctx.storage.setAlarm(Math.max(t, now + 20));
  }

  private sendTo(ws: WebSocket, m: ServerMsg) {
    try {
      ws.send(JSON.stringify(m));
    } catch {
      /* ignore */
    }
  }

  private safeClose(ws: WebSocket) {
    try {
      ws.close(1000, 'bye');
    } catch {
      /* already closed */
    }
  }
}
