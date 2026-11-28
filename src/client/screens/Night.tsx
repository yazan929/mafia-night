import {
  TURN_ORDER,
  effectiveRoles,
  isMafiaRole,
  picksFor,
  type Role,
  type NightKind,
  type PlayerView,
  type StepView,
  type TurnRole,
  type View,
} from '../../shared/types';
import { SOUND_MS } from '../../shared/soundLengths';
import { arrow, quote, roleName, t, turnName } from '../i18n';
import { send, useApp } from '../store';
import { ActionBar, Avatar, DeadBanner, PhaseHead, alive, byId, cls, meOf, nameOf, useNow } from '../ui';

function prompt(kind: NightKind): string {
  switch (kind) {
    case 'mafia':
      return t('Choose your victim');
    case 'healer':
      return t('Choose who to protect');
    case 'inspector':
      return t('Choose who to investigate');
    case 'switcher':
      return t('Choose two players to swap');
    case 'blackmailer':
      return t('Choose who to silence tomorrow');
    default:
      return '';
  }
}

function actLine(who: TurnRole): string {
  switch (who) {
    case 'mafia':
      return t('The Mafia are choosing a victim…');
    case 'switcher':
      return t('The Switcher is swapping two players…');
    case 'healer':
      return t('The Healer is choosing someone to save…');
    case 'inspector':
      return t('The Inspector is investigating…');
    case 'blackmailer':
      return t('The Blackmailer is choosing who to silence…');
  }
}
function sfxLine(who: TurnRole): string {
  switch (who) {
    case 'mafia':
      return t('A gunshot rings out in the dark…');
    case 'switcher':
      return t('Something shifted in the dark…');
    case 'healer':
      return t('The Healer works their magic…');
    case 'inspector':
      return t('Click. The Inspector takes a photo…');
    case 'blackmailer':
      return t('Shhh… someone won’t be talking tomorrow.');
  }
}
const SFX_ICON: Record<TurnRole, string> = {
  mafia: '💥',
  blackmailer: '🤐',
  switcher: '🔀',
  healer: '✨',
  inspector: '📸',
};
/** Short tags for the family's special members on the mafia board. */
function familyTag(r: Role): string | null {
  if (r === 'godfather') return t('GF');
  if (r === 'blackmailer') return t('BM');
  return null;
}

/** What the narrator is saying right now, for the eyes-closed screen. */
function narration(st: StepView): { big: string; line: string; icon?: string } {
  const who = st.who;
  switch (st.part) {
    case 'intro':
      return { big: t('Close your eyes'), line: t('Night falls on the city…') };
    case 'open':
      return { big: t('Eyes closed'), line: t('{role}, open your eyes.', { role: turnName(who!) }) };
    case 'act':
    case 'roulette':
      return { big: t('Eyes closed'), line: actLine(who!) };
    case 'sfx':
      return { big: t('Eyes closed'), line: sfxLine(who!), icon: SFX_ICON[who!] };
    case 'close':
      return { big: t('Eyes closed'), line: t('{role}, close your eyes.', { role: turnName(who!) }) };
    case 'outro':
      return { big: t('Open your eyes'), line: t('The sun is rising…'), icon: '🌅' };
  }
}

function targetsFor(v: View, kind: NightKind): PlayerView[] {
  const a = alive(v);
  // The family can also take out one of their own (or themselves): listed last.
  if (kind === 'mafia') return [...a.filter((p) => !isMafiaRole(p.role)), ...a.filter((p) => isMafiaRole(p.role))];
  if (kind === 'healer' || kind === 'switcher') return a;
  return a.filter((p) => p.id !== v.me);
}

export function Night({ v }: { v: View }) {
  const me = meOf(v);
  const n = v.night;
  if (!n) return null;
  if (!me.inGame) return <Sleep v={v} note={t('A game is in progress. You’ll be dealt in next round.')} />;
  // (With the red "You're dead" setting, the room shows that screen instead of this one.)
  if (!me.alive) return <SpectateNight v={v} />;
  if (n.myTurn) {
    const part = n.step.part;
    if (part === 'open') return <WakeUp v={v} />;
    if (part === 'act') return n.kind === 'mafia' ? <MafiaBoard v={v} /> : <ActionBoard v={v} />;
    if (part === 'roulette') return <Resolve v={v} />;
    return <Sleep v={v} done />;
  }
  return <Sleep v={v} />;
}

/* ---------- eyes closed ---------- */

