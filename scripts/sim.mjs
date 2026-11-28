// End-to-end simulation: bots play full games against a running server.
// Usage:  npm run dev   (in one terminal)   then   npm run sim
// Or point at a deployed copy:  BASE=https://mafia-night.<you>.workers.dev npm run sim
const BASE = process.env.BASE || 'http://localhost:5173';
const WS = BASE.replace(/^http/, 'ws');
// Which optional sound files this copy has (the morning checks depend on them).
const SOUNDS = (await import('node:fs')).readFileSync('src/shared/soundLengths.ts', 'utf8');
const HAS_CHEST = /reveal:/.test(SOUNDS);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
/** Poll until cond() is true (or give up after ms), so checks work over a slow network too. */
async function until(cond, ms = 6000) {
  for (const t0 = Date.now(); !cond() && Date.now() - t0 < ms; ) await sleep(50);
}

let pass = 0;
let fail = 0;
function check(cond, msg) {
  if (cond) {
    pass++;
    console.log('  ✓', msg);
  } else {
    fail++;
    console.log('  ✗', msg);
  }
}

class Bot {
  constructor(name, code) {
    this.name = name;
    this.code = code;
    this.v = null;
    this.pid = null;
    this.tok = null;
    this.errors = [];
    this.events = [];
    this.waiters = [];
  }
  get me() {
    return this.v?.players.find((p) => p.id === this.v.me);
  }
  get role() {
    return this.me?.role;
  }
  open(first) {
    return new Promise((resolve, reject) => {
      const ws = new WebSocket(`${WS}/api/room/${this.code}/ws`);
      this.ws = ws;
      const t = setTimeout(() => reject(new Error(`${this.name}: connect timeout`)), 8000);
      ws.onopen = () => ws.send(JSON.stringify(first()));
      ws.onmessage = (e) => {
        if (e.data === 'pong') return;
        const m = JSON.parse(e.data);
        this.events.push(m.t);
        if (m.t === 'welcome') {
          this.pid = m.pid;
          this.tok = m.tok;
        } else if (m.t === 'state') {
          this.v = m.v;
          clearTimeout(t);
          resolve();
          this.flush();
        } else if (m.t === 'err') this.errors.push(m.msg);
        else if (m.t === 'pending') {
          clearTimeout(t);
          resolve();
        }
      };
      ws.onerror = () => {};
    });
  }
  join() {
    return this.open(() => ({ t: 'join', name: this.name }));
  }
  reconnect() {
    return this.open(() => ({ t: 'hello', pid: this.pid, tok: this.tok }));
  }
  close() {
    this.ws?.close();
  }
  send(m) {
    this.ws.send(JSON.stringify(m));
  }
  flush() {
    this.waiters = this.waiters.filter((w) => {
      if (w.pred(this.v)) {
        clearTimeout(w.t);
        w.resolve();
        return false;
      }
      return true;
    });
  }
  waitFor(pred, label, ms = 6000) {
    if (this.v && pred(this.v)) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const w = { pred, resolve };
      w.t = setTimeout(() => reject(new Error(`${this.name}: timed out waiting for ${label}`)), ms);
      this.waiters.push(w);
    });
  }
}

const phaseIs = (ph) => (v) => v.phase === ph;
const all = (bots, pred, label, ms) => Promise.all(bots.map((b) => b.waitFor(pred, label, ms)));
const stepIs = (part, who = null) => (v) => v.phase === 'night' && v.night?.step.part === part && v.night.step.who === who;
const CUES = ['intro', 'open', 'sfx', 'close', 'outro'];
/** The host skips the narrator's lines (not the turns) until pred holds on every bot. */
async function reach(host, bots, pred, label, ms = 30000) {
  const t0 = Date.now();
  while (!pred(host.v)) {
    if (Date.now() - t0 > ms) throw new Error(`timed out reaching ${label}`);
    const st = host.v.night?.step;
    if (host.v.phase === 'night' && st && CUES.includes(st.part) && !host.v.paused) {
      host.send({ t: 'next' });
      await host.waitFor((v) => v.phase !== 'night' || v.night.step.seq !== st.seq, 'next step');
    } else await sleep(40);
  }
  await all(bots, pred, label);
}

async function createRoom() {
  const r = await fetch(`${BASE}/api/create`, { method: 'POST' });
  const { code } = await r.json();
  return code;
}

