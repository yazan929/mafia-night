# Character art prompts

The game ships with hand-drawn noir SVG art for every role. To replace any of them with
AI-generated images:

1. Paste a prompt below into a free image generator (ChatGPT, Gemini, Bing Image Creator,
   Leonardo, etc.). Ask for a **portrait / 3:4** image.
2. Save the result as a PNG with the exact file name shown, inside `public/art/`
   (create the folder if it doesn't exist). Example: `public/art/mafia.png`.
3. Reload the game. Any role with a PNG uses it; the rest keep the drawing.

For a matching set, generate them all in the **same chat** and say
"same style as the previous image" after the first one.

Recommended size: 768×1024 or larger. Keep the face in the upper half, because small
avatars zoom in on the top-center of the picture.

---

**Style prefix (paste this before every prompt):**

> Vertical 3:4 character portrait for a mafia party-game card. 1940s film noir, dramatic
> chiaroscuro lighting, rain-soaked city at night behind, deep blacks, subtle film grain,
> cinematic painterly realism, chest-up framing, subject centered with the face in the upper
> third, mysterious mood, no text, no letters, no watermark, no border.

### `mafia.png`: Mafia (accent: blood red)
> A menacing mafia hitman in a black fedora with a dark red hat band and a red silk tie,
> face half in shadow with eyes catching a red glint, holding a pistol upright beside his
> shoulder with a thin wisp of smoke from the barrel, a blood-red moon behind him.

### `godfather.png`: Godfather (accent: gold)
> An older, powerful mafia godfather seated in a tall dark-red leather throne-like chair,
> pinstripe suit, black fedora with a gold band, a red rose in his lapel, a lit cigar with
> curling smoke, gold ring, calm and untouchable expression, warm gold rim light.

### `blackmailer.png`: Blackmailer (accent: oxblood red)
> A sly, well-dressed blackmailer in a black bowler hat with a dark red band, eyes glinting
> red in the shadow, pressing one gloved finger to his lips in a "shh" gesture, holding a
> cream envelope sealed with a red wax seal in his other hand, incriminating photographs
> pegged on a line behind him under dim red darkroom light.

### `healer.png`: Healer (accent: teal)
> A 1940s city doctor in a white coat with a stethoscope around the neck and a round
> head-mirror on the forehead, round spectacles reflecting teal light, a softly glowing teal
> medical cross behind them like a halo, compassionate but tired expression.

### `inspector.png`: Inspector (accent: amber)
> A hard-boiled noir detective in a trench coat with the collar turned up and a fedora,
> holding a large brass magnifying glass in front of one eye so the magnified eye is visible
> through the lens, a beam of amber searchlight cutting through the rain.

### `switcher.png`: Switcher (accent: purple)
> A sly noir illusionist in a fedora with a purple band and a purple domino mask, two
> playing cards (ace of spades and ace of hearts) floating on either side with glowing
> violet swap arrows circling between them, sleight-of-hand magic, playful menace.

### `suicide.png`: Suicide (accent: orange)
> A desperate wild-eyed man in a fedora with an orange band holding a classic round black
> cartoon-style bomb against his chest, the short fuse sparking bright orange and lighting
> his face from below, "if I go down, you're coming with me" energy.

### `jester.png`: Jester (accent: lime green)
> A mischievous noir jester in a green-and-purple three-pointed fool's cap with small gold
> bells, face hidden behind a white grinning comedy mask with green eyes glinting through the
> holes, a cream ruff collar and a green-and-purple harlequin diamond tunic, holding up a
> joker playing card, standing in a stage spotlight with drifting diamond confetti, smug
> "go on, vote me out" energy.

### `civilian.png`: Civilian (accent: steel blue)
> An ordinary working-class citizen in a flat newsboy cap and a worn coat, holding a
> folded newspaper, standing under a lone streetlamp in the rain, wary eyes glancing over
> the paper, everyday person caught in a dangerous city.
