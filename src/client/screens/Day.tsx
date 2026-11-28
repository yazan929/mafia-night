import { useEffect, useState } from 'preact/hooks';
import { ROLE_INFO, isMafiaRole, type LogEntry, type PlayerView, type View } from '../../shared/types';
import { CardBack, ROLE_COLOR } from '../art';
import { send, useApp } from '../store';
import {
  ActionBar,
  Avatar,
  DeadBanner,
  PhaseHead,
  RoleCard,
  RoleCounts,
  Secret,
  alive,
  byId,
  cls,
  meOf,
  nameOf,
  Timer,
  fmt,
  useNow,
  useRemaining,
} from '../ui';

/* ---------- role reveal ---------- */

export function Reveal({ v }: { v: View }) {
  const me = meOf(v);
  const [flip, setFlip] = useState(false);
  if (!me.inGame || !me.role) {
    return (
      <div class="screen center">
        <PhaseHead icon="🃏" title="Cards are being dealt" />
        <p class="muted">A game is starting. You’ll be dealt in next round.</p>
      </div>
    );
  }
  const inGame = v.players.filter((p) => p.inGame);
  const ready = inGame.filter((p) => p.ready).length;
  const mates = v.players.filter((p) => p.id !== me.id && p.inGame && isMafiaRole(p.role));
  return (
    <div class="screen reveal">
      <p class="hint">{flip ? 'Keep it secret. Tap the card to hide it.' : 'Make sure nobody is looking, then tap your card.'}</p>
      <button class={cls('flip', flip && 'on')} onClick={() => setFlip((f) => !f)}>
        <div class="flip-inner">
          <div class="face back">
            <CardBack />
          </div>
          <div class="face front">
            <RoleCard role={me.role} />
          </div>
        </div>
      </button>
      {flip && isMafiaRole(me.role) && (
        <div class="mates">
          <b>Your family:</b>{' '}
          {mates.length
            ? mates.map((m) => (
                <span class="mate">
                  {m.name}
                  {m.role === 'godfather' ? ' (Godfather)' : ''}
                </span>
              ))
            : 'You work alone.'}
        </div>
      )}
      <div class="card">
        <h3>In this game</h3>
        <RoleCounts v={v} />
      </div>
      <ActionBar>
        <button class="btn primary" disabled={me.ready} onClick={() => send({ t: 'ready' })}>
          {me.ready ? `Ready ✓ · ${ready}/${inGame.length}` : 'I’ve seen my role'}
        </button>
      </ActionBar>
    </div>
  );
}

/* ---------- shared pieces ---------- */

function DeathCard({ v, p, text, sub }: { v: View; p: PlayerView | undefined; text: string; sub?: string }) {
  if (!p) return null;
  const you = p.id === v.me;
  return (
    <div class="death" style={p.role ? `--accent:${ROLE_COLOR[p.role]}` : ''}>
      <Avatar p={p} size={64} />
      <div>
        <h2>{you ? `You ${text.replace(/^was /, 'were ')}` : `${p.name} ${text}`}</h2>
        {p.role && (
          <p class="role-line">
            {you ? 'You' : 'They'} were the {ROLE_INFO[p.role].name}.
          </p>
        )}
        {sub && <p class="muted">{sub}</p>}
      </div>
    </div>
  );
}

function PeopleBoard({ v }: { v: View }) {
  const players = v.players.filter((p) => p.inGame);
  return (
    <div class="people">
      {players.map((p) => (
        <div class={cls('person', !p.alive && 'dead')}>
          <Avatar p={p} size={44} />
          <span>{p.id === v.me ? 'You' : p.name}</span>
          {!p.alive && <small>{p.left ? 'left' : p.role ? ROLE_INFO[p.role].name : 'dead'}</small>}
          {p.alive && v.silenced?.includes(p.id) && <small class="hush">🤐 silenced</small>}
          {p.alive && !p.online && <small class="away">away</small>}
        </div>
      ))}
    </div>
  );
}