async function mainGame() {
  console.log('\n== Game 1: 8 players, every role ==');
  const code = await createRoom();
  check(/^[A-Z]{4}$/.test(code), `room created (${code})`);

  const names = ['Host', 'Fadel', 'Sara', 'Omar', 'Lina', 'Kareem', 'Nour', 'Jad'];
  const bots = names.map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  await all(bots, (v) => v.players.length === 8, '8 players');
  check(host.v.hostId === host.pid, 'first player is host');
  check(bots[3].v.players.every((p) => p.role === null), 'no roles visible in lobby');

  // duplicate name while online → rejected
  const dup = new Bot('fadel', code);
  dup.open(() => ({ t: 'join', name: 'fadel' })).catch(() => {});
  await until(() => dup.errors.length > 0);
  check(dup.errors.some((e) => /taken/i.test(e)), 'duplicate name rejected while that player is online');
  dup.close();

  // ---- host tools: device names, rename, ring a phone
  for (const b of bots) b.send({ t: 'device', name: `Bot ${b.name} · Node` });
  await host.waitFor((v) => v.players.every((p) => p.device), 'device names');
  check(host.v.players.every((p) => p.device?.startsWith('Bot ')), "the host sees every player's device");
  await sleep(300);
  check(bots[3].v.players.every((p) => p.device === null), "other players can't see device names");
  bots[2].send({ t: 'rename', pid: bots[1].pid, name: 'Troll' });
  await until(() => bots[2].errors.some((e) => /only the host/i.test(e)));
  check(bots[2].errors.some((e) => /only the host/i.test(e)), 'only the host can rename players');
  host.send({ t: 'rename', pid: bots[1].pid, name: 'Fadel the Great' });
  await all(bots, (v) => v.players.find((p) => p.id === bots[1].pid).name === 'Fadel the Great', 'rename');
  bots[1].name = 'Fadel the Great';
  check(true, 'the host renames a player, on every phone');
  host.send({ t: 'rename', pid: bots[3].pid, name: 'sara' });
  await until(() => host.errors.some((e) => /already called/i.test(e)));
  check(host.errors.some((e) => /already called/i.test(e)), "a rename can't take someone else's name");
  const rings = () => bots.map((b) => b.events.filter((t) => t === 'ring').length);
  const before = rings();
  host.send({ t: 'ring', pid: bots[2].pid });
  await until(() => rings()[2] > before[2]);
  await sleep(300);
  const rang = rings().map((n, i) => n - before[i]);
  check(rang[2] === 1 && rang.reduce((a, b) => a + b, 0) === 1 && host.events.includes('info'), 'ringing a phone rings only that phone');
  bots[2].send({ t: 'ring', pid: bots[3].pid });
  await until(() => bots[2].errors.filter((e) => /only the host/i.test(e)).length > 1);
  check(bots[2].errors.filter((e) => /only the host/i.test(e)).length > 1, 'only the host can ring phones');

  // This game checks what dead players see when they're allowed to watch everything,
  // and a morning without the reveal.
  check(host.v.settings.deadView === 'dead', 'dead players get the red screen by default');
  check(host.v.settings.dawnShow === true, 'the morning reveal is on by default');
  check(host.v.settings.trial === true, 'by default the most-voted player defends themselves before going out');
  check(host.v.settings.dawnChest === false, 'the Zelda chest sound is off by default');
  host.send({ t: 'settings', settings: { deadView: 'spectate', dawnShow: false, tieRule: 'host', trial: false } });
  await host.waitFor((v) => v.settings.deadView === 'spectate' && !v.settings.dawnShow && !v.settings.trial, 'spectate setting');

  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const byRole = {};
  for (const b of bots) (byRole[b.role] ??= []).push(b);
  const roleList = Object.fromEntries(Object.entries(byRole).map(([k, v]) => [k, v.length]));
  console.log('  roles:', JSON.stringify(roleList));
  check(
    roleList.mafia === 1 && roleList.godfather === 1 && roleList.healer === 1 && roleList.inspector === 1 &&
      roleList.switcher === 1 && roleList.suicide === 1 && roleList.civilian === 2,
    'auto roles for 8 = 1 mafia, 1 godfather, healer, inspector, switcher, suicide, 2 civilians',
  );
  const [mafia] = byRole.mafia;
  const [gf] = byRole.godfather;
  const [healer] = byRole.healer;
  const [insp] = byRole.inspector;
  const [sw] = byRole.switcher;
  const [sui] = byRole.suicide;
  const [civA, civB] = byRole.civilian;
  const town = [healer, insp, sw, sui, civA, civB];
  check(
    town.every((b) => b.v.players.filter((p) => p.role).length === 1),
    'town players only see their own role',
  );
  check(
    mafia.v.players.filter((p) => p.role).length === 2 && gf.v.players.filter((p) => p.role).length === 2,
    'mafia and godfather see each other',
  );

  for (const b of bots) b.send({ t: 'ready' });
  await host.waitFor((v) => v.players.every((p) => p.ready), 'all ready');
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night 1');

  // ---- Night 1, narrated role by role: mafia → switcher → healer → inspector
  check(bots.every((b) => b.v.night.step.part === 'intro' && b.v.night.step.sound === 'v_night'), 'every phone plays "everyone, close your eyes"');
  const atSpread = Math.max(...bots.map((b) => b.v.night.step.at)) - Math.min(...bots.map((b) => b.v.night.step.at));
  check(atSpread === 0 && bots[0].v.night.step.at > bots[0].v.serverNow, 'every phone gets the same start time, a moment in the future');
  await all(bots, stepIs('open', 'mafia'), 'mafia open your eyes', 9000);
  check(bots.every((b) => b.v.night.step.sound === 'v_mafia_open'), 'then "Mafia, open your eyes" on every phone (no skipping)');
  check(mafia.v.night.myTurn && gf.v.night.myTurn && !civA.v.night.myTurn && !healer.v.night.myTurn, 'only the mafia are woken up');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn');
  healer.send({ t: 'pick', targets: [civA.pid] });
  await until(() => healer.errors.some((e) => /not your turn/i.test(e)));
  check(healer.errors.some((e) => /not your turn/i.test(e)), "nobody else can act during the mafia's turn");
  mafia.send({ t: 'pick', targets: [civA.pid] });
  await gf.waitFor((v) => v.night?.mafia?.[mafia.pid]?.target === civA.pid, 'godfather sees partner hover');
  check(true, "godfather sees the mafia's live hover (1/2)");
  check(civA.v.night.mafia === null && civA.v.night.acts === null, "town can't see the mafia board");
  gf.send({ t: 'pick', targets: [civA.pid] });
  mafia.send({ t: 'submit' });
  gf.send({ t: 'submit' });
  await mafia.waitFor(stepIs('roulette', 'mafia'), 'mafia target');
  check(mafia.v.night.target === civA.pid && mafia.v.night.spins.length === 0, 'mafia agreed: no roulette');
  check(civB.v.night.spins === null && civB.v.night.target === null && civB.v.night.step.part === 'act', "town can't tell the mafia's target or whether there was a roulette");
  await all(bots, stepIs('sfx', 'mafia'), 'gunshot', 6000);
  check(bots.every((b) => b.v.night.step.sound === 'gunshot'), 'gunshot plays on every phone');

  await reach(host, bots, stepIs('act', 'switcher'), 'switcher turn');
  sw.send({ t: 'pick', targets: [sui.pid, civB.pid] });
  sw.send({ t: 'submit' });
  await reach(host, bots, stepIs('act', 'healer'), 'healer turn');
  healer.send({ t: 'pick', targets: [civA.pid] });
  healer.send({ t: 'submit' });
  await all(bots, stepIs('sfx', 'healer'), 'heal sound', 8000);
  check(bots.every((b) => b.v.night.step.sound === 'heal'), 'heal sound plays on every phone');
  await reach(host, bots, stepIs('act', 'inspector'), 'inspector turn');
  insp.send({ t: 'pick', targets: [gf.pid] });
  insp.send({ t: 'submit' });
  await insp.waitFor((v) => v.inspections.some((i) => i.round === 1), 'inspection result');
  const ins1 = insp.v.inspections.find((i) => i.round === 1);
  check(ins1 && ins1.target === gf.pid && ins1.isMafia === false, 'inspector sees the result right away: the Godfather reads NOT mafia');
  check(insp.v.night.step.part === 'act', 'inspector gets a moment to read it before the turn closes');
  await all(bots, stepIs('sfx', 'inspector'), 'inspect sound', 8000);
  check(bots.every((b) => b.v.night.step.sound === 'inspect'), 'inspector sound plays on every phone');
  await reach(host, bots, stepIs('outro'), 'everyone open your eyes');
  check(civA.v.night.step.sound === 'v_morning', 'then "everyone, open your eyes"');
  await reach(host, bots, phaseIs('dawn'), 'dawn 1');
  check(bots.every((b) => b.v.dawn === null), 'morning reveal off: no reveal');
  check(host.v.died.length === 0, 'healer saved the target: nobody died');
  check(civA.v.inspections.length === 0, 'only the inspector gets inspection results');

  // ---- Day 1: vote out the Suicide, who takes the Mafia with them
  host.send({ t: 'next' });
  await all(bots, phaseIs('day'), 'day 1');
  host.send({ t: 'next' });
  await all(bots, phaseIs('vote'), 'vote 1');
  civA.send({ t: 'vote', target: civA.pid });
  await until(() => civA.errors.some((e) => /yourself/.test(e)));
  check(civA.errors.some((e) => /yourself/.test(e)), "can't vote for yourself");
  for (const b of bots) if (b !== sui) b.send({ t: 'vote', target: sui.pid });
  sui.send({ t: 'vote', target: civA.pid });
  await all([host, civB], (v) => Object.keys(v.vote.votes).length === 8, 'all votes in');
  check(Object.values(civB.v.vote.votes).filter((x) => x === sui.pid).length === 7, 'votes are public and live');
  host.send({ t: 'next' });
  await all(bots, phaseIs('suicide'), 'suicide revenge');
  check(civA.v.players.find((p) => p.id === sui.pid).role === 'suicide', 'everyone learns who the Suicide is');
  check(
    sui.v.players.every((p) => p.id === sui.pid || p.role === null),
    "the Suicide can't see anyone's role while choosing",
  );
  civA.send({ t: 'suicidePick', target: mafia.pid });
  await until(() => civA.errors.some((e) => /turn/.test(e)));
  check(civA.errors.some((e) => /turn/.test(e)), 'only the Suicide can pick');
  sui.send({ t: 'suicidePick', target: mafia.pid });
  await all(bots, phaseIs('verdict'), 'verdict 1');
  check(host.v.verdict.out === sui.pid && host.v.verdict.taken === mafia.pid, 'Suicide took the Mafia down');
  check(civA.v.players.find((p) => p.id === mafia.pid).role === null, 'dead roles stay hidden by default');
  check(mafia.v.players.filter((p) => p.role).length === 8, 'dead player (spectate mode) sees every role');

  // ---- Night 2: godfather only hovers civA (host skips his turn); switcher swaps civA <-> civB;
  // healer and inspector pick without locking in.
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night 2');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn 2');
  check(gf.v.night.myTurn && !mafia.v.night.myTurn, "a dead mafia member isn't woken up");
  gf.send({ t: 'pick', targets: [civA.pid] });
  await mafia.waitFor((v) => v.night?.mafia?.[gf.pid]?.target === civA.pid, 'spectator sees hover');
  check(true, 'dead spectator sees the mafia board');
  host.send({ t: 'next' });
  await gf.waitFor(stepIs('roulette', 'mafia'), 'target 2');
  check(gf.v.night.target === civA.pid && gf.v.night.spins.length === 0, "host skipped the turn: the Godfather's hover counts");
  await reach(host, bots, stepIs('act', 'switcher'), 'switcher turn 2');
  sw.send({ t: 'pick', targets: [civA.pid, civB.pid] });
  sw.send({ t: 'submit' });
  await reach(host, bots, stepIs('act', 'healer'), 'healer turn 2');
  healer.send({ t: 'pick', targets: [insp.pid] });
  await until(() => mafia.v.night?.acts?.[healer.pid] !== undefined);
  check(mafia.v.night.acts?.[healer.pid]?.targets[0] === insp.pid, 'dead spectator sees every night action');
  host.send({ t: 'next' });
  await reach(host, bots, stepIs('act', 'inspector'), 'inspector turn 2');
  insp.send({ t: 'pick', targets: [sw.pid] });
  await until(() => mafia.v.night?.acts?.[insp.pid] !== undefined);
  host.send({ t: 'next' });
  await reach(host, bots, phaseIs('dawn'), 'dawn 2');
  check(gf.v.night === null && host.v.died.length === 1 && host.v.died[0] === civB.pid, 'switcher redirected the kill: civB died instead of civA');
  const ins2 = insp.v.inspections.find((i) => i.round === 2);
  check(ins2 && ins2.isMafia === false, 'unsubmitted pick still counts (inspector checked switcher)');

  // a phone sleeps and comes back (never the host: the host is the one watching)
  const isUp = (b) => host.v.players.find((p) => p.id === b.pid)?.alive;
  const sleeper = [civA, gf, sw, insp, healer].find((b) => b !== host && isUp(b));
  const sleeperRole = sleeper.role;
  sleeper.close();
  const awayT0 = Date.now();
  await host.waitFor((v) => !v.players.find((p) => p.id === sleeper.pid).online, 'sleeper shows as away', 20000);
  check(true, `closed connection shows the player as away (${Date.now() - awayT0}ms)`);
  await sleeper.reconnect();
  check(sleeper.v.phase === 'dawn' && sleeper.role === sleeperRole && sleeper.v.me === sleeper.pid, 'reconnect restores the same seat and role');
  await host.waitFor((v) => v.players.find((p) => p.id === sleeper.pid).online, 'back online');
  check(true, 'player shows as online again');

  // ---- lost login: someone opens the game on a "new phone" and asks to rejoin by name
  const lost = [healer, insp, sw, civA].find((b) => b !== host && isUp(b));
  lost.close();
  await host.waitFor((v) => !v.players.find((p) => p.id === lost.pid).online, 'lost player away');
  const newPhone = new Bot(lost.name, code);
  await newPhone.join();
  check(newPhone.events.includes('pending'), 'rejoin with the same name waits for host approval');
  await host.waitFor((v) => v.rejoins.length === 1, 'host sees rejoin request');
  host.send({ t: 'approve', id: host.v.rejoins[0].id, ok: true });
  await newPhone.waitFor((v) => !!v, 'new phone state');
  check(newPhone.pid === lost.pid && newPhone.role === lost.role, 'approved: new phone gets the same player and role');

  // ---- pause blocks actions
  host.send({ t: 'pause' });
  await all([civA], (v) => v.paused, 'paused');
  check(true, 'everyone sees PAUSED');
  host.send({ t: 'next' });
  await until(() => host.errors.some((e) => /paused/i.test(e)));
  check(host.errors.some((e) => /paused/i.test(e)), 'actions are blocked while paused');
  host.send({ t: 'resume' });
  await all([civA], (v) => !v.paused, 'resumed');

  // ---- Day 2: tie → host revote → godfather voted out → town wins
  host.send({ t: 'next' });
  await all([host], phaseIs('day'), 'day 2');
  host.send({ t: 'next' });
  await all([host], phaseIs('vote'), 'vote 2');
  const seats = bots.map((b) => (b === lost ? newPhone : b));
  const living = seats.filter((b) => host.v.players.find((p) => p.id === b.pid)?.alive);
  check(living.length === 5, '5 players alive on day 2');
  // 2-2 split: gf ↔ civA vote each other, one other votes each way, the last abstains
  const others = living.filter((b) => b !== gf && b !== civA);
  gf.send({ t: 'vote', target: civA.pid });
  civA.send({ t: 'vote', target: gf.pid });
  others[0].send({ t: 'vote', target: gf.pid });
  others[1].send({ t: 'vote', target: civA.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 4, 'day 2 votes in');
  host.send({ t: 'next' });
  await all([host], phaseIs('tie'), 'tie');
  check(host.v.tie.length === 2, 'tie detected between two players');
  host.send({ t: 'tie', decision: 'revote' });
  await all([host], (v) => v.phase === 'vote' && v.vote.revote, 'revote');
  check(host.v.vote.candidates.length === 2, 'revote only includes tied players');
  for (const b of living) if (b !== gf) b.send({ t: 'vote', target: gf.pid });
  gf.send({ t: 'vote', target: civA.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === living.length, 'revotes in');
  host.send({ t: 'next' });
  await all([host, civA], phaseIs('gameover'), 'game over');
  check(host.v.winner === 'town', 'town wins once every mafia member is gone');
  check(civA.v.players.filter((p) => p.inGame).every((p) => p.role), 'all roles revealed at game over');

  // ---- back to lobby, kick someone
  host.send({ t: 'next' });
  await all([host], phaseIs('lobby'), 'lobby again');
  check(host.v.players.every((p) => p.role === null && p.alive), 'play again resets roles');
  host.send({ t: 'kick', pid: civB.pid });
  await until(() => civB.events.includes('kicked') && !host.v.players.some((p) => p.id === civB.pid));
  check(civB.events.includes('kicked') && !host.v.players.some((p) => p.id === civB.pid), 'host can kick a player');
  for (const b of [...bots, newPhone]) b.close();
}

async function rouletteGame() {
  console.log('\n== Game 2: 5 players, timers, roulette, a dead role still gets a (fake) turn ==');
  const code = await createRoom();
  const bots = ['A', 'B', 'C', 'D', 'E'].map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  host.send({ t: 'settings', settings: { mafiaSec: 10, turnSec: 10, tieRule: 'host', trial: false, dawnChest: true } });
  await host.waitFor((v) => v.settings.mafiaSec === 10 && v.settings.turnSec === 10 && v.settings.dawnChest && !v.settings.trial, 'settings');
  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const mafia = bots.find((b) => b.role === 'mafia');
  const healer = bots.find((b) => b.role === 'healer');
  const insp = bots.find((b) => b.role === 'inspector');
  check(!!mafia && !!healer && !!insp && bots.filter((b) => b.role === 'civilian').length === 2, 'auto roles for 5 = mafia, healer, inspector, 2 civilians');
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn');
  check(host.v.timer.total === 10000, 'mafia turn uses its own timer setting');
  console.log('  …waiting 10s for the mafia timer');
  await mafia.waitFor(stepIs('roulette', 'mafia'), 'roulette by timer', 14000);
  check(mafia.v.night.spins.length === 1 && mafia.v.night.spins[0].forId === mafia.pid, 'timer ran out: roulette picked for the mafia');
  await reach(host, bots, stepIs('act', 'healer'), 'healer turn');
  const t0 = Date.now();
  healer.send({ t: 'pick', targets: [healer.pid] });
  healer.send({ t: 'submit' });
  await host.waitFor(stepIs('sfx', 'healer'), 'healer done', 8000);
  const took = Date.now() - t0;
  check(took >= 3600, `a turn finished in a split second still lasts about 4s (${took}ms)`);
  await reach(host, bots, stepIs('act', 'inspector'), 'inspector turn');
  insp.send({ t: 'pick', targets: [mafia.pid] });
  insp.send({ t: 'submit' });
  await reach(host, bots, phaseIs('dawn'), 'dawn');
  const dw = host.v.dawn;
  check(
    dw && dw.revealAt - dw.at === (HAS_CHEST ? 6900 : 0) && bots.every((b) => b.v.dawn?.at === dw.at),
    HAS_CHEST
      ? 'morning reveal: every phone gets the same start time, news at the fanfare'
      : 'morning reveal: every phone gets the same start time; no chest sound file, so the news shows at once',
  );
  const someoneDied = host.v.died.length > 0;
  const list = someoneDied ? 'died_' : 'safe_';
  if (SOUNDS.includes(`  ${list}`))
    check(
      dw.after?.startsWith(list) && dw.afterAt > dw.revealAt,
      'then a sound from the ' + (someoneDied ? '"someone died"' : '"nobody died"') + ' list: ' + dw.after,
    );
  else check(dw.after === null, 'no ' + list + '* sound files: nothing extra plays after the news');
  check(true, 'night 1 done');

  // Day 1: vote the healer out (if the mafia didn't get them), so night 2 has no healer.
  host.send({ t: 'next' });
  await all(bots, phaseIs('day'), 'day');
  if (host.v.players.find((p) => p.id === healer.pid).alive) {
    host.send({ t: 'next' });
    await all(bots, phaseIs('vote'), 'vote');
    const voters = bots.filter((b) => b !== healer && host.v.players.find((p) => p.id === b.pid).alive);
    for (const b of voters) b.send({ t: 'vote', target: healer.pid });
    await host.waitFor((v) => Object.keys(v.vote.votes).length === voters.length, 'votes');
    host.send({ t: 'next' });
    await all(bots, phaseIs('verdict'), 'verdict');
  } else {
    host.send({ t: 'next' });
    await all(bots, phaseIs('vote'), 'vote');
    host.send({ t: 'next' });
    await all(bots, (v) => v.phase === 'verdict' || v.phase === 'tie', 'verdict');
    if (host.v.phase === 'tie') host.send({ t: 'tie', decision: 'none' });
    await all(bots, phaseIs('verdict'), 'verdict');
  }
  if (host.v.phase === 'gameover') return check(false, 'game ended early; rerun');
  check(!host.v.players.find((p) => p.id === healer.pid).alive, 'the healer is dead going into night 2');

  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night 2');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn 2');
  const live = bots.find((b) => b !== mafia && host.v.players.find((p) => p.id === b.pid).alive);
  mafia.send({ t: 'pick', targets: [live.pid] });
  mafia.send({ t: 'submit' });
  await reach(host, bots, stepIs('open', 'healer'), 'healer called while dead');
  check(bots.every((b) => b.v.night.step.sound === 'v_healer_open'), 'the narrator still calls the dead Healer');
  await all(bots, stepIs('act', 'healer'), 'fake healer turn', 9000);
  const f0 = Date.now();
  const watcher = bots.find((b) => b !== healer && b !== mafia && host.v.players.find((p) => p.id === b.pid).alive) ?? mafia;
  check(watcher.v.night.fake === undefined && watcher.v.timer.total === 10000, 'the fake turn looks real: same countdown, no "fake" flag');
  // Game 2 keeps the default: dead players get the red screen and no information.
  check(healer.v.night.fake === undefined, 'the dead healer (red screen) gets no hint that it is faked');
  check(
    healer.v.players.every((p) => p.id === healer.pid || p.role === null) &&
      healer.v.night.mafia === null &&
      healer.v.night.acts === null,
    'a dead player on the red screen sees no roles and no night moves',
  );
  healer.send({ t: 'pick', targets: [mafia.pid] });
  await until(() => healer.errors.length > 0);
  check(healer.errors.some((e) => /not in this round/i.test(e)), "a dead healer can't act");
  await all(bots, stepIs('sfx', 'healer'), 'fake heal sound', 16000);
  const fakeMs = Date.now() - f0;
  check(fakeMs >= 3500 && fakeMs <= 10600, `fake turn lasted a random ${fakeMs}ms (4s to the 10s turn limit)`);
  check(bots.every((b) => b.v.night.step.sound === 'heal'), 'the heal sound still plays, so nobody can tell');
  for (const b of bots) b.close();
}

