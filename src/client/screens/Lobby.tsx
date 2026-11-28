import { useMemo, useState } from 'preact/hooks';
import { renderSVG } from 'uqr';
import {
  HAS_CHEST_SOUND,
  ROLE_MAX,
  SPECIAL_ROLES,
  TIMER_LIMITS,
  countSpecials,
  effectiveRoles,
  suggestRoles,
  validateRoles,
  type Settings,
  type TimerKey,
  type View,
} from '../../shared/types';
import { ROLE_COLOR, RoleArt } from '../art';
import { roleInfo, roleName, t } from '../i18n';
import { leaveRoom, roomUrl, send, toast } from '../store';
import { ActionBar, Avatar, cls, DeviceLine, fmt, HostTools, openRoleGuide, Stepper, TieRulePicker, Toggle } from '../ui';
import { TemplatesCard } from './Templates';

const setSettings = (settings: Partial<Settings>) => send({ t: 'settings', settings });

export function Lobby({ v }: { v: View }) {
  const isHost = v.hostId === v.me;
  const url = roomUrl(v.code);
  const qr = useMemo(() => renderSVG(url, { border: 1, whiteColor: '#ece6d9', blackColor: '#0b0a0f' }), [url]);
  const [openRow, setOpenRow] = useState<string | null>(null);
  const players = v.players.filter((p) => !p.left);
  const n = players.length;
  const counts = effectiveRoles(v.settings, n);
  const civ = n - countSpecials(counts);
  const err = validateRoles(counts, n);
  const s = v.settings;

  const share = async () => {
    try {
      if (navigator.share) await navigator.share({ title: t('Mafia Night'), text: t('Join my Mafia game: room {code}', { code: v.code }), url });
      else {
        await navigator.clipboard.writeText(url);
        toast(t('Link copied'));
      }
    } catch {
      /* user cancelled */
    }
  };

  const setCount = (role: (typeof SPECIAL_ROLES)[number], val: number) =>
    setSettings({ roles: { ...s.roles, [role]: val }, autoRoles: false });

  return (
    <div class="screen lobby">
      <section class="invite">
        <div class="qr" dangerouslySetInnerHTML={{ __html: qr }} />
        <div class="invite-text">
          <small>{t('Room code')}</small>
          <div class="big-code">{v.code}</div>
          <button class="btn small" onClick={share}>
            {t('Share link')}
          </button>
        </div>
      </section>

      <section class="card">
        <h3>
          {t('Players')} <span class="muted">({n})</span>
        </h3>
        <div class="plist">
          {players.map((p) => {
            const self = p.id === v.me;
            const open = isHost && openRow === p.id;
            return (
              <div class={cls('prow', open && 'open')}>
                <button class="prow-main" onClick={() => isHost && setOpenRow(open ? null : p.id)}>
                  <Avatar p={p} size={36} />
                  <span class="pname">
                    {p.name}
                    {self && <em> {t('(you)')}</em>}
                    <DeviceLine p={p} />
                  </span>
                  {p.id === v.hostId && <span class="badge gold">{t('HOST')}</span>}
                  <span class={cls('dot', p.online ? 'on' : 'off')} title={p.online ? t('online') : t('away')} />
                </button>
                {open && (
                  <div class="prow-actions">
                    <HostTools p={p} self={self} />
                    {!self && (
                      <button class="btn small" onClick={() => send({ t: 'transferHost', pid: p.id })}>
                        {t('Make host')}
                      </button>
                    )}
                    {!self && (
                      <button
                        class="btn small danger"
                        onClick={() => confirm(t('Remove {name} from the room?', { name: p.name })) && send({ t: 'kick', pid: p.id })}
                      >
                        {t('Kick')}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        {n < 3 && <p class="muted">{t('Waiting for at least 3 players…')}</p>}
      </section>

      <TemplatesCard v={v} isHost={isHost} />

      <section class="card">
        <h3>{t('Roles')}</h3>
        <Toggle
          label={t('Auto-balance roles')}
          hint={t('Picks a fair mix for the number of players')}
          on={s.autoRoles}
          disabled={!isHost}
          onChange={(on) => setSettings(on ? { autoRoles: true } : { autoRoles: false, roles: suggestRoles(n) })}
        />
        <div class="roles-cfg">
          {SPECIAL_ROLES.map((r) => (
            <div class="role-row" style={`--accent:${ROLE_COLOR[r]}`}>
              <span class="rr-thumb" onClick={() => openRoleGuide(r)}>
                <RoleArt role={r} thumb />
              </span>
              <span class="rr-name" onClick={() => openRoleGuide(r)}>
                <b>
                  {roleName(r)} <i class="rr-info">ⓘ</i>
                </b>
                <small>{roleInfo(r).tagline}</small>
              </span>
              <Stepper value={counts[r]} min={0} max={ROLE_MAX[r]} disabled={!isHost} onChange={(x) => setCount(r, x)} />
            </div>
          ))}
          <div class="role-row" style={`--accent:${ROLE_COLOR.civilian}`}>
            <span class="rr-thumb" onClick={() => openRoleGuide('civilian')}>
              <RoleArt role="civilian" thumb />
            </span>
            <span class="rr-name" onClick={() => openRoleGuide('civilian')}>
              <b>
                {roleName('civilian')} <i class="rr-info">ⓘ</i>
              </b>
              <small>{t('Everyone else')}</small>
            </span>
            <div class="stepper">
              <span>{Math.max(0, civ)}</span>
            </div>
          </div>
        </div>
        {err && n >= 3 && <p class="error">{t(err)}</p>}
      </section>

      <section class="card">
        <h3>{t('Rules')}</h3>
        <Toggle
          label={t('Reveal roles when players die')}
          hint={t('Off: roles stay secret until the game ends')}
          on={s.revealOnDeath}
          disabled={!isHost}
          onChange={(x) => setSettings({ revealOnDeath: x })}
        />
        <Toggle
          label={t('Morning reveal')}
          hint={t('Who died, in big letters on every phone, with a sound')}
          on={s.dawnShow}
          disabled={!isHost}
          onChange={(x) => setSettings({ dawnShow: x })}
        />
        {s.dawnShow && HAS_CHEST_SOUND && (
          <Toggle
            label={t('Zelda chest sound first')}
            hint={t('A shaking chest and the Zelda jingle before the news')}
            on={s.dawnChest}
            disabled={!isHost}
            onChange={(x) => setSettings({ dawnChest: x })}
          />
        )}
        <Toggle
          label={t('Day starts by itself')}
          hint={t('The day timer starts a few seconds after the morning news')}
          on={s.autoDay}
          disabled={!isHost}
          onChange={(x) => setSettings({ autoDay: x })}
        />
        <Toggle
          label={t('Defend before going out')}
          hint={t('Most votes: they defend themselves, then everyone votes Out or Spare')}
          on={s.trial}
          disabled={!isHost}
          onChange={(x) => setSettings({ trial: x })}
        />
        <TieRulePicker v={v} disabled={!isHost} />
        <div class="seg-row">
          <span>
            <b>{t('Dead players see')}</b>
          </span>
          <div class="seg">
            <button class={cls(s.deadView === 'dead' && 'on')} disabled={!isHost} onClick={() => setSettings({ deadView: 'dead' })}>
              {t('Red screen')}
            </button>
            <button class={cls(s.deadView === 'spectate' && 'on')} disabled={!isHost} onClick={() => setSettings({ deadView: 'spectate' })}>
              {t('Everything')}
            </button>
          </div>
        </div>
        <TimerRow k="mafiaSec" label={t('Mafia’s turn at night')} v={v} isHost={isHost} step={15} />
        <TimerRow k="turnSec" label={t('Healer / Inspector / Switcher turn')} v={v} isHost={isHost} step={5} />
        <TimerRow k="daySec" label={t('Day discussion')} v={v} isHost={isHost} step={30} />
        <TimerRow k="voteSec" label={t('Voting')} v={v} isHost={isHost} step={15} />
        {(s.tieRule === 'defend' || s.trial) && (
          <TimerRow k="defenseSec" label={t('Defense time per player')} v={v} isHost={isHost} step={5} />
        )}
        <TimerRow k="suicideSec" label={t('Suicide’s revenge pick')} v={v} isHost={isHost} step={15} />
      </section>

      <button class="btn ghost danger-text" onClick={() => confirm(t('Leave this room?')) && leaveRoom()}>
        {t('Leave room')}
      </button>

      <ActionBar>
        {isHost ? (
          <button class="btn primary" disabled={!!err} onClick={() => send({ t: 'start' })}>
            {err && n < 3
              ? 3 - n === 1
                ? t('Need 1 more player')
                : t('Need {n} more players', { n: 3 - n })
              : t('Deal the cards · {n} players', { n })}
          </button>
        ) : (
          <div class="waiting-pill">{t('Waiting for the host to start…')}</div>
        )}
      </ActionBar>
    </div>
  );
}

function TimerRow({ k, label, v, isHost, step }: { k: TimerKey; label: string; v: View; isHost: boolean; step: number }) {
  const [min, max] = TIMER_LIMITS[k];
  return (
    <div class="seg-row">
      <span>
        <b>{label}</b>
      </span>
      <Stepper
        value={v.settings[k]}
        min={Math.max(min, step)}
        max={max}
        step={step}
        disabled={!isHost}
        format={(x) => fmt(x * 1000)}
        onChange={(x) => setSettings({ [k]: x })}
      />
    </div>
  );
}
