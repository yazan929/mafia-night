import { useEffect, useState } from 'preact/hooks';
import { ROLE_INFO, isMafiaRole, type Phase, type View } from '../../shared/types';
import { setMuted, useSound } from '../sound';
import { leaveRoom, roomUrl, send, toast, useApp } from '../store';
import {
  DeviceLine,
  HostTools,
  Modal,
  RoleCard,
  TieRulePicker,
  Toggle,
  alive,
  cls,
  meOf,
  setRolesShown,
  useNow,
  useRolesShown,
} from '../ui';
import { Dawn, Day, Defense, GameOver, Reveal, Suicide, Tie, Verdict, Vote } from './Day';
import { DeathScreen, showDeathScreen } from './Dead';
import { Lobby } from './Lobby';
import { MovesModal } from './Moves';
import { Night } from './Night';

const PHASE_LABEL = (v: View): string => {
  switch (v.phase) {
    case 'lobby':
      return 'Lobby';
    case 'reveal':
      return 'Your role';
    case 'night':
      return `Night ${v.round}`;
    case 'dawn':
      return `Morning ${v.round}`;
    case 'day':
      return `Day ${v.round}`;
    case 'vote':
      return v.vote?.judgment ? 'Final vote' : `Vote · Day ${v.round}`;
    case 'defense':
      return 'Defense';
    case 'tie':
      return 'Tie';
    case 'suicide':
      return 'Last revenge';
    case 'verdict':
      return 'Verdict';
    case 'gameover':
      return 'Game over';
  }
};

const NEXT_LABEL: Partial<Record<Phase, string>> = {
  reveal: 'Start night',
  night: 'Skip',
  dawn: 'Start day',
  day: 'Start vote',
  vote: 'Close vote',
  defense: 'Next speaker',
  suicide: 'Random pick',
  verdict: 'Next night',
  gameover: 'New game',
};

/** Keeps the screen on during a game, so the narrator never stops for a locked phone. */
function useWakeLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    let lock: WakeLockSentinel | null = null;
    let done = false;
    // Older iPhones (and home-screen apps before iOS 18.4) have no wake lock: a tiny
    // muted video playing on a loop keeps the screen on there instead.
    let video: HTMLVideoElement | null = null;
    const fallback = () => {
      if (!video) {
        video = document.createElement('video');
        video.setAttribute('playsinline', '');
        video.setAttribute('muted', '');
        video.muted = true;
        video.loop = true;
        video.src = '/nosleep.mp4';
        video.style.cssText = 'position:fixed;width:1px;height:1px;opacity:0.01;pointer-events:none;bottom:0;left:0';
        document.body.appendChild(video);
      }
      if (video.paused) void video.play().catch(() => {});
    };
    const req = async () => {
      if (done || document.visibilityState !== 'visible') return;
      if (!('wakeLock' in navigator)) return fallback();
      try {
        lock = await navigator.wakeLock.request('screen');
      } catch {
        fallback();
      }
    };
    const onVis = () => void req();
    // A video may only start after a tap on some phones: retry on taps until it runs.
    const onTap = () => {
      if (video?.paused) void video.play().catch(() => {});
    };
    void req();
    document.addEventListener('visibilitychange', onVis);
    window.addEventListener('touchend', onTap, { passive: true });
    window.addEventListener('click', onTap);
    return () => {
      done = true;
      document.removeEventListener('visibilitychange', onVis);
      window.removeEventListener('touchend', onTap);
      window.removeEventListener('click', onTap);
      lock?.release().catch(() => {});
      video?.pause();
      video?.remove();
    };
  }, [active]);
}

