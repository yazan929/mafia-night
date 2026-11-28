import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import {
  ALL_ROLES,
  SPECIAL_ROLES,
  countSpecials,
  effectiveRoles,
  type PlayerView,
  type Role,
  type Settings,
  type View,
} from '../shared/types';
import { ROLE_COLOR, RoleArt } from './art';
import { quote, roleInfo, roleName, setLang, t, teamName, useLang } from './i18n';
import { send, useApp } from './store';
import { cls } from './util';

export { cls };

export function useNow(ms = 250): number {
  const [t, setT] = useState(Date.now());
  useEffect(() => {
    const i = setInterval(() => setT(Date.now()), ms);
    return () => clearInterval(i);
  }, [ms]);
  return t;
}

export function byId(v: View): Record<string, PlayerView> {
  const m: Record<string, PlayerView> = {};
  for (const p of v.players) m[p.id] = p;
  return m;
}
export const meOf = (v: View): PlayerView => v.players.find((p) => p.id === v.me)!;
export const alive = (v: View) => v.players.filter((p) => p.inGame && p.alive && !p.left);
export const nameOf = (v: View, id: string | null | undefined) =>
  (id && v.players.find((p) => p.id === id)?.name) || t('Someone');

function hue(name: string) {
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) % 360;
  return h;
}

/* Role pictures mid-game: hidden unless this phone's owner taps the eye in the top bar. */
let rolesShown = false;
const roleSubs = new Set<() => void>();
export function setRolesShown(x: boolean) {
  if (rolesShown === x) return;
  rolesShown = x;
  roleSubs.forEach((f) => f());
}
export function useRolesShown(): boolean {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    roleSubs.add(f);
    return () => void roleSubs.delete(f);
  }, []);
  return rolesShown;
}

export function Avatar({ p, size = 40 }: { p: Pick<PlayerView, 'name' | 'alive' | 'role'>; size?: number }) {
  const initial = <span class="av-init" style={`font-size:${Math.round(size * 0.44)}px`}>{p.name.slice(0, 1).toUpperCase()}</span>;
  return (
    <div
      class={cls('avatar', !p.alive && 'dead', p.role && 'has-role')}
      style={`width:${size}px;height:${size}px;background:hsl(${hue(p.name)} 38% 26%);${p.role ? `--ring:${ROLE_COLOR[p.role]}` : ''}`}
    >
      {initial}
      {/* While roles are hidden (see .roles-hidden), only the initial shows. */}
      {p.role && <RoleArt role={p.role} thumb />}
    </div>
  );
}

export function useRemaining(v: View): number | null {
  const { offset } = useApp();
  const now = useNow(200);
  const t = v.timer;
  if (!t) return null;
  if (v.paused || t.endsAt === null) return t.remaining;
  return Math.max(0, t.endsAt - (now + offset));
}

