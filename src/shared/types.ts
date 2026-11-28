// Shared between the Cloudflare Worker (server) and the browser (client).
import { SOUND_MS, type SoundId } from './soundLengths';

export type Role =
  | 'mafia'
  | 'godfather'
  | 'blackmailer'
  | 'healer'
  | 'inspector'
  | 'switcher'
  | 'suicide'
  | 'jester'
  | 'civilian';
/** 'jester': the Jester plays for nobody but themselves. */
export type Team = 'mafia' | 'town' | 'jester';
export type Phase =
  | 'lobby'
  | 'reveal'
  | 'night'
  | 'dawn'
  | 'day'
  | 'vote'
  | 'defense'
  | 'tie'
  | 'suicide'
  | 'verdict'
  | 'gameover';


/** Roles the narrator wakes up at night, in this order. The Switcher goes before the
 *  Healer and Inspector so a swap is known when they act. "mafia" wakes the
 *  whole family (Mafia, Godfather, Blackmailer) to choose tonight's victim. */
export type TurnRole = 'mafia' | 'blackmailer' | 'switcher' | 'healer' | 'inspector';
export const TURN_ORDER: TurnRole[] = ['mafia', 'blackmailer', 'switcher', 'healer', 'inspector'];
/** What this phone is doing at night: the turn it's acting in, or 'none'. */
export type NightKind = TurnRole | 'none';
/** intro: "everyone close your eyes" · open/close: "X, open/close your eyes" · act: X chooses ·
 *  roulette: the mafia's final target (and spins) · sfx: X's sound on every phone · outro: "open your eyes" */
export type NightPart = 'intro' | 'open' | 'act' | 'roulette' | 'sfx' | 'close' | 'outro';
export const TURN_NAME: Record<TurnRole, string> = {
  mafia: 'Mafia',
  blackmailer: 'Blackmailer',
  switcher: 'Switcher',
  healer: 'Healer',
  inspector: 'Inspector',
};
const SFX: Record<TurnRole, SoundId> = {
  mafia: 'gunshot',
  blackmailer: 'silence',
  switcher: 'switch',
  healer: 'heal',
  inspector: 'inspect',
};

/** How long a sound plays on every phone. Narrator lines come in English and Arabic (each phone
 *  plays its own language's file, saved as ar_<name>), so the server waits for the longer one. */
export function soundMs(id: SoundId): number {
  const ar = (SOUND_MS as Record<string, number>)[`ar_${id}`];
  return Math.max(SOUND_MS[id], ar ?? 0);
}

export function stepSound(part: NightPart, who: TurnRole | null): SoundId | null {
  if (part === 'intro') return 'v_night';
  if (part === 'outro') return 'v_morning';
  if (!who) return null;
  if (part === 'open') return `v_${who}_open`;
  if (part === 'close') return `v_${who}_close`;
  if (part === 'sfx') return SFX[who];
  return null;
}

export const SPECIAL_ROLES = [
  'mafia',
  'godfather',
  'blackmailer',
  'healer',
  'inspector',
  'switcher',
  'suicide',
  'jester',
] as const;
export type SpecialRole = (typeof SPECIAL_ROLES)[number];
export type RoleCounts = Record<SpecialRole, number>;
export const ROLE_MAX: RoleCounts = {
  mafia: 8,
  godfather: 1,
  blackmailer: 1,
  healer: 3,
  inspector: 3,
  switcher: 1,
  suicide: 3,
  jester: 1,
};
export const ALL_ROLES: Role[] = [...SPECIAL_ROLES, 'civilian'];

export interface RoleInfo {
  name: string;
  team: Team;
  tagline: string;
  ability: string;
}

