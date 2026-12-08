# Decodify — Signal In The Corrupt Engine

> **Decode December 2026: Online Preliminary Hackathon Submission**  
> Built on the Phaser 3.90 + TypeScript 5.9 + Vite 8 starter (`Forkship/Decodify_Starter`).

Play as a customizable 2D cyberpunk runner navigating a fracturing retro game cartridge across **3 Worlds and 8 handcrafted multi-checkpoint sectors** plus endless AI-forged stages. Master **Double Jump**, **Packet Dash**, **Binary Phase-Shift (`[0]`/`[1]`)**, and **Punch/Kick melee combat**, survive a fully randomized physical ***Level Devil*** trap engine (splitting ground pits, chasing buzzsaws, decoy doors, pop-up spikes, crumbling floors, ceiling crushers, piston launchers, and troll goals), defeat reactive **Cyber-Samurai Boss NPCs** guarding every stage's Final Checkpoint, groove to **movement-driven Adaptive Web Audio music**, and personalize your hero with our **Photo-to-2D-Pixel Avatar Studio** and live **Leaderboard**.

---

## Quickstart

**Prerequisites:** Node.js `22.12+ LTS` (`node -v`).

```bash
npm install
npm run dev
```

*(On Windows PowerShell if execution policy blocks scripts, use `npm.cmd install`, `npm.cmd run dev`, `npm.cmd run check`.)*

Open the printed Vite URL, press `Enter` twice, and play from Sector `1-1`.  
**Judge Shortcut:** Press **`U`** on the Dashboard (`LevelSelectScene`) to unlock all **8 campaign sectors** immediately.

---

## Added & Reworked Levels (3 Worlds · 8 Campaign Sectors + AI Vault)

| Sector | World | Name | Theme | Highlights & Mechanics |
| :--- | :---: | :--- | :--- | :--- |
| **`1-1`** | 1 · Surface Cartridge | **Boot Sequence** | `meadow` | Reworked onboarding: Double Jump (`Space ×2`), Packet Dash (`Shift`/`X`), one-way drop-through (`S`/`Down`), Checkpoint, 3 Cipher Shards, Oracle NPC, **RONIN-01** Boss. |
| **`1-2`** | 1 · Surface Cartridge | **Signal Drift** | `dusk` | Introduces **Binary Phase-Shift (`E`/`C`)** (`[0]/[1]` phase blocks), moving platform, spring, checkpoint, 3 Cipher Shards, **VIPER-X** Boss. |
| **`1-3`** | 1 · Surface Cartridge | **Syntax Chasm** | `cyber` | Alternating `[0]/[1]` phase staircases, aerial **BitDrone** stomp-to-dash-refill chasm crossings, telegraphed **PulseLasers**, **SYNTAX SAMURAI** Boss. |
| **`2-1`** | 2 · Corrupted Kernel | **Bitflip Foundry** | `cyber` | Introduces polarity-shielded **GlitchSentinels** (flip polarity to drop shield before stomping), polarity-locked lasers, moving catwalks, **BITFLIP SHOGUN** Boss. |
| **`2-2`** | 2 · Corrupted Kernel | **Kernel Core** | `core` | Multi-checkpoint core gauntlet weaving Phase-Shift, Dash, Drone chains, Sentinels, and PulseLasers, guarded by **KERNEL WARDEN**. |
| **`2-3`** | 2 · Corrupted Kernel | **Firewall Overdrive** | `dusk` | Lengthy `116`-tile sector with **3 Checkpoints**, dense physical traps, lasers, and **FIREWALL DAIMYO** Boss. |
| **`3-1`** | 3 · Devil's Gauntlet | **Abyss Protocol** | `cyber` | Lengthy `128`-tile Devil Gauntlet with **3 Checkpoints**, splitting ground pits, chasing buzzsaws, and **ABYSS BLADE** Boss. |
| **`3-2`** | 3 · Devil's Gauntlet | **Singularity Apex** | `core` | Grand-finale `140`-tile marathon with **4 Checkpoints**, full physical trap chaos, and **SINGULARITY SHOGUN** Final Boss. |
| **`ai-vault`** | Bonus Track | **Neural Vault (`[G]`)** | `cyber` / `core` / `dusk` | On-demand stage generated at runtime via **AI Level Forge** (`/llm/v1`) or instant deterministic `88`-tile (`3`-checkpoint) procedural fallback when offline. |

