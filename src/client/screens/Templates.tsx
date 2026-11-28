// The shared templates library, as a lobby card: named sets of settings (role counts, rules,
// timers) that every room can see. The host can apply one, save the current settings as one,
// or delete one. Everyone else sees the list read-only.
import { useEffect, useRef, useState } from 'preact/hooks';
import { ROLE_INFO, SPECIAL_ROLES, type Settings, type View } from '../../shared/types';
import { getState, send, toast } from '../store';
import { fmt } from '../ui';
import '../templates.css';

interface Template {
  id: string;
  name: string;
  settings: Partial<Settings>;
  createdAt: number;
  updatedAt: number;
}

const NAME_MAX = 30;
/** The same clean-up the server does, so the overwrite check matches what it will store. */
const cleanName = (s: string) => s.normalize('NFC').replace(/\p{Cc}/gu, '').trim();
const sameName = (a: string, b: string) => a.toLowerCase() === b.toLowerCase();

async function api<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, init);
  const body = (await r.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!r.ok) throw new Error(body?.error || `Something went wrong (${r.status}).`);
  return body as T;
}

/** "2 Mafia · 1 Healer · Day 3:00" */
function summary(s: Partial<Settings>): string {
  const parts: string[] = [];
  if (s.autoRoles) parts.push('Auto-balanced roles');
  else if (s.roles) {
    for (const r of SPECIAL_ROLES) {
      const c = s.roles[r];
      if (typeof c === 'number' && c > 0) parts.push(`${c} ${ROLE_INFO[r].name}`);
    }
  }
  if (typeof s.daySec === 'number') parts.push(`Day ${fmt(s.daySec * 1000)}`);
  return parts.join(' · ');
}

export function TemplatesCard({ v, isHost }: { v: View; isHost: boolean }) {
  const [list, setList] = useState<Template[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);

  /** Fetches the library; a slower, older request never overwrites a newer one. */
  const load = async (): Promise<Template[] | null> => {
    const mine = ++seq.current;
    try {
      const fresh = await api<Template[]>('/api/templates');
      if (mine === seq.current) {
        setList(fresh);
        setFailed(false);
      }
      return fresh;
    } catch {
      if (mine === seq.current) setFailed(true);
      return null;
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const use = (t: Template) => {
    const online = getState().status === 'open';
    // A template saved before a role existed has no count for it: that role is off (0).
    const r = t.settings.roles;
    const settings = r
      ? { ...t.settings, roles: Object.fromEntries(SPECIAL_ROLES.map((k) => [k, r[k] ?? 0])) as Settings['roles'] }
      : t.settings;
    send({ t: 'settings', settings }); // if offline, send() shows "Reconnecting…"
    if (online) toast(`Using “${t.name}”`);
  };

  const save = async () => {
    const raw = prompt(`Name for this template (up to ${NAME_MAX} characters)`);
    if (raw === null) return;
    const name = cleanName(raw);
    if (!name) return toast('The template needs a name.');
    if ([...name].length > NAME_MAX) return toast(`Names can be ${NAME_MAX} characters at most.`);
    setBusy(true);
    try {
      // Check against the latest list: another room may have saved this name meanwhile.
      const current = (await load()) ?? list ?? [];
      const existing = current.find((t) => sameName(t.name, name));
      if (existing && !confirm(`“${existing.name}” already exists. Replace it with the current settings?`)) return;
      await api<Template>('/api/templates', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, settings: v.settings }),
      });
      toast(existing ? `Updated “${name}”` : `Saved “${name}”`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
      void load();
    }
  };

  const remove = async (t: Template) => {
    if (!confirm(`Delete the template “${t.name}”? It's gone for every room.`)) return;
    setBusy(true);
    try {
      await api<{ ok: true }>(`/api/templates/${encodeURIComponent(t.id)}`, { method: 'DELETE' });
      toast(`Deleted “${t.name}”`);
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setBusy(false);
      void load();
    }
  };

  return (
    <section class="card templates">
      <h3>
        Templates {list && list.length > 0 && <span class="muted">({list.length})</span>}
      </h3>

      {list === null ? (
        failed ? (
          <div class="tpl-empty">
            <p class="muted">Couldn't load the templates.</p>
            <button class="btn small" onClick={() => void load()}>
              Try again
            </button>
          </div>
        ) : (
          <p class="muted">Loading…</p>
        )
      ) : list.length === 0 ? (
        <p class="muted">{isHost ? 'No templates yet. Save the current settings to make the first one.' : 'No templates yet.'}</p>
      ) : (
        <div class="tpl-list">
          {list.map((t) => (
            <div class="tpl-row" key={t.id}>
              <span class="tpl-text">
                <b>{t.name}</b>
                <small>{summary(t.settings) || 'Custom rules'}</small>
              </span>
              {isHost && (
                <span class="tpl-actions">
                  <button class="btn small" disabled={busy} onClick={() => use(t)}>
                    Use
                  </button>
                  <button class="btn small danger-text" disabled={busy} onClick={() => void remove(t)} aria-label={`Delete ${t.name}`}>
                    Delete
                  </button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {isHost ? (
        <button class="btn" disabled={busy} onClick={() => void save()}>
          Save current settings as…
        </button>
      ) : (
        <p class="tpl-hint">Shared by every room. The host can apply one.</p>
      )}
    </section>
  );
}
