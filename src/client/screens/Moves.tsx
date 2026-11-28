// "What did I do last round?": your own night picks and votes, only on your phone, only
// when you open it (the 📜 in the top bar).
import { useState } from 'preact/hooks';
import type { Move, TurnRole, View } from '../../shared/types';
import { t } from '../i18n';
import { Modal, nameOf } from '../ui';

const ICON: Record<TurnRole, string> = {
  mafia: '🔫',
  blackmailer: '🤐',
  switcher: '🔀',
  healer: '💉',
  inspector: '🔍',
};

function who(v: View, id: string | null | undefined): string {
  if (!id) return t('nobody');
  return id === v.me ? t('yourself') : nameOf(v, id);
}

function nightLine(v: View, m: Move): { icon: string; text: string; sub?: string } {
  const ts = m.targets ?? [];
  const insp = v.inspections.find((i) => i.round === m.round && i.target === ts[0]);
  switch (m.who) {
    case 'mafia':
      return {
        icon: ICON.mafia,
        text: m.random
          ? t('You voted to kill {name} (picked at random: time ran out).', { name: who(v, ts[0]) })
          : t('You voted to kill {name}.', { name: who(v, ts[0]) }),
        sub: m.family ? t('The family went for {name}.', { name: who(v, m.family) }) : undefined,
      };
    case 'healer':
      return { icon: ICON.healer, text: t('You protected {name}.', { name: who(v, ts[0]) }) };
    case 'inspector':
      return {
        icon: ICON.inspector,
        text: t('You checked {name}.', { name: who(v, ts[0]) }),
        sub: insp ? (insp.isMafia ? t('Result: MAFIA') : t('Result: NOT MAFIA')) : undefined,
      };
    case 'switcher':
      return { icon: ICON.switcher, text: t('You swapped {a} ⇄ {b}.', { a: who(v, ts[0]), b: who(v, ts[1]) }) };
    case 'blackmailer':
      return { icon: ICON.blackmailer, text: t('You silenced {name}.', { name: who(v, ts[0]) }) };
    default:
      return { icon: '🌙', text: t('You picked {names}.', { names: ts.map((x) => who(v, x)).join(t(' and ')) }) };
  }
}

function voteLine(v: View, m: Move): { icon: string; text: string } {
  if (m.stage === 'final') {
    const on = who(v, m.on);
    const text =
      m.vote === 'out'
        ? t('Final vote on {name}: you voted Out.', { name: on })
        : m.vote === 'spare'
          ? t('Final vote on {name}: you voted Spare.', { name: on })
          : t("Final vote on {name}: you didn't vote.", { name: on });
    return { icon: '⚖️', text };
  }
  const pre = m.stage === 'revote' ? t('Revote: ') : '';
  if (!m.vote) return { icon: '🗳️', text: pre + t("You didn't vote.") };
  if (m.vote === 'skip') return { icon: '🗳️', text: pre + t('You voted to skip (nobody out).') };
  return { icon: '🗳️', text: pre + t('You voted for {name}.', { name: who(v, m.vote) }) };
}

function Round({ v, round, moves }: { v: View; round: number; moves: Move[] }) {
  const night = moves.filter((m) => m.kind === 'night');
  const votes = moves.filter((m) => m.kind === 'vote');
  return (
    <div class="moves-round">
      {night.length > 0 && <h3>{t('Night {n}', { n: round })}</h3>}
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
      {votes.length > 0 && <h3>{t('Day {n}', { n: round })}</h3>}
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
      <h2>📜 {t('Your last round')}</h2>
      <p class="muted small">{t('Only you can see this. Tap outside to close.')}</p>
      {rounds.length === 0 ? (
        <p>{t('Nothing yet: your night picks and votes will show up here.')}</p>
      ) : (
        shown.map((r) => <Round v={v} round={r} moves={v.moves.filter((m) => m.round === r)} />)
      )}
      {rounds.length > 1 && !all && (
        <button class="btn small ghost" onClick={() => setAll(true)}>
          {t('Show earlier rounds')}
        </button>
      )}
      <button class="btn" onClick={onClose}>
        {t('Close')}
      </button>
    </Modal>
  );
}