---

## Custom Mechanics, Entities & Upgrades

### Combat, Bosses & Movement (`src/content/player.ts`, `src/entities/CyberBoss.ts`, `src/systems/BossBrain.ts`)
- **Double Jump & Landing Trajectory Arc:** Crisp mid-air second jump (`Space ×2`, refilled on ground, spring, or stomp) paired with a subtle dotted airborne landing trajectory arc.
- **Melee Combat — Punch (`F` / `J`) & Heavy Kick (`V` / `B`):** Fast cyber fist jab (`16` dmg) and high-knockback crescent kick (`26` dmg) to battle Sector Bosses and knock out enemies.
- **Reactive Cyber-Samurai Boss NPCs (`CyberBoss` + `BossBrain`):** Every main sector ends with a unique Boss NPC guarding and locking the Final Checkpoint. The pure `BossBrain` AI reads player distance, speed, dashes, and attacks in real time to counter with **Plasma Bullets**, **Sweeping Cyber Lasers**, **Katana Slashes**, **Reactive Backstep Dodges**, **Ambush Leaps**, and **Phase 2 Overdrive** (`<= 50% HP`).
- **Binary Phase-Shift (`E` / `C` · `PhaseSystem.ts`):** Flips world polarity between `[0] CYAN` and `[1] MAGENTA` with AABB anti-softlock resolution.
- **Packet Dash (`Shift` / `X` / `K`):** `140ms` horizontal air-dash with afterimages, wall-cancel, and stomp/spring charge refills.

### Physical *Level Devil* Trap Engine & Entities (`src/systems/DevilTrapDirector.ts`, `src/entities/DevilTrap.ts`)
- **Randomized Physical Traps (Fresh Seed Every Run):**
  - **Splitting Ground Pit (`pit`):** Actual solid ground slabs physically slide apart mid-run (`LevelManager.ts`) opening a real bottomless chasm, then close after `2.4s` to prevent softlocks.
  - **Chasing Buzzsaw (`saw`), Decoy Fake Door (`fakedoor`), Hidden Pop-Up Spikes (`popspike`), Crumbling Fake Floor (`crumble`), Falling Ceiling Crusher (`drop`), Pressurized Piston Launcher (`launch`),** and **Troll Goal Dodge** (`1-2+`).
  - **Persistent Death Markers (`✕`):** Crimson markers stay stamped where you fell in the current sector.
- **Additional Custom Entities:** **Cipher Shards (`pickup.shard`)**, **Signal Beacon Checkpoints (`checkpoint`)** with anti-score-farming snapshots, **BitDrone (`enemy.hover`)**, **GlitchSentinel (`enemy.sentinel`)**, **PulseLaser (`hazard.pulse`)**, and **Firebird (`Firebird.ts`)**.

### Audio, UI, Avatar Studio & Leaderboard
- **Dynamic Adaptive Web Audio Synth (`src/core/synth.ts`):** Zero-asset SFX and adaptive background music that smoothly accelerates tempo and adds synth/drum/lead layers as you sprint, jump, and fight bosses, then slows back to chill ambient when idle (`Adaptive` / `Chill` / `Off` in Settings, `M` mute persisted).
- **Profile & Photo-to-2D-Pixel Avatar Studio (`ProfileModal.ts`, `pixelify.ts`):** Custom hacker callsign, **7 built-in 48×48 full-human animated pixel avatars** (including **Cyberpunk Neo**), and a client-side **Photo-to-Pixel Converter** (`12px/16px/20px` + `True Pixel / Cyber Neon / GameBoy`) that maps any uploaded photo directly onto your live playable character.
- **Live Sortable Leaderboard (`LeaderboardModal.ts`) & Full-Screen *Tung Tung* Game Over Cutscene (`ResultScene.ts`):** High-contrast OLED UI (`MenuStyle.ts`, `Button.ts`) with instant full-screen Game Over comedy cutscene and persistent Leaderboard (`Top Score`, `Most Shards`, `Fewest Deaths`).

