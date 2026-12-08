# Assets and art

The starter ships with **zero external asset files**. Every texture is drawn at
boot with the Canvas 2D API in `src/core/textures.ts`. That means:

- `npm install` cannot fail on a missing image;
- there are no licenses to audit;
- the whole game is one `git clone` with no downloads;
- recolouring the game is a code edit, not a Photoshop session.

It also means the art is deliberately simple. It is a placeholder with
personality, not a final art pass.

> **Drawing your own character?** Start with
> [CHARACTERS.md](CHARACTERS.md). It covers the hero sheet, NPC images, the
> `public/assets/` folder, export settings, and collision-box fixes step by
> step. This page is the asset reference; that page is the walkthrough.

---

## What is generated

All keys live in `TEX` in `src/core/textures.ts`.

| Key           | Size   | Used for                                  |
| ------------- | ------ | ----------------------------------------- |
| `tile-grass`  | 32×32  | Solid tiles with nothing solid above them |
| `tile-dirt`   | 32×32  | Solid tiles with more solid tiles above   |
| `tile-oneway` | 32×32  | One-way platforms                         |
| `spike`       | 32×32  | Hazard tiles                              |
| `spring`      | 32×32  | Bounce pads                               |
| `platform`    | 96×24  | Moving platforms (3 tiles wide)           |
| `coin`        | 24×24  | Collectible                               |
| `goal`        | 32×96  | Level exit, bottom-anchored               |
| `npc`         | 32×32  | Friendly NPC                              |
| `walker`      | 64×32  | Enemy strip: 2 frames of 32×32            |
| `hero`        | 256×32 | Player strip: 8 frames of 32×32           |
| `particle`    | 8×8    | Burst particles                           |

### The hero frame contract

The player sheet is a horizontal strip. **Keep this order if you keep the
default animation setup:**

```
frame:  0      1    2    3    4      5     6     7
       idle   run  run  run  run   jump  fall  hurt
```

Each frame is 32×32, so the strip is 256×32. `src/content/player.ts` names the
frames, and `src/core/animations.ts` builds the animations from that spec. If
your art uses a different order, edit `PLAYER_SPEC.anims`; do not edit the
scenes.

The enemy strip (`walker`) is the same idea with 2 frames.

### Editing the generated art

Every texture has a small `draw*` function in `src/core/textures.ts`
(`drawHero`, `drawCoin`, `drawSpike`, …). They use a shared palette and a few
helpers (`rect`, `circle`, `roundRect`). To restyle the whole game, change the
palette constants at the top of the file; to restyle one thing, edit its draw
function.

The textures are canvas-backed, so you can also draw anything Canvas supports:
gradients, paths, text, `globalAlpha`, shadows. Keep it cheap — this runs once,
at boot.

---

## Swapping in your own images

The generated art is a default, not a prison. To use a PNG:

1. Put the file in `public/assets/`, for example
   `public/assets/hero.png`. The folder is already in the repo, with a short
   README. Files in `public/` are served at `/assets/hero.png`.
2. Load it in `src/scenes/BootScene.ts` → `PreloadScene.preload()`:

   ```ts
   this.load.spritesheet('my-hero', 'assets/hero.png', {
     frameWidth: 32,
     frameHeight: 32,
   });

   this.load.image('my-tile', 'assets/tile.png');
   ```

   Use `this.load.image` for single images, `this.load.spritesheet` for strips.

3. Point the code at the new key:
   - player: `PLAYER_SPEC.texture = 'my-hero'`
   - NPC: `NpcOptions.texture`, or `"texture": "npc-smith"` in level JSON
   - an entity: pass `'my-tile'` where it currently passes `TEX.tileGrass`
   - a tile: replace the `TEX.tileGrass` / `TEX.tileDirt` references in
     `src/systems/LevelManager.ts`

   The per-character walkthrough is in [CHARACTERS.md](CHARACTERS.md).

`BootScene` creates the generated textures **before** `PreloadScene` runs. That
means you cannot silently replace a built-in key by loading an image with the
same name — the key already exists. Use a new key (`my-hero`) and point the
code at it, which is the supported path. If you really want to replace a key in
place, remove or rename its `makeCanvas(...)` call in `createGameTextures` so
nothing claims the key first.

### Order matters

`PreloadScene` runs **after** `BootScene`, which is where the generated
textures are created. If you load an image with the same key in `PreloadScene`,
the generated one already exists and Phaser will… actually, the loader will add
the image under that key too. To avoid duplicate-key confusion, use a new key
(`my-hero`) and point the spec at it. That is the supported path.

---

## Sizes and pixel-art rules

