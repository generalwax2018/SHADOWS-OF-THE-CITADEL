# Mission art: how to replace the generated cards with paintings

Four missions have full painted cards built in (`pass`, `banner`, `blade`, `walls`). The other eight are drawn in
code and covered by drop-in paintings from `assets/art/` and `assets/card/`. This guide explains those files, so any of
them can be replaced by dropping a new file in. No code changes are needed.

## Status

All twelve missions are painted.

| Mission | Art |
|---|---|
| Hold the Pass, Recover the Banner, Seek the Relic Blade, Defend the Walls | painted full cards (`assets/quest-*.webp`), used everywhere |
| Scout the Sea, Mountain Watch, Light the Beacons, Guard the Archives, Mend the Gates, Rescue the Scouts, Feed the Forge, Renew the Oath | painted full cards (`assets/card/<id>.webp`) on the mission cards, and text-free paintings (`assets/art/<id>.webp`) in the board's live mission windows |

Other paintings in the game (all `.webp`):

| File | Where it is shown |
|---|---|
| `assets/feats/<feat id>.webp` (1:1) | the big centre card when a Feat is used, and each character sheet. Ids: `rally`, `requisition`, `scout`, `warcry`, `dispel`, `relief`, `bulwark` |
| `assets/ui/victory.webp`, `assets/ui/defeat.webp` (16:9) | across the top of the end screen |
| `assets/ui/traitor.webp` (2:3) | the Traitor reveal on the end screen, the "Traitor unmasked" centre card, and the secret Traitor's online role screen |
| `assets/ui/muster.webp` (16:9) | across the top of the setup screen |
| `assets/chapters/1.webp` to `5.webp` (7:3) | the campaign row on the setup screen, the chapter title card, and the "next chapter" note after a win |
| `assets/social.jpg` (1200x630) | the link preview |
| `assets/shadow/<type>.webp` (2:3, frame painted in) | that Shadow card's reveal at the start of a turn, and its thumbnail in the path of destruction. Types: `siege1`, `siege2`, `dread`, `wound`, `whisper`, `gate`, `calm`, `omen`, `famine`, `eclipse`, `hand`. A missing one falls back to `assets/cards/shadow.webp`. Done so far: `hand`, `siege1` |

## Two ways to supply a painting

| | **A. Art only (recommended)** | **B. Full card** |
|---|---|---|
| File | `assets/art/<id>.webp` | `assets/card/<id>.webp` |
| What it is | The illustration only: no text, no frame | A complete card with frame, title and objective painted in, like the four existing cards |
| Shape | **Portrait 2:3** (best), for example 1024x1536 or 671x1000. Square (1:1) also works | Portrait 2:3, for example 784x1168 or 1024x1536 |
| What the game adds | The gold frame, title, objective text, deadline, suit and progress bar | Only the deadline, suit and progress chips |
| Risk | None. Text is always spelled correctly | Image generators often misspell title text |

How a portrait painting is shown: on the mission card it fills the whole card behind the title and objective, like the
four painted cards. In the board's mission windows and the expedition view the camera pans slowly down the painting.
A square painting is placed inside the gold frame instead.

On the mission cards a full card (B) wins when both exist; the art-only painting (A) is used on cards only when there is no full card. The board's live mission windows always use the art-only painting (A), since a full card has text painted on it.
Save the file as a **.jpg or .webp** with the exact name shown (the game looks for `.webp` first, then `.jpg`, so a JPG works the moment it is saved). Keep file names in lower case. To make new paintings smaller, run `tools\optimize-art.ps1` (see below). Aim for under about 200 KB each.

If a file is missing, the generated scene is shown instead, so you can add paintings one at a time.

## Mission ids and file names

| Mission | id | Art-only file | Full-card file |
|---|---|---|---|
| Scout the Sea | `sea` | `assets/art/sea.webp` | `assets/card/sea.webp` |
| Mountain Watch | `mountains` | `assets/art/mountains.webp` | `assets/card/mountains.webp` |
| Light the Beacons | `beacons` | `assets/art/beacons.webp` | `assets/card/beacons.webp` |
| Guard the Archives | `archives` | `assets/art/archives.webp` | `assets/card/archives.webp` |
| Mend the Gates | `gates` | `assets/art/gates.webp` | `assets/card/gates.webp` |
| Rescue the Scouts | `scouts` | `assets/art/scouts.webp` | `assets/card/scouts.webp` |
| Feed the Forge | `forge` | `assets/art/forge.webp` | `assets/card/forge.webp` |
| Renew the Oath | `oath` | `assets/art/oath.webp` | `assets/card/oath.webp` |

## The look to match

The four painted cards share one style. Put this block at the start of every prompt:

> Dark fantasy oil painting, hyper-detailed, cinematic composition, gritty realism, moody and desaturated with
> warm torchlight and ember accents, volumetric fog and smoke, dramatic rim lighting, weathered steel armor,
> deep blue-black cloaks, worn stone and iron. Epic but grim. No text, no letters, no watermark, no border, no frame.

Recurring details from the existing cards, useful to keep the set consistent: the defenders wear dark steel with
deep blue cloaks and a mountain or castle emblem on their shields; the enemy is a faceless mass of shadow soldiers
with red torches; skies are heavy and overcast; the palette is mostly black, slate blue and bronze with orange fire.

## Prompts for art only (option A, portrait 2:3)

Paste the style block first, then one of these. Ask for a **vertical (portrait, 2:3) image**, and keep the title area at the
top and the lower fifth fairly calm, because the card's title and objective sit over the top and bottom of the painting.