async function newRolesGame() {
  console.log('\n== Game 3: Blackmailer, Jester ==');
  const code = await createRoom();
  const bots = ['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6', 'Q7', 'Q8', 'Q9'].map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  const roles = {
    mafia: 1,
    godfather: 0,
    blackmailer: 1,
    healer: 0,
    inspector: 1,
    switcher: 0,
    suicide: 0,
    jester: 1,
  };
  host.send({ t: 'settings', settings: { autoRoles: false, roles, mafiaSec: 10, turnSec: 10, dawnShow: false, trial: false } });
  await host.waitFor((v) => !v.settings.autoRoles && v.settings.roles.jester === 1 && !v.settings.trial, 'role settings');
  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const by = (r) => bots.find((b) => b.role === r);
  const [maf, bm, insp, jest] = ['mafia', 'blackmailer', 'inspector', 'jester'].map(by);
  const civs = bots.filter((b) => b.role === 'civilian');
  check(bm.v.players.filter((p) => p.role && p.id !== bm.pid).length === 1, 'the Blackmailer knows the family (the Mafia)');
  check(jest.v.players.filter((p) => p.role).length === 1, 'the Jester only knows themselves');

  // ---- night 1
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night 1');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn');
  check(maf.v.night.myTurn && bm.v.night.myTurn && !jest.v.night.myTurn, 'the Blackmailer votes with the family');
  for (const b of [maf, bm]) {
    b.send({ t: 'pick', targets: [civs[0].pid] });
    b.send({ t: 'submit' });
  }
  await reach(host, bots, stepIs('act', 'blackmailer'), 'blackmailer turn');
  check(bm.v.night.myTurn && bm.v.night.kind === 'blackmailer' && !maf.v.night.myTurn, 'then the Blackmailer wakes alone');
  bm.send({ t: 'pick', targets: [civs[1].pid] });
  bm.send({ t: 'submit' });
  await reach(host, bots, stepIs('act', 'inspector'), 'inspector turn');
  insp.send({ t: 'pick', targets: [bm.pid] });
  insp.send({ t: 'submit' });
  await insp.waitFor((v) => v.inspections.length === 1, 'inspection');
  check(insp.v.inspections[0].isMafia === true, 'the Inspector sees the Blackmailer as mafia');
  check(civs[2].v.inspections.length === 0 && maf.v.inspections.length === 0, 'nobody else sees that result');
  await reach(host, bots, phaseIs('dawn'), 'dawn 1');
  check(host.v.died.length === 1 && host.v.died[0] === civs[0].pid, "the family's kill went through");
  check(bots.every((b) => b.v.silenced?.length === 1 && b.v.silenced[0] === civs[1].pid), 'everyone sees who the Blackmailer silenced');

  // ---- day 1: the silenced player can still vote
  host.send({ t: 'next' });
  await all(bots, phaseIs('day'), 'day 1');
  check(civs[2].v.silenced?.[0] === civs[1].pid, 'still silenced during the day');
  host.send({ t: 'next' });
  await all(bots, phaseIs('vote'), 'vote 1');
  civs[1].send({ t: 'vote', target: 'skip' });
  await until(() => host.v.vote?.votes[civs[1].pid] === 'skip');
  check(host.v.vote.votes[civs[1].pid] === 'skip', 'a silenced player can still vote');
  host.send({ t: 'next' });
  await all(bots, phaseIs('verdict'), 'verdict 1');
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night 2');
  check(bots.every((b) => b.v.silenced === null), 'the silence ends when night falls');

  // ---- night 2
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn 2');
  for (const b of [maf, bm]) {
    b.send({ t: 'pick', targets: [civs[2].pid] });
    b.send({ t: 'submit' });
  }
  await reach(host, bots, stepIs('act', 'blackmailer'), 'blackmailer turn 2');
  bm.send({ t: 'pick', targets: [insp.pid] });
  bm.send({ t: 'submit' });
  await reach(host, bots, stepIs('act', 'inspector'), 'inspector turn 2');
  insp.send({ t: 'pick', targets: [jest.pid] });
  insp.send({ t: 'submit' });
  await insp.waitFor((v) => v.inspections.length === 2, 'inspection 2');
  check(insp.v.inspections[1].isMafia === false, 'the Inspector sees the Jester as not mafia');
  await reach(host, bots, phaseIs('dawn'), 'dawn 2', 60000);
  check(host.v.died[0] === civs[2].pid && bots.every((b) => b.v.silenced?.[0] === insp.pid), 'night 2: kill and silence');

  // ---- day 2: the town votes out the Jester
  host.send({ t: 'next' });
  await all(bots, phaseIs('day'), 'day 2');
  host.send({ t: 'next' });
  await all(bots, phaseIs('vote'), 'vote 2');
  const up = bots.filter((b) => host.v.players.find((p) => p.id === b.pid).alive);
  for (const b of up) b.send({ t: 'vote', target: b === jest ? civs[1].pid : jest.pid });
  await until(() => Object.keys(host.v.vote?.votes ?? {}).length === up.length);
  host.send({ t: 'next' });
  await all(bots, phaseIs('gameover'), 'game over');
  check(host.v.winner === 'jester', 'voting out the Jester ends the game: the Jester wins');
  for (const b of bots) b.close();
}