/** Who the Blackmailer silenced today: a banner for them, a note for everyone else. */
function Silenced({ v }: { v: View }) {
  const list = v.silenced ?? [];
  if (!list.length) return null;
  if (list.includes(v.me))
    return (
      <div class="hush-banner me">
        <span class="hush-icon">🤐</span>
        <span>
          <b>You’re silenced today.</b> Don’t say a word until night falls. You can still vote.
        </span>
      </div>
    );
  return (
    <div class="hush-banner">
      <span class="hush-icon">🤐</span>
      <span>
        <b>{list.map((id) => nameOf(v, id)).join(' and ')}</b> can’t talk today.
      </span>
    </div>
  );
}

function InspectorNotes({ v, onlyRound }: { v: View; onlyRound?: number }) {
  const list = onlyRound ? v.inspections.filter((i) => i.round === onlyRound) : v.inspections;
  if (!list.length) return null;
  const label = onlyRound ? 'Your investigation result' : 'Your investigation notes';
  return (
    <Secret label={label}>
      <div class="notes">
        {list.map((i) => (
          <div class="note">
            <span>
              Night {i.round}: <b>{nameOf(v, i.target)}</b>
            </span>
            <span class={cls('verdict-tag', i.isMafia ? 'bad' : 'good')}>{i.isMafia ? 'MAFIA' : 'NOT MAFIA'}</span>
          </div>
        ))}
      </div>
    </Secret>
  );
}

/* ---------- dawn ---------- */

/** A treasure chest: shakes while the reveal sound builds, bursts open when it hits. */
function Chest({ open, shake }: { open: boolean; shake: boolean }) {
  return (
    <svg class={cls('chest', open && 'open', shake && 'shake')} viewBox="0 0 200 170" aria-hidden="true">
      <defs>
        <linearGradient id="ch-wood" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#9a5a26" />
          <stop offset="1" stop-color="#5a300f" />
        </linearGradient>
        <linearGradient id="ch-gold" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ffe48e" />
          <stop offset="1" stop-color="#c38f1a" />
        </linearGradient>
        <radialGradient id="ch-light" cx="50%" cy="100%" r="90%">
          <stop offset="0" stop-color="#fffbe0" stop-opacity="0.95" />
          <stop offset="1" stop-color="#ffd54a" stop-opacity="0" />
        </radialGradient>
      </defs>
      <path class="ch-rays" fill="url(#ch-light)" d="M100 92 20 0h40ZM100 92 82 0h36ZM100 92 140 0h40ZM100 92 0 30v24ZM100 92 200 30v24Z" />
      <rect x="28" y="88" width="144" height="72" rx="8" fill="url(#ch-wood)" stroke="#3a1d08" stroke-width="3" />
      <rect x="44" y="88" width="14" height="72" fill="url(#ch-gold)" />
      <rect x="142" y="88" width="14" height="72" fill="url(#ch-gold)" />
      <rect x="28" y="88" width="144" height="10" fill="url(#ch-gold)" />
      <rect x="87" y="95" width="26" height="31" rx="4" fill="url(#ch-gold)" stroke="#7a5410" stroke-width="2" />
      <circle cx="100" cy="108" r="4" fill="#3a1d08" />
      <rect x="98.5" y="109" width="3" height="9" fill="#3a1d08" />
      <g class="ch-lid">
        <path d="M28 90V66c0-30 34-44 72-44s72 14 72 44v24Z" fill="url(#ch-wood)" stroke="#3a1d08" stroke-width="3" />
        <path d="M44 88V50c2-10 7-16 14-19v57ZM156 88V50c-2-10-7-16-14-19v57Z" fill="url(#ch-gold)" />
        <rect x="28" y="80" width="144" height="10" fill="url(#ch-gold)" />
      </g>
    </svg>
  );
}

/** Big enough to fill the width, small enough that a 16-letter name still fits. */
const fitName = (name: string) => Math.round(Math.min(86, 320 / Math.max(3.4, name.length * 0.62)));

