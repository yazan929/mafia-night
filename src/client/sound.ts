// Narrator and sound effects. Every phone in the room plays the same sound at the same
// moment: the server says when each one starts (in server time), and each phone converts
// that to its own clock using the measured offset.
//
// Phones only allow sound after a tap, so the first tap anywhere unlocks it. If a phone
// reloads mid-game it shows a "tap for sound" banner until someone touches it.
//
// Narrator lines come in two languages: a phone set to Arabic plays ar_<line> instead.
//
// Staying audible all game: a sound that can't start on time (audio paused by the phone, file
// not downloaded yet) keeps retrying until it's too late to make sense; downloads that fail
// retry by themselves; the audio is nudged awake every few seconds; and if the phone's clock
// jumped (after sleeping), timing follows the server's latest snapshot instead.
import { useEffect, useState } from 'preact/hooks';
import { SOUND_MS, type SoundId } from '../shared/soundLengths';
import type { View } from '../shared/types';
import { getLang, onLang } from './i18n';

let ctx: AudioContext | null = null;
const buffers = new Map<SoundId, AudioBuffer>();
let loading: Promise<void> | null = null;
const played = new Set<string>();
/** Sounds waiting for the audio to be ready: key → retry timer. */
const pending = new Map<string, ReturnType<typeof setTimeout>>();
/** Sound files change between versions under the same name: ask for this version's copy. */
const soundUrl = (id: SoundId) => `/sounds/${id}.mp3?v=${__BUILD_ID__}`;
const subs = new Set<() => void>();
const notify = () => subs.forEach((f) => f());

let muted = false;
try {
  muted = localStorage.getItem('mafia.muted') === '1';
} catch {
  /* private mode */
}

function getCtx(): AudioContext | null {
  if (ctx) return ctx;
  const AC = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!AC) return null;
  ctx = new AC({ latencyHint: 'interactive' });
  ctx.onstatechange = notify;
  return ctx;
}

function decode(c: AudioContext, data: ArrayBuffer): Promise<AudioBuffer> {
  // Old Safari only has the callback form.
  return new Promise((res, rej) => {
    const p = c.decodeAudioData(data, res, rej) as Promise<AudioBuffer> | undefined;
    p?.catch(rej);
  });
}

const ALL_IDS = Object.keys(SOUND_MS) as SoundId[];
const hasArabic = (id: SoundId) => `ar_${id}` in SOUND_MS;
/** The file this phone plays for a sound: the Arabic narrator when the phone is in Arabic. */
function local(id: SoundId): SoundId {
  return getLang() === 'ar' && hasArabic(id) ? (`ar_${id}` as SoundId) : id;
}
/** Only the narrator in this phone's language gets downloaded. */
const wanted = () =>
  ALL_IDS.filter((id) => (getLang() === 'ar' ? !hasArabic(id) : !id.startsWith('ar_')));

let retryLoad: ReturnType<typeof setTimeout> | null = null;
function load(): Promise<void> {
  const c = getCtx();
  if (!c) return Promise.resolve();
  loading ??= Promise.allSettled(
    wanted().map(async (id) => {
      if (buffers.has(id)) return;
      const r = await fetch(soundUrl(id));
      if (!r.ok) throw new Error(`${id}: ${r.status}`);
      buffers.set(id, await decode(c, await r.arrayBuffer()));
    }),
  ).then((results) => {
    notify();
    // Flaky Wi-Fi: fetch whatever is still missing in a few seconds, without waiting for a tap.
    if (results.some((r) => r.status === 'rejected')) {
      loading = null;
      if (!retryLoad)
        retryLoad = setTimeout(() => {
          retryLoad = null;
          void load();
        }, 4000);
    }
  });
  return loading;
}

/** Asks a paused audio engine to start again. Browsers allow this once the page has had a tap. */
function revive() {
  const c = ctx;
  if (!c || c.state === 'running' || document.visibilityState !== 'visible') return;
  void c.resume().then(notify, () => {});
}

/** Every few seconds: wake the audio if the phone paused it, with a silent blip so the speaker
 *  doesn't power down between rounds. */
function keepAlive() {
  if (document.visibilityState !== 'visible') return;
  const c = ctx;
  if (!c) return;
  if (c.state !== 'running') return revive();
  const src = c.createBufferSource();
  src.buffer = c.createBuffer(1, 1, 22050);
  src.connect(c.destination);
  src.start(0);
}

/* ---------- iPhone ---------- */
// Safari on iOS has three traps:
// 1. Web Audio is silenced by the ring/silent switch. Newer iOS lets a page opt out
//    (navigator.audioSession); older iOS only does if an <audio> element is playing, so
//    a silent one loops quietly in the background while the page is open.
// 2. Only a finished tap (touchend / click) may start sound; a finger going down doesn't.
// 3. After a call, Siri, the lock screen or another app, the AudioContext ends up
//    "interrupted" (sometimes for good), so the next tap rebuilds it if it has to.
const IOS =
  /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let tag: HTMLAudioElement | null = null;