export const fmt = (ms: number) => {
  const s = Math.ceil(ms / 1000);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

export function Timer({ v, big }: { v: View; big?: boolean }) {
  const rem = useRemaining(v);
  if (rem === null || !v.timer) return null;
  const frac = v.timer.total ? Math.min(1, rem / v.timer.total) : 0;
  return (
    <div class={cls('timer', big && 'big', rem <= 10_000 && 'low', v.paused && 'paused')}>
      <span>{fmt(rem)}</span>
      <div class="bar">
        <i style={`width:${(frac * 100).toFixed(1)}%`} />
      </div>
    </div>
  );
}

export function PhaseHead({ icon, title, sub, v, big }: { icon: string; title: string; sub?: string; v?: View; big?: boolean }) {
  return (
    <div class={cls('phase-head', big && 'big')}>
      <div class="ph-row">
        <span class="ph-icon">{icon}</span>
        <div class="ph-text">
          <h1>{title}</h1>
          {sub && <p>{sub}</p>}
        </div>
      </div>
      {v && <Timer v={v} big={big} />}
    </div>
  );
}

export function ActionBar({ children }: { children: ComponentChildren }) {
  return <div class="actionbar">{children}</div>;
}

export function Modal({ children, onClose }: { children: ComponentChildren; onClose?: () => void }) {
  return (
    <div class="modal-bg" onClick={onClose}>
      <div class="modal" onClick={(e) => e.stopPropagation()}>
        {children}
      </div>
    </div>
  );
}

export function Toggle({
  on,
  onChange,
  label,
  hint,
  disabled,
}: {
  on: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <div class={cls('toggle', disabled && 'disabled')}>
      <span>
        <b>{label}</b>
        {hint && <small>{hint}</small>}
      </span>
      <button type="button" class={cls('switch', on && 'on')} disabled={disabled} onClick={() => onChange(!on)} aria-pressed={on}>
        <i />
      </button>
    </div>
  );
}

export function Stepper({
  value,
  onChange,
  min,
  max,
  step = 1,
  format = String,
  disabled,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  format?: (v: number) => string;
  disabled?: boolean;
}) {
  return (
    <div class="stepper">
      {!disabled && (
        <button type="button" disabled={value <= min} onClick={() => onChange(Math.max(min, value - step))}>
          −
        </button>
      )}
      <span>{format(value)}</span>
      {!disabled && (
        <button type="button" disabled={value >= max} onClick={() => onChange(Math.min(max, value + step))}>
          +
        </button>
      )}
    </div>
  );
}

export function RoleCard({ role, compact }: { role: Role; compact?: boolean }) {
  const info = roleInfo(role);
  return (
    <div class={cls('role-card', compact && 'compact')} style={`--accent:${ROLE_COLOR[role]}`}>
      <div class="rc-art">
        <RoleArt role={role} detail />
      </div>
      <div class="rc-body">
        <div class={cls('team', info.team)}>
          {teamName(info.team)}
        </div>
        <h2>{info.name}</h2>
        <p class="tag">{quote(info.tagline)}</p>
        {!compact && <p class="ability">{info.ability}</p>}
      </div>
    </div>
  );
}

/** Private info that shouldn't be readable from across the room until tapped. */
export function Secret({ label, children }: { label: string; children: ComponentChildren }) {
  const [open, setOpen] = useState(false);
  return (
    <button type="button" class={cls('secret', open && 'open')} onClick={() => setOpen((o) => !o)}>
      {open ? (
        <div class="secret-body">
          {children}
          <small>{t('Tap to hide')}</small>
        </div>
      ) : (
        <span>🔒 {t('{label}: tap to reveal', { label })}</span>
      )}
    </button>
  );
}

/** "In this game: 2 Mafia, 1 Healer…" */
export function RoleCounts({ v, n }: { v: View; n?: number }) {
  const count = n ?? v.players.filter((p) => p.inGame).length;
  const r = effectiveRoles(v.settings, count);
  const civ = Math.max(0, count - countSpecials(r));
  const items = ALL_ROLES.map((role) => [role, role === 'civilian' ? civ : r[role as (typeof SPECIAL_ROLES)[number]]] as const).filter(
    ([, c]) => c > 0,
  );
  return (
    <div class="role-counts">
      {items.map(([role, c]) => (
        <button type="button" class="rcount" style={`--accent:${ROLE_COLOR[role]}`} onClick={() => openRoleGuide(role)}>
          <span class="rc-thumb">
            <RoleArt role={role} thumb />
          </span>
          {c}× {roleName(role)}
        </button>
      ))}
    </div>
  );
}

/* ---------- tap a role: what it does, in a few plain lines ---------- */

/** The plain-words guide for a role: what it does at night, and how it wins. */
function guide(r: Role): { night: string; goal: string; notes: string[] } {
  const townGoal = t('Win when every mafia player is out.');
  const mafiaGoal = t('Win when the mafia are as many as everyone else.');
  switch (r) {
    case 'mafia':
      return {
        night: t('Wake up with the mafia and choose together who to kill.'),
        goal: mafiaGoal,
        notes: [t('If the mafia pick different people, a roulette decides.')],
      };
    case 'godfather':
      return {
        night: t('Wake up with the mafia and choose together who to kill.'),
        goal: mafiaGoal,
        notes: [t('If the Inspector checks you, you show as NOT mafia.')],
      };
    case 'blackmailer':
      return {
        night: t('Choose the victim with the mafia, then wake up again alone and pick one player to silence.'),
        goal: mafiaGoal,
        notes: [t('The silenced player can’t talk the next day, but can still vote.'), t('The Inspector sees you as mafia.')],
      };
    case 'healer':
      return {
        night: t('Pick one player to protect. If the mafia attack them, they survive.'),
        goal: townGoal,
        notes: [t('You can protect yourself.')],
      };
    case 'inspector':
      return {
        night: t('Pick one player and see right away if they are mafia or not.'),
        goal: townGoal,
        notes: [t('Only you see the answer.'), t('The Godfather shows as NOT mafia.')],
      };
    case 'switcher':
      return {
        night: t('Pick two players to swap. Anything aimed at one hits the other: kill, protection, investigation, silence.'),
        goal: townGoal,
        notes: [t('The swap only lasts that night.')],
      };
    case 'suicide':
      return {
        night: t('Nothing. You sleep.'),
        goal: townGoal,
        notes: [t('If the town votes you out, you pick one player to take out with you.')],
      };
    case 'jester':
      return {
        night: t('Nothing. You sleep.'),
        goal: t('Get the town to vote you out. Then you win alone and the game ends.'),
        notes: [t('Getting killed at night doesn’t count.')],
      };
    case 'civilian':
      return {
        night: t('Nothing. You sleep.'),
        goal: townGoal,
        notes: [t('In the day, talk, find the mafia and vote them out.')],
      };
  }
}

export function RoleGuide({ role }: { role: Role }) {
  const info = roleInfo(role);
  const g = guide(role);
  return (
    <div class="role-guide" style={`--accent:${ROLE_COLOR[role]}`}>
      <div class="rg-head">
        <span class="rg-thumb">
          <RoleArt role={role} thumb />
        </span>
        <span>
          <h2>{info.name}</h2>
          <span class={cls('team', info.team)}>{teamName(info.team)}</span>
        </span>
      </div>
      <dl>
        <dt>{t('At night')}</dt>
        <dd>{g.night}</dd>
        <dt>{t('Goal')}</dt>
        <dd>{g.goal}</dd>
        {g.notes.length > 0 && <dt>{t('Good to know')}</dt>}
        {g.notes.map((n) => (
          <dd>• {n}</dd>
        ))}
      </dl>
    </div>
  );
}

let guideRole: Role | null = null;
const guideSubs = new Set<() => void>();
/** Opens the explanation for a role on this phone. */
export function openRoleGuide(r: Role | null) {
  guideRole = r;
  guideSubs.forEach((f) => f());
}
/** Mounted once in the app: shows the role explanation someone tapped. */
export function RoleGuideModal() {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((n) => n + 1);
    guideSubs.add(f);
    return () => void guideSubs.delete(f);
  }, []);
  if (!guideRole) return null;
  return (
    <Modal onClose={() => openRoleGuide(null)}>
      <RoleGuide role={guideRole} />
      <button class="btn" onClick={() => openRoleGuide(null)}>
        {t('Got it')}
      </button>
    </Modal>
  );
}

