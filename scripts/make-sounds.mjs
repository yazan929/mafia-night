// Builds the narrator voice lines in public/sounds and records every sound's length in
// src/shared/soundLengths.ts (the server uses those lengths to time the night).
//
//   node scripts/make-sounds.mjs            → re-measure lengths only
//   EDGE_TTS=path/to/edge-tts node scripts/make-sounds.mjs --voices   → also regenerate the voice lines
//   EDGE_TTS=path/to/edge-tts node scripts/make-sounds.mjs --new-voices → only lines with no file yet
//   node scripts/make-sounds.mjs --add died path/to/sound.mp3 [name]  → add a "someone died" sound
//   node scripts/make-sounds.mjs --add safe path/to/sound.mp3 [name]  → add a "nobody died" sound
//
// Morning sounds are just files named died_*.mp3 / safe_*.mp3 in public/sounds: after the
// Zelda chest sound, one from the matching list plays (shuffled, no repeats until all have played).
// --add trims the silence at both ends, evens out the loudness and caps the length at 8 seconds.
//
// Voices come from Microsoft's neural TTS via the edge-tts tool (pip install edge-tts).
// Needs ffmpeg/ffprobe on PATH. Edit LINES below to change what the narrator says.
// Every line also has an Arabic version (AR_LINES, saved as ar_<name>.mp3): phones set to
// Arabic play those instead. The server times the night by whichever version is longer.
import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join } from 'node:path';

const OUT = 'public/sounds';
const VOICE = process.env.VOICE || 'en-US-ChristopherNeural';
const AR_VOICE = process.env.AR_VOICE || 'ar-SA-HamedNeural';
// The edge-tts command, or the Python module if the command isn't on PATH.
const EDGE = process.env.EDGE_TTS ? [process.env.EDGE_TTS] : ['python', '-m', 'edge_tts'];

export const LINES = {
  v_night: 'Night falls on the city. Everyone, close your eyes.',
  v_mafia_open: 'Mafia, open your eyes. Choose your victim.',
  v_mafia_close: 'Mafia, close your eyes.',
  v_healer_open: 'Healer, open your eyes. Choose someone to save.',
  v_healer_close: 'Healer, close your eyes.',
  v_inspector_open: 'Inspector, open your eyes. Choose someone to investigate.',
  v_inspector_close: 'Inspector, close your eyes.',
  v_switcher_open: 'Switcher, open your eyes. Choose two players to swap.',
  v_switcher_close: 'Switcher, close your eyes.',
  v_blackmailer_open: 'Blackmailer, open your eyes. Choose someone to silence.',
  v_blackmailer_close: 'Blackmailer, close your eyes.',
  v_morning: 'Everyone, open your eyes.',
  v_vote_soon: 'Ten seconds left. Get ready to vote.',
  v_vote_now: 'Vote now!',
};

export const AR_LINES = {
  v_night: 'حَلَّ اللَّيْلُ على المدينة. الجميع، أَغْمِضوا أعينَكم.',
  v_mafia_open: 'المافيا، افْتَحوا أعينَكم. اختاروا ضحيّتَكم.',
  v_mafia_close: 'المافيا، أَغْمِضوا أعينَكم.',
  v_healer_open: 'أيُّها الطبيب، افْتَحْ عينَيْك. اخْتَرْ مَن تُنقِذُه.',
  v_healer_close: 'أيُّها الطبيب، أَغْمِضْ عينَيْك.',
  v_inspector_open: 'أيُّها المحقِّق، افْتَحْ عينَيْك. اخْتَرْ مَن تُحقِّقُ معه.',
  v_inspector_close: 'أيُّها المحقِّق، أَغْمِضْ عينَيْك.',
  v_switcher_open: 'أيُّها المُبدِّل، افْتَحْ عينَيْك. اخْتَرْ لاعبَيْن لتُبدِّلَ بينهما.',
  v_switcher_close: 'أيُّها المُبدِّل، أَغْمِضْ عينَيْك.',
  v_blackmailer_open: 'أيُّها المُبتزّ، افْتَحْ عينَيْك. اخْتَرْ مَن تُسْكِتُه.',
  v_blackmailer_close: 'أيُّها المُبتزّ، أَغْمِضْ عينَيْك.',
  v_morning: 'الجميع، افْتَحوا أعينَكم.',
  v_vote_soon: 'بَقِيَتْ عَشْرُ ثوانٍ. استعدّوا للتصويت.',
  v_vote_now: 'صَوِّتوا الآن!',
};

