// Pure game rules. The Room (Durable Object) owns sockets/storage and calls into these.
import type { SoundId } from '../shared/soundLengths';
import {
  AFTER_SOUNDS,
  DAWN_AFTER_MS,
  HAS_CHEST_SOUND,
  ROLE_MAX,
  SPECIAL_ROLES,
  TIMER_LIMITS,
  TURN_ORDER,
  defaultSettings,
  effectiveRoles,
  isMafiaRole,
  picksFor,
  soundMs,
  validateRoles,
  type AfterKind,
  type ClientMsg,
  type Inspection,
  type LogEntry,
  type Move,
  type NightPart,
  type Phase,
  type Role,
  type Settings,
  type Spin,
  type Team,
  type TimerKey,
  type TurnRole,
  stepSound,
  turnsOf,
} from '../shared/types';

export interface PlayerS {
  id: string;
  token: string;
  name: string;
  joinedAt: number;
  lastSeen: number;
  role: Role | null;
  alive: boolean;
  inGame: boolean;
  ready: boolean;
  left: boolean;
  /** What they're playing on, as their phone describes itself. Shown to the host. */
  device?: string;
}
export interface PickS {
  targets: string[];
  locked: boolean;
}
export interface MafiaVoteS {
  target: string | null;
  locked: boolean;
}
export interface StepS {
  seq: number;
  part: NightPart;
  who: TurnRole | null;
  /** When the step's sound starts (server time). */
  at: number;
  /** Everyone with this role is dead: the turn is acted out so nobody can tell. */
  fake: boolean;
  /** How far the shown countdown runs ahead of the real timer, so a fake or early-finished
   *  turn looks exactly like a real one. */
  shift: number;
  /** A turn never ends before this, even if everyone locks in at once. */
  minEnd: number;
}
export interface NightS {
  mafia: Record<string, MafiaVoteS>;
  acts: Record<string, PickS>;
  spins: Spin[] | null;
  target: string | null;
  /** Roles the narrator calls tonight (every role dealt this game, dead or alive). */
  order: TurnRole[];
  turn: number;
  step: StepS;
  /** Locked in when the Switcher's turn ends. */
  swap: [string, string] | null;
}
export interface TimerS {
  endsAt: number | null;
  remaining: number;
  total: number;
}
export interface RejoinReq {
  id: string;
  name: string;
  pid: string;
  at: number;
}
export interface VoteS {
  candidates: string[];
  votes: Record<string, string>;
  revote: boolean;
  /** When the narrator says "Vote now!" on every phone (server time). */
  at?: number;
  /** The final Out/Spare vote on this player, after their defense. */
  judgment?: string;
}
export interface VerdictS {
  out: string | null;
  taken: string | null;
  random: boolean;
  /** The town heard their defense and voted to let them stay. */
  spared?: string;
}

export interface GameState {
  code: string;
  createdAt: number;
  lastActivity: number;
  hostId: string | null;
  players: Record<string, PlayerS>;
  order: string[];
  settings: Settings;
  phase: Phase;
  round: number;
  paused: boolean;
  timer: TimerS | null;
  night: NightS | null;
  died: string[] | null;
  /** Silenced by the Blackmailer for the coming day (cleared when the next night starts). */
  silenced?: string[] | null;
  /** Server time the morning reveal sound starts (null: no reveal this morning). */
  dawnAt?: number | null;
  /** The sound after the chest sound this morning. */
  dawnAfter?: SoundId | null;
  /** What's left of each shuffled list of morning sounds, and the last one played. */
  bags?: Record<AfterKind, SoundId[]>;
  lastAfter?: Partial<Record<AfterKind, SoundId>>;
  vote: VoteS | null;
  tie: string[] | null;
  /** A tie's defense speeches (see Settings.tieRule). */
  defense?: { tied: string[]; order: string[]; i: number; trial?: boolean } | null;
  /** Players who already defended themselves today (they don't get a second speech). */
  defended?: string[];
  /** Whether this morning's reveal starts with the chest sound. */
  dawnChest?: boolean;
  verdict: VerdictS | null;
  suicide: { id: string } | null;
  winner: Team | null;
  log: LogEntry[];
  inspections: Record<string, Inspection[]>;
  /** What each player did, round by round (each player only sees their own). */
  moves?: Record<string, Move[]>;
  rejoins: RejoinReq[];
}

export interface ActResult {
  error?: string;
  /** A short note for the player who sent the message. */
  info?: string;
  /** Make this player's phone ring (the host finding out whose phone is whose). */
  ring?: string;
  /** Players whose sockets should be told they're out and closed. */
  kicked?: string[];
  approve?: string[];
  deny?: string[];
}

export const HOST_CLAIM_MS = 120_000;
const SPIN_MS = 3200;
const MAX_PLAYERS = 30;

const pickRandom = <T>(a: T[]): T => a[Math.floor(Math.random() * a.length)]!;
function shuffle<T>(a: T[]): T[] {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}
/** Next sound from a shuffled list: every one plays once before any plays again, and a
 *  fresh shuffle never starts with the one that just played. */
