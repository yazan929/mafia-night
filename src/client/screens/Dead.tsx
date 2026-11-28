// The red "You're dead" screen (the default for dead players; the host can switch dead
// players to watching everything instead). It replaces every screen until the game ends.
import { useEffect } from 'preact/hooks';
import type { View } from '../../shared/types';
import { roleName, t } from '../i18n';
import { send } from '../store';
import { meOf, nameOf } from '../ui';

/** Should this phone show the red screen instead of the normal one?
 *  `serverNow`: during the morning reveal a fresh victim sees the big news first. */
export function showDeathScreen(v: View, serverNow = Infinity): boolean {
  const me = meOf(v);
  if (!me.inGame || me.alive || v.settings.deadView !== 'dead') return false;
  if (v.phase === 'lobby' || v.phase === 'gameover') return false;
  // The Suicide is dead while choosing who to take down, and needs their screen for that.
  if (v.phase === 'suicide' && v.suicide?.id === v.me) return false;
  if (v.phase === 'dawn' && v.dawn && v.died?.includes(v.me) && serverNow < v.dawn.afterAt) return false;
  return true;
}

function howIDied(v: View): string {
  const e = [...v.log].reverse().find((x) => x.id === v.me);
  if (!e) return '';
  switch (e.kind) {
    case 'night':
      return t('The Mafia got you on night {n}.', { n: e.round });
    case 'vote':
      return t('The town voted you out on day {n}.', { n: e.round });
    case 'suicide':
      return t('{name} took you down with them on day {n}.', { name: nameOf(v, e.by), n: e.round });
    case 'left':
      return '';
  }
}

/** A skull in a sniper scope, with a bullet hole. */
export function DeathLogo() {
  const ink = '#2a0306';
  return (
    <svg class="death-logo" viewBox="0 0 200 200" aria-hidden="true">
      <defs>
        <radialGradient id="dl-bone" cx="45%" cy="35%" r="70%">
          <stop offset="0" stop-color="#fffaf0" />
          <stop offset="0.7" stop-color="#e8dccb" />
          <stop offset="1" stop-color="#bfae98" />
        </radialGradient>
        <radialGradient id="dl-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stop-color="#ff5a4e" />
          <stop offset="1" stop-color="#ff5a4e" stop-opacity="0" />
        </radialGradient>
      </defs>
      {/* scope */}
      <g class="dl-scope" fill="none" stroke={ink}>
        <circle cx="100" cy="100" r="93" stroke-width="7" />
        <circle cx="100" cy="100" r="81" stroke-width="1.5" opacity="0.7" />
        <path d="M100 1v30M100 169v30M1 100h30M169 100h30" stroke-width="4" />
        <path d="M100 22v6M100 172v6M22 100h6M172 100h6" stroke-width="2" opacity="0.6" />
      </g>
      {/* skull */}
      <path
        fill="url(#dl-bone)"
        d="M100 40C67 40 47 62 47 92c0 17 7 29 17 35v14c0 6 4 10 10 10h52c6 0 10-4 10-10v-14c10-6 17-18 17-35 0-30-20-52-53-52Z"
      />
      <path
        fill={ink}
        d="M69 93c0-10 8-16 17-15 8 1 11 9 9 17-2 8-10 12-17 10-6-2-9-6-9-12ZM131 93c0-10-8-16-17-15-8 1-11 9-9 17 2 8 10 12 17 10 6-2 9-6 9-12ZM100 107l-7 14c3 2 11 2 14 0Z"
      />
      <circle class="dl-eye" cx="82" cy="92" r="7" fill="url(#dl-glow)" />
      <circle class="dl-eye" cx="118" cy="92" r="7" fill="url(#dl-glow)" />
      <g stroke={ink} stroke-width="2.4" stroke-linecap="round">
        <path d="M72 139h56" />
        <path d="M82 130v19M91 130v20M100 130v20M109 130v20M118 130v19" />
      </g>
      {/* the bullet hole and its cracks */}
      <g stroke={ink} stroke-width="1.8" fill="none" stroke-linecap="round">
        <path d="M100 58l-6-9 3-8M100 58l9-6 2-9M100 58l-11 4-6 7M100 58l10 5 4 8" />
      </g>
      <circle cx="100" cy="58" r="5.5" fill={ink} />
    </svg>
  );
}

export function DeathScreen({ v }: { v: View }) {
  const me = meOf(v);
  const isHost = v.hostId === v.me;
  const how = howIDied(v);
  useEffect(() => {
    navigator.vibrate?.([400, 120, 250]);
  }, []);
  return (
    <div class="screen center deadscreen">
      <div class="dead-bg" aria-hidden="true" />
      <div class="dead-flash" aria-hidden="true" />
      <DeathLogo />
      <h1 class="dead-title">{t('You’re dead')}</h1>
      {how && <p class="dead-how">{how}</p>}
      {me.role && <p class="dead-role">{t('You were the {role}.', { role: roleName(me.role) })}</p>}
      <p class="dead-rules">
        {t('You can’t do anything for the rest of the game.')}
        <br />
        {t('No talking, no hints, no voting.')}
      </p>
      {isHost && v.phase === 'tie' && (
        <div class="stack wide">
          <p class="dead-rules">{t('It’s a tie. You’re still the host:')}</p>
          <button class="btn primary" onClick={() => send({ t: 'tie', decision: 'revote' })}>
            {t('Revote between them')}
          </button>
          <button class="btn" onClick={() => send({ t: 'tie', decision: 'none' })}>
            {t('Nobody goes out')}
          </button>
        </div>
      )}
      {isHost && v.phase !== 'tie' && <p class="dead-host">{t('You’re still the host: keep the game going with the bar above.')}</p>}
    </div>
  );
}
