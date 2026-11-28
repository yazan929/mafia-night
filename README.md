# Mafia Night

A phone-first Mafia party game for friends in the same room. The host opens the website,
everyone scans the QR code, types a name and plays. No app, no accounts, and hosting is free
on Cloudflare's free plan.

**English or Arabic, per player.** Each phone has its own language button (**ع** / **EN**, on the
home screen and in the top bar). It switches every screen, role and message on that phone only,
flips the layout right to left, and plays the narrator in that language, so one group can play
with some phones in English and some in Arabic. The choice is saved on the phone; a phone set to
Arabic starts in Arabic.

## Roles

| Role | Team | Power |
|---|---|---|
| Mafia | Mafia | Votes each night on who dies. Sees partners' live picks ("1/2") on a shared board. Ties → roulette. Can also pick a teammate or themselves, to fool the town. |
| Godfather | Mafia | Votes with the mafia. The Inspector sees him as **not** mafia. |
| Blackmailer | Mafia | Votes with the mafia, then wakes again to silence one player for the next day. Everyone sees who's silenced; they can't talk but can still vote. |
| Healer | Town | Protects one player each night, self included, any number of nights. |
| Inspector | Town | Checks one player each night and sees the answer on the spot, privately. |
| Switcher | Town | Swaps two players for that night: kills, heals, checks and silences aimed at one hit the other. |
| Suicide | Town | If voted out, picks one player to take down too, without seeing any roles (random if time runs out). |
| Jester | Nobody | No night power. Wins alone if the town votes them out, and the game ends there. |
| Civilian | Town | No power. Sleeps through the night. |

Mafia (everyone on their team) win when they equal or outnumber everyone else. Town wins when
the whole mafia team is gone. The Jester wins only by getting voted out. The Inspector sees the
Blackmailer as mafia, the Godfather as not. The two newer roles (Blackmailer and Jester) are never
added by auto-balance: add them by hand or with a template.

## How a round flows

Lobby → cards dealt (tap to flip) → **Night** (narrated, see below) → **Morning**
announcement → **Day** discussion (timer) → **Vote** (live, public, "skip" allowed) → whoever got
the most votes defends themselves → final **Out / Spare** vote (on a tie: the tied players defend
themselves → revote) → Suicide's revenge if triggered → **Verdict** → next night.

### The day starts by itself

After the morning news (and its sound) every phone shows "The day starts in 12s", and the day timer then
starts with no tap needed. The host can still start it early, or turn this off ("Day starts by itself").

### Your last round (📜)