function drawAfter(s: GameState, kind: AfterKind): SoundId | null {
  const all = AFTER_SOUNDS[kind];
  if (!all.length) return null;
  s.bags ??= { died: [], safe: [] };
  s.lastAfter ??= {};
  let bag = s.bags[kind].filter((id) => all.includes(id));
  if (!bag.length) {
    bag = shuffle([...all]);
    if (bag.length > 1 && bag[0] === s.lastAfter[kind]) bag.push(bag.shift()!);
  }
  const id = bag.shift()!;
  s.bags[kind] = bag;
  s.lastAfter[kind] = id;
  return id;
}

export const shortId = (): string => crypto.randomUUID().replace(/-/g, '').slice(0, 10);
const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, v));

export function newState(code: string, now: number): GameState {
  return {
    code,
    createdAt: now,
    lastActivity: now,
    hostId: null,
    players: {},
    order: [],
    settings: defaultSettings(),
    phase: 'lobby',
    round: 0,
    paused: false,
    timer: null,
    night: null,
    died: null,
    vote: null,
    tie: null,
    verdict: null,
    suicide: null,
    winner: null,
    log: [],
    inspections: {},
    rejoins: [],
  };
}

export function alivePlayers(s: GameState): PlayerS[] {
  const out: PlayerS[] = [];
  for (const id of s.order) {
    const p = s.players[id];
    if (p && p.inGame && p.alive && !p.left) out.push(p);
  }
  return out;
}

export function isAlive(s: GameState, id: string | null | undefined): boolean {
  if (!id) return false;
  const p = s.players[id];
  return !!p && p.inGame && p.alive && !p.left;
}

/* ---------- timers ---------- */

function setTimerMs(s: GameState, ms: number, now: number) {
  s.timer = { endsAt: s.paused ? null : now + ms, remaining: ms, total: ms };
}
const setTimer = (s: GameState, sec: number, now: number) => setTimerMs(s, sec * 1000, now);

function pause(s: GameState, now: number) {
  if (s.paused) return;
  s.paused = true;
  if (s.timer && s.timer.endsAt !== null) {
    s.timer.remaining = Math.max(0, s.timer.endsAt - now);
    s.timer.endsAt = null;
  }
}

function resume(s: GameState, now: number) {
  if (!s.paused) return;
  s.paused = false;
  if (s.timer) s.timer.endsAt = now + s.timer.remaining;
}

function addTime(s: GameState, sec: number) {
  if (!s.timer) return;
  const ms = clamp(Math.round(sec), -600, 600) * 1000;
  if (s.timer.endsAt !== null) s.timer.endsAt += ms;
  s.timer.remaining = Math.max(0, s.timer.remaining + ms);
  s.timer.total = Math.max(1000, s.timer.total + ms);
}

/* ---------- win / phase helpers ---------- */

export function checkWin(s: GameState): Team | null {
  const a = alivePlayers(s);
  const mafia = a.filter((p) => isMafiaRole(p.role)).length;
  if (mafia === 0) return 'town';
  if (mafia >= a.length - mafia) return 'mafia';
  return null;
}

function endIfWon(s: GameState): boolean {
  const w = checkWin(s);
  if (!w) return false;
  s.winner = w;
  s.phase = 'gameover';
  s.timer = null;
  s.paused = false;
  s.suicide = null;
  return true;
}

function clearRound(s: GameState) {
  s.night = null;
  s.died = null;
  s.silenced = null;
  s.dawnAt = null;
  s.vote = null;
  s.tie = null;
  s.defense = null;
  s.verdict = null;
  s.suicide = null;
}

export function toLobby(s: GameState) {
  for (const id of [...s.order]) {
    const p = s.players[id];
    if (!p) continue;
    if (p.left) {
      delete s.players[id];
      continue;
    }
    p.role = null;
    p.alive = true;
    p.inGame = true;
    p.ready = false;
  }
  s.order = s.order.filter((id) => s.players[id]);
  clearRound(s);
  s.phase = 'lobby';
  s.round = 0;
  s.timer = null;
  s.paused = false;
  s.winner = null;
  s.log = [];
  s.inspections = {};
  s.moves = {};
}

export function startGame(s: GameState): string | null {
  const ids = s.order.filter((id) => s.players[id] && !s.players[id]!.left);
  const n = ids.length;
  const counts = effectiveRoles(s.settings, n);
  const err = validateRoles(counts, n);
  if (err) return err;
  const deck: Role[] = [];
  for (const r of SPECIAL_ROLES) for (let i = 0; i < counts[r]; i++) deck.push(r);
  while (deck.length < n) deck.push('civilian');
  shuffle(deck);
  ids.forEach((id, i) => {
    const p = s.players[id]!;
    p.role = deck[i]!;
    p.alive = true;
    p.inGame = true;
    p.ready = false;
  });
  clearRound(s);
  s.round = 0;
  s.log = [];
  s.inspections = {};
  s.winner = null;
  s.paused = false;
  s.timer = null;
  s.phase = 'reveal';
  return null;
}

/* ---------- night ---------- */
// The narrator goes role by role: "everyone close your eyes" → for each role dealt this game:
// "X, open your eyes" → X chooses → X's sound on every phone → "X, close your eyes" →
// "everyone open your eyes" → dawn. A role whose players are all dead still gets a turn of
// random length (and its sound), so nobody can tell they're gone.