export function Dawn({ v }: { v: View }) {
  const P = byId(v);
  const died = v.died ?? [];
  const { offset } = useApp();
  const now = useNow(100) + offset;
  const show = v.dawn;
  const revealed = !show || now >= show.revealAt;
  const dayIn = useRemaining(v);
  useEffect(() => {
    if (show && revealed) navigator.vibrate?.(died.length ? [300, 100, 300] : 150);
  }, [revealed]);

  if (show && !revealed) {
    return (
      <div class="screen center dawn suspense">
        <p class="kicker">Morning {v.round}</p>
        <Chest open={false} shake={show.revealAt - now < 2600} />
        <h1 class="serif">The city wakes up…</h1>
        <p class="muted">Who made it through the night?</p>
      </div>
    );
  }

  return (
    <div class={cls('screen dawn', show && 'revealed')}>
      <PhaseHead icon="🌅" title={`Morning ${v.round}`} sub="The city wakes up…" />
      {dayIn !== null && <div class="day-in">☀️ The day starts in {Math.ceil(dayIn / 1000)}s</div>}
      <DeadBanner v={v} />
      {show ? (
        <div class="news">
          {show.chest && <Chest open shake={false} />}
          {died.length === 0 ? (
            <>
              <div class="news-big good">
                Nobody
                <br />
                died!
              </div>
              <p class="news-sub">🕊️ Everyone made it through the night.</p>
            </>
          ) : (
            died.map((id) => {
              const p = P[id];
              const you = id === v.me;
              const name = you ? 'You' : (p?.name ?? '?');
              return (
                <div class="news-death">
                  {p && <Avatar p={p} size={84} />}
                  <div class="news-big bad" style={`font-size:${fitName(name)}px`}>
                    {name}
                  </div>
                  <p class="news-sub">
                    {you ? 'were killed tonight 💀' : 'was killed tonight 💀'}
                    {p?.role && (
                      <>
                        <br />
                        {you ? 'You were' : 'They were'} the {ROLE_INFO[p.role].name}.
                      </>
                    )}
                  </p>
                </div>
              );
            })
          )}
        </div>
      ) : died.length === 0 ? (
        <div class="announce">
          <div class="big-emoji">🕊️</div>
          <h2 class="serif">Nobody died tonight.</h2>
        </div>
      ) : (
        died.map((id) => <DeathCard v={v} p={P[id]} text="was found dead." />)
      )}
      <div class={cls('dawn-rest', show && 'fade-in')}>
        <Silenced v={v} />
        <InspectorNotes v={v} onlyRound={v.round} />
        <PeopleBoard v={v} />
      </div>
      {v.hostId !== v.me && <div class="waiting-pill">The host will start the day</div>}
    </div>
  );
}

/* ---------- day discussion ---------- */

export function Day({ v }: { v: View }) {
  return (
    <div class="screen day">
      <PhaseHead icon="☀️" title={`Day ${v.round}`} sub="Talk it out. Who’s lying?" v={v} big />
      <DeadBanner v={v} />
      <Silenced v={v} />
      <InspectorNotes v={v} />
      <PeopleBoard v={v} />
      <p class="hint small">Voting starts when the timer ends (or when the host starts it).</p>
    </div>
  );
}

/* ---------- vote ---------- */

/** After their defense: everyone votes Out or Spare on the most-voted player. */
function Judgment({ v }: { v: View }) {
  const vt = v.vote!;
  const me = meOf(v);
  const P = byId(v);
  const id = vt.judgment!;
  const p = P[id];
  const accused = id === v.me;
  const canVote = me.inGame && me.alive && !accused;
  const myVote = vt.votes[v.me] ?? null;
  const voters = (k: string) => Object.keys(vt.votes).filter((x) => vt.votes[x] === k && P[x]?.alive && x !== id);
  const out = voters('out');
  const spare = voters('spare');
  const living = alive(v).filter((x) => x.id !== id).length;
  const pick = (k: 'out' | 'spare') => canVote && send({ t: 'vote', target: myVote === k ? null : k });
  const names = (list: string[]) => list.map((x) => (x === v.me ? 'You' : P[x]?.name)).join(', ');
  return (
    <div class="screen vote judgment">
      <PhaseHead
        icon="⚖️"
        title="Final vote"
        sub={accused ? 'The town is deciding about you.' : `Out or spare ${p?.name ?? '?'}? Tap to vote, tap again to cancel`}
        v={v}
      />
      <DeadBanner v={v} />
      <div class="judge-who">
        {p && <Avatar p={p} size={84} />}
        <h1 class="serif">{accused ? 'You' : p?.name}</h1>
        <p class="muted">{accused ? 'You can’t vote on yourself.' : 'They had their say. Out only if more vote Out than Spare.'}</p>
      </div>
      <div class="judge-btns">
        <button class={cls('jbtn out', myVote === 'out' && 'sel')} disabled={!canVote} onClick={() => pick('out')}>
          <span class="jicon">👎</span>
          <b>Out</b>
          <span class="jcount">{out.length}</span>
          <small>{names(out)}</small>
        </button>
        <button class={cls('jbtn spare', myVote === 'spare' && 'sel')} disabled={!canVote} onClick={() => pick('spare')}>
          <span class="jicon">🙏</span>
          <b>Spare</b>
          <span class="jcount">{spare.length}</span>
          <small>{names(spare)}</small>
        </button>
      </div>
      <div class="progress-line">
        {out.length + spare.length}/{living} voted
      </div>
    </div>
  );
}

