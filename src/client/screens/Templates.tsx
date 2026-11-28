// The shared templates library, as a lobby card: named sets of settings (role counts, rules,
// timers) that every room can see. The host can apply one, save the current settings as one,
// or delete one. Everyone else sees the list read-only.
import { useEffect, useRef, useState } from 'preact/hooks';
import { SPECIAL_ROLES, type Settings, type View } from '../../shared/types';
import { roleName, t } from '../i18n';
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
  if (!r.ok) throw new Error(body?.error || t('Something went wrong ({status}).', { status: r.status }));
  return body as T;
}

/** "2 Mafia · 1 Healer · Day 3:00" */
function summary(s: Partial<Settings>): string {
  const parts: string[] = [];
  if (s.autoRoles) parts.push(t('Auto-balanced roles'));
  else if (s.roles) {
    for (const r of SPECIAL_ROLES) {
      const c = s.roles[r];
      if (typeof c === 'number' && c > 0) parts.push(t('{n} {role}', { n: c, role: roleName(r) }));
    }
  }
  if (typeof s.daySec === 'number') parts.push(t('Day {time}', { time: fmt(s.daySec * 1000) }));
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

  const use = (tpl: Template) => {
    const online = getState().status === 'open';
    // A template saved before a role existed has no count for it: that role is off (0).
    const r = tpl.settings.roles;
    const settings = r
      ? { ...tpl.settings, roles: Object.fromEntries(SPECIAL_ROLES.map((k) => [k, r[k] ?? 0])) as Settings['roles'] }
      : tpl.settings;
    send({ t: 'settings', settings }); // if offline, send() shows "Reconnecting…"
    if (online) toast(t('Using “{name}”', { name: tpl.name }));
  };

  const save = async () => {
    const raw = prompt(t('Name for this template (up to {n} characters)', { n: NAME_MAX }));
    if (raw === null) return;
    const name = cleanName(raw);
    if (!name) return toast(t('The template needs a name.'));
    if ([...name].length > NAME_MAX) return toast(t('Names can be {n} characters at most.', { n: NAME_MAX }));
    setBusy(true);
    try {
      // Check against the latest list: another room may have saved this name meanwhile.
      const current = (await load()) ?? list ?? [];
      const existing = current.find((x) => sameName(x.name, name));
      if (existing && !confirm(t('“{name}” already exists. Replace it with the current settings?', { name: existing.name }))) return;
      await api<Template>('/api/templates', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name, settings: v.settings }),
      });
      toast(existing ? t('Updated “{name}”', { name }) : t('Saved “{name}”', { name }));
    } catch (e) {
      toast(t((e as Error).message));
    } finally {
      setBusy(false);
      void load();
    }
  };

  const remove = async (tpl: Template) => {
    if (!confirm(t('Delete the template “{name}”? It’s gone for every room.', { name: tpl.name }))) return;
    setBusy(true);
    try {
      await api<{ ok: true }>(`/api/templates/${encodeURIComponent(tpl.id)}`, { method: 'DELETE' });
      toast(t('Deleted “{name}”', { name: tpl.name }));
    } catch (e) {
      toast(t((e as Error).message));
    } finally {
      setBusy(false);
      void load();
    }
  };

  return (
    <section class="card templates">
      <h3>
        {t('Templates')} {list && list.length > 0 && <span class="muted">({list.length})</span>}
      </h3>

      {list === null ? (
        failed ? (
          <div class="tpl-empty">
            <p class="muted">{t('Couldn’t load the templates.')}</p>
            <button class="btn small" onClick={() => void load()}>
              {t('Try again')}
            </button>
          </div>
        ) : (
          <p class="muted">{t('Loading…')}</p>
        )
      ) : list.length === 0 ? (
        <p class="muted">{isHost ? t('No templates yet. Save the current settings to make the first one.') : t('No templates yet.')}</p>
      ) : (
        <div class="tpl-list">
          {list.map((tpl) => (
            <div class="tpl-row" key={tpl.id}>
              <span class="tpl-text">
                <b>{tpl.name}</b>
                <small>{summary(tpl.settings) || t('Custom rules')}</small>
              </span>
              {isHost && (
                <span class="tpl-actions">
                  <button class="btn small" disabled={busy} onClick={() => use(tpl)}>
                    {t('Use')}
                  </button>
                  <button
                    class="btn small danger-text"
                    disabled={busy}
                    onClick={() => void remove(tpl)}
                    aria-label={t('Delete {name}', { name: tpl.name })}
                  >
                    {t('Delete')}
                  </button>
                </span>
              )}
            </div>
          ))}
        </div>
      )}

      {isHost ? (
        <button class="btn" disabled={busy} onClick={() => void save()}>
          {t('Save current settings as…')}
        </button>
      ) : (
        <p class="tpl-hint">{t('Shared by every room. The host can apply one.')}</p>
      )}
    </section>
  );
}