function ClosedEye() {
  return (
    <svg class="eye" viewBox="0 0 120 60" aria-hidden="true">
      <path d="M10 22 Q60 58 110 22" fill="none" stroke="currentColor" stroke-width="5" stroke-linecap="round" />
      {[22, 41, 60, 79, 98].map((x, i) => {
        const y = 22 + Math.sin(((x - 10) / 100) * Math.PI) * 18;
        const dx = (i - 2) * 4;
        return <line x1={x} y1={y} x2={x + dx} y2={y + 12} stroke="currentColor" stroke-width="4" stroke-linecap="round" />;
      })}
    </svg>
  );
}

function OpenEye() {
  return (
    <svg class="eye open" viewBox="0 0 120 70" aria-hidden="true">
      <path d="M8 35 Q60 -8 112 35 Q60 78 8 35 Z" fill="none" stroke="currentColor" stroke-width="5" stroke-linejoin="round" />
      <circle cx="60" cy="35" r="15" fill="currentColor" />
      <circle cx="66" cy="29" r="5" fill="#0b0a0f" />
    </svg>
  );
}

/** Little bars that move while the narrator (or a sound) is playing. */
function Speaking({ st }: { st: StepView }) {
  const { offset } = useApp();
  const now = useNow(120) + offset;
  const on = !!st.sound && now >= st.at && now < st.at + SOUND_MS[st.sound];
  return (
    <div class={cls('speaking', on && 'on')} aria-hidden="true">
      <i />
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

/** Which roles the narrator calls tonight, with the current one lit. */
function TurnTrack({ v }: { v: View }) {
  const st = v.night!.step;
  const r = effectiveRoles(v.settings, v.players.filter((p) => p.inGame).length);
  const order = TURN_ORDER.filter((w) => (w === 'mafia' ? r.mafia + r.godfather + r.blackmailer : r[w]) > 0);
  const cur = st.who ? order.indexOf(st.who) : st.part === 'outro' ? order.length : -1;
  return (
    <div class="turn-track">
      {order.map((w, i) => (
        <span class={cls('tt', i === cur && 'cur', i < cur && 'past')}>{turnName(w)}</span>
      ))}
    </div>
  );
}

function Sleep({ v, done, note }: { v: View; done?: boolean; note?: string }) {
  const st = v.night!.step;
  const say = narration(st);
  const awake = st.part === 'outro';
  return (
    <div class={cls('screen center night sleep', awake && 'waking')}>
      <p class="kicker">{t('Night {n}', { n: v.round })}</p>
      <div class="sleep-art">{say.icon ? <span class="sleep-icon">{say.icon}</span> : awake ? <OpenEye /> : <ClosedEye />}</div>
      <h1 class="serif">{done ? t('Close your eyes') : say.big}</h1>
      <p class="narration">{quote(say.line)}</p>
      <Speaking st={st} />
      {done && <p class="muted">{t('You’re done for tonight.')}</p>}
      {note && <p class="muted">{note}</p>}
      <TurnTrack v={v} />
    </div>
  );
}

function WakeUp({ v }: { v: View }) {
  const n = v.night!;
  return (
    <div class="screen center night wake">
      <p class="kicker">{t('Night {n} · your turn', { n: v.round })}</p>
      <div class="sleep-art">
        <OpenEye />
      </div>
      <h1 class="serif">{t('Open your eyes')}</h1>
      <p class="narration">{prompt(n.kind)}</p>
      <Speaking st={n.step} />
    </div>
  );
}

/* ---------- mafia: shared live board ---------- */

function MafiaBoard({ v }: { v: View }) {
  const n = v.night!;
  const P = byId(v);
  const board = n.mafia ?? {};
  const team = alive(v).filter((p) => isMafiaRole(p.role));
  const total = team.length;
  const myT = n.mine?.targets[0] ?? null;
  const locked = !!n.mine?.locked;
  const targets = targetsFor(v, 'mafia');

  return (
    <div class="screen night mafia">
      <PhaseHead icon="🔫" title={t('Mafia, wake up')} sub={prompt('mafia')} v={v} />
      <div class="family">
        {team.map((m) => {
          const b = board[m.id];
          return (
            <div class={cls('fam', b?.locked && 'locked')}>
              <Avatar p={m} size={28} />
              <b>{m.id === v.me ? t('You') : m.name}</b>
              {m.role && familyTag(m.role) && <span class="badge gold role-secret">{familyTag(m.role)}</span>}
              <span class="fam-status">
                {b?.target ? `${b.locked ? '🔒' : arrow()} ${P[b.target]?.name ?? '?'}` : t('choosing…')}
              </span>
            </div>
          );
        })}
      </div>
      <div class="grid">
        {targets.map((p) => {
          const hs = team.filter((m) => board[m.id]?.target === p.id);
          return (
            <button
              class={cls('tcard', myT === p.id && 'sel', hs.length > 0 && 'hot')}
              disabled={locked}
              onClick={() => send({ t: 'pick', targets: myT === p.id ? [] : [p.id] })}
            >
              <Avatar p={p} size={44} />
              <span class="tname">{p.id === v.me ? t('You') : p.name}</span>
              {isMafiaRole(p.role) && <span class="fam-tag">{p.id === v.me ? t('yourself') : t('family')}</span>}
              {hs.length > 0 && (
                <span class="count">
                  {hs.length}/{total}
                </span>
              )}
              <span class="chips">
                {hs.map((m) => (
                  <span class={cls('chip', board[m.id]?.locked && 'locked')} title={m.name}>
                    {m.id === v.me ? t('You') : m.name.slice(0, 6)}
                  </span>
                ))}
              </span>
            </button>
          );
        })}
      </div>
      <p class="hint small">
        {t(
          "Tap quietly. You can even take out one of your own, or yourself, to fool the town. If time runs out, whoever hasn't picked gets a random target. Ties go to roulette.",
        )}
      </p>
      <ActionBar>
        <button class="btn primary blood" disabled={!myT || locked} onClick={() => send({ t: 'submit' })}>
          {locked
            ? t('Locked in ✓')
            : myT
              ? myT === v.me
                ? t('Lock in yourself')
                : t('Lock in {name}', { name: P[myT]?.name ?? '?' })
              : t('Pick a target')}
        </button>
      </ActionBar>
    </div>
  );
}

/* ---------- healer / inspector / switcher ---------- */

const ACT_ICON: Partial<Record<NightKind, string>> = {
  healer: '✨',
  inspector: '🔍',
  switcher: '🔀',
  blackmailer: '🤐',
};

function ActionBoard({ v }: { v: View }) {
  const n = v.night!;
  const kind = n.kind;
  const P = byId(v);
  const need = picksFor(kind === 'none' ? null : kind);
  const sel = n.mine?.targets ?? [];
  const locked = !!n.mine?.locked;
  const targets = targetsFor(v, kind);
  const result = kind === 'inspector' ? v.inspections.find((i) => i.round === v.round) : undefined;

  const tap = (id: string) => {
    if (locked) return;
    let next: string[];
    if (need === 1) next = sel[0] === id ? [] : [id];
    else next = sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id].slice(-2);
    send({ t: 'pick', targets: next });
  };

  if (locked && result) {
    return (
      <div class="screen center night">
        <p class="kicker">{t('Your investigation')}</p>
        <Avatar p={P[result.target] ?? { name: '?', alive: true, role: null }} size={96} />
        <h1 class="serif">{nameOf(v, result.target)}</h1>
        <div class={cls('inspect-result', result.isMafia ? 'bad' : 'good')}>{result.isMafia ? t('IS MAFIA') : t('IS NOT MAFIA')}</div>
        <p class="muted">{t('Remember it. Close your eyes when the narrator says so.')}</p>
      </div>
    );
  }

  const nm = (id: string) => (id === v.me ? t('yourself') : P[id]?.name ?? '?');
  let label = t('Confirm');
  if (sel.length === need) {
    if (kind === 'healer') label = t('Protect {name}', { name: nm(sel[0]!) });
    else if (kind === 'inspector') label = t('Investigate {name}', { name: nm(sel[0]!) });
    else if (kind === 'blackmailer') label = t('Silence {name}', { name: nm(sel[0]!) });
    else label = t('Swap {a} ⇄ {b}', { a: nm(sel[0]!), b: nm(sel[1]!) });
  } else label = need === 2 ? (sel.length === 1 ? t('Pick 1 more') : t('Pick 2 more')) : t('Pick a player');

  return (
    <div class="screen night">
      <PhaseHead
        icon={ACT_ICON[kind] ?? '🌙'}
        title={t('{role}, wake up', { role: turnName(kind as TurnRole) })}
        sub={prompt(kind)}
        v={v}
      />
      <div class="grid">
        {targets.map((p) => {
          const i = sel.indexOf(p.id);
          return (
            <button class={cls('tcard', i >= 0 && 'sel')} disabled={locked} onClick={() => tap(p.id)}>
              <Avatar p={p} size={44} />
              <span class="tname">{p.id === v.me ? t('You') : p.name}</span>
              {need === 2 && i >= 0 && <span class="count">{i + 1}</span>}
            </button>
          );
        })}
      </div>
      <p class="hint small">{t('Tap quietly. If time runs out, your current pick still counts.')}</p>
      <ActionBar>
        <button class="btn primary" disabled={locked || sel.length !== need} onClick={() => send({ t: 'submit' })}>
          {locked ? t('Done ✓') : label}
        </button>
      </ActionBar>
    </div>
  );
}

/* ---------- spectators ---------- */

function SpectateNight({ v }: { v: View }) {
  const n = v.night!;
  const P = byId(v);
  const living = alive(v);
  const mafia = n.mafia ?? {};
  const acts = n.acts ?? {};
  const st = n.step;
  const say = narration(st);
  const acting = (p: PlayerView) => (st.who === 'mafia' ? isMafiaRole(p.role) : p.role === st.who);
  return (
    <div class="screen night">
      <PhaseHead icon="👻" title={t('Night {n}', { n: v.round })} sub={t("You're watching from the other side")} />
      <DeadBanner v={v} />
      <div class="spec-now">
        <Speaking st={st} />
        <span>{quote(say.line)}</span>
        {n.fake && <em>{t('Nobody alive has this role: the turn is faked so the others can’t tell.')}</em>}
      </div>
      <div class="spectate">
        {living.map((p) => {
          // The family's vote, and (for roles that wake twice) their own pick too.
          const m = isMafiaRole(p.role);
          const own = acts[p.id];
          const useOwn = !m || (st.who !== 'mafia' && !!own);
          const pick = useOwn ? (own?.targets ?? []) : mafia[p.id]?.target ? [mafia[p.id]!.target!] : [];
          const lock = useOwn ? own?.locked : mafia[p.id]?.locked;
          return (
            <div class={cls('spec-row', acting(p) && st.part !== 'intro' && st.part !== 'outro' && 'acting')}>
              <Avatar p={p} size={32} />
              <span class="spec-name">
                <b>{p.name}</b>
                <small class="role-secret">{p.role ? roleName(p.role) : ''}</small>
              </span>
              <span class={cls('spec-pick', lock && 'locked')}>
                {pick.length ? `${lock ? '🔒' : arrow()} ${pick.map((x) => P[x]?.name ?? '?').join(' ⇄ ')}` : ''}
              </span>
            </div>
          );
        })}
      </div>
      {n.target && <p class="hint small">{t('Mafia target: {name}', { name: nameOf(v, n.target) })}</p>}
      <TurnTrack v={v} />
    </div>
  );
}

/* ---------- end of the mafia's turn: roulette ---------- */

const SPIN = 3200;
const ROLL = 2500;

function Resolve({ v }: { v: View }) {
  const n = v.night!;
  const { offset } = useApp();
  const now = useNow(50);
  const P = byId(v);
  const tm = v.timer;
  const start = tm && tm.endsAt !== null ? tm.endsAt - tm.total - offset : now;
  const el = now - start - 400;
  const spins = n.spins ?? [];
  const done = spins.length === 0 || el >= spins.length * SPIN;
  if (done) {
    return (
      <div class="screen center night">
        <p class="kicker">{t('Tonight’s target')}</p>
        {n.target ? (
          <div class="target-reveal">
            <Avatar p={P[n.target] ?? { name: '?', alive: true, role: null }} size={96} />
            <h1 class="serif">{nameOf(v, n.target)}</h1>
            <p class="muted">{t('Unless someone saves them…')}</p>
          </div>
        ) : (
          <h1 class="serif">{t('No target')}</h1>
        )}
      </div>
    );
  }
  const idx = Math.min(spins.length - 1, Math.max(0, Math.floor(el / SPIN)));
  const sp = spins[idx]!;
  const tt = Math.min(1, Math.max(0, (el - idx * SPIN) / ROLL));
  const count = sp.candidates.length;
  const ci = Math.max(0, sp.candidates.indexOf(sp.chosen));
  const steps = count * 3 + ci;
  const eased = 1 - Math.pow(1 - tt, 3);
  const hi = tt >= 1 ? ci : Math.floor(eased * steps) % count;
  return (
    <div class="screen center night">
      <p class="kicker">🎰 {t('Roulette')}</p>
      <h2>
        {sp.forId
          ? sp.forId === v.me
            ? t('You didn’t choose in time')
            : t('{name} didn’t choose in time', { name: nameOf(v, sp.forId) })
          : t('Tie! The roulette decides')}
      </h2>
      <div class="roulette">
        {sp.candidates.map((id, i) => (
          <div class={cls('ro-item', i === hi && 'hi', tt >= 1 && i === ci && 'win')}>{nameOf(v, id)}</div>
        ))}
      </div>
    </div>
  );
}
