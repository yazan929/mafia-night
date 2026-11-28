// Checks the shared templates library API (/api/templates) against a running server.
// Usage:  npm run dev   (in one terminal)   then   node scripts/sim-templates.mjs
// Or point at a deployed copy:  BASE=https://mafia-night.<you>.workers.dev node scripts/sim-templates.mjs
// Every template it makes is named "sim-<random> …" and deleted again at the end.
const BASE = process.env.BASE || 'http://localhost:5173';
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(BASE);
const RUN = `sim-${Math.random().toString(36).slice(2, 7)}`;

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

/** { status, body } for one request to the API (body is parsed JSON, or null). */
async function api(method, path, body, raw = false) {
  const init = { method, headers: {} };
  if (body !== undefined) {
    init.headers['content-type'] = 'application/json';
    init.body = raw ? body : JSON.stringify(body);
  }
  const r = await fetch(`${BASE}${path}`, init);
  const text = await r.text();
  let json = null;
  try {
    json = JSON.parse(text);
  } catch {
    /* not JSON */
  }
  return { status: r.status, body: json };
}
const list = async () => (await api('GET', '/api/templates')).body;
const save = (name, settings) => api('POST', '/api/templates', { name, settings });
const remove = (id) => api('DELETE', `/api/templates/${id}`);

const created = new Set();
const track = (res) => {
  if (res.body?.id) created.add(res.body.id);
  return res;
};

/** A realistic settings object with junk mixed in: the server should keep only the real keys. */
const SETTINGS = {
  autoRoles: false,
  roles: { mafia: 2, healer: 1, inspector: 1, godfather: '1', notARole: 4 },
  revealOnDeath: true,
  deadView: 'spectate',
  daySec: 240,
  voteSec: '60',
  dawnShow: 1,
  junk: 'nope',
};

async function basics() {
  console.log('\n== Create, list, overwrite by name ==');
  const before = await api('GET', '/api/templates');
  check(before.status === 200 && Array.isArray(before.body), `GET /api/templates returns a list (${before.body?.length} now)`);

  const a = track(await save(`${RUN} Night Owls`, SETTINGS));
  const t = a.body;
  check(a.status === 201 && typeof t?.id === 'string', 'POST creates a template (201)');
  check(t?.name === `${RUN} Night Owls` && t.createdAt > 0 && t.updatedAt === t.createdAt, 'it comes back with name, id and timestamps');
  check(
    t?.settings.autoRoles === false &&
      t.settings.revealOnDeath === true &&
      t.settings.deadView === 'spectate' &&
      t.settings.daySec === 240,
    'real settings are kept',
  );
  check(
    t && !('junk' in t.settings) && !('voteSec' in t.settings) && !('dawnShow' in t.settings),
    'unknown keys and wrong-typed values are dropped',
  );
  check(
    JSON.stringify(t?.settings.roles) === JSON.stringify({ mafia: 2, healer: 1, inspector: 1 }),
    'roles keep only numeric counts for real roles',
  );

  const all = await list();
  const found = all.filter((x) => x.id === t.id);
  check(found.length === 1 && found[0].name === t.name, 'the new template is in the list');
  check(JSON.stringify(found[0]?.settings) === JSON.stringify(t.settings), 'the list has the same settings');

  const b = track(await save(`  ${RUN} night OWLS  `, { autoRoles: true, daySec: 120 }));
  check(b.status === 200 && b.body?.id === t.id, 'saving the same name (other case, extra spaces) overwrites it (200, same id)');
  check(b.body?.name === `${RUN} night OWLS`, 'the name is trimmed and takes the new spelling');
  check(
    b.body?.createdAt === t.createdAt && b.body.updatedAt >= t.updatedAt,
    'createdAt stays, updatedAt moves on',
  );
  check(JSON.stringify(b.body?.settings) === JSON.stringify({ autoRoles: true, daySec: 120 }), 'the settings are replaced');
  const after = await list();
  const mine = after.filter((x) => x.name.toLowerCase() === `${RUN} night owls`);
  check(mine.length === 1 && mine[0].settings.daySec === 120, 'still only one template with that name');

  const c = track(await save(`\t${RUN}\u0007 bell\n`, { daySec: 60 }));
  check(c.status === 201 && c.body?.name === `${RUN} bell`, 'control characters are stripped from names');

  for (const n of ['beta', 'Alpha', 'gamma']) track(await save(`${RUN} ${n}`, { daySec: 90 }));
  const order = (await list()).map((x) => x.name).filter((n) => /^(Alpha|beta|gamma)$/.test(n.slice(RUN.length + 1)));
  check(order.join(',') === ['Alpha', 'beta', 'gamma'].map((n) => `${RUN} ${n}`).join(','), 'the list is sorted by name, ignoring case');

  const max = track(await save(`${RUN}`.padEnd(30, 'x'), { daySec: 90 }));
  check(max.status === 201, 'a 30-character name is fine');
  const emoji = track(await save(`${RUN} 🕵️‍♂️🔫`, { daySec: 90 }));
  check(emoji.status === 201 && emoji.body?.name === `${RUN} 🕵️‍♂️🔫`, 'emoji names are kept whole');
}

