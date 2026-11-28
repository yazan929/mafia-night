// Fill a room with auto-playing bots, handy for testing alone.
// Usage: node scripts/bots.mjs ROOMCODE [count=6]
// Optional: BASE=https://your-deployed-url node scripts/bots.mjs ABCD 6
const BASE = process.env.BASE || 'http://localhost:5173';
const WS = BASE.replace(/^http/, 'ws');
const code = (process.argv[2] || '').toUpperCase();
const count = Number(process.argv[3] || 6);
if (!/^[A-Z]{4}$/.test(code)) {
  console.log('Usage: node scripts/bots.mjs ROOMCODE [count]');
  process.exit(1);
}
const NAMES = ['Fadel', 'Sara', 'Omar', 'Lina', 'Kareem', 'Nour', 'Jad', 'Maya', 'Rami', 'Dina', 'Tarek', 'Hala'];
const rand = (a) => a[Math.floor(Math.random() * a.length)];
const later = (fn, min = 800, max = 2500) => setTimeout(fn, min + Math.random() * (max - min));
const isMafia = (r) => ['mafia', 'godfather', 'blackmailer'].includes(r);

function bot(name) {
  const ws = new WebSocket(`${WS}/api/room/${code}/ws`);
  let acted = '';
  const send = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  ws.onopen = () => send({ t: 'join', name });
  setInterval(() => ws.readyState === 1 && ws.send('ping'), 5000);
  ws.onmessage = (e) => {
    if (e.data === 'pong') return;
    const m = JSON.parse(e.data);
    if (m.t === 'err') return console.log(`${name}: ${m.msg}`);
    if (m.t !== 'state') return;
    const v = m.v;
    const me = v.players.find((p) => p.id === v.me);
    const alive = v.players.filter((p) => p.inGame && p.alive && !p.left);
    const key = `${v.phase}:${v.round}:${v.vote?.revote ?? ''}:${v.vote?.judgment ?? ''}:${v.night?.step.who ?? ''}`;
    if (v.paused || acted === key || !me.inGame) return;
    if (v.phase === 'reveal' && !me.ready) {
      acted = key;
      later(() => send({ t: 'ready' }));
    }
    // At night, act only when the narrator calls this bot's role.
    if (v.phase === 'night' && me.alive && v.night?.myTurn && v.night.step.part === 'act') {
      acted = key;
      const kind = v.night.kind;
      let pool = alive.filter((p) => p.id !== me.id);
      if (kind === 'mafia') pool = alive.filter((p) => !isMafia(p.role));
      if (kind === 'healer') pool = alive;
      const targets = kind === 'switcher' ? [...alive].sort(() => Math.random() - 0.5).slice(0, 2).map((p) => p.id) : [rand(pool).id];
      later(() => send({ t: 'pick', targets }), 1000, 4000);
      later(() => send({ t: 'submit' }), 4500, 7000);
    }
    if (v.phase === 'vote' && me.alive && v.vote?.judgment) {
      acted = key;
      if (v.vote.judgment !== me.id) later(() => send({ t: 'vote', target: Math.random() < 0.5 ? 'out' : 'spare' }), 1500, 5000);
    } else if (v.phase === 'vote' && me.alive && v.vote) {
      acted = key;
      const pool = v.vote.candidates.filter((id) => id !== me.id && alive.some((p) => p.id === id));
      if (pool.length) later(() => send({ t: 'vote', target: rand(pool) }), 1500, 5000);
    }
    if (v.phase === 'suicide' && v.suicide?.id === me.id) {
      acted = key;
      later(() => send({ t: 'suicidePick', target: rand(alive.filter((p) => p.id !== me.id)).id }));
    }
  };
  ws.onclose = () => console.log(`${name} disconnected`);
}

for (let i = 0; i < count; i++) setTimeout(() => bot(NAMES[i % NAMES.length] + (i >= NAMES.length ? i : '')), i * 150);
console.log(`${count} bots joining room ${code}. Ctrl+C to stop.`);