export function Vote({ v }: { v: View }) {
  if (v.vote?.judgment) return <Judgment v={v} />;
  return <PickVote v={v} />;
}

function PickVote({ v }: { v: View }) {
  const vt = v.vote!;
  const me = meOf(v);
  const P = byId(v);
  const canVote = me.inGame && me.alive;
  const myVote = vt.votes[v.me] ?? null;
  const voters = (id: string) => Object.keys(vt.votes).filter((k) => vt.votes[k] === id && P[k]?.alive);
  const candidates = vt.candidates.filter((id) => P[id]?.alive);
  const max = Math.max(1, ...candidates.map((c) => voters(c).length), voters('skip').length);
  const voteFor = (id: string) => {
    if (!canVote) return;
    send({ t: 'vote', target: myVote === id ? null : id });
  };
  const living = alive(v).length;
  const cast = Object.keys(vt.votes).filter((k) => P[k]?.alive).length;

  return (
    <div class="screen vote">
      <PhaseHead
        icon="⚖️"
        title={vt.revote ? 'Revote' : `Vote · Day ${v.round}`}
        sub={vt.revote ? 'Only the tied players can be voted out' : 'Who goes out? Tap to vote, tap again to cancel'}
        v={v}
      />
      <DeadBanner v={v} />
      <Silenced v={v} />
      <div class="vote-list">
        {candidates.map((id) => {
          const vs = voters(id);
          const self = id === v.me;
          return (
            <button class={cls('vrow', myVote === id && 'sel')} disabled={!canVote || self} onClick={() => voteFor(id)}>
              <Avatar p={P[id]!} size={40} />
              <span class="vname">
                <b>{self ? 'You' : P[id]!.name}</b>
                <span class="voters">{vs.map((x) => (x === v.me ? 'You' : P[x]?.name)).join(', ')}</span>
              </span>
              <span class="vcount">{vs.length}</span>
              <i class="vbar" style={`width:${(vs.length / max) * 100}%`} />
            </button>
          );
        })}
        <button class={cls('vrow skip', myVote === 'skip' && 'sel')} disabled={!canVote} onClick={() => voteFor('skip')}>
          <span class="avatar skip-av">∅</span>
          <span class="vname">
            <b>Skip: nobody goes out</b>
            <span class="voters">{voters('skip').map((x) => (x === v.me ? 'You' : P[x]?.name)).join(', ')}</span>
          </span>
          <span class="vcount">{voters('skip').length}</span>
          <i class="vbar" style={`width:${(voters('skip').length / max) * 100}%`} />
        </button>
      </div>
      <div class="progress-line">
        {cast}/{living} voted
      </div>
    </div>
  );
}

/* ---------- tie: each tied player defends themselves ---------- */