export function Room() {
  const { view, status, offset } = useApp();
  const v = view!;
  // Ticks only during the morning reveal (a victim's screen turns red after the news).
  const now = useNow(v.phase === 'dawn' && v.dawn ? 200 : 60_000);
  const dead = showDeathScreen(v, now + offset);
  const me = meOf(v);
  const isHost = v.hostId === v.me;
  const [peek, setPeek] = useState(false);
  const [moves, setMoves] = useState(false);
  const [menu, setMenu] = useState(false);
  const phaseKey = `${v.phase}:${v.round}`;
  const sound = useSound();
  const inPlay = v.phase !== 'lobby';
  // Role pictures stay hidden mid-game (anyone glancing at a phone could see them)
  // until this phone's owner taps the eye. They hide again at the next phase.
  const rolesShown = useRolesShown();
  const secretPhase = inPlay && v.phase !== 'gameover';
  const hideRoles = secretPhase && !rolesShown;

  useWakeLock(v.phase !== 'lobby');
  useEffect(() => {
    if (v.phase !== 'lobby') navigator.vibrate?.(60);
    setRolesShown(false);
  }, [phaseKey]);

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(roomUrl(v.code));
      toast('Room link copied');
    } catch {
      toast(`Room code: ${v.code}`);
    }
  };

  return (
    <div class={cls('room', `ph-${v.phase}`, dead && 'is-dead', hideRoles && 'roles-hidden')}>
      <header class="top">
        <button class="code-chip" onClick={copyLink}>
          #{v.code}
        </button>
        <div class="top-phase">{PHASE_LABEL(v)}</div>
        <div class="top-right">
          <button
            class={cls('iconbtn', inPlay && sound.locked && !sound.muted && 'nudge')}
            onClick={() => setMuted(!sound.muted)}
            aria-label={sound.muted ? 'Turn sound on' : 'Turn sound off'}
          >
            {sound.muted ? '🔇' : '🔊'}
          </button>
          {secretPhase && (
            <button
              class={cls('iconbtn', rolesShown && 'on')}
              onClick={() => setRolesShown(!rolesShown)}
              aria-label={rolesShown ? 'Hide role pictures' : 'Show role pictures'}
              title={rolesShown ? 'Hide role pictures' : 'Show role pictures'}
            >
              {rolesShown ? '🙈' : '👁'}
            </button>
          )}
          {me.role && me.inGame && v.phase !== 'lobby' && (
            <button class="iconbtn" onClick={() => setPeek(true)} aria-label="Show my role">
              🃏
            </button>
          )}
          {me.inGame && secretPhase && v.moves.length > 0 && (
            <button class="iconbtn" onClick={() => setMoves(true)} aria-label="What I did last round" title="What I did last round">
              📜
            </button>
          )}
          <span class={cls('conn', status)} title={status} />
        </div>
      </header>

      {status !== 'open' && <div class="reconnect">Reconnecting…</div>}
      {status === 'open' && inPlay && sound.locked && !sound.muted && (
        <div class="sound-nudge">🔈 Tap anywhere to turn on the narrator’s voice</div>
      )}
      {isHost && v.phase !== 'lobby' && <HostBar v={v} onMenu={() => setMenu(true)} />}
      {v.canClaimHost && (
        <div class="claim">
          The host is away.{' '}
          <button class="btn small" onClick={() => send({ t: 'claimHost' })}>
            Take over hosting
          </button>
        </div>
      )}

      <main class="content">
        <PhaseScreen v={v} dead={dead} />
      </main>

      {v.paused && (
        <div class="paused">
          <div class="paused-inner">
            <div class="big-emoji">⏸</div>
            <h1 class="serif">Paused</h1>
            <p class="muted">The host paused the game.</p>
            {isHost && (
              <button class="btn primary" onClick={() => send({ t: 'resume' })}>
                Resume
              </button>
            )}
          </div>
        </div>
      )}

      {isHost && v.rejoins.length > 0 && (
        <Modal>
          <h2>Let them back in?</h2>
          <p>
            Someone on a new device wants to rejoin as <b>{v.rejoins[0]!.name}</b>.
          </p>
          <div class="stack">
            <button class="btn primary" onClick={() => send({ t: 'approve', id: v.rejoins[0]!.id, ok: true })}>
              Yes, it’s them
            </button>
            <button class="btn" onClick={() => send({ t: 'approve', id: v.rejoins[0]!.id, ok: false })}>
              No
            </button>
          </div>
        </Modal>
      )}

      {moves && <MovesModal v={v} onClose={() => setMoves(false)} />}

      {peek && me.role && (
        <Modal onClose={() => setPeek(false)}>
          <RoleCard role={me.role} />
          {isMafiaRole(me.role) && (
            <p class="mates">
              <b>Family:</b>{' '}
              {v.players
                .filter((p) => p.inGame && p.id !== me.id && isMafiaRole(p.role))
                .map((p) => `${p.name}${p.alive ? '' : ' (dead)'}`)
                .join(', ') || 'just you'}
            </p>
          )}
          {v.inspections.length > 0 && (
            <div class="notes">
              {v.inspections.map((i) => (
                <div class="note">
                  <span>
                    Night {i.round}: <b>{v.players.find((p) => p.id === i.target)?.name}</b>
                  </span>
                  <span class={cls('verdict-tag', i.isMafia ? 'bad' : 'good')}>{i.isMafia ? 'MAFIA' : 'NOT MAFIA'}</span>
                </div>
              ))}
            </div>
          )}
          <button class="btn" onClick={() => setPeek(false)}>
            Hide
          </button>
        </Modal>
      )}

      {menu && <HostMenu v={v} onClose={() => setMenu(false)} />}
      <RingFlash v={v} />
    </div>
  );
}