export const ROLE_INFO: Record<Role, RoleInfo> = {
  mafia: {
    name: 'Mafia',
    team: 'mafia',
    tagline: 'The family always collects.',
    ability:
      'Every night, vote with your family on who dies. You can see who your partners are hovering. Ties are settled by roulette.',
  },
  godfather: {
    name: 'Godfather',
    team: 'mafia',
    tagline: 'Untouchable.',
    ability: 'You vote with the mafia every night. When the Inspector checks you, you come back innocent.',
  },
  healer: {
    name: 'Healer',
    team: 'town',
    tagline: 'Not on my watch.',
    ability: 'Every night, protect one player from the mafia. You can protect yourself as many nights as you like.',
  },
  inspector: {
    name: 'Inspector',
    team: 'town',
    tagline: 'The truth leaves fingerprints.',
    ability: 'Every night, investigate one player and learn on the spot if they are Mafia. The Godfather fools you.',
  },
  blackmailer: {
    name: 'Blackmailer',
    team: 'mafia',
    tagline: 'Not a word. To anyone.',
    ability:
      'You vote with the mafia every night. Then you wake up again and silence one player: they can’t say a word the next day.',
  },
  jester: {
    name: 'Jester',
    team: 'jester',
    tagline: 'Hang me. I dare you.',
    ability: 'You’re on nobody’s side. Get the town to vote you out and you win, alone, and the game ends.',
  },
  switcher: {
    name: 'Switcher',
    team: 'town',
    tagline: 'Now you see me…',
    ability:
      'Every night, swap two players. Anything aimed at one hits the other instead: kills, heals, investigations and silences. Only lasts that night.',
  },
  suicide: {
    name: 'Suicide',
    team: 'town',
    tagline: "If I go down, you're coming with me.",
    ability: 'If the town votes you out, you choose one player to take down with you.',
  },
  civilian: {
    name: 'Civilian',
    team: 'town',
    tagline: 'Just trying to survive.',
    ability: 'No special power. Read the room, find the mafia and vote them out during the day.',
  },
};

/** On the mafia's team: knows the family, votes on the kill, counts toward a mafia win. */
export const isMafiaRole = (r: Role | null | undefined): boolean =>
  r === 'mafia' || r === 'godfather' || r === 'blackmailer';

/** The narrator's turns a role wakes up for. The Blackmailer wakes twice:
 *  with the family to choose the victim, then on their own. */
export function turnsOf(r: Role | null | undefined): TurnRole[] {
  switch (r) {
    case 'mafia':
    case 'godfather':
      return ['mafia'];
    case 'blackmailer':
      return ['mafia', 'blackmailer'];
    case 'healer':
    case 'inspector':
    case 'switcher':
      return [r];
    default:
      return [];
  }
}

/** How many players a turn picks. */
export const picksFor = (who: TurnRole | null | undefined): number => (who === 'switcher' ? 2 : 1);

export interface Settings {
  autoRoles: boolean;
  roles: RoleCounts;
  revealOnDeath: boolean;
  /** dead: a red "You're dead" screen until the game ends · spectate: watch every role and move. */
  deadView: 'spectate' | 'dead';
  /** Morning reveal: who died in big letters on every phone, with a sound. */
  dawnShow: boolean;
  /** Morning reveal starts with the Zelda chest sound (and a shaking chest) before the news. */
  dawnChest: boolean;
  /** Whoever gets the most votes defends themselves first, then everyone votes Out or Spare. */
  trial: boolean;
  /** The day (and its timer) starts by itself a few seconds after the morning news. */
  autoDay: boolean;
  /** A tied vote: the tied players defend themselves, then revote ('defend'); revote straight
   *  away ('revote'); or the host decides ('host'). A tie on the revote is always the host's call. */
  tieRule: 'defend' | 'revote' | 'host';
  /** Seconds each tied player gets to defend themselves. */
  defenseSec: number;
  /** Seconds the mafia get to agree on a victim. */
  mafiaSec: number;
  /** Seconds each other night role (Healer, Inspector, Switcher) gets. */
  turnSec: number;
  daySec: number;
  voteSec: number;
  suicideSec: number;
}

export type TimerKey = 'mafiaSec' | 'turnSec' | 'daySec' | 'voteSec' | 'defenseSec' | 'suicideSec';
export const TIMER_LIMITS: Record<TimerKey, [number, number]> = {
  mafiaSec: [10, 600],
  turnSec: [10, 300],
  daySec: [10, 1800],
  voteSec: [10, 600],
  defenseSec: [10, 300],
  suicideSec: [10, 300],
};