export function Defense({ v }: { v: View }) {
  const d = v.defense!;
  const P = byId(v);
  const speaker = d.order[d.i];
  const sp = speaker ? P[speaker] : undefined;
  const mine = speaker === v.me;
  useEffect(() => {
    if (mine) navigator.vibrate?.([200, 100, 200]);
  }, [speaker]);
  const names = d.tied.map((id) => (id === v.me ? 'you' : P[id]?.name ?? '?')).join(' and ');
  return (
    <div class="screen defense">
      <PhaseHead
        icon="🎤"
        title={d.trial ? 'Most votes: time to defend' : 'It’s a tie!'}
        sub={
          d.trial
            ? `${fmt(v.settings.defenseSec * 1000)} to defend themselves, then everyone votes Out or Spare.`
            : `Each tied player gets ${fmt(v.settings.defenseSec * 1000)} to defend themselves, then everyone votes again.`
        }
      />
      <Silenced v={v} />
      <div class={cls('stage', mine && 'mine')}>
        {sp && <Avatar p={sp} size={104} />}
        <p class="kicker">{mine ? 'Your turn' : 'Now defending'}</p>
        <h1 class="serif stage-name">{mine ? 'You' : sp?.name}</h1>
        <p class="stage-line">{mine ? 'Convince them you’re innocent!' : 'Listen. No interrupting.'}</p>
        <Timer v={v} big />
      </div>
      <div class="def-order">
        {d.tied.map((id) => {
          const k = d.order.indexOf(id);
          const state = k < 0 ? 'hush' : k < d.i ? 'done' : k === d.i ? 'now' : 'next';
          const p = P[id];
          if (!p) return null;
          return (
            <div class={cls('def-p', state)}>
              <Avatar p={p} size={34} />
              <span>{id === v.me ? 'You' : p.name}</span>
              <small>
                {state === 'hush' ? '🤐 silenced: can’t speak' : state === 'done' ? 'done' : state === 'now' ? '🎤 speaking' : 'next'}
              </small>
            </div>
          );
        })}
      </div>
      <p class="hint small">
        {d.trial
          ? `Then everyone votes Out or Spare on ${names}: out only if more vote Out.`
          : `After the last one, everyone votes again: only ${names} can be voted out.`}
      </p>
      <DeadBanner v={v} />
    </div>
  );
}

/* ---------- tie ---------- */

export function Tie({ v }: { v: View }) {
  const isHost = v.hostId === v.me;
  const P = byId(v);
  const tied = v.tie ?? [];
  return (
    <div class="screen center tie">
      <PhaseHead icon="🤝" title="It’s a tie!" sub="The votes are split" />
      <div class="tied">
        {tied.map((id) => (
          <div class="person">
            <Avatar p={P[id]!} size={56} />
            <span>{P[id]?.name}</span>
          </div>
        ))}
      </div>
      {isHost ? (
        <div class="stack wide">
          <button class="btn primary" onClick={() => send({ t: 'tie', decision: 'revote' })}>
            Revote between them
          </button>
          <button class="btn" onClick={() => send({ t: 'tie', decision: 'none' })}>
            Nobody goes out
          </button>
        </div>
      ) : (
        <div class="waiting-pill">The host is deciding: revote, or nobody goes out.</div>
      )}
    </div>
  );
}

/* ---------- suicide's revenge ---------- */

export function Suicide({ v }: { v: View }) {
  const su = v.suicide!;
  const P = byId(v);
  const [pick, setPick] = useState<string | null>(null);
  const mine = su.id === v.me;
  if (!mine) {
    return (
      <div class="screen center suicide">
        <PhaseHead icon="💣" title="Last revenge" v={v} />
        <Avatar p={P[su.id]!} size={88} />
        <h2 class="serif">{P[su.id]?.name} was the Suicide!</h2>
        <p class="muted">They’re choosing who to take down with them…</p>
      </div>
    );
  }
  const targets = alive(v).filter((p) => p.id !== v.me);
  return (
    <div class="screen suicide">
      <PhaseHead icon="💣" title="You were voted out" sub="Choose someone to take down with you" v={v} />
      <div class="grid">
        {targets.map((t) => (
          <button class={cls('tcard', pick === t.id && 'sel')} onClick={() => setPick(t.id)}>
            <Avatar p={t} size={44} />
            <span class="tname">{t.name}</span>
          </button>
        ))}
      </div>
      <p class="hint small">If time runs out, someone is picked at random.</p>
      <ActionBar>
        <button class="btn primary blood" disabled={!pick} onClick={() => pick && send({ t: 'suicidePick', target: pick })}>
          {pick ? `Take ${P[pick]?.name} with me` : 'Pick a player'}
        </button>
      </ActionBar>
    </div>
  );
}

/* ---------- verdict ---------- */