- **Tiles:** 32×32. The camera and collision grid assume this by default.
- **Hero:** 32×32 per frame, 8 frames wide.
- **Enemies:** 32×32 per frame; the walker uses 2 frames.
- **Platform:** 96×24. A 3-tile platform reads well at this camera scale.
- **Goal:** 32×96, anchored at its bottom.
- **Coins:** 24×24.
- **NPCs / springs / spikes:** 32×32.

Guidelines:

- Work at 1× and design for a 960×540 canvas. The game scales with
  `Phaser.Scale.FIT`.
- Use transparent backgrounds (PNG or WebP). No JPEG for sprites.
- Keep a consistent light direction and a 1 px dark outline; it makes sprites
  readable against busy backgrounds.
- `pixelArt: true` and `roundPixels: true` are already set, so images scale with
  nearest-neighbour filtering. Do not rely on blur.
- If you use high-resolution art, set the sprite scale explicitly in code rather
  than exporting giant frames.

---

## Where to get license-safe art

You do not need art to finish the workshop. If you want to replace the
placeholders, these are reliable starting points:

| Source                                                  | License             | Good for                          |
| ------------------------------------------------------- | ------------------- | --------------------------------- |
| [Kenney](https://kenney.nl/assets)                      | CC0 (public domain) | Tiles, characters, UI, everything |
| [OpenGameArt](https://opengameart.org)                  | Varies per asset    | Characters, backgrounds           |
| [itch.io free assets](https://itch.io/game-assets/free) | Varies per asset    | Cohesive packs                    |
| [Google Fonts](https://fonts.google.com)                | OFL                 | UI fonts (if you want one)        |

**Always check the license on the individual asset page.** “Free” is not a
license. CC0 is the safest for a workshop because it requires no attribution;
CC-BY requires credit, and you must include that credit in your README or an
in-game credits screen.

This starter uses no fonts beyond the system UI stack, so there is nothing to
bundle. If you add a webfont, put the `.woff2` in `public/fonts/`, load it with
`@font-face` in `index.html`, and use the family name in `GAME.FONT`.

### A safe upgrade path

1. Pick a **CC0** Kenney pack that matches your theme.
2. Download the 1× PNGs.
3. Replace one thing at a time: tiles first, then hero, then enemies.
4. Keep the generated art in place for anything you have not replaced yet.
5. Write down the source and license in this file (or a `CREDITS.md`) even if
   attribution is not required. Future-you will thank present-you.

---

## Audio is a participant challenge

The starter ships with no `AudioManager`, no mute key, and no audio files. That
is deliberate: browser autoplay policies and audio licensing are common
time-sinks, and the base game's job is to teach structure, not mixing.

Adding sound is **[challenge 11](CHALLENGES.md#challenge-11--give-it-a-voice)**.
It is an opt-in, not a missing file. The seams are:

1. `public/audio/` for files;
2. `PreloadScene.preload()` for `this.load.audio(...)`;
3. a guarded `this.sound.play('key')` at the event site (`Player` jump,
   `Coin.collect`, `GameScene.completeLevel`);
4. music started on the first user gesture, not in `create()`;
5. a mute toggle persisted like the tuning overrides.

Keep it optional. The game must boot, play, and complete with every audio file
deleted. If you add a track or a pack, record its license and credit here or in
a `CREDITS.md` — “free” is not a license.

---

## Attribution and redistribution

If you distribute a game built from this starter:

- the **code** is yours to adapt; add your own license if you publish it;
- the **generated art** is produced by the code, so it carries no separate
  asset license;
- any third-party art or audio you add keeps its own license — comply with it;
- if you use a CC-BY asset, put the credit somewhere a player can see it, not
  only in the repository.

## Menu artwork

`public/assets/menu-city.webp` is a 1280×720 illustration created with the built-in ImageGen tool.

> Use case: stylized-concept. Create a wide 16:9 background illustration for the original cyber-platformer Decodify. Pixel-art game key art, confident and hand-crafted like a detailed 32-bit pixel illustration. A black and cobalt armored runner with a small cyan visor and burnt-orange scarf stands on a broken platform on the right third of the frame, angled away toward a giant broken glowing turquoise circuit portal and a dark futuristic city. A few floating circuit fragments, indigo cliffs and selective copper highlights. Strong silhouette, dramatic backlight and stacked angular shapes. The left 48 percent should be very dark deep indigo with sparse quiet detail suitable for a white title and a vertical stack of in-game menu buttons placed later. Deep navy ultramarine violet and cool turquoise, muted amber accent. Full bleed. No words, letters, logos, watermark, buttons, UI, or typography.
