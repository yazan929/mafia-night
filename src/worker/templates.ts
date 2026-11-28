// The shared templates library: named sets of game settings (role counts, rules, timers)
// that any host in any room can apply. One global SQLite-backed Durable Object holds them all.
import { DurableObject } from 'cloudflare:workers';
import { defaultSettings, type Settings } from '../shared/types';

export interface Template {
  id: string;
  name: string;
  settings: Partial<Settings>;
  createdAt: number;
  updatedAt: number;
}

export const MAX_TEMPLATES = 200;
export const NAME_MAX = 30;

export type SaveResult =
  | { ok: true; template: Template; created: boolean }
  | { ok: false; status: number; error: string };

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => typeof x === 'object' && x !== null && !Array.isArray(x);

/** Trimmed, control characters removed, 1 to NAME_MAX characters. Null if that leaves nothing usable. */
export function cleanName(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const name = raw.normalize('NFC').replace(/\p{Cc}/gu, '').trim();
  const len = [...name].length;
  return len >= 1 && len <= NAME_MAX ? name : null;
}

const nameKey = (name: string) => name.toLowerCase();

/** Keeps only what `def` has: the same keys, with values of the same type (nested objects
 *  such as `roles` are filtered the same way). Anything else is dropped. */
function pick(def: unknown, val: unknown): unknown {
  if (isObj(def)) {
    if (!isObj(val)) return undefined;
    const out: Obj = {};
    for (const k of Object.keys(def)) {
      if (!Object.hasOwn(val, k)) continue;
      const x = pick(def[k], val[k]);
      if (x !== undefined) out[k] = x;
    }
    return out;
  }
  if (typeof val !== typeof def) return undefined;
  if (typeof val === 'number') return Number.isFinite(val) ? val : undefined;
  if (typeof val === 'boolean' || typeof val === 'string') return val;
  return undefined;
}

/** Settings filtered down to the shape of defaultSettings(). The game server clamps the values
 *  again when a template is applied; this only keeps junk out of the library. */
export function cleanSettings(raw: unknown): Partial<Settings> | null {
  const out = pick(defaultSettings(), raw);
  return isObj(out) && Object.keys(out).length > 0 ? (out as Partial<Settings>) : null;
}

type Row = { id: string; name: string; settings: string; created_at: number; updated_at: number };

const toTemplate = (r: Row): Template => ({
  id: r.id,
  name: r.name,
  // Re-cleaned on the way out, so roles that no longer exist drop out of old templates.
  settings: cleanSettings(JSON.parse(r.settings)) ?? {},
  createdAt: r.created_at,
  updatedAt: r.updated_at,
});

export class Templates extends DurableObject<Env> {
  private sql: SqlStorage;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`CREATE TABLE IF NOT EXISTS templates (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      name_key TEXT NOT NULL UNIQUE,
      settings TEXT NOT NULL,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    )`);
  }

  list(): Template[] {
    return this.sql
      .exec<Row>('SELECT id, name, settings, created_at, updated_at FROM templates ORDER BY name_key, id')
      .toArray()
      .map(toTemplate);
  }

  /** Creates a template, or overwrites the one with the same name (ignoring case). */
  save(rawName: unknown, rawSettings: unknown): SaveResult {
    const name = cleanName(rawName);
    if (!name) return { ok: false, status: 400, error: `The name must be 1 to ${NAME_MAX} characters.` };
    const settings = cleanSettings(rawSettings);
    if (!settings) return { ok: false, status: 400, error: 'No valid settings to save.' };

    const key = nameKey(name);
    const json = JSON.stringify(settings);
    const now = Date.now();
    const existing = this.sql.exec<Row>('SELECT * FROM templates WHERE name_key = ?', key).toArray()[0];
    if (existing) {
      this.sql.exec('UPDATE templates SET name = ?, settings = ?, updated_at = ? WHERE id = ?', name, json, now, existing.id);
      return { ok: true, created: false, template: { ...toTemplate(existing), name, settings, updatedAt: now } };
    }
    const count = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM templates').one().n;
    if (count >= MAX_TEMPLATES)
      return { ok: false, status: 409, error: `The library is full (${MAX_TEMPLATES} templates). Delete one first.` };
    const id = crypto.randomUUID();
    this.sql.exec(
      'INSERT INTO templates (id, name, name_key, settings, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)',
      id,
      name,
      key,
      json,
      now,
      now,
    );
    return { ok: true, created: true, template: { id, name, settings, createdAt: now, updatedAt: now } };
  }

  /** True if a template was deleted. */
  remove(id: string): boolean {
    return this.sql.exec('DELETE FROM templates WHERE id = ? RETURNING id', id).toArray().length > 0;
  }
}
