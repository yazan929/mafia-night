// "What did I do last round?": your own night picks and votes, only on your phone, only
// when you open it (the 📜 in the top bar).
import { useState } from 'preact/hooks';
import type { Move, TurnRole, View } from '../../shared/types';
import { Modal, nameOf } from '../ui';

const ICON: Record<TurnRole, string> = {
  mafia: '🔫',
  blackmailer: '🤐',
  switcher: '🔀',
  healer: '💉',
  inspector: '🔍',
};

function who(v: View, id: string | null | undefined): string {
  if (!id) return 'nobody';
  return id === v.me ? 'yourself' : nameOf(v, id);
}

function nightLine(v: View, m: Move): { icon: string; text: string; sub?: string } {
  const t = m.targets ?? [];
  const insp = v.inspections.find((i) => i.round === m.round && i.target === t[0]);
  switch (m.who) {
    case 'mafia':
      return {
        icon: ICON.mafia,
        text: `You voted to kill ${who(v, t[0])}${m.random ? ' (picked at random: time ran out)' : ''}.`,
        sub: m.family ? `The family went for ${who(v, m.family)}.` : undefined,
      };
    case 'healer':
      return { icon: ICON.healer, text: `You protected ${who(v, t[0])}.` };
    case 'inspector':
      return {
        icon: ICON.inspector,
        text: `You checked ${who(v, t[0])}.`,
        sub: insp ? (insp.isMafia ? 'Result: MAFIA' : 'Result: NOT MAFIA') : undefined,
      };
    case 'switcher':
      return { icon: ICON.switcher, text: `You swapped ${who(v, t[0])} ⇄ ${who(v, t[1])}.` };
    case 'blackmailer':
      return { icon: ICON.blackmailer, text: `You silenced ${who(v, t[0])}.` };
    default:
      return { icon: '🌙', text: `You picked ${t.map((x) => who(v, x)).join(' and ')}.` };
  }
}

function voteLine(v: View, m: Move): { icon: string; text: string } {
  if (m.stage === 'final') {
    const on = who(v, m.on);
    const how = m.vote === 'out' ? 'Out' : m.vote === 'spare' ? 'Spare' : null;
    return { icon: '⚖️', text: how ? `Final vote on ${on}: you voted ${how}.` : `Final vote on ${on}: you didn't vote.` };
  }
  const pre = m.stage === 'revote' ? 'Revote: ' : '';
  if (!m.vote) return { icon: '🗳️', text: `${pre}You didn't vote.` };
  if (m.vote === 'skip') return { icon: '🗳️', text: `${pre}You voted to skip (nobody out).` };
  return { icon: '🗳️', text: `${pre}You voted for ${who(v, m.vote)}.` };
}

function Round({ v, round, moves }: { v: View; round: number; moves: Move[] }) {
  const night = moves.filter((m) => m.kind === 'night');
  const votes = moves.filter((m) => m.kind === 'vote');
  return (
    <div class="moves-round">
      {night.length > 0 && <h3>Night {round}</h3>}
      {night.map((m) => {
        const l = nightLine(v, m);
        return (
          <div class="move">
            <span class="move-icon">{l.icon}</span>
            <span>
              {l.text}
              {l.sub && <small>{l.sub}</small>}
            </span>
          </div>
        );
      })}
      {votes.length > 0 && <h3>Day {round}</h3>}
      {votes.map((m) => {
        const l = voteLine(v, m);
        return (
          <div class="move">
            <span class="move-icon">{l.icon}</span>
            <span>{l.text}</span>
          </div>
        );
      })}
    </div>
  );
}

export function MovesModal({ v, onClose }: { v: View; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const rounds = [...new Set(v.moves.map((m) => m.round))].sort((a, b) => b - a);
  const shown = all ? rounds : rounds.slice(0, 1);
  return (
    <Modal onClose={onClose}>
      <h2>📜 Your last round</h2>
      <p class="muted small">Only you can see this. Tap outside to close.</p>
      {rounds.length === 0 ? (
        <p>Nothing yet: your night picks and votes will show up here.</p>
      ) : (
        shown.map((r) => <Round v={v} round={r} moves={v.moves.filter((m) => m.round === r)} />)
      )}
      {rounds.length > 1 && !all && (
        <button class="btn small ghost" onClick={() => setAll(true)}>
          Show earlier rounds
        </button>
      )}
      <button class="btn" onClick={onClose}>
        Close
      </button>
    </Modal>
  );
}
