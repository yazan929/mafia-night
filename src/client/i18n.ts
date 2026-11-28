// Each phone picks its own language (English or Arabic), saved on that phone only. The server
// and the game don't care: every screen, role and message is translated right here.
//
// Write UI text in English and wrap it: t('Start night'), t('Night {n}', { n: v.round }).
// The English text is the key into the Arabic dictionary (src/client/i18n/ar*.ts), so the
// first argument must always be a plain string literal. `npm run i18n` lists any English
// text that has no Arabic yet. When an element has to sit inside a sentence (a bold name),
// use tj('{name} was voted out', { name: <b>{n}</b> }).
import type { ComponentChildren } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { ROLE_INFO, type Role, type RoleInfo, type Team, type TurnRole } from '../shared/types';
import { AR, AR_PATTERNS, AR_ROLES } from './i18n/ar';

export type Lang = 'en' | 'ar';
const KEY = 'mafia.lang';

function initial(): Lang {
  try {
    const saved = localStorage.getItem(KEY);
    if (saved === 'en' || saved === 'ar') return saved;
  } catch {
    /* private mode */
  }
  return /^ar\b/i.test(navigator.language || '') ? 'ar' : 'en';
}

let lang: Lang = initial();
const subs = new Set<() => void>();

function apply() {
  const html = document.documentElement;
  html.lang = lang;
  html.dir = lang === 'ar' ? 'rtl' : 'ltr';
  document.title = lang === 'ar' ? 'ليلة المافيا' : 'Mafia Night';
}
apply();

export const getLang = (): Lang => lang;

export function setLang(l: Lang) {
  if (l === lang) return;
  lang = l;
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* private mode */
  }
  apply();
  subs.forEach((f) => f());
}

export function onLang(f: () => void): () => void {
  subs.add(f);
  return () => void subs.delete(f);
}

/** Re-renders the caller when this phone's language changes. */
export function useLang(): Lang {
  const [, set] = useState(0);
  useEffect(() => onLang(() => set((x) => x + 1)), []);
  return lang;
}

/** Arabic quotes «…» instead of English “…”. */
const arQuotes = (s: string) => s.replace(/“/g, '«').replace(/”/g, '»');

/** Wraps a quote in this language's quote marks. */
export const quote = (s: string): string => (lang === 'ar' ? `«${s}»` : `“${s}”`);

const missing = new Set<string>();
function lookup(en: string): string {
  if (lang === 'en' || !en) return en;
  const hit = AR[en];
  if (hit !== undefined) return arQuotes(hit);
  // Messages with a name or number in them (mostly from the server).
  for (const [re, ar] of AR_PATTERNS) {
    const m = en.match(re);
    if (m) return ar.replace(/\$(\d)/g, (_, i: string) => m[Number(i)] ?? '');
  }
  // Already Arabic (text that went through t() once before) stays as it is.
  if (import.meta.env.DEV && !missing.has(en) && !/[؀-ۿ]/.test(en)) {
    missing.add(en);
    console.warn('[i18n] no Arabic for:', en);
  }
  return en;
}

const fill = (s: string, vars: Record<string, string | number>) =>
  s.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m));

/** This phone's language version of an English UI string. `{x}` is filled from `vars`. */
export function t(en: string, vars?: Record<string, string | number>): string {
  const s = lookup(en);
  return vars ? fill(s, vars) : s;
}

/** Like t(), but the `{x}` parts can be elements. */
export function tj(en: string, vars: Record<string, ComponentChildren>): ComponentChildren[] {
  return lookup(en)
    .split(/(\{\w+\})/)
    .filter((part) => part !== '')
    .map((part) => {
      const m = part.match(/^\{(\w+)\}$/);
      return m && m[1] in vars ? vars[m[1]] : part;
    });
}

/** "Forward" arrows, which point left in Arabic. */
export const arrow = (): string => (lang === 'ar' ? '←' : '→');
export const chevron = (): string => (lang === 'ar' ? '‹' : '›');

/** A role's name, tagline and ability in this phone's language. */
export function roleInfo(r: Role): RoleInfo {
  return lang === 'ar' ? { ...ROLE_INFO[r], ...AR_ROLES[r] } : ROLE_INFO[r];
}
export const roleName = (r: Role): string => roleInfo(r).name;

/** The narrator's name for a night turn ("Mafia", "Healer"…). */
export const turnName = (w: TurnRole): string => roleName(w);

export function teamName(team: Team): string {
  return team === 'mafia' ? t('Mafia team') : team === 'jester' ? t('Nobody’s side') : t('Town');
}
