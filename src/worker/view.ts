// Builds the per-player snapshot. This is the ONLY place that decides who may see what,
// so a player can never find secret roles by poking at their own network traffic.
import {
  DAWN_AFTER_MS,
  DAWN_HIT_MS,
  isMafiaRole,
  stepSound,
  turnsOf,
  type NightView,
  type PlayerView,
  type Role,
  type TimerView,
  type View,
} from '../shared/types';
import { DAWN_QUICK_AFTER_MS, canClaimHost, type GameState } from './game';

/** From the morning until night falls, everyone can see who's been silenced. */
const SILENCE_PHASES = new Set(['dawn', 'day', 'vote', 'defense', 'tie', 'suicide', 'verdict']);

export function viewFor(s: GameState, pid: string, online: Set<string>, now: number): View {
  const me = s.players[pid]!;
  const playing = s.phase !== 'lobby' && me.inGame;
  const meAlive = playing && me.alive && !me.left;
  const meMafia = playing && isMafiaRole(me.role);
  const meHost = s.hostId === pid;
  // The Suicide is already dead while picking their revenge, but must not see roles until
  // the pick is made (otherwise they'd just take the Mafia down).
  const choosingRevenge = s.phase === 'suicide' && s.suicide?.id === pid;
  const seeAll =
    s.phase === 'gameover' || (playing && !meAlive && s.settings.deadView === 'spectate' && !choosingRevenge);

  // The Suicide outs themselves the moment their ability triggers.
  const outed = new Set<string>();
  if (s.suicide) outed.add(s.suicide.id);
  for (const e of s.log) if (e.kind === 'suicide' && e.by) outed.add(e.by);

  const roleOf = (id: string): Role | null => {
    const p = s.players[id];
    if (!p || !p.inGame || !p.role || s.phase === 'lobby') return null;
    if (id === pid || seeAll) return p.role;
    if (meMafia && isMafiaRole(p.role)) return p.role;
    if (outed.has(id)) return p.role;
    if (!p.alive && s.settings.revealOnDeath) return p.role;
    return null;
  };

  const players: PlayerView[] = s.order
    .filter((id) => s.players[id])
    .map((id) => {
      const p = s.players[id]!;
      return {
        id,
        name: p.name,
        online: online.has(id),
        alive: p.alive,
        inGame: p.inGame,
        left: p.left,
        ready: p.ready,
        role: roleOf(id),
        device: meHost ? (p.device ?? null) : null,
      };
    });

  let night: NightView | null = null;
  let timer: TimerView | null = s.timer;
  if (s.night && s.phase === 'night') {
    const n = s.night;
    const st = n.step;
    // The Blackmailer wakes twice: with the family, then alone.
    const myTurns = meAlive ? turnsOf(me.role) : [];
    const myTurn = !!st.who && myTurns.includes(st.who);
    let mine: NightView['mine'] = null;
    if (myTurn) {
      if (st.who === 'mafia') {
        const mv = n.mafia[pid];
        mine = mv ? { targets: mv.target ? [mv.target] : [], locked: mv.locked } : null;
      } else {
        const a = n.acts[pid];
        mine = a ? { targets: [...a.targets], locked: a.locked } : null;
      }
    }
    const seesMafia = (meMafia && meAlive) || seeAll;
    // Nobody outside the family learns whether there was a roulette (a split or a no-show).
    const part = st.part === 'roulette' && !seesMafia ? 'act' : st.part;
    night = {
      step: { seq: st.seq, part, who: st.who, at: st.at, sound: stepSound(st.part, st.who) },
      kind: myTurn ? st.who! : (myTurns[0] ?? 'none'),
      myTurn,
      mine,
      mafia: seesMafia ? structuredClone(n.mafia) : null,
      acts: seeAll ? structuredClone(n.acts) : null,
      spins: seesMafia && st.part === 'roulette' ? n.spins : null,
      target: seesMafia ? n.target : null,
      ...(seeAll ? { fake: st.fake } : {}),
    };
    // A fake (or early-finished) turn shows the same countdown a real one would.
    if (timer && st.part === 'act' && st.shift) {
      timer = {
        endsAt: timer.endsAt === null ? null : timer.endsAt + st.shift,
        remaining: timer.remaining + st.shift,
        total: timer.total + st.shift,
      };
    } else if (timer && part !== st.part) timer = null;
  }

  return {
    code: s.code,
    me: pid,
    hostId: s.hostId,
    canClaimHost: canClaimHost(s, pid, online, now),
    phase: s.phase,
    round: s.round,
    paused: s.paused,
    timer,
    serverNow: now,
    players,
    settings: s.settings,
    night,
    died: s.phase === 'dawn' ? s.died : null,
    silenced: SILENCE_PHASES.has(s.phase) ? (s.silenced ?? []) : null,
    dawn:
      s.phase === 'dawn' && s.dawnAt
        ? {
            at: s.dawnAt,
            // Without the chest sound the news shows right away.
            chest: s.dawnChest !== false,
            revealAt: s.dawnAt + (s.dawnChest !== false ? DAWN_HIT_MS : 0),
            after: s.dawnAfter ?? null,
            // Without it: the news first, then 1.5 s later the follow-up sound (and a victim's red screen).
            afterAt: s.dawnAt + (s.dawnChest !== false ? DAWN_AFTER_MS : DAWN_QUICK_AFTER_MS),
          }
        : null,
    vote: s.vote,
    tie: s.tie,
    defense: s.phase === 'defense' ? (s.defense ?? null) : null,
    verdict: s.verdict,
    suicide: s.suicide,
    winner: s.winner,
    log: s.log,
    // Your own night results (Inspector): nobody else's.
    inspections: playing ? (s.inspections[pid] ?? []) : [],
    moves: playing ? (s.moves?.[pid] ?? []) : [],
    rejoins: s.hostId === pid ? s.rejoins.map((r) => ({ id: r.id, name: r.name })) : [],
  };
}