/** Sounds start this long after their step begins, so every phone has the message in time. */
const LEAD = 350;
const FAKE_MIN = 4000;
const FAKE_MAX = 15000;
/** After everyone in a turn locks in, wait this long before closing it. */
const HOLD = 1800;
const INSPECT_HOLD = 3500;
const TARGET_MS = 2600;

/** Living players this turn wakes up. */
const holders = (s: GameState, who: TurnRole) => alivePlayers(s).filter((p) => turnsOf(p.role).includes(who));

/** Of those, the ones who can actually act. With nobody able to act, the turn is faked like a dead role's. */
const actors = (s: GameState, who: TurnRole) => holders(s, who);

function stepMs(part: NightPart, who: TurnRole | null): number {
  const snd = stepSound(part, who);
  const pad = part === 'intro' || part === 'close' ? 700 : 450;
  return snd ? LEAD + soundMs(snd) + pad : 0;
}

function goStep(s: GameState, part: NightPart, who: TurnRole | null, now: number, ms = stepMs(part, who)) {
  const n = s.night!;
  n.step = { seq: n.step.seq + 1, part, who, at: now + (stepSound(part, who) ? LEAD : 0), fake: false, shift: 0, minEnd: 0 };
  setTimerMs(s, ms, now);
}

function startNight(s: GameState, now: number) {
  clearRound(s);
  s.round += 1;
  s.phase = 'night';
  const dealt = new Set(
    s.order
      .map((id) => s.players[id])
      .filter((p) => p?.inGame)
      .flatMap((p) => turnsOf(p!.role)),
  );
  s.night = {
    mafia: {},
    acts: {},
    spins: null,
    target: null,
    order: TURN_ORDER.filter((r) => dealt.has(r)),
    turn: -1,
    step: { seq: 0, part: 'intro', who: null, at: now, fake: false, shift: 0, minEnd: 0 },
    swap: null,
  };
  goStep(s, 'intro', null, now);
}

/** Next step of the night (its timer ran out, or the host skipped ahead). */
function advanceNight(s: GameState, now: number) {
  const n = s.night;
  if (!n || s.phase !== 'night') return;
  const who = n.step.who;
  switch (n.step.part) {
    case 'intro':
      return openTurn(s, 0, now);
    case 'open':
      return startAct(s, now);
    case 'act':
      return endAct(s, now);
    case 'roulette':
      return goStep(s, 'sfx', who, now);
    case 'sfx':
      return goStep(s, 'close', who, now);
    case 'close':
      return openTurn(s, n.turn + 1, now);
    case 'outro':
      return finishNight(s, now);
  }
}

function openTurn(s: GameState, i: number, now: number) {
  const n = s.night!;
  n.turn = i;
  if (i >= n.order.length) return goStep(s, 'outro', null, now);
  goStep(s, 'open', n.order[i]!, now);
}

function startAct(s: GameState, now: number) {
  const n = s.night!;
  const who = n.step.who!;
  const nominal = (who === 'mafia' ? (s.settings.mafiaSec ?? 60) : (s.settings.turnSec ?? 30)) * 1000;
  goStep(s, 'act', who, now, nominal);
  n.step.minEnd = now + Math.min(FAKE_MIN, nominal);
  if (!actors(s, who).length) {
    const lo = Math.min(FAKE_MIN, nominal);
    const hi = Math.min(FAKE_MAX, nominal);
    n.step.fake = true;
    shortenTo(s, Math.round(lo + Math.random() * (hi - lo)), now);
  }
}

/** Cut the running turn down to `ms` from now. The countdown phones show doesn't jump. */
function shortenTo(s: GameState, ms: number, now: number) {
  const t = s.timer;
  const st = s.night?.step;
  if (!t || !st) return;
  const left = t.endsAt === null ? t.remaining : Math.max(0, t.endsAt - now);
  const delta = left - ms;
  if (delta <= 0) return;
  if (t.endsAt !== null) t.endsAt = now + ms;
  t.remaining = ms;
  t.total -= delta;
  st.shift += delta;
}

function lockedIn(s: GameState, p: PlayerS, who: TurnRole): boolean {
  const n = s.night!;
  return who === 'mafia' ? !!n.mafia[p.id]?.locked : !!n.acts[p.id]?.locked;
}
/** Turns that show their player a result: give them time to read it. */
const showsResult = (who: TurnRole) => who === 'inspector';

/** Everyone in the current turn locked in: close it soon (never before minEnd). */
function maybeEndTurn(s: GameState, now: number) {
  const n = s.night;
  if (!n || s.phase !== 'night' || n.step.part !== 'act' || n.step.fake) return;
  const who = n.step.who!;
  if (!actors(s, who).every((p) => lockedIn(s, p, who))) return;
  shortenTo(s, Math.max(n.step.minEnd - now, showsResult(who) ? INSPECT_HOLD : HOLD), now);
}