const run = (cmd, args) => execFileSync(cmd, args, { stdio: ['ignore', 'pipe', 'pipe'] }).toString();

const addAt = process.argv.indexOf('--add');
if (addAt > 0) {
  const [kind, src, given] = process.argv.slice(addAt + 1);
  if (!['died', 'safe'].includes(kind) || !src) {
    console.log('Usage: node scripts/make-sounds.mjs --add died|safe path/to/sound.mp3 [name]');
    process.exit(1);
  }
  const name = (given || basename(src).replace(/\.[^.]+$/, ''))
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  const out = join(OUT, `${kind}_${name || 'sound'}.mp3`);
  const af = [
    'silenceremove=start_periods=1:start_threshold=-50dB',
    'areverse',
    'silenceremove=start_periods=1:start_threshold=-50dB',
    'areverse',
    'loudnorm=I=-16:TP=-1.5:LRA=11',
    'afade=t=out:st=7.7:d=0.3',
    'apad=pad_dur=0.1',
  ].join(',');
  run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', src, '-t', '8', '-af', af, '-ac', '1', '-ar', '44100', '-b:a', '112k', out]);
  console.log('added', out);
}

const onlyNew = process.argv.includes('--new-voices');
if (process.argv.includes('--voices') || onlyNew) {
  const tmp = mkdtempSync(join(tmpdir(), 'mafia-tts-'));
  const all = [
    ...Object.entries(LINES).map(([id, text]) => [id, text, VOICE]),
    ...Object.entries(AR_LINES).map(([id, text]) => [`ar_${id}`, text, AR_VOICE]),
  ];
  for (const [id, text, voice] of all) {
    if (onlyNew && existsSync(join(OUT, `${id}.mp3`))) continue;
    const raw = join(tmp, `${id}.mp3`);
    run(EDGE[0], [...EDGE.slice(1), '--voice', voice, '--rate=-8%', '--pitch=-6Hz', '--text', text, '--write-media', raw]);
    // Trim silence at both ends, a touch of room echo for the noir feel, even loudness.
    const af = [
      'silenceremove=start_periods=1:start_threshold=-50dB',
      'areverse',
      'silenceremove=start_periods=1:start_threshold=-50dB',
      'areverse',
      'aecho=0.85:0.6:70|140:0.16|0.09',
      'loudnorm=I=-15:TP=-1.5:LRA=11',
      'apad=pad_dur=0.15',
    ].join(',');
    run('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-y', '-i', raw, '-af', af, '-ac', '1', '-ar', '44100', '-b:a', '96k', join(OUT, `${id}.mp3`)]);
    console.log('voice', id);
  }
  rmSync(tmp, { recursive: true, force: true });
}

const lengths = {};
for (const f of readdirSync(OUT).filter((f) => f.endsWith('.mp3')).sort()) {
  const d = parseFloat(run('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', join(OUT, f)]));
  lengths[f.replace(/\.mp3$/, '')] = Math.round(d * 1000);
}
const body = Object.entries(lengths)
  .map(([k, v]) => `  ${k}: ${v},`)
  .join('\n');
writeFileSync(
  'src/shared/soundLengths.ts',
  `// Generated by scripts/make-sounds.mjs. Length of each file in public/sounds, in ms.\nexport const SOUND_MS = {\n${body}\n} as const;\nexport type SoundId = keyof typeof SOUND_MS;\n`,
);
console.log(lengths);
