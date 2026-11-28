import { useState } from 'preact/hooks';
import { ALL_ROLES } from '../../shared/types';
import { RoleArt } from '../art';
import { roleName, t, tj, useLang } from '../i18n';
import { createRoom, enterRoom, goHome, joinWithName, lastName, saveName, useApp } from '../store';
import { LangToggle, openRoleGuide } from '../ui';

export function Logo({ small }: { small?: boolean }) {
  return (
    <div class={small ? 'logo small' : 'logo'}>
      {useLang() === 'ar' ? (
        <>
          <span class="logo-top">ليلة</span>
          <span class="logo-main">المافيا</span>
        </>
      ) : (
        <>
          <span class="logo-top">THE</span>
          <span class="logo-main">MAFIA</span>
          <span class="logo-sub">NIGHT</span>
        </>
      )}
    </div>
  );
}

function RoleStrip() {
  return (
    <div class="role-strip">
      {ALL_ROLES.map((r) => (
        <button type="button" class="rs-item" onClick={() => openRoleGuide(r)} aria-label={roleName(r)}>
          <RoleArt role={r} thumb />
        </button>
      ))}
    </div>
  );
}

const inputValue = (e: Event) => (e.currentTarget as HTMLInputElement).value;

export function Home() {
  const [name, setName] = useState(lastName());
  const [code, setCode] = useState('');
  const [mode, setMode] = useState<'menu' | 'join'>('menu');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const create = async () => {
    const n = name.trim();
    if (!n) return setErr(t('Type your name first.'));
    setBusy(true);
    setErr('');
    try {
      saveName(n);
      await createRoom(n);
    } catch {
      setErr(t("Couldn't create a room. Check your connection and try again."));
    }
    setBusy(false);
  };

  const join = () => {
    const c = code.trim().toUpperCase();
    const n = name.trim();
    if (!/^[A-Z]{4}$/.test(c)) return setErr(t('Room codes are 4 letters.'));
    if (!n) return setErr(t('Type your name first.'));
    saveName(n);
    history.pushState(null, '', '/' + c + location.search);
    enterRoom(c, n);
  };

  return (
    <div class="home">
      <LangToggle class="corner" />
      <Logo />
      <p class="lead">{t('The city sleeps. The family doesn’t.')}</p>
      <RoleStrip />
      <div class="home-form">
        <label class="field">
          <span>{t('Your name')}</span>
          <input
            value={name}
            maxLength={16}
            placeholder={t('e.g. Fadel')}
            autocomplete="nickname"
            onInput={(e) => {
              setName(inputValue(e));
              setErr('');
            }}
            onKeyDown={(e) => e.key === 'Enter' && (mode === 'menu' ? create() : join())}
          />
        </label>
        {mode === 'join' && (
          <label class="field">
            <span>{t('Room code')}</span>
            <input
              class="code-input"
              value={code}
              maxLength={4}
              placeholder="ABCD"
              autocapitalize="characters"
              autocomplete="off"
              onInput={(e) => {
                setCode(inputValue(e).toUpperCase().replace(/[^A-Z]/g, ''));
                setErr('');
              }}
              onKeyDown={(e) => e.key === 'Enter' && join()}
            />
          </label>
        )}
        {err && <p class="error">{err}</p>}
        <div class="stack">
          {mode === 'menu' ? (
            <>
              <button class="btn primary" onClick={create} disabled={busy}>
                {busy ? t('Creating…') : t('Create a room')}
              </button>
              <button class="btn" onClick={() => setMode('join')}>
                {t('Join with a code')}
              </button>
            </>
          ) : (
            <>
              <button class="btn primary" onClick={join}>
                {t('Join room')}
              </button>
              <button class="btn ghost" onClick={() => setMode('menu')}>
                {t('Back')}
              </button>
            </>
          )}
        </div>
      </div>
      <p class="foot">{t('Scan the host’s QR code to join instantly.')}</p>
    </div>
  );
}

export function JoinRoom() {
  const { code, joinError } = useApp();
  const [name, setName] = useState(lastName());
  const [sent, setSent] = useState(false);
  const go = () => {
    const n = name.trim();
    if (!n) return;
    setSent(true);
    joinWithName(n);
    setTimeout(() => setSent(false), 2500);
  };
  return (
    <div class="home">
      <LangToggle class="corner" />
      <Logo small />
      <div class="join-code">{tj('Room {code}', { code: <b>{code}</b> })}</div>
      <div class="home-form">
        <label class="field">
          <span>{t('Your name')}</span>
          <input
            value={name}
            maxLength={16}
            placeholder={t('e.g. Fadel')}
            autocomplete="nickname"
            autofocus
            onInput={(e) => setName(inputValue(e))}
            onKeyDown={(e) => e.key === 'Enter' && go()}
          />
        </label>
        {joinError && <p class="error">{t(joinError)}</p>}
        <div class="stack">
          <button class="btn primary" onClick={go} disabled={!name.trim() || sent}>
            {sent ? t('Joining…') : t('Join the game')}
          </button>
          <button class="btn ghost" onClick={goHome}>
            {t('Back to home')}
          </button>
        </div>
      </div>
    </div>
  );
}

export function Pending() {
  return (
    <div class="home center">
      <Logo small />
      <div class="spinner" />
      <h2>{t('Asking the host to let you back in…')}</h2>
      <p class="muted">{t('That name is already in this room, so the host has to confirm it’s really you.')}</p>
      <button class="btn ghost" onClick={goHome}>
        {t('Cancel')}
      </button>
    </div>
  );
}

export function Gone() {
  const { goneReason } = useApp();
  return (
    <div class="home center">
      <Logo small />
      <h2>{goneReason ? t(goneReason) : t('Disconnected.')}</h2>
      <button class="btn primary" onClick={goHome}>
        {t('Back to home')}
      </button>
    </div>
  );
}

export function Connecting() {
  return (
    <div class="home center">
      <Logo small />
      <div class="spinner" />
      <p class="muted">{t('Connecting…')}</p>
    </div>
  );
}