export function suggestRoles(n: number): RoleCounts {
  const team = n < 6 ? 1 : n < 9 ? 2 : n < 12 ? 3 : Math.floor(n / 4);
  const godfather = n >= 7 ? 1 : 0;
  return {
    mafia: team - godfather,
    godfather,
    healer: n >= 4 ? 1 : 0,
    inspector: n >= 5 ? 1 : 0,
    switcher: n >= 8 ? 1 : 0,
    suicide: n >= 6 ? 1 : 0,
    // The newer roles only come in when the host (or a template) adds them.
    blackmailer: 0,
    jester: 0,
  };
}

export function defaultSettings(): Settings {
  return {
    autoRoles: true,
    roles: suggestRoles(6),
    revealOnDeath: false,
    deadView: 'dead',
    dawnShow: true,
    dawnChest: false,
    trial: true,
    autoDay: true,
    tieRule: 'defend',
    defenseSec: 30,
    mafiaSec: 60,
    turnSec: 30,
    daySec: 180,
    voteSec: 60,
    suicideSec: 60,
  };
}

/** When the fanfare hits in reveal.mp3 (ms from its start): that's when the morning news shows. */
export const DAWN_HIT_MS = 6900;
/** The Zelda chest sound (reveal.mp3) is optional: without the file, the chest setting is hidden
 *  and the news shows right away. */
const REVEAL_MS = (SOUND_MS as Record<string, number>).reveal ?? 0;
export const HAS_CHEST_SOUND = REVEAL_MS > 0;
/** When the follow-up sound starts: just as the chest sound ends. A victim's screen turns red then. */
export const DAWN_AFTER_MS = REVEAL_MS - 150;
/** Sounds played after the chest sound: died_*.mp3 when someone died, safe_*.mp3 when nobody did.
 *  Each list plays in a shuffled order, with no repeats until all of it has played. */
export type AfterKind = 'died' | 'safe';
const soundsStarting = (prefix: string) => (Object.keys(SOUND_MS) as SoundId[]).filter((k) => k.startsWith(prefix));
export const AFTER_SOUNDS: Record<AfterKind, SoundId[]> = { died: soundsStarting('died_'), safe: soundsStarting('safe_') };

export const effectiveRoles = (s: Settings, n: number): RoleCounts => (s.autoRoles ? suggestRoles(n) : s.roles);
export const countSpecials = (r: RoleCounts): number => SPECIAL_ROLES.reduce((a, k) => a + r[k], 0);

export function validateRoles(r: RoleCounts, n: number): string | null {
  if (n < 3) return 'You need at least 3 players.';
  const team = r.mafia + r.godfather + r.blackmailer;
  if (team < 1) return 'You need at least 1 player on the mafia’s team.';
  if (countSpecials(r) > n) return `Too many roles for ${n} players.`;
  if (team >= n - team) return 'Too many mafia: they would win immediately.';
  return null;
}

/* ---------- What each phone receives ---------- */

export interface PlayerView {
  id: string;
  name: string;
  online: boolean;
  alive: boolean;
  inGame: boolean;
  left: boolean;
  ready: boolean;
  /** Only filled in when this viewer is allowed to know it. */
  role: Role | null;
  /** The phone or computer they're playing on ("iPhone · Safari"): the host only. */
  device: string | null;
}

export interface TimerView {
  endsAt: number | null;
  remaining: number;
  total: number;
}

export interface Spin {
  /** The mafia member who didn't choose (null = tie-break between top targets). */
  forId: string | null;
  candidates: string[];
  chosen: string;
}

export interface PickView {
  targets: string[];
  locked: boolean;
}

export interface StepView {
  /** Goes up by one every step, so each phone plays each sound once. */
  seq: number;
  part: NightPart;
  who: TurnRole | null;
  /** Server time the step's sound starts, the same on every phone. */
  at: number;
  sound: SoundId | null;
}

export interface NightView {
  step: StepView;
  /** What my role does at night ('none' if nothing, or I'm dead). */
  kind: NightKind;
  /** The narrator is calling my role right now. */
  myTurn: boolean;
  mine: PickView | null;
  /** Mafia hovers: visible to living mafia and to spectating dead players. */
  mafia: Record<string, { target: string | null; locked: boolean }> | null;
  /** Everyone else's picks: spectating dead players only. */
  acts: Record<string, PickView> | null;
  /** Roulette spins: the mafia (and spectators) while the roulette runs. */
  spins: Spin[] | null;
  /** The mafia's victim once decided: the mafia and spectators only. */
  target: string | null;
  /** Spectators only: this turn is faked because everyone with the role is dead. */
  fake?: boolean;
}