function endAct(s: GameState, now: number) {
  const n = s.night!;
  const who = n.step.who!;
  if (who === 'mafia') return resolveMafia(s, now);
  if (who === 'switcher') n.swap = currentSwap(s);
  // A pick that wasn't locked in still counts.
  for (const p of actors(s, who)) {
    const a = n.acts[p.id];
    if (a && a.targets.length) a.locked = true;
    if (who === 'inspector') inspect(s, p);
  }
  goStep(s, 'sfx', who, now);
}

/** Lock in the mafia kill (roulette for anyone who didn't pick, and for ties). */
function resolveMafia(s: GameState, now: number) {
  const n = s.night!;
  const a = alivePlayers(s);
  const team = a.filter((p) => isMafiaRole(p.role));
  // A picked teammate (or themselves) counts; random picks only ever land on the town.
  const victims = a.filter((p) => !isMafiaRole(p.role)).map((p) => p.id);
  const spins: Spin[] = [];
  const tally = new Map<string, number>();
  for (const m of team) {
    let t = n.mafia[m.id]?.target ?? null;
    if (!t || !a.some((p) => p.id === t)) {
      if (!victims.length) continue;
      t = pickRandom(victims);
      spins.push({ forId: m.id, candidates: [...victims], chosen: t });
    }
    n.mafia[m.id] = { target: t, locked: true };
    tally.set(t, (tally.get(t) ?? 0) + 1);
  }
  let target: string | null = null;
  if (tally.size) {
    const max = Math.max(...tally.values());
    const top = [...tally.keys()].filter((k) => tally.get(k) === max);
    if (top.length === 1) target = top[0]!;
    else {
      target = pickRandom(top);
      spins.push({ forId: null, candidates: top, chosen: target });
    }
  }
  n.spins = spins;
  n.target = target;
  goStep(s, 'roulette', 'mafia', now, spins.length ? 600 + spins.length * SPIN_MS + 2400 : TARGET_MS);
}

function currentSwap(s: GameState): [string, string] | null {
  const n = s.night!;
  for (const p of holders(s, 'switcher')) {
    const t = n.acts[p.id]?.targets;
    if (t && t.length === 2 && isAlive(s, t[0]) && isAlive(s, t[1])) return [t[0]!, t[1]!];
  }
  return null;
}

function redirect(s: GameState, id: string): string {
  const sw = s.night?.swap;
  if (!sw || !isAlive(s, sw[0]) || !isAlive(s, sw[1])) return id;
  return id === sw[0] ? sw[1] : id === sw[1] ? sw[0] : id;
}

/** Record an Inspector's result for tonight (once). The Godfather reads as innocent. */
function inspect(s: GameState, p: PlayerS) {
  const t = s.night?.acts[p.id]?.targets[0];
  if (!t || !s.players[t]) return;
  const list = (s.inspections[p.id] ??= []);
  if (list.some((i) => i.round === s.round)) return;
  const eff = s.players[redirect(s, t)];
  list.push({ round: s.round, target: t, isMafia: isMafiaRole(eff?.role) && eff?.role !== 'godfather' });
}

/** Apply heals and the kill, then move to dawn. */
function finishNight(s: GameState, now: number) {
  const n = s.night;
  if (!n || s.phase !== 'night') return;
  const healed = new Set<string>();
  for (const p of holders(s, 'healer')) {
    const t = n.acts[p.id]?.targets[0];
    if (t && isAlive(s, t)) healed.add(redirect(s, t));
  }
  // The Blackmailer's pick (through any swap), kept if they survive the night.
  const hush: string[] = [];
  for (const p of holders(s, 'blackmailer')) {
    const t = n.acts[p.id]?.targets[0];
    if (t && isAlive(s, t)) hush.push(redirect(s, t));
  }
  s.died = [];
  if (n.target && isAlive(s, n.target)) {
    const victim = redirect(s, n.target);
    if (isAlive(s, victim) && !healed.has(victim)) {
      s.players[victim]!.alive = false;
      s.died.push(victim);
      s.log.push({ round: s.round, kind: 'night', id: victim });
    }
  }
  s.silenced = [...new Set(hush)].filter((id) => isAlive(s, id));
  s.phase = 'dawn';
  s.timer = null;
  s.dawnAt = s.settings.dawnShow ? now + LEAD : null;
  s.dawnChest = s.settings.dawnChest && HAS_CHEST_SOUND;
  s.dawnAfter = s.settings.dawnShow ? drawAfter(s, s.died.length ? 'died' : 'safe') : null;
  recordNight(s, n);
  if (endIfWon(s) || !s.settings.autoDay) return;
  // The day starts by itself once the news (and its sound) is over, plus time to take it in.
  const news = s.dawnAt
    ? LEAD + (s.dawnChest ? DAWN_AFTER_MS : DAWN_QUICK_AFTER_MS) + (s.dawnAfter ? soundMs(s.dawnAfter) : 0)
    : 0;
  setTimerMs(s, news + AUTO_DAY_MS, now);
}

/** Time to take in the morning news before the day starts by itself. */
const AUTO_DAY_MS = 8000;
/** Without the chest sound: the follow-up sound starts this long after the news. */
export const DAWN_QUICK_AFTER_MS = 1500;