/** Full-screen flash when the host rings this phone, so everyone sees whose it is. */
function RingFlash({ v }: { v: View }) {
  const { ringAt } = useApp();
  const [show, setShow] = useState(false);
  useEffect(() => {
    if (!ringAt || Date.now() - ringAt > 3800) return;
    setShow(true);
    const t = setTimeout(() => setShow(false), 3800);
    return () => clearTimeout(t);
  }, [ringAt]);
  if (!show) return null;
  return (
    <button class="ring-flash" onClick={() => setShow(false)}>
      <span class="ring-icon">📳</span>
      <span class="kicker">The host is ringing this phone</span>
      <span class="ring-name">{meOf(v).name}</span>
    </button>
  );
}

function PhaseScreen({ v, dead }: { v: View; dead: boolean }) {
  if (dead) return <DeathScreen v={v} />;
  switch (v.phase) {
    case 'lobby':
      return <Lobby v={v} />;
    case 'reveal':
      return <Reveal v={v} />;
    case 'night':
      return <Night v={v} />;
    case 'dawn':
      return <Dawn v={v} />;
    case 'day':
      return <Day v={v} />;
    case 'vote':
      return <Vote v={v} />;
    case 'defense':
      return <Defense v={v} />;
    case 'tie':
      return <Tie v={v} />;
    case 'suicide':
      return <Suicide v={v} />;
    case 'verdict':
      return <Verdict v={v} />;
    case 'gameover':
      return <GameOver v={v} />;
  }
}

function HostBar({ v, onMenu }: { v: View; onMenu: () => void }) {
  let label = NEXT_LABEL[v.phase];
  if (v.phase === 'reveal') {
    const inGame = v.players.filter((p) => p.inGame);
    label = `Start night · ${inGame.filter((p) => p.ready).length}/${inGame.length} ready`;
  }
  if (v.phase === 'defense' && v.defense && v.defense.i >= v.defense.order.length - 1)
    label = v.defense.trial ? 'Start final vote' : 'Start revote';
  return (
    <div class="hostbar">
      <span class="hb-tag">HOST</span>
      {v.phase !== 'gameover' && (
        <button class="hb-btn" onClick={() => send({ t: v.paused ? 'resume' : 'pause' })}>
          {v.paused ? '▶' : '⏸'}
        </button>
      )}
      {v.timer && (v.phase !== 'night' || v.night?.step.part === 'act') && (
        <button class="hb-btn" onClick={() => send({ t: 'addTime', sec: 30 })}>
          +30s
        </button>
      )}
      {label && (
        <button class="hb-btn next" disabled={v.paused} onClick={() => send({ t: 'next' })}>
          {label} ›
        </button>
      )}
      <button class="hb-btn" onClick={onMenu} aria-label="Host menu">
        ⋯
      </button>
    </div>
  );
}