export interface LogEntry {
  round: number;
  kind: 'night' | 'vote' | 'suicide' | 'left';
  id: string;
  by?: string;
  random?: boolean;
}

/** Something a player did, kept so they can look back at it (only they see their own). */
export interface Move {
  round: number;
  /** night: their pick on their turn · vote: how they voted that day */
  kind: 'night' | 'vote';
  /** Night: which turn it was. */
  who?: TurnRole;
  /** Night: who they picked. */
  targets?: string[];
  /** Mafia: picked at random because time ran out. */
  random?: boolean;
  /** Mafia: who the family went for in the end. */
  family?: string | null;
  /** Vote: a player id, 'skip', 'out', 'spare', or null if they didn't vote. */
  vote?: string | null;
  /** Vote: the first vote, a revote after a tie, or the final Out/Spare vote (on `on`). */
  stage?: 'vote' | 'revote' | 'final';
  on?: string;
}

/** A night result: the Inspector learns mafia or not. */
export interface Inspection {
  round: number;
  target: string;
  isMafia: boolean;
}

export interface View {
  code: string;
  me: string;
  hostId: string | null;
  canClaimHost: boolean;
  phase: Phase;
  round: number;
  paused: boolean;
  timer: TimerView | null;
  serverNow: number;
  players: PlayerView[];
  settings: Settings;
  night: NightView | null;
  died: string[] | null;
  /** Players the Blackmailer silenced for today (public from the morning until night). */
  silenced: string[] | null;
  /** Morning reveal timing (server time), when that setting is on: the sound starts at `at`. */
  /** `chest`: starts with the Zelda chest sound (news at revealAt); otherwise the news shows at once. */
  dawn: { at: number; chest: boolean; revealAt: number; after: SoundId | null; afterAt: number } | null;
  /** `at`: when the narrator says "Vote now!" (server time). `judgment`: the final Out/Spare
   *  vote on this player after their defense (votes are then 'out' or 'spare'). */
  vote: {
    candidates: string[];
    votes: Record<string, string>;
    revote: boolean;
    at?: number;
    judgment?: string;
  } | null;
  tie: string[] | null;
  /** A tie's defense speeches: everyone tied, who speaks (silenced players can't), and whose turn it is. */
  defense: { tied: string[]; order: string[]; i: number; trial?: boolean } | null;
  /** `spared`: the town heard their defense and let them stay. */
  verdict: { out: string | null; taken: string | null; random: boolean; spared?: string } | null;
  suicide: { id: string } | null;
  winner: Team | null;
  log: LogEntry[];
  inspections: Inspection[];
  /** What you did each round (your own moves only). */
  moves: Move[];
  rejoins: { id: string; name: string }[];
}

export type ClientMsg =
  | { t: 'hello'; pid: string; tok: string }
  | { t: 'time'; c: number }
  | { t: 'join'; name: string }
  | { t: 'ready' }
  | { t: 'pick'; targets: string[] }
  | { t: 'submit' }
  | { t: 'vote'; target: string | null }
  | { t: 'suicidePick'; target: string }
  | { t: 'leave' }
  | { t: 'claimHost' }
  | { t: 'settings'; settings: Partial<Settings> }
  | { t: 'start' }
  | { t: 'next' }
  | { t: 'pause' }
  | { t: 'resume' }
  | { t: 'addTime'; sec: number }
  | { t: 'kick'; pid: string }
  | { t: 'transferHost'; pid: string }
  | { t: 'device'; name: string }
  | { t: 'rename'; pid: string; name: string }
  | { t: 'ring'; pid: string }
  | { t: 'tie'; decision: 'revote' | 'none' }
  | { t: 'approve'; id: string; ok: boolean }
  | { t: 'endGame' };

export type ServerMsg =
  | { t: 'state'; v: View }
  | { t: 'time'; c: number; s: number }
  | { t: 'welcome'; pid: string; tok: string }
  | { t: 'pending' }
  | { t: 'denied' }
  | { t: 'auth_failed' }
  | { t: 'no_room' }
  | { t: 'kicked' }
  | { t: 'ring' }
  | { t: 'info'; msg: string }
  | { t: 'err'; msg: string };