async function badInput() {
  console.log('\n== Bad input is rejected ==');
  const bad = async (label, res, status) => {
    track(res);
    check(res.status === status && typeof res.body?.error === 'string', `${label} → ${status} (${res.body?.error ?? res.status})`);
  };
  await bad('empty name', await save('', { daySec: 90 }), 400);
  await bad('name of only spaces and control characters', await save(' \t\u0001\n ', { daySec: 90 }), 400);
  await bad('31-character name', await save(`${RUN}`.padEnd(31, 'x'), { daySec: 90 }), 400);
  await bad('name that is not a string', await save(42, { daySec: 90 }), 400);
  await bad('missing name', await api('POST', '/api/templates', { settings: { daySec: 90 } }), 400);
  await bad('missing settings', await api('POST', '/api/templates', { name: `${RUN} none` }), 400);
  await bad('settings that is not an object', await save(`${RUN} str`, 'fast'), 400);
  await bad('settings that is a list', await save(`${RUN} arr`, [1, 2]), 400);
  await bad('settings with nothing valid in it', await save(`${RUN} junk`, { junk: 1, daySec: 'long' }), 400);
  await bad('body that is not JSON', await api('POST', '/api/templates', '{name: oops', true), 400);
  await bad('body that is a JSON list', await api('POST', '/api/templates', [`${RUN} list`, {}]), 400);
  const big = { name: `${RUN} big`, settings: { daySec: 90, padding: 'x'.repeat(10 * 1024) } };
  await bad('body over 10 KB', await api('POST', '/api/templates', big), 413);
  await bad('PUT /api/templates', await api('PUT', '/api/templates', { name: `${RUN} put`, settings: { daySec: 90 } }), 405);
  await bad('GET /api/templates/<id>', await api('GET', '/api/templates/abc'), 405);
  await bad('DELETE an unknown id', await remove('00000000-0000-0000-0000-000000000000'), 404);
  await bad('DELETE an id with odd characters', await remove('..%2F..%2Fetc'), 404);
  const rejected = new Set(['none', 'str', 'arr', 'junk', 'big', 'put'].map((n) => `${RUN} ${n}`));
  check(!(await list()).some((x) => rejected.has(x.name)), 'nothing rejected was saved');
}

async function deleting() {
  console.log('\n== Delete ==');
  const r = track(await save(`${RUN} doomed`, { daySec: 90 }));
  const d = await remove(r.body.id);
  check(d.status === 200 && d.body?.ok === true, 'DELETE removes a template (200)');
  created.delete(r.body.id);
  check(!(await list()).some((x) => x.id === r.body.id), "it's gone from the list");
  const again = await remove(r.body.id);
  check(again.status === 404, 'deleting it again → 404');
}

/** Fills the library to 200 to check the cap. Local dev server only: it briefly adds a lot of templates. */
async function limit() {
  console.log('\n== At most 200 templates ==');
  if (!LOCAL) return console.log('  (skipped: only runs against a local dev server)');
  const have = (await list()).length;
  for (let i = have; i < 200; i++) {
    const r = track(await save(`${RUN} fill ${i}`, { daySec: 90 }));
    if (r.status !== 201) {
      check(false, `filling the library failed at ${i} (${r.status} ${r.body?.error})`);
      return;
    }
  }
  check((await list()).length === 200, 'the library holds 200 templates');
  const over = track(await save(`${RUN} one too many`, { daySec: 90 }));
  check(over.status === 409 && typeof over.body?.error === 'string', `a 201st template is refused → 409 (${over.body?.error})`);
  const first = [...created][0];
  const firstName = (await list()).find((x) => x.id === first)?.name;
  const overwrite = await save(firstName, { daySec: 150 });
  check(overwrite.status === 200, 'overwriting an existing name still works when the library is full');
}

async function cleanup() {
  for (const id of created) await remove(id);
  // Anything this run made but lost track of (e.g. after a crash).
  for (const t of (await list()) ?? []) if (t.name.startsWith(RUN)) await remove(t.id);
  const left = ((await list()) ?? []).filter((t) => t.name.startsWith(RUN));
  check(left.length === 0, `cleaned up every template this run made (${created.size} tracked)`);
}

try {
  await basics();
  await badInput();
  await deleting();
  await limit();
} catch (e) {
  fail++;
  console.log('  ✗', e.message);
} finally {
  console.log('\n== Clean up ==');
  try {
    await cleanup();
  } catch (e) {
    fail++;
    console.log('  ✗ clean-up failed:', e.message);
  }
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