**sea** `assets/art/sea.webp`
> A storm-black sea at night. A fleet of black-sailed warships with tiny lanterns advances on a rocky coast, seen from
> a cliff-top watchtower in the foreground where a lone sentry in a blue cloak holds a spyglass. Towering waves, a
> pale moon breaking through storm clouds, a faint streak of lightning on the horizon.

**mountains** `assets/art/mountains.webp`
> A snow-capped mountain peak at dusk with a stone signal tower on its summit, a great beacon fire burning there and
> throwing orange light across the snow. A soldier in dark armor kneels in the foreground feeding the flames, smoke
> and sparks rising into a violet sky, jagged peaks fading into haze behind.

**beacons** `assets/art/beacons.webp`
> A chain of beacon fires burning on hilltops stretching into the distance under a starry night sky, each one smaller
> and hazier than the last. In the foreground a ruined watchtower with a defender in a blue cloak lighting the nearest
> beacon, a river catching the firelight, a cold moon above.

**archives** `assets/art/archives.webp`
> The great library of a besieged citadel on fire. Towering shelves of books and scrolls, a tall arched window
> showing a night sky, flames creeping along the floor. Scholars and soldiers in dark cloaks carry armfuls of scrolls
> to safety, burning pages and embers drifting upward, shafts of cold light cutting through the smoke.

**gates** `assets/art/gates.webp`
> The shattered main gate of a stone fortress at night in the rain, the iron portcullis bent and broken. Masons and
> blacksmiths in dark leather work by torchlight, one swinging a heavy hammer with a shower of sparks, soldiers in
> blue-black cloaks holding the line behind them, wet stone glistening, shadow forces gathering in the distance.

**scouts** `assets/art/scouts.webp`
> Three mounted scouts lost in a dense pine forest thick with cold fog at night, one riding ahead holding a single
> lantern whose warm glow is the only color in the scene. Shafts of pale moonlight through the trees, faint
> firefly-like embers, a narrow track vanishing into mist, a sense of being watched.

**forge** `assets/art/forge.webp`
> The citadel armoury forge at night. A massive stone furnace blazing orange, a broad-shouldered smith in a leather
> apron hammering a glowing blade on an anvil, a shower of sparks, racks of swords and shields in the shadows, heat
> shimmer in the air, soot and ash, the only light coming from the fire.

**oath** `assets/art/oath.webp`
> Dawn in the great hall of the citadel. Rows of armored lords and knights kneel before a plain longsword raised
> upright on a stone altar, a beam of golden sunrise falling on the blade. Tall blue and crimson banners hang from
> the walls, dust motes glow in the light, solemn and heroic.

## Prompts for full cards (option B, portrait 2:3)

Use the same scenes, with this wrapper (replace the title and objective for each mission):

> A vertical fantasy trading-card in the style of an ornate dark gold and bronze frame with carved filigree corners, a
> small shield emblem at the top and a skull emblem at the bottom. The title across the top in large pale serif
> capitals reads "SCOUT THE SEA". The central illustration is: [scene from above]. At the bottom a parchment-and-dark-stone
> panel with the word "OBJECTIVE" in gold and below it the text "Count the black sails before they land."

| Mission | Title | Objective line |
|---|---|---|
| sea | SCOUT THE SEA | Count the black sails before they land. |
| mountains | MOUNTAIN WATCH | Light the signal fires above the passes. |
| beacons | LIGHT THE BEACONS | Call the far garrisons to the Citadel. |
| archives | GUARD THE ARCHIVES | Save the war-records from the burning library. |
| gates | MEND THE GATES | Reforge the shattered portcullis. |
| scouts | RESCUE THE SCOUTS | Bring the lost riders home through the fog. |
| forge | FEED THE FORGE | Keep the armourers working through the night. |
| oath | RENEW THE OATH | Rally the wavering lords to the Citadel banner. |

Image generators often garble small text. If the title or objective comes out wrong, regenerate, or use option A
for that mission instead.

## Where the art appears

A painting for a mission is used on its card, in the board's live mission windows and in the full-size expedition view,
always with the mission's weather particles on top. The scenes that react to progress (beacons lighting, the gate being
mended, knights kneeling) are part of the generated art, so when a painting replaces a generated scene the progress shows
as a glow and a brighter, livelier atmosphere instead. Keep that in mind when choosing between art-only and full-card art.

## Adding the files

1. Save each image with the exact file name from the table above, in the matching folder (`assets/art/` or
   `assets/card/`). The folders already exist.
2. Reload the game. The painting appears automatically on the mission card and in the full-size card view.
3. Raise `ART_VERSION` in `js/missions.js` by one whenever you add or replace a painting. Browsers and GitHub Pages cache images for minutes (even a missing file or a wrong one), and the version number forces a fresh copy.
4. To publish, commit the new files and push. With GitHub Pages the new art goes live in a minute or two.

The browser will show a "404" in its developer console for any mission that does not have a painting yet.
That is expected and harmless.

## Tips for a consistent set

- Generate all eight in one session so the style stays close, and reuse the style block word for word.
- Keep the camera at a similar distance (a wide establishing shot with a figure in the foreground).
- For option A the game crops the square to the frame window, so keep the important subject near the center.
- If one image looks too bright next to the others, lower its brightness slightly before saving.

## Making new paintings smaller

`tools\optimize-art.ps1` converts every .jpg or .png under `assets/` into a smaller .webp next to it (about 25% smaller
at the default quality, with no visible difference), using Edge or Chrome as the encoder so nothing needs installing:

```powershell
powershell -ExecutionPolicy Bypass -File tools\optimize-art.ps1                    # convert, keep the originals
powershell -ExecutionPolicy Bypass -File tools\optimize-art.ps1 -RemoveOriginals   # convert and delete the originals
```

It skips any image where WebP would not be smaller. Afterwards, raise `ART_VERSION` in `js/missions.js` by one.