function addMove(s: GameState, id: string, m: Move) {
  const all = (s.moves ??= {});
  (all[id] ??= []).push(m);
}

/** Everyone's picks tonight, for their "last round" look-back. */
function recordNight(s: GameState, n: NightS) {
  for (const [id, mv] of Object.entries(n.mafia)) {
    if (!mv.target) continue;
    const random = (n.spins ?? []).some((sp) => sp.forId === id);
    addMove(s, id, { round: s.round, kind: 'night', who: 'mafia', targets: [mv.target], random, family: n.target });
  }
  for (const [id, a] of Object.entries(n.acts)) {
    const who = turnsOf(s.players[id]?.role ?? null).find((t) => t !== 'mafia');
    if (who && a.targets.length) addMove(s, id, { round: s.round, kind: 'night', who, targets: [...a.targets] });
  }
}

/** Everyone's vote as it closes (a revote and a final vote add their own). */
function recordVotes(s: GameState, vt: VoteS) {
  const stage = vt.judgment ? 'final' : vt.revote ? 'revote' : 'vote';
  for (const p of alivePlayers(s)) {
    if (p.id === vt.judgment) continue;
    addMove(s, p.id, { round: s.round, kind: 'vote', stage, vote: vt.votes[p.id] ?? null, on: vt.judgment });
  }
}

export function nightTargets(s: GameState, p: PlayerS, who: TurnRole): string[] {
  const a = alivePlayers(s);
  // The Mafia may also pick themselves or a teammate (a sacrifice to throw the town off).
  if (who === 'mafia' || who === 'healer' || who === 'switcher') return a.map((x) => x.id);
  return a.filter((x) => x.id !== p.id).map((x) => x.id);
}

function turnCheck(s: GameState, p: PlayerS): string | null {
  if (s.phase !== 'night' || !s.night) return "It's not night.";
  if (!p.inGame || !p.alive || p.left) return "You're not in this round.";
  const st = s.night.step;
  if (st.part !== 'act' || !st.who || !turnsOf(p.role).includes(st.who)) return "It's not your turn.";
  return null;
}

function nightPick(s: GameState, p: PlayerS, raw: unknown): ActResult {
  const err = turnCheck(s, p);
  if (err) return { error: err };
  const night = s.night!;
  const who = night.step.who!;
  const valid = nightTargets(s, p, who);
  const need = picksFor(who);
  const list = Array.isArray(raw) ? raw.filter((x): x is string => typeof x === 'string') : [];
  const targets = [...new Set(list)].filter((t) => valid.includes(t)).slice(0, need);
  if (who === 'mafia') {
    if (night.mafia[p.id]?.locked) return { error: 'You already locked in.' };
    night.mafia[p.id] = { target: targets[0] ?? null, locked: false };
  } else {
    if (night.acts[p.id]?.locked) return { error: 'You already locked in.' };
    night.acts[p.id] = { targets, locked: false };
  }
  return {};
}

function nightSubmit(s: GameState, p: PlayerS, now: number): ActResult {
  const err = turnCheck(s, p);
  if (err) return { error: err };
  const night = s.night!;
  const who = night.step.who!;
  if (who === 'mafia') {
    const cur = night.mafia[p.id];
    if (!cur?.target) return { error: 'Pick a target first.' };
    cur.locked = true;
  } else {
    const cur = night.acts[p.id];
    const need = picksFor(who);
    if (!cur || cur.targets.length !== need) return { error: need === 2 ? 'Pick two players.' : 'Pick a player first.' };
    cur.locked = true;
    if (who === 'inspector') inspect(s, p);
  }
  maybeEndTurn(s, now);
  return {};
}

/* ---------- day & voting ---------- */

function startDay(s: GameState, now: number) {
  s.phase = 'day';
  s.dawnAt = null;
  s.defended = [];
  setTimer(s, s.settings.daySec, now);
}

function startVote(s: GameState, candidates: string[], revote: boolean, now: number) {
  s.phase = 'vote';
  s.tie = null;
  s.defense = null;
  s.vote = { candidates, votes: {}, revote, at: now + LEAD };
  setTimer(s, s.settings.voteSec, now);
}

function noVerdict(s: GameState) {
  s.verdict = { out: null, taken: null, random: false };
  s.phase = 'verdict';
  s.timer = null;
}