function HostMenu({ v, onClose }: { v: View; onClose: () => void }) {
  const [sel, setSel] = useState<string | null>(null);
  const others = v.players.filter((p) => p.id !== v.me && !p.left);
  const living = alive(v).length;
  return (
    <Modal onClose={onClose}>
      <h2>Host controls</h2>
      <Toggle
        label="Reveal roles on death"
        on={v.settings.revealOnDeath}
        onChange={(x) => send({ t: 'settings', settings: { revealOnDeath: x } })}
      />
      <Toggle
        label="Dead players see everything"
        hint="Off: their screen turns red with “You’re dead”"
        on={v.settings.deadView === 'spectate'}
        onChange={(x) => send({ t: 'settings', settings: { deadView: x ? 'spectate' : 'dead' } })}
      />
      <Toggle
        label="Morning reveal"
        hint="Who died, in big letters, with a sound"
        on={v.settings.dawnShow}
        onChange={(x) => send({ t: 'settings', settings: { dawnShow: x } })}
      />
      {v.settings.dawnShow && (
        <Toggle
          label="Zelda chest sound first"
          hint="A shaking chest and the Zelda jingle before the news"
          on={v.settings.dawnChest}
          onChange={(x) => send({ t: 'settings', settings: { dawnChest: x } })}
        />
      )}
      <Toggle
        label="Day starts by itself"
        hint="The day timer starts a few seconds after the morning news"
        on={v.settings.autoDay}
        onChange={(x) => send({ t: 'settings', settings: { autoDay: x } })}
      />
      <Toggle
        label="Defend before going out"
        hint="Most votes: they defend themselves, then everyone votes Out or Spare"
        on={v.settings.trial}
        onChange={(x) => send({ t: 'settings', settings: { trial: x } })}
      />
      <TieRulePicker v={v} />
      <h3 class="mt">Players · {living} alive</h3>
      <div class="plist">
        {others.map((p) => (
          <div class={cls('prow', sel === p.id && 'open')}>
            <button class="prow-main" onClick={() => setSel(sel === p.id ? null : p.id)}>
              <span class="pname">
                {p.name}
                {p.inGame && !p.alive && <em> · dead</em>}
                {!p.inGame && <em> · waiting</em>}
                {p.role && <em class="role-secret"> · {ROLE_INFO[p.role].name}</em>}
                <DeviceLine p={p} />
              </span>
              <span class={cls('dot', p.online ? 'on' : 'off')} />
            </button>
            {sel === p.id && (
              <div class="prow-actions">
                <HostTools p={p} self={false} />
                <button class="btn small" onClick={() => send({ t: 'transferHost', pid: p.id })}>
                  Make host
                </button>
                <button
                  class="btn small danger"
                  onClick={() => confirm(`Remove ${p.name}? If they're alive, they die and leave the game.`) && send({ t: 'kick', pid: p.id })}
                >
                  Kick
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
      <div class="stack mt">
        <button
          class="btn danger"
          onClick={() => {
            if (confirm('End this game and go back to the lobby?')) {
              send({ t: 'endGame' });
              onClose();
            }
          }}
        >
          End game → lobby
        </button>
        <button class="btn ghost danger-text" onClick={() => confirm('Leave this room? Hosting passes to someone else.') && leaveRoom()}>
          Leave room
        </button>
        <button class="btn" onClick={onClose}>
          Close
        </button>
      </div>
    </Modal>
  );
}