The 📜 in the top bar shows only you what you did: your night pick (with the Inspector's result,
and the family's final target for the Mafia) and your votes that day,
including a revote and the final Out / Spare vote. "Show earlier rounds" goes further back.

### Defending yourself

By default, whoever gets the most votes doesn't go straight out. First they get the floor to defend
themselves (the same spotlight screen and defense time as a tie, 30 seconds by default). Then everyone
else votes **Out** or **Spare**. They go out only if more vote Out than Spare; otherwise they're
spared and nobody goes out that day. The accused can't vote, and a player silenced by the
Blackmailer goes straight to the Out / Spare vote. A player who already defended in a tie that day
doesn't get a second speech. Host setting: "Defend before going out" (on by default).

### Tied votes

By default, a tie means **defense, then revote**: each tied player gets the floor in turn (30
seconds each, a host setting). Every phone shows a spotlight on who is talking and the countdown, and
the speaker's phone says "Your turn". The host can skip to the next speaker or add 30 seconds. A
silenced player can't defend, so they're skipped. Then everyone revotes between just the tied
players. The host can switch the rule ("When the vote is tied", in the lobby or the host menu) to
**Revote** (straight to the revote) or **Host decides** (revote, or nobody goes out). A tie on the
revote always goes to the host.

### The narrated night

Every phone plays a narrator, all at the same moment (the server sets the start time and each
phone corrects for its own clock):

"Everyone, close your eyes" → **Mafia** ("Mafia, open your eyes" → they pick on the shared board,
1 minute → 💥 gunshot → "Mafia, close your eyes") → **Blackmailer** (its sound) → **Switcher**
(its sound) → **Healer** (its sound) → **Inspector** (its sound; sees the answer right away) → "Everyone, open your eyes".
The Blackmailer wakes twice: with the family, then alone.

Only the role being called gets a board; every other phone shows "Eyes closed". Each role's turn
ends when they lock in (never sooner than 4 seconds) or when its timer runs out (Healer, Inspector
and Switcher: 30 seconds; both are host settings). A role whose players are all dead is still
called: its turn lasts a random 4 to 15 seconds and its sound still plays, so nobody can tell
it's gone. Roles nobody was dealt are skipped.

### The morning reveal

When everyone opens their eyes, the news appears on every phone in huge letters: the victim's
name in red, or "NOBODY DIED!". It's a setting ("Morning reveal", on by default).

**Sound after a death.** Only the phone of whoever just died plays one (`death.mp3`): when a
night victim's name shows in the morning, or when someone is voted out or taken down by the Suicide.

Two optional extras: `reveal.mp3` turns on a "chest sound first" setting (a shaking chest before the
news, which shows `DAWN_HIT_MS` into the sound), and `died_*.mp3` / `safe_*.mp3` files play after
the news, shuffled. Add one with `node scripts/make-sounds.mjs --add died path/to/sound.mp3` (or `safe`).

### When you die

By default a dead player's whole screen turns red, with a skull in a sniper scope and
"YOU'RE DEAD": they can't see or do anything until the game ends. A player killed at night first
sees the morning reveal, then their screen turns red. The host can switch this to "Dead players
see everything" (every role and every move, live). A dead host keeps the host controls.

### Templates

A lobby card lists saved templates: role counts, rules and timers under a name. They're shared by
every room on the site, so anyone hosting can use them. The host taps **Use** to apply one, or
**Save current settings as…** to add one (saving an existing name replaces it), and can delete
them. They live in one Durable Object (`Templates`, `src/worker/templates.ts`), behind
`GET/POST /api/templates` and `DELETE /api/templates/:id`.

### Host controls

The host also plays, and has a control strip: pause (freezes every phone), +30s, next step
(skips a narrator line or ends a turn), and a menu with kick, hand over hosting, and end game.

Tap a player (in the lobby, or in the in-game menu) to:

- see which phone they're on ("iPhone 393×852 · Safari", "Samsung SM-S918B · Chrome"). Only
  the host sees this. iPhones don't share their model, so the screen size stands in for it.
- **Ring phone**: that phone rings, vibrates and flashes yellow with the player's name, so you
  can see whose phone is whose.
- **Rename** them. Players can't rename themselves, so a troll name stays fixed once the host
  changes it.

Settings: role counts (auto-balanced or manual), reveal roles on death (off by default), what
dead players see (red screen by default), the morning reveal (on by default), and all timers.
Each phone has a 🔊/🔇 button; phones need one tap before they're allowed to play sound, so a
reloaded phone shows "Tap anywhere to turn on the narrator's voice".

## Reconnecting

### New versions

Every build has an id, and the site serves the newest one at `/version.json`. Open phones check it
when the page loads, every minute and whenever they come back to the page; after a deploy they show
"A new version of the game is ready" with a **Refresh** button (safe mid-game: the phone reconnects to
the same seat). Sound files are fetched with the build id, so a changed sound is never served stale.

### Keeping sound on all game

A sound that can't start on time (the phone paused its audio, or the file is still downloading)
keeps retrying until it would be over, and tries a plain `<audio>` element if the audio engine stays
paused. Failed downloads retry by themselves, the audio gets a silent nudge every 8 seconds so the
phone doesn't pause it between rounds, and if a phone's clock jumps after sleeping, sounds follow the
server's timing instead.


Each phone saves a secret player ID per room. Screen off, tab switch, browser killed, Wi-Fi
drop: on return it reconnects within a second or two and the server sends the full current state.
Nobody is removed for disconnecting; others just see "away". If someone's saved ID is lost
(new phone, private tab), they type the same name and the host taps **Yes, it's them**.
If the host is gone for 2+ minutes, anyone can take over hosting.

## Run it locally

```
npm install
npm run dev
```

Open http://localhost:5173. Phones on the same Wi-Fi can use the "Network" address Vite prints.

- `npm run sim` plays six bot games against the dev server and checks the rules (120 checks).
- `npm run i18n` lists any English text on screen that has no Arabic yet.
- `node scripts/sim-templates.mjs` checks the templates API (41 checks; cleans up after itself).
- `node scripts/bots.mjs ABCD 6` adds 6 auto-playing bots to room ABCD, for testing alone.
- `?slot=2` on the URL lets one browser act as a second player.

## Deploy for free (Cloudflare)

Play it at **https://ogsmafia.pages.dev**.

- The game itself is a Worker named `mafia-night`.
- The short address is a Cloudflare Pages project, `ogsmafia` (in `pages/`). It serves the same
  website files and forwards `/api/*` to the Worker. Pick your own project name when you deploy
  your copy, and change it in `pages/wrangler.jsonc` and `scripts/deploy-pages.mjs`.

To set it up on a new account:

1. Create a free account at https://dash.cloudflare.com/sign-up (no card needed).
2. `npx wrangler login` (opens the browser to approve).
3. `npx wrangler deploy` after `npm run build`. On the first deploy Wrangler asks you to pick a
   `workers.dev` subdomain.
4. `npx wrangler pages project create ogsmafia --production-branch main` (pick another name if
   it's taken, and change it in `pages/wrangler.jsonc`).

After that, `npm run deploy` builds and deploys both.

On Windows PowerShell, if `npx`/`npm` say "running scripts is disabled", use `npx.cmd` / `npm.cmd`
instead. Run the deploy in a normal terminal window: Wrangler refuses to use the browser login
from a non-interactive shell.

The free plan's limits are far above what a group of friends uses; rooms delete themselves
after a day of inactivity. Check a deploy with `BASE=https://<your-site> npm run sim`.

## Sounds

**iPhones:** sound plays even with the silent switch on. Newer iOS uses `navigator.audioSession`; older
iOS gets a silent looping `<audio>` element instead. Sound starts on a finished tap (touchend or click),
because a finger going down doesn't count on iOS. If iOS leaves sound "interrupted" after a call or the
lock screen, the next tap rebuilds it. The screen stays on during a game: through the Wake Lock API, or
on iPhones without it through a tiny muted looping video (`public/nosleep.mp4`).

**Role pictures** are hidden mid-game, so a glance at someone's phone gives nothing away. Avatars show
initials until that phone's owner taps 👁 in the top bar, and they hide again at the next phase.

Before the vote the narrator calls out "Ten seconds left. Get ready to vote." when the day timer hits 10 seconds, then "Vote now!" as the vote (or revote) opens.

### The sound files aren't included

This repo has no sound files. The game runs fine without them (just silently). To add sound, put
MP3s in `public/sounds/` with these names:

- Narrator lines: `v_night`, `v_morning`, `v_vote_soon`, `v_vote_now`, and `v_<turn>_open` /
  `v_<turn>_close` for `mafia`, `blackmailer`, `switcher`, `healer` and `inspector`, plus the same
  names with an `ar_` in front for the Arabic narrator. Make them all with
  `node scripts/make-sounds.mjs --voices` (Microsoft's neural voices "Christopher" and "Hamed"; needs
  `pip install -U edge-tts` and ffmpeg; edit its `LINES` / `AR_LINES` to change what the narrator says).
- Night sounds: `gunshot` (Mafia), `silence` (Blackmailer), `switch` (Switcher), `heal` (Healer),
  `inspect` (Inspector).
- Optional: `reveal` (a chest sound before the morning news) and any number of `died_*.mp3` /
  `safe_*.mp3` (see above).
- `ring`: the host's "Ring phone" button.
- `death`: plays only on the phone of whoever just died.

Use sounds you have the rights to. After adding or swapping files, run
`node scripts/make-sounds.mjs` so the server knows each sound's length (`src/shared/soundLengths.ts`).

## Character art

Each role has hand-drawn noir SVG art. To use AI images, see [ART_PROMPTS.md](ART_PROMPTS.md):
generate them, save as `public/art/<role>.png`, reload. Then redeploy.

## License

MIT: fork it, copy it, change it. See [LICENSE](LICENSE).

## Code map

- `src/worker/game.ts`: all rules and phase changes
- `src/worker/view.ts`: what each phone is allowed to see (roles never leak)
- `src/worker/room.ts`: one Durable Object per room: sockets, storage, timers
- `src/client/store.ts`: connection with ping, wake-up checks and auto-reconnect
- `src/client/screens/*`: lobby, night boards, day/vote, game over
- `src/client/art.tsx`: role illustrations
- `src/client/i18n.ts` + `src/client/i18n/ar*.ts`: the language switch and the Arabic for every
  screen. UI text is written in English inside `t('…')`; the English is the key to its Arabic.