export function DeadBanner({ v }: { v: View }) {
  const me = meOf(v);
  if (!me.inGame || me.alive || v.phase === 'gameover' || v.phase === 'lobby') return null;
  return (
    <div class="dead-banner">
      💀 {v.settings.deadView === 'spectate' ? t('You’re dead. Stay quiet: you can see everyone’s roles.') : t('You’re dead. Stay quiet.')}
    </div>
  );
}

export function PlayerChip({ p, me }: { p: PlayerView; me?: boolean }) {
  return (
    <span class={cls('pchip', !p.alive && 'dead')}>
      <Avatar p={p} size={22} />
      {me ? t('You') : p.name}
    </span>
  );
}

/** The phone a player is on (host only), shown under their name. */
export function DeviceLine({ p }: { p: PlayerView }) {
  return p.device ? <small class="pdevice">📱 {p.device}</small> : null;
}

/** Host-only buttons for one player: make their phone ring, rename them. */
export function HostTools({ p, self }: { p: PlayerView; self: boolean }) {
  const rename = () => {
    const n = prompt(self ? t('Your new name') : t('New name for {name}', { name: p.name }), p.name);
    if (n && n.trim() && n.trim() !== p.name) send({ t: 'rename', pid: p.id, name: n });
  };
  return (
    <>
      {!self && (
        <button class="btn small" onClick={() => send({ t: 'ring', pid: p.id })}>
          📳 {t('Ring phone')}
        </button>
      )}
      <button class="btn small" onClick={rename}>
        ✏️ {t('Rename')}
      </button>
    </>
  );
}

const TIE_RULES: [Settings['tieRule'], () => string][] = [
  ['defend', () => t('Defend + revote')],
  ['revote', () => t('Revote')],
  ['host', () => t('Host decides')],
];

/** What happens when the vote is tied: a host setting (lobby and host menu). */
export function TieRulePicker({ v, disabled }: { v: View; disabled?: boolean }) {
  const cur = v.settings.tieRule;
  return (
    <div class="seg-row stack">
      <span>
        <b>{t('When the vote is tied')}</b>
        <small class="muted">
          {cur === 'defend'
            ? t('The tied players defend themselves one by one, then everyone revotes between them.')
            : cur === 'revote'
              ? t('Everyone revotes between the tied players straight away.')
              : t('The host chooses: revote, or nobody goes out.')}{' '}
          {cur !== 'host' && t('A second tie goes to the host.')}
        </small>
      </span>
      <div class="seg wide">
        {TIE_RULES.map(([k, label]) => (
          <button class={cls(cur === k && 'on')} disabled={disabled} onClick={() => send({ t: 'settings', settings: { tieRule: k } })}>
            {label()}
          </button>
        ))}
      </div>
    </div>
  );
}

/** English / العربية for this phone only (each player picks their own). */
export function LangToggle({ class: c }: { class?: string }) {
  const lang = useLang();
  return (
    <button
      type="button"
      class={cls('lang-toggle', c)}
      onClick={() => setLang(lang === 'ar' ? 'en' : 'ar')}
      aria-label={lang === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}
      title={lang === 'ar' ? 'English' : 'العربية'}
    >
      {lang === 'ar' ? 'EN' : 'ع'}
    </button>
  );
}