function playbackSession() {
  try {
    const session = (navigator as unknown as { audioSession?: { type: string } }).audioSession;
    if (session && session.type !== 'playback') session.type = 'playback';
  } catch {
    /* not supported */
  }
}

/** Half a second of silence as a WAV file (8 kHz, 8-bit), made on the spot. */
function silentWav(): string {
  const n = 4000;
  const d = new DataView(new ArrayBuffer(44 + n));
  const str = (o: number, s: string) => [...s].forEach((ch, i) => d.setUint8(o + i, ch.charCodeAt(0)));
  str(0, 'RIFF');
  d.setUint32(4, 36 + n, true);
  str(8, 'WAVE');
  str(12, 'fmt ');
  d.setUint32(16, 16, true);
  d.setUint16(20, 1, true); // PCM
  d.setUint16(22, 1, true); // mono
  d.setUint32(24, 8000, true);
  d.setUint32(28, 8000, true);
  d.setUint16(32, 1, true);
  d.setUint16(34, 8, true);
  str(36, 'data');
  d.setUint32(40, n, true);
  for (let i = 0; i < n; i++) d.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([d.buffer], { type: 'audio/wav' }));
}

function silentTag() {
  if (!IOS || document.visibilityState !== 'visible') return;
  if (!tag) {
    tag = document.createElement('audio');
    tag.setAttribute('x-webkit-airplay', 'deny');
    tag.setAttribute('playsinline', '');
    tag.preload = 'auto';
    tag.loop = true;
    tag.src = silentWav();
    tag.load();
  }
  if (tag.paused) void tag.play().catch(() => {});
}

function unlock() {
  if (document.visibilityState !== 'visible') return;
  playbackSession();
  silentTag();
  let c = getCtx();
  if (!c) return;
  const state = c.state as string;
  if (state === 'interrupted' || state === 'closed') {
    // Start over with a fresh one. The decoded sounds carry over.
    c.onstatechange = null;
    void c.close().catch(() => {});
    ctx = null;
    c = getCtx();
    if (!c) return;
  }
  if (c.state !== 'running') {
    void c.resume().then(notify, () => {});
    // iOS wants a sound to actually start inside the tap.
    const b = c.createBuffer(1, 1, 22050);
    const src = c.createBufferSource();
    src.buffer = b;
    src.connect(c.destination);
    src.start(0);
  }
  void load();
}

export function initSound() {
  setInterval(keepAlive, 8000);
  // A new language needs the other narrator's files.
  onLang(() => {
    loading = null;
    if (ctx) void load();
  });
  // Play through the iPhone's silent switch: this is a party game.
  playbackSession();
  // Not pointerdown: on iPhones a finger going down doesn't count as a tap, so starting
  // sound there fails (and can leave it stuck until the next tap).
  for (const ev of ['touchend', 'click', 'pointerup', 'keydown'])
    window.addEventListener(ev, unlock, { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      if (ctx && ctx.state !== 'running') void ctx.resume().then(notify, () => {});
      if (tag?.paused) void tag.play().catch(() => {});
    } else tag?.pause();
    notify();
  });
}

/** A short blip, so people can hear that sound works (e.g. when they turn it on). */
export function testBlip() {
  const c = ctx;
  const b = buffers.get('inspect');
  if (muted || !c || !b) return;
  const src = c.createBufferSource();
  src.buffer = b;
  src.connect(c.destination);
  src.start(0);
}

export function setMuted(m: boolean) {
  muted = m;
  try {
    localStorage.setItem('mafia.muted', m ? '1' : '0');
  } catch {
    /* ignore */
  }
  if (!m) testBlip();
  notify();
}

/** Sound on/off for this phone, and whether the browser still needs a tap to allow it. */
export function useSound(): { muted: boolean; locked: boolean } {
  const [, set] = useState(0);
  useEffect(() => {
    const f = () => set((x) => x + 1);
    subs.add(f);
    return () => void subs.delete(f);
  }, []);
  return { muted, locked: !ctx || ctx.state !== 'running' };
}

/** Start `id` at server time `at` (once per key). Joins in part-way if this phone is late, and
 *  if the audio isn't ready yet it keeps trying until the sound would be over. */
