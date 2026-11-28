// Lists English UI text that has no Arabic yet, and Arabic entries nothing uses any more.
//   npm run i18n
// It finds every t('…') / tj('…') in src/client and looks the text up in src/client/i18n/ar*.ts.
import { build } from 'esbuild';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const out = await build({
  entryPoints: ['src/client/i18n/ar.ts'],
  bundle: true,
  write: false,
  format: 'esm',
  platform: 'neutral',
  logLevel: 'silent',
});
const mod = await import('data:text/javascript,' + encodeURIComponent(out.outputFiles[0].text));
const { AR, AR_PATTERNS } = mod;

function files(dir) {
  return readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) return f === 'i18n' ? [] : files(p);
    return /\.(tsx?|mjs)$/.test(f) ? [p] : [];
  });
}

// A string literal as the first argument: '…', "…" (no template literals: those can't be looked up).
const CALL = /\bt[j]?\(\s*('(?:[^'\\]|\\.)*'|"(?:[^"\\]|\\.)*")/g;
const BAD = /\bt[j]?\(\s*`/g;
const used = new Set();
const gaps = [];
const bad = [];
for (const f of files('src/client').filter((f) => !/i18n.ts$/.test(f))) {
  const src = readFileSync(f, 'utf8');
  for (const m of src.matchAll(CALL)) {
    const text = Function(`return ${m[1]}`)();
    used.add(text);
    if (!(text in AR) && !AR_PATTERNS.some(([re]) => re.test(text))) gaps.push(`${f}: ${text}`);
  }
  for (const m of src.matchAll(BAD)) {
    const line = src.slice(0, m.index).split('\n').length;
    bad.push(`${f}:${line}`);
  }
}
const unused = Object.keys(AR).filter((k) => !used.has(k));

if (bad.length) console.log(`t() with a template literal (use {x} placeholders instead):\n  ${bad.join('\n  ')}\n`);
if (gaps.length) console.log(`No Arabic yet (${gaps.length}):\n  ${gaps.join('\n  ')}\n`);
if (unused.length) console.log(`Arabic nothing uses (${unused.length}, may be server messages):\n  ${unused.join('\n  ')}\n`);
console.log(`${used.size} strings in the client, ${Object.keys(AR).length} in Arabic.`);
process.exit(gaps.length || bad.length ? 1 : 0);