async function tieGame() {
  console.log('\n== Game 4: a tied vote: defense speeches, then a revote ==');
  const code = await createRoom();
  const bots = ['T1', 'T2', 'T3', 'T4', 'T5', 'T6'].map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  check(host.v.settings.tieRule === 'defend' && host.v.settings.defenseSec === 30, 'by default a tie means defense speeches (30 s each), then a revote');
  const roles = {
    mafia: 1,
    godfather: 0,
    blackmailer: 0,
    healer: 0,
    inspector: 0,
    switcher: 0,
    suicide: 0,
    jester: 0,
  };
  host.send({ t: 'settings', settings: { autoRoles: false, roles, defenseSec: 10, mafiaSec: 10, dawnShow: false } });
  await host.waitFor((v) => !v.settings.autoRoles && v.settings.defenseSec === 10, 'settings');
  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const maf = bots.find((b) => b.role === 'mafia');
  const civs = bots.filter((b) => b !== maf);
  const toVote = async () => {
    host.send({ t: 'next' });
    await all(bots, phaseIs('day'), 'day');
    host.send({ t: 'next' });
    await all(bots, phaseIs('vote'), 'vote');
  };
  const night = async (victim, label) => {
    host.send({ t: 'next' });
    await all(bots, phaseIs('night'), label);
    await reach(host, bots, stepIs('act', 'mafia'), `${label}: mafia turn`);
    maf.send({ t: 'pick', targets: [victim.pid] });
    maf.send({ t: 'submit' });
    await reach(host, bots, phaseIs('dawn'), `${label}: dawn`);
  };

  await night(civs[0], 'night 1');
  await toVote();
  const [X, Y, A, B] = [civs[1], civs[2], civs[3], civs[4]];
  // X: 2 votes, Y: 2 votes, A: 1 vote
  for (const [b, t] of [
    [A, X],
    [maf, X],
    [B, Y],
    [X, Y],
    [Y, A],
  ])
    b.send({ t: 'vote', target: t.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 5, 'votes in');
  host.send({ t: 'next' });
  await all(bots, phaseIs('defense'), 'defense');
  const d = host.v.defense;
  check(d.tied.length === 2 && d.tied.includes(X.pid) && d.tied.includes(Y.pid), 'a 2-2 tie: both tied players get to defend');
  check(d.i === 0 && host.v.timer.total === 10000, 'the first speaker gets the defense time (10 s here)');
  check(bots.every((b) => b.v.defense?.order[d.i] === d.order[0]), 'every phone shows who is defending');
  host.send({ t: 'next' });
  await all(bots, (v) => v.defense?.i === 1, 'second speaker');
  check(true, 'the host can move on to the next speaker');
  const t0 = Date.now();
  await all(bots, (v) => v.phase === 'vote' && v.vote.revote, 'revote after the last speech', 16000);
  check(Date.now() - t0 > 7000, "when the last speaker's time runs out, the revote starts");
  check(typeof host.v.vote.at === 'number' && bots.every((b) => b.v.vote?.at === host.v.vote.at), 'every phone gets the same moment for "Vote now!"');
  const cand = host.v.vote.candidates;
  check(cand.length === 2 && cand.includes(X.pid) && cand.includes(Y.pid), 'the revote is only between the tied players');
  A.send({ t: 'vote', target: X.pid });
  B.send({ t: 'vote', target: Y.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 2, 'revotes in');
  host.send({ t: 'next' });
  await all(bots, phaseIs('tie'), 'second tie');
  check(host.v.tie.length === 2, 'a tie on the revote goes to the host');
  host.send({ t: 'tie', decision: 'none' });
  await all(bots, phaseIs('verdict'), 'verdict');

  // The host switches the rule to "revote right away".
  host.send({ t: 'settings', settings: { tieRule: 'revote' } });
  await host.waitFor((v) => v.settings.tieRule === 'revote', 'tie rule');
  await night(A, 'night 2');
  await toVote();
  X.send({ t: 'vote', target: Y.pid });
  B.send({ t: 'vote', target: X.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 2, 'votes in (2)');
  host.send({ t: 'next' });
  await all(bots, (v) => v.phase === 'vote' && v.vote.revote, 'straight to the revote');
  check(host.v.defense === null, '"Revote" setting: straight to the revote, no speeches');
  for (const b of bots) b.close();
}

async function familyKillGame() {
  console.log('\n== Game 5: the Mafia take out one of their own ==');
  const code = await createRoom();
  const bots = ['K1', 'K2', 'K3', 'K4', 'K5', 'K6', 'K7'].map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  const roles = { mafia: 2, godfather: 0, blackmailer: 0, healer: 0, inspector: 0, switcher: 0, suicide: 0, jester: 0 };
  host.send({ t: 'settings', settings: { autoRoles: false, roles, mafiaSec: 10, dawnShow: false } });
  await host.waitFor((v) => !v.settings.autoRoles, 'settings');
  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const [A, B] = bots.filter((b) => b.role === 'mafia');
  host.send({ t: 'next' });
  await all(bots, phaseIs('night'), 'night');
  await reach(host, bots, stepIs('act', 'mafia'), 'mafia turn');
  A.send({ t: 'pick', targets: [B.pid] });
  B.send({ t: 'pick', targets: [B.pid] });
  await A.waitFor((v) => v.night?.mine?.targets?.[0] === B.pid, 'teammate pick accepted');
  check(true, 'a Mafia member can pick a teammate');
  await B.waitFor((v) => v.night?.mine?.targets?.[0] === B.pid, 'self pick accepted');
  check(true, 'a Mafia member can pick themselves');
  A.send({ t: 'submit' });
  B.send({ t: 'submit' });
  await reach(host, bots, phaseIs('dawn'), 'dawn');
  check(host.v.died.length === 1 && host.v.died[0] === B.pid, 'the family sacrificed one of their own');
  for (const b of bots) b.close();
}

async function trialGame() {
  console.log('\n== Game 6: most votes → defense → Out or Spare ==');
  const code = await createRoom();
  const bots = ['J1', 'J2', 'J3', 'J4', 'J5', 'J6', 'J7'].map((n) => new Bot(n, code));
  for (const b of bots) await b.join();
  const host = bots[0];
  const roles = { mafia: 1, godfather: 0, blackmailer: 0, healer: 0, inspector: 0, switcher: 0, suicide: 0, jester: 0 };
  host.send({ t: 'settings', settings: { autoRoles: false, roles, mafiaSec: 10, defenseSec: 10 } });
  await host.waitFor((v) => !v.settings.autoRoles && v.settings.defenseSec === 10, 'settings');
  host.send({ t: 'start' });
  await all(bots, phaseIs('reveal'), 'reveal');
  const maf = bots.find((b) => b.role === 'mafia');
  const civs = bots.filter((b) => b !== maf);
  const night = async (victim, label) => {
    host.send({ t: 'next' });
    await all(bots, phaseIs('night'), label);
    await reach(host, bots, stepIs('act', 'mafia'), `${label}: mafia turn`);
    maf.send({ t: 'pick', targets: [victim.pid] });
    maf.send({ t: 'submit' });
    await reach(host, bots, phaseIs('dawn'), `${label}: dawn`);
  };
  const toVote = async () => {
    host.send({ t: 'next' });
    await all(bots, phaseIs('day'), 'day');
    host.send({ t: 'next' });
    await all(bots, phaseIs('vote'), 'vote');
  };
  const living = () => bots.filter((b) => host.v.players.find((p) => p.id === b.pid)?.alive);

  await night(civs[0], 'night 1');
  const dw = host.v.dawn;
  check(dw && dw.chest === false && dw.revealAt === dw.at && dw.afterAt - dw.at === 1500, 'no chest sound: the news shows at once, then the death sound');
  check(host.v.settings.autoDay && host.v.timer && host.v.timer.total > 8000, 'the morning has a countdown: the day starts by itself');
  const mm = maf.v.moves.find((m) => m.kind === 'night');
  check(mm && mm.who === 'mafia' && mm.targets[0] === civs[0].pid && mm.family === civs[0].pid, 'the Mafia can look back at their kill vote');
  check(civs.every((b) => !b.v.moves.some((m) => m.who === 'mafia')), "nobody else sees the Mafia's move");
  await toVote();
  // ---- X gets the most votes, defends, and the town votes them out
  const X = civs[1];
  for (const b of living().filter((b) => b !== X).slice(0, 3)) b.send({ t: 'vote', target: X.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 3, 'votes in');
  host.send({ t: 'next' });
  await all(bots, phaseIs('defense'), 'defense');
  check(bots.every((b) => b.v.defense?.trial && b.v.defense.order[0] === X.pid), 'most votes: they get to defend themselves first');
  check(host.v.players.find((p) => p.id === X.pid).alive, 'still alive while defending');
  host.send({ t: 'next' });
  await all(bots, (v) => v.phase === 'vote' && v.vote.judgment === X.pid, 'final vote');
  check(true, 'after the defense: the final Out / Spare vote');
  X.send({ t: 'vote', target: 'spare' });
  await until(() => X.errors.some((e) => /deciding about you/.test(e)));
  check(X.errors.some((e) => /deciding about you/.test(e)), "the accused can't vote on themselves");
  const voters = living().filter((b) => b !== X);
  voters[0].send({ t: 'vote', target: 'out' });
  voters[1].send({ t: 'vote', target: 'out' });
  voters[2].send({ t: 'vote', target: 'out' });
  voters[3].send({ t: 'vote', target: 'spare' });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 4, 'final votes in');
  host.send({ t: 'next' });
  await all(bots, phaseIs('verdict'), 'verdict');
  check(host.v.verdict.out === X.pid, '3 Out vs 1 Spare: they go out');
  check(voters[0].v.moves.some((m) => m.stage === 'vote' && m.vote === X.pid) && voters[0].v.moves.some((m) => m.stage === 'final' && m.vote === 'out' && m.on === X.pid), 'players can look back at their votes (first vote and final vote)');

  // ---- Y defends and is spared
  await night(civs[2], 'night 2');
  await all(bots, phaseIs('day'), 'the day starts by itself', 30000);
  check(true, 'nobody tapped: the day started by itself after the morning');
  host.send({ t: 'next' });
  await all(bots, phaseIs('vote'), 'vote 2');
  const Y = civs[3];
  for (const b of living().filter((b) => b !== Y).slice(0, 2)) b.send({ t: 'vote', target: Y.pid });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 2, 'votes in (2)');
  host.send({ t: 'next' });
  await all(bots, phaseIs('defense'), 'defense 2');
  // This time the defense time runs out by itself.
  await all(bots, (v) => v.phase === 'vote' && v.vote.judgment === Y.pid, 'final vote 2', 16000);
  check(true, "when the defense time runs out, the final vote starts");
  const v2 = living().filter((b) => b !== Y);
  v2[0].send({ t: 'vote', target: 'out' });
  v2[1].send({ t: 'vote', target: 'spare' });
  v2[2].send({ t: 'vote', target: 'spare' });
  await host.waitFor((v) => Object.keys(v.vote.votes).length === 3, 'final votes in (2)');
  host.send({ t: 'next' });
  await all(bots, phaseIs('verdict'), 'verdict 2');
  check(host.v.verdict.out === null && host.v.verdict.spared === Y.pid, '1 Out vs 2 Spare: they are spared');
  check(host.v.players.find((p) => p.id === Y.pid).alive, 'a spared player stays in the game');
  for (const b of bots) b.close();
}

try {
  await mainGame();
  await rouletteGame();
  await newRolesGame();
  await tieGame();
  await familyKillGame();
  await trialGame();
} catch (e) {
  fail++;
  console.log('  ✗', e.message);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