---

## Controls

| Action | Keys | Touch / UI |
| :--- | :--- | :--- |
| Move | `A` / `D` or `←` / `→` | On-screen `◀` / `▶` |
| Jump / **Double Jump** | `Space`, `W`, `Z`, or `↑` (press twice mid-air) | On-screen `⤒` |
| **Punch (`Ghushi`)** | `F` or `J` | On-screen / Boss arena |
| **Heavy Kick (`Latthi`)** | `V` or `B` | On-screen / Boss arena |
| **Packet Dash** | `Shift`, `X`, or `K` | On-screen `⚡` |
| **Binary Phase-Shift `[0/1]`** | `E` or `C` | On-screen `0\|1` |
| **Drop through one-way deck** | `S` or `↓` | — |
| **Profile, Avatar & Settings** | `O` (Dashboard / Pause) | Click `◈ PROFILE [O]` |
| **Leaderboard** | `L` (Dashboard / Result) | Click `★ RANKS [L]` |
| **Mute / Unmute Synth Audio** | `M` | HUD `SFX ON/OFF` / Pause menu |
| Pause / Resume / Quit | `Esc` or `P`, then `Q` | HUD `II PAUSE` |
| Restart sector | `R` | Pause menu |
| Live Physics Tuning Panel | `` ` `` / `~` | Live tuning sliders |
| **AI Level Forge (Dashboard)** | `G` | Click `AI Level Forge` card |
| **Judge Unlock All (Dashboard)** | `U` | Unlocks all 8 campaign sectors |
| Erase saved progress | `R` twice on Title screen | — |

---

## Optional AI Bonus Track (`+15%`) & Offline Fallback Proof

Decodify integrates **two non-blocking runtime AI features** over `src/ai/client.ts` (FreeLLMAPI at `http://localhost:3001` by default via Vite's `/llm` dev proxy, or any OpenAI-compatible `/v1` endpoint in `.env.local`):

1. **AI Level Forge (`[G]` on Dashboard — `src/ai/oracle.ts`):** Requests a structured JSON `LevelDef` using our registered entities, validates it with `validateLevel()` + `checkPlayabilityHeuristics()` (solid ground under spawn & goal, chasm width limits, entity whitelist), retries **once** with validator feedback on errors, registers via `registerLevel('ai-vault')`, and launches immediately.
2. **Reactive Oracle NPC (`enhanceNpcDialogue`):** Launches every stage with hand-authored lines immediately and asynchronously upgrades Oracle's lines via `askLines()` based on live telemetry (sector, deaths, shards, coins) while guarding `npc.active && scene.sys.isActive()`.

### Guaranteed Offline Behavior
- **Zero crashes, zero hangs, zero console errors:** `checkAiHealth()` probes `/models` with a `2.5s` timeout (and short-circuits immediately in static `dist/` builds where Vite's `/llm` dev proxy is absent).
- When the AI server is offline or `.env.local` is absent, pressing **`G`** immediately synthesizes a deterministic, `validateLevel()`-verified `88`-tile, `3`-checkpoint stage via `src/ai/proceduralFallback.ts` (`AI: OFFLINE SEED`), and all NPCs display their authored dialogue.

---

## Asset & Audio Credits

- **Procedural Sprites & Pixel Art:** Original Canvas 2D pixel art generated at runtime in `src/core/textures.ts`, `src/utils/pixelify.ts`, and `src/core/background.ts`.
- **Static Image Assets:** Custom menu backdrop (`public/assets/menu-city.webp`) and Game Over meme cutout (`public/assets/tungtung.png`) bundled locally for zero external network dependencies.
- **Audio & Adaptive Music:** 100% original procedural Web Audio API synthesis in `src/core/synth.ts` (zero external `.wav`/`.ogg` files; headless-safe).
- **Engine Baseline:** Built on the official Decode December starter kit (`Forkship/Decodify_Starter`, Phaser 3.90 + TypeScript + Vite).

---

## Verification Commands

```bash
npm run check      # Identity check, secret scan, validate (8/8), typecheck, unit tests (59/59), production build
npm run test:e2e   # Playwright headless Chromium smoke, boss combat, profile, and AI fallback tests
```