function closeVote(s: GameState, now: number) {
  const vt = s.vote;
  if (!vt || s.phase !== 'vote') return;
  recordVotes(s, vt);
  if (vt.judgment) return closeJudgment(s, vt.judgment, now);
  const counts = new Map<string, number>();
  for (const p of alivePlayers(s)) {
    const t = vt.votes[p.id];
    if (!t) continue;
    if (t === 'skip' || (vt.candidates.includes(t) && isAlive(s, t))) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  s.timer = null;
  if (!counts.size) return noVerdict(s);
  const max = Math.max(...counts.values());
  const top = [...counts.keys()].filter((k) => counts.get(k) === max);
  if (top.length === 1) {
    if (top[0] === 'skip') return noVerdict(s);
    // They get to defend themselves first (unless they already did today, in a tie).
    if (s.settings.trial && !s.defended?.includes(top[0]!)) return startTrial(s, top[0]!, now);
    return eliminate(s, top[0]!, now);
  }
  const tied = top.filter((k) => k !== 'skip');
  // First tie of the day: by default the tied players defend themselves, then everyone revotes.
  // A tie on the revote goes to the host (revote again, or nobody goes out).
  if (!vt.revote && tied.length && s.settings.tieRule === 'defend') return startDefense(s, tied, now);
  if (!vt.revote && tied.length && s.settings.tieRule === 'revote') return startVote(s, tied, true, now);
  s.tie = tied;
  s.phase = 'tie';
}

/** Each tied player gets the floor in turn (seating order). Silenced players can't speak. */
function startDefense(s: GameState, tied: string[], now: number) {
  const order = s.order.filter((id) => tied.includes(id) && isAlive(s, id) && !s.silenced?.includes(id));
  if (!order.length) return startVote(s, tied, true, now);
  s.phase = 'defense';
  s.tie = null;
  s.defense = { tied: [...tied], order, i: 0 };
  s.defended = [...(s.defended ?? []), ...order];
  setTimer(s, s.settings.defenseSec ?? 30, now);
}

/** The most-voted player defends themselves, then everyone votes Out or Spare. */
function startTrial(s: GameState, id: string, now: number) {
  s.defended = [...(s.defended ?? []), id];
  // Silenced today: no speech, straight to the Out/Spare vote.
  if (s.silenced?.includes(id)) return startJudgment(s, id, now);
  s.phase = 'defense';
  s.tie = null;
  s.vote = null;
  s.defense = { tied: [id], order: [id], i: 0, trial: true };
  setTimer(s, s.settings.defenseSec ?? 30, now);
}

function startJudgment(s: GameState, id: string, now: number) {
  s.phase = 'vote';
  s.tie = null;
  s.defense = null;
  s.vote = { candidates: [id], votes: {}, revote: false, at: now + LEAD, judgment: id };
  setTimer(s, s.settings.voteSec, now);
}

/** Out only with more Out votes than Spare votes; otherwise they stay. */
function closeJudgment(s: GameState, id: string, now: number) {
  const vt = s.vote!;
  let out = 0;
  let spare = 0;
  for (const p of alivePlayers(s)) {
    if (p.id === id) continue;
    if (vt.votes[p.id] === 'out') out++;
    else if (vt.votes[p.id] === 'spare') spare++;
  }
  s.timer = null;
  if (out > spare && isAlive(s, id)) return eliminate(s, id, now);
  s.verdict = { out: null, taken: null, random: false, spared: id };
  s.phase = 'verdict';
}

/** Next speaker (their time ran out, or the host moved on); after the last one, the revote. */
function nextDefender(s: GameState, now: number) {
  const d = s.defense;
  if (!d || s.phase !== 'defense') return;
  let i = d.i + 1;
  while (i < d.order.length && !isAlive(s, d.order[i])) i++;
  if (i >= d.order.length) {
    if (d.trial) return isAlive(s, d.tied[0]) ? startJudgment(s, d.tied[0]!, now) : noVerdict(s);
    return startVote(s, d.tied.filter((id) => isAlive(s, id)), true, now);
  }
  d.i = i;
  setTimer(s, s.settings.defenseSec ?? 30, now);
}

function eliminate(s: GameState, id: string, now: number) {
  const p = s.players[id]!;
  p.alive = false;
  s.log.push({ round: s.round, kind: 'vote', id });
  s.verdict = { out: id, taken: null, random: false };
  // The Jester wanted exactly this: they win, alone, and the game ends.
  if (p.role === 'jester') {
    s.winner = 'jester';
    s.phase = 'gameover';
    s.timer = null;
    s.paused = false;
    s.suicide = null;
    return;
  }
  if (p.role === 'suicide' && alivePlayers(s).length > 0) {
    s.suicide = { id };
    s.phase = 'suicide';
    setTimer(s, s.settings.suicideSec, now);
    return;
  }
  s.phase = 'verdict';
  s.timer = null;
  endIfWon(s);
}

function suicideTake(s: GameState, target: string | null, random: boolean) {
  const su = s.suicide;
  if (!su) return;
  if (target && isAlive(s, target)) {
    s.players[target]!.alive = false;
    s.log.push({ round: s.round, kind: 'suicide', id: target, by: su.id, random });
    if (s.verdict) {
      s.verdict.taken = target;
      s.verdict.random = random;
    }
  }
  s.suicide = null;
  s.phase = 'verdict';
  s.timer = null;
  endIfWon(s);
}

function suicideRandom(s: GameState) {
  const others = alivePlayers(s).map((p) => p.id);
  suicideTake(s, others.length ? pickRandom(others) : null, true);
}

function castVote(s: GameState, p: PlayerS, target: unknown): ActResult {
  if (s.phase !== 'vote' || !s.vote) return { error: 'Voting is closed.' };
  if (!p.inGame || !p.alive || p.left) return { error: "Dead players can't vote." };
  if (target === null) {
    delete s.vote.votes[p.id];
    return {};
  }
  if (typeof target !== 'string') return {};
  if (s.vote.judgment) {
    if (p.id === s.vote.judgment) return { error: 'The town is deciding about you.' };
    if (target !== 'out' && target !== 'spare') return { error: 'Vote Out or Spare.' };
    s.vote.votes[p.id] = target;
    return {};
  }
  if (target === p.id) return { error: "You can't vote for yourself." };
  if (target !== 'skip' && !(s.vote.candidates.includes(target) && isAlive(s, target)))
    return { error: "You can't vote for that player." };
  s.vote.votes[p.id] = target;
  return {};
}

/* ---------- timers firing ---------- */

export function onTimer(s: GameState, now: number) {
  switch (s.phase) {
    case 'night':
      return advanceNight(s, now);
    case 'dawn':
      return startDay(s, now);
    case 'day':
      return startVote(s, alivePlayers(s).map((p) => p.id), false, now);
    case 'vote':
      return closeVote(s, now);
    case 'defense':
      return nextDefender(s, now);
    case 'suicide':
      return suicideRandom(s);
    default:
      s.timer = null;
  }
}

function next(s: GameState, now: number): ActResult {
  switch (s.phase) {
    case 'lobby': {
      const e = startGame(s);
      return e ? { error: e } : {};
    }
    case 'reveal':
    case 'verdict':
      startNight(s, now);
      return {};
    case 'night':
      advanceNight(s, now);
      return {};
    case 'dawn':
      startDay(s, now);
      return {};
    case 'day':
      startVote(s, alivePlayers(s).map((p) => p.id), false, now);
      return {};
    case 'vote':
      closeVote(s, now);
      return {};
    case 'suicide':
      suicideRandom(s);
      return {};
    case 'defense':
      nextDefender(s, now);
      return {};
    case 'tie':
      return { error: 'Choose: revote, or nobody goes out.' };
    case 'gameover':
      toLobby(s);
      return {};
  }
}

/* ---------- players joining / leaving ---------- */

export function cleanName(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 16);
}