function playAt(key: string, sound: SoundId, at: number, offset: number) {
  if (played.has(key) || pending.has(key)) return;
  const id = local(sound);
  const wallStart = at - offset;
  let fallbackTried = false;
  let fallbackBusy = false;
  const done = () => {
    played.add(key);
    const t = pending.get(key);
    if (t) clearTimeout(t);
    pending.delete(key);
  };
  const attempt = () => {
    pending.delete(key);
    if (played.has(key)) return;
    const late = Date.now() - wallStart;
    if (muted || late > SOUND_MS[id] - 250) return done(); // muted, or it would already be over
    const c = ctx;
    const b = buffers.get(id);
    if (fallbackBusy) {
      pending.set(key, setTimeout(attempt, 100));
      return;
    }
    if (c && c.state === 'running' && b) {
      if (import.meta.env.DEV) (window as unknown as { __mafiaSound?: (id: string, t: number) => void }).__mafiaSound?.(id, wallStart);
      const src = c.createBufferSource();
      src.buffer = b;
      src.connect(c.destination);
      const lat = (c.outputLatency || c.baseLatency || 0) * 1000;
      const delay = -late - lat;
      if (delay >= 0) src.start(c.currentTime + delay / 1000);
      else src.start(0, -delay / 1000);
      return done();
    }
    // Not ready: wake the audio, fetch the file, and try again in a moment.
    revive();
    if (!b) void load();
    // Its moment has come and the audio engine is still paused: try a plain <audio> element,
    // which some phones allow when the engine is stuck.
    if (late >= 0 && !fallbackTried && (!c || c.state !== 'running')) {
      fallbackTried = true;
      fallbackBusy = true;
      try {
        const a = new Audio(soundUrl(id));
        a.currentTime = late / 1000;
        void a.play().then(done, () => {}).finally(() => (fallbackBusy = false));
      } catch {
        fallbackBusy = false;
      }
    }
    pending.set(key, setTimeout(attempt, 200));
  };
  attempt();
}

/** The host is finding out whose phone is whose: ring now, even if this phone is muted. */
export function ringNow() {
  navigator.vibrate?.([500, 150, 500, 150, 500]);
  if (import.meta.env.DEV) (window as unknown as { __mafiaSound?: (id: string, t: number) => void }).__mafiaSound?.('ring', Date.now());
  const c = ctx;
  const b = buffers.get('ring');
  if (!c || c.state !== 'running' || !b) return;
  for (const delay of [0, 1.8]) {
    const src = c.createBufferSource();
    src.buffer = b;
    src.connect(c.destination);
    src.start(c.currentTime + delay);
  }
}

/** "Ten seconds left" before the vote: waits for its moment, and moves if the day timer changes. */
let soon: { key: string; t: ReturnType<typeof setTimeout> } | null = null;
function scheduleVoteSoon(v: View, offset: number) {
  const t = v.phase === 'day' && !v.paused ? v.timer : null;
  const at = t && t.endsAt !== null && t.total > 15_000 ? t.endsAt - 10_000 : null;
  const key = at === null ? '' : `${v.code}:votesoon:${at}`;
  if (soon?.key === key) return;
  if (soon) clearTimeout(soon.t);
  soon = null;
  if (at === null) return;
  const wait = at - offset - Date.now() - 400;
  soon = { key, t: setTimeout(() => playAt(key, 'v_vote_soon', at, offset), Math.max(0, wait)) };
}

/** The Mario death tune: only on the phone of whoever just died (killed at night, voted out, or
 *  taken down by the Suicide), when their death shows. */
function playIfGone(v: View, offset: number) {
  const tag = `${v.code}:gone:`;
  if (v.phase === 'lobby') {
    for (const k of [...played]) if (k.startsWith(tag)) played.delete(k); // a new game starts over
    return;
  }
  if (v.phase === 'dawn' && v.died?.includes(v.me)) {
    playAt(`${tag}dawn:${v.round}`, 'death', v.dawn ? v.dawn.afterAt : v.serverNow, offset);
  }
  if (v.phase === 'verdict' && (v.verdict?.out === v.me || v.verdict?.taken === v.me)) {
    playAt(`${tag}verdict:${v.round}`, 'death', v.serverNow, offset);
  }
}

/** Called with every new snapshot from the server. */
export function onView(v: View, measured: number) {
  // The measured clock offset is precise, but a phone's clock can jump after it sleeps. If the
  // server's snapshot time disagrees by over a second, trust the snapshot.
  const fromSnapshot = v.serverNow - Date.now();
  const offset = Math.abs(fromSnapshot - measured) > 1000 ? fromSnapshot : measured;
  revive();
  scheduleVoteSoon(v, offset);
  if (v.phase === 'vote' && v.vote?.at) playAt(`${v.code}:votenow:${v.vote.at}`, 'v_vote_now', v.vote.at, offset);
  // Morning reveal: the chest-opening sound, then the news.
  // Keys carry the server start time: a new game in the same room starts again at
  // round 1, step 0, and those sounds must not count as already played.
  if (v.phase === 'dawn' && v.dawn) {
    if (v.dawn.chest) playAt(`${v.code}:dawn:${v.dawn.at}`, 'reveal' as SoundId, v.dawn.at, offset);
    // Then a sound from the "someone died" or "nobody died" list.
    if (v.dawn.after) playAt(`${v.code}:after:${v.dawn.at}`, v.dawn.after, v.dawn.afterAt, offset);
  }
  playIfGone(v, offset);
  const st = v.phase === 'night' ? v.night?.step : null;
  if (!st) return;
  const key = `${v.code}:${st.seq}:${st.at}`;
  if (st.sound) playAt(key, st.sound, st.at, offset);
  // Eyes are closed: buzz the phones whose turn it is.
  if (st.part === 'open' && v.night!.myTurn && !played.has(key + ':buzz')) {
    played.add(key + ':buzz');
    navigator.vibrate?.([250, 120, 250]);
  }
}