export function Verdict({ v }: { v: View }) {
  const vd = v.verdict!;
  const P = byId(v);
  return (
    <div class="screen verdict">
      <PhaseHead icon="⚖️" title="The verdict" sub={`Day ${v.round}`} />
      <DeadBanner v={v} />
      {vd.out ? (
        <DeathCard v={v} p={P[vd.out]} text="was voted out." />
      ) : vd.spared ? (
        <div class="announce">
          <div class="big-emoji">🙏</div>
          <h2 class="serif">{vd.spared === v.me ? 'You were' : `${nameOf(v, vd.spared)} was`} spared.</h2>
          <p class="muted">The defense worked: nobody goes out today.</p>
        </div>
      ) : (
        <div class="announce">
          <div class="big-emoji">🫥</div>
          <h2 class="serif">Nobody was voted out.</h2>
        </div>
      )}
      {vd.taken && (
        <DeathCard
          v={v}
          p={P[vd.taken]}
          text={`was taken down by ${nameOf(v, vd.out)}.`}
          sub={vd.random ? 'Picked at random: time ran out.' : undefined}
        />
      )}
      <PeopleBoard v={v} />
      {v.hostId !== v.me && <div class="waiting-pill">Night falls when the host is ready</div>}
    </div>
  );
}

/* ---------- game over ---------- */

function logLine(v: View, e: LogEntry): string {
  const n = nameOf(v, e.id);
  switch (e.kind) {
    case 'night':
      return `Night ${e.round}: ${n} was killed`;
    case 'vote':
      return `Day ${e.round}: ${n} was voted out`;
    case 'suicide':
      return `Day ${e.round}: ${nameOf(v, e.by)} took ${n} down${e.random ? ' (random)' : ''}`;
    case 'left':
      return `Round ${e.round}: ${n} left the game`;
  }
}

export function GameOver({ v }: { v: View }) {
  const isHost = v.hostId === v.me;
  const mafiaWon = v.winner === 'mafia';
  const jesterWon = v.winner === 'jester';
  const players = v.players.filter((p) => p.inGame);
  // The Jester only wins alone (voted out); everyone else wins with their team.
  const won = (p: PlayerView) =>
    jesterWon ? p.role === 'jester' : p.role === 'jester' ? false : isMafiaRole(p.role) ? mafiaWon : !mafiaWon;
  const winners = players.filter(won);
  const losers = players.filter((p) => !winners.includes(p));
  const row = (p: PlayerView, won: boolean) => (
    <div class={cls('final', won && 'won', !p.alive && 'dead')} style={p.role ? `--accent:${ROLE_COLOR[p.role]}` : ''}>
      <Avatar p={p} size={48} />
      <span class="final-name">
        <b>{p.id === v.me ? `${p.name} (you)` : p.name}</b>
        <small>
          {p.role ? ROLE_INFO[p.role].name : '?'} · {p.alive ? 'survived' : p.left ? 'left' : 'dead'}
        </small>
      </span>
    </div>
  );
  return (
    <div class="screen gameover">
      <div class={cls('winner', jesterWon ? 'jester' : mafiaWon ? 'mafia' : 'town')}>
        <small>Game over</small>
        <h1 class="serif">{jesterWon ? 'The Jester wins! 🃏' : mafiaWon ? 'The Mafia wins' : 'The Town wins'}</h1>
        <p>
          {jesterWon
            ? 'The town voted out the Jester, exactly what they wanted. Everyone else loses.'
            : mafiaWon
              ? 'The family took over the city.'
              : 'Every member of the family is gone.'}
        </p>
      </div>
      <div class="card">
        <h3>Winners</h3>
        {winners.map((p) => row(p, true))}
        {losers.length > 0 && <h3 class="mt">Losers</h3>}
        {losers.map((p) => row(p, false))}
      </div>
      {v.log.length > 0 && (
        <div class="card">
          <h3>What happened</h3>
          <ol class="log">
            {v.log.map((e) => (
              <li>{logLine(v, e)}</li>
            ))}
          </ol>
        </div>
      )}
      <ActionBar>
        {isHost ? (
          <button class="btn primary" onClick={() => send({ t: 'next' })}>
            Play again
          </button>
        ) : (
          <div class="waiting-pill">Waiting for the host to start a new game…</div>
        )}
      </ActionBar>
    </div>
  );
}