/** "iPhone · Safari": short, printable, nothing else. */
export function cleanDevice(raw: unknown): string {
  if (typeof raw !== 'string') return '';
  return raw
    .replace(/[\u0000-\u001f\u007f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 48);
}

export type JoinResult =
  | { error: string }
  | { player: PlayerS }
  | { rejoin: RejoinReq; auto: boolean };

export function joinPlayer(s: GameState, rawName: unknown, now: number, online: Set<string>): JoinResult {
  const name = cleanName(rawName);
  if (!name) return { error: 'Enter a name.' };
  const existing = Object.values(s.players).find((p) => !p.left && p.name.toLowerCase() === name.toLowerCase());
  if (existing) {
    if (online.has(existing.id)) return { error: 'That name is already taken in this room.' };
    // Someone lost their saved login (new phone, private tab…). Ask the host to let them back in.
    const req: RejoinReq = { id: shortId(), name: existing.name, pid: existing.id, at: now };
    s.rejoins = s.rejoins.filter((r) => r.pid !== existing.id);
    s.rejoins.push(req);
    const hostHere = !!s.hostId && online.has(s.hostId);
    return { rejoin: req, auto: !hostHere || existing.id === s.hostId };
  }
  if (Object.keys(s.players).length >= MAX_PLAYERS) return { error: 'This room is full.' };
  const p: PlayerS = {
    id: shortId(),
    token: crypto.randomUUID(),
    name,
    joinedAt: now,
    lastSeen: now,
    role: null,
    alive: true,
    inGame: s.phase === 'lobby',
    ready: false,
    left: false,
  };
  s.players[p.id] = p;
  s.order.push(p.id);
  if (!s.hostId) s.hostId = p.id;
  return { player: p };
}

export function removePlayer(s: GameState, id: string, now: number) {
  const p = s.players[id];
  if (!p) return;
  if (s.phase === 'lobby' || !p.inGame) {
    delete s.players[id];
    s.order = s.order.filter((x) => x !== id);
  } else {
    const wasAlive = p.alive && !p.left;
    p.left = true;
    p.alive = false;
    if (wasAlive) s.log.push({ round: s.round, kind: 'left', id });
    if (s.night) {
      delete s.night.mafia[id];
      delete s.night.acts[id];
    }
    if (s.vote) delete s.vote.votes[id];
    if (s.suicide?.id === id) {
      s.suicide = null;
      s.phase = 'verdict';
      s.timer = null;
    }
    if (wasAlive && !endIfWon(s)) maybeEndTurn(s, now);
  }
  s.rejoins = s.rejoins.filter((r) => r.pid !== id);
  if (s.hostId === id) s.hostId = s.order.find((x) => x !== id && s.players[x] && !s.players[x]!.left) ?? null;
}

export function canClaimHost(s: GameState, pid: string, online: Set<string>, now: number): boolean {
  const me = s.players[pid];
  if (!me || me.left || s.hostId === pid) return false;
  const host = s.hostId ? s.players[s.hostId] : null;
  if (!host) return true;
  return !online.has(host.id) && now - host.lastSeen > HOST_CLAIM_MS;
}

function applySettings(s: GameState, patch: Partial<Settings>) {
  const cur = s.settings;
  if (!patch || typeof patch !== 'object') return;
  if (s.phase === 'lobby') {
    if (typeof patch.autoRoles === 'boolean') cur.autoRoles = patch.autoRoles;
    if (patch.roles && typeof patch.roles === 'object') {
      for (const r of SPECIAL_ROLES) {
        const v = (patch.roles as Record<string, unknown>)[r];
        if (typeof v === 'number' && Number.isFinite(v)) cur.roles[r] = clamp(Math.round(v), 0, ROLE_MAX[r]);
      }
    }
  }
  if (typeof patch.revealOnDeath === 'boolean') cur.revealOnDeath = patch.revealOnDeath;
  if (patch.deadView === 'spectate' || patch.deadView === 'dead') cur.deadView = patch.deadView;
  if (typeof patch.dawnShow === 'boolean') cur.dawnShow = patch.dawnShow;
  if (typeof patch.dawnChest === 'boolean') cur.dawnChest = patch.dawnChest;
  if (typeof patch.trial === 'boolean') cur.trial = patch.trial;
  if (typeof patch.autoDay === 'boolean') cur.autoDay = patch.autoDay;
  if (patch.tieRule === 'defend' || patch.tieRule === 'revote' || patch.tieRule === 'host') cur.tieRule = patch.tieRule;
  for (const k of Object.keys(TIMER_LIMITS) as TimerKey[]) {
    const v = patch[k];
    if (typeof v === 'number' && Number.isFinite(v)) cur[k] = clamp(Math.round(v), TIMER_LIMITS[k][0], TIMER_LIMITS[k][1]);
  }
}

/* ---------- message dispatch ---------- */

const PAUSE_BLOCKED = new Set<ClientMsg['t']>(['ready', 'pick', 'submit', 'vote', 'suicidePick', 'next', 'tie', 'start']);

export function act(s: GameState, pid: string, m: ClientMsg, now: number, online: Set<string>): ActResult {
  const p = s.players[pid];
  if (!p) return { kicked: [pid] };
  if (!m || typeof m !== 'object' || typeof m.t !== 'string') return {};
  if (s.paused && PAUSE_BLOCKED.has(m.t)) return { error: 'The game is paused.' };

  switch (m.t) {
    case 'ready':
      if (s.phase === 'reveal' && p.inGame) p.ready = true;
      return {};
    case 'pick':
      return nightPick(s, p, m.targets);
    case 'submit':
      return nightSubmit(s, p, now);
    case 'vote':
      return castVote(s, p, m.target);
    case 'suicidePick':
      if (s.phase !== 'suicide' || s.suicide?.id !== pid) return { error: "It's not your turn." };
      if (m.target === pid || !isAlive(s, m.target)) return { error: 'Pick a living player.' };
      suicideTake(s, m.target, false);
      return {};
    case 'leave':
      removePlayer(s, pid, now);
      return { kicked: [pid] };
    case 'claimHost':
      if (!canClaimHost(s, pid, online, now)) return { error: 'The host is still around.' };
      s.hostId = pid;
      return {};
    case 'device':
      p.device = cleanDevice(m.name) || undefined;
      return {};
    case 'hello':
    case 'join':
      return {};
  }

  if (s.hostId !== pid) return { error: 'Only the host can do that.' };

  switch (m.t) {
    case 'settings':
      applySettings(s, m.settings);
      return {};
    case 'start': {
      if (s.phase !== 'lobby') return {};
      const e = startGame(s);
      return e ? { error: e } : {};
    }
    case 'next':
      return next(s, now);
    case 'pause':
      pause(s, now);
      return {};
    case 'resume':
      resume(s, now);
      return {};
    case 'addTime':
      if (typeof m.sec === 'number') addTime(s, m.sec);
      return {};
    case 'kick':
      if (m.pid === pid) return { error: "You can't kick yourself. Use Leave instead." };
      if (!s.players[m.pid]) return {};
      removePlayer(s, m.pid, now);
      return { kicked: [m.pid] };
    case 'rename': {
      const t = s.players[m.pid];
      if (!t || t.left) return { error: 'That player is not here.' };
      const name = cleanName(m.name);
      if (!name) return { error: 'Enter a name.' };
      const clash = Object.values(s.players).find(
        (o) => o.id !== t.id && !o.left && o.name.toLowerCase() === name.toLowerCase(),
      );
      if (clash) return { error: `Someone is already called ${clash.name}.` };
      t.name = name;
      return {};
    }
    case 'ring': {
      const t = s.players[m.pid];
      if (!t || t.left) return { error: 'That player is not here.' };
      return { ring: t.id };
    }
    case 'transferHost': {
      const t = s.players[m.pid];
      if (!t || t.left) return { error: 'That player is not here.' };
      s.hostId = m.pid;
      return {};
    }
    case 'tie':
      if (s.phase !== 'tie' || !s.tie) return {};
      if (m.decision === 'revote' && s.tie.length) startVote(s, s.tie, true, now);
      else noVerdict(s);
      return {};
    case 'approve':
      return m.ok ? { approve: [m.id] } : { deny: [m.id] };
    case 'endGame':
      toLobby(s);
      return {};
  }
  return {};
}
