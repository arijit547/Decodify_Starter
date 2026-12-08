# Decodify — Signal In The Corrupt Engine

> **Decode December 2026: Online Preliminary Hackathon Submission**  
> Built on the Phaser 3.90 + TypeScript 5.9 + Vite 8 starter (`Forkship/Decodify_Starter`).

Play as **Bit**, a diagnostic data-packet navigating a fracturing retro game cartridge. Flip the world's **Binary Polarity (`[0]` Cyan / `[1]` Magenta)** in real time, chain **Packet Dashes** off aerial **BitDrones**, disable **GlitchSentinel** energy shields, collect **3 Cipher Shards** per sector for `S`-Rank decryption, and forge endless playable stages with the **AI Level Forge** (with instant deterministic offline fallback).

---

## Quickstart

**Prerequisites:** Node.js `22.12+ LTS` (`node -v`).

```bash
npm install
npm run dev
```

*(On Windows PowerShell if execution policy blocks scripts, use `npm.cmd install`, `npm.cmd run dev`, `npm.cmd run check`.)*

Open the printed Vite URL, press `Enter` twice, and play from Sector `1-1`.  
**Judge Shortcut:** Press **`U`** on Sector Select to unlock all 5 campaign sectors immediately.

---

## Added & Reworked Levels (2 Worlds · 5 Campaign Sectors + AI Vault)

| Sector | World | Name | Theme | Highlights & Mechanics Taught |
| :--- | :---: | :--- | :--- | :--- |
| **`1-1`** | 1 · Surface Cartridge | **Boot Sequence** | `meadow` | Reworked onboarding: Packet Dash (`Shift`/`X`), one-way drop-through (`S`/`Down`), Signal Checkpoint Beacon, 3 optional Cipher Shards, Oracle NPC. |
| **`1-2`** | 1 · Surface Cartridge | **Signal Drift** | `dusk` | Safe no-pit introduction to **Binary Phase-Shift (`E`/`C`)** (`[0]/[1]` phase blocks), moving platform, spring, checkpoint, 3 Cipher Shards. |
| **`1-3`** | 1 · Surface Cartridge | **Syntax Chasm** | `cyber` | New cyber stage: alternating `[0]/[1]` phase staircases, aerial **BitDrone** stomp-to-dash-refill chasm crossings, telegraphed **PulseLasers**. |
| **`2-1`** | 2 · Corrupted Kernel | **Bitflip Foundry** | `cyber` | New World 2 opener: introduces polarity-shielded **GlitchSentinels** (flip polarity to drop shield before stomping), polarity-locked lasers, moving platform catwalk. |
| **`2-2`** | 2 · Corrupted Kernel | **Kernel Core** | `core` | New climactic finale with 2 Checkpoints weaving Phase-Shift, Packet Dash, Drone chains, Sentinels, and PulseLasers to the Core Decryption Spire. |
| **`ai-vault`** | Bonus Track | **Neural Vault (`[G]`)** | `cyber` / `core` | On-demand stage generated at runtime via **AI Level Forge** (`/llm/v1`) or instant deterministic seeded chunk fallback when offline. |

---

## Custom Mechanics, Entities & Starter Bugfixes

### Original Mechanics & Entities (`src/content/index.ts`, `src/content/player.ts`, `src/systems/PhaseSystem.ts`)
- **Binary Phase-Shift (`E` / `C` · `block.phase`):** Switches world Signal Polarity between `[0] CYAN` and `[1] MAGENTA`, solidifying matching `PhaseBlock`s and ghosting opposite ones. Includes an AABB anti-softlock resolver (`resolvePhaseTransition`): grazing top ledges (`<= 6px`) snaps Bit cleanly upward; deep overlaps enter `pendingSolid` until Bit exits the block footprint.
- **Packet Dash (`Shift` / `X` / `K` · `PacketHero`):** Crisp `140ms` horizontal air-dash (`520 px/s`, live-tunable via `~`) with cyan afterimages and wall-cancel. Its 1 mid-air charge refills immediately upon landing, bouncing off a spring, or stomping an enemy.
- **Cipher Shards (`pickup.shard`):** 3 optional neon crystals per sector (`+50` pts each) tracked in HUD (`♦ X/3`) and saved per sector to award `S / A / B` Decryption Ranks.
- **Signal Beacon Checkpoints (`checkpoint`):** Mid-sector respawn beacons with snapshot rollback so deaths respawn fairly without allowing infinite score farming on retry/restart.
- **BitDrone (`enemy.hover`):** Sine-wave aerial sweeper acting as both a threat and a mid-air stomp-chain dash refiller.
- **GlitchSentinel (`enemy.sentinel`):** Armored patroller carrying a `[0]` Cyan or `[1]` Magenta energy shield; stomp bounces off unless you flip Polarity (`E`) first to expose it.
- **PulseLaser (`hazard.pulse`):** Scene-time-driven (pause-safe) telegraphed rhythmic or polarity-locked corruption laser.
- **Level Devil Randomized Trap Director (`DevilTrapDirector.ts` + `DevilTrap.ts`):** Every single attempt rolls a fresh random seed (`😈 DEVIL #XXXX`) placing reactive surprise traps — **Hidden Pop-Up Spikes (`trap.popspike`)**, **Crumbling Fake Floors (`trap.crumble`)**, **Falling Ceiling Crushers (`trap.drop`)**, **Sliding Ambush Blocks (`trap.shift`)**, and a cheeky one-time **Troll Goal Dodge** on stages `1-2+` — all mathematically spaced (`>= 4` tiles) and kept clear of spawns/checkpoints/NPCs so every run stays hilarious yet 100% fair and beatable.
- **Web Audio Procedural Synth (`src/core/synth.ts`):** Zero-file Web Audio API SFX (jump, dash, phase, coin, shard, stomp, spring, checkpoint, hurt, win, UI, trap, crumble, troll) + subtle synthwave pulse loop + persisted `M` mute toggle (`decodify.muted.v1`).

### Starter UX & Engine Fixes Included
- **One-way platform drop-through (`S` / `ArrowDown`):** Wired cleanly via collider `processCallback` on `oneways` without affecting solid floors.
- **Responsive 2-World Sector Select (`LevelSelectScene.ts`):** Fixes horizontal/vertical card clipping when hosting >3 levels / 2 worlds, adds full `WASD`/Arrow 2D navigation, and adds `[G] AI Level Forge`.
- **Restart anti-score-farming (`GameState.ts`):** Snapshots entry/checkpoint score and coins so `R` or death never duplicates points.

---

## Controls

| Action | Keys | Touch / UI |
| :--- | :--- | :--- |
| Move | `A` / `D` or `←` / `→` | On-screen `◀` / `▶` |
| Jump | `Space`, `W`, `Z`, or `↑` | On-screen `⤒` |
| **Packet Dash** | `Shift`, `X`, or `K` | On-screen `⚡` |
| **Binary Phase-Shift `[0/1]`** | `E` or `C` | On-screen `0\|1` |
| **Drop through one-way deck** | `S` or `↓` | — |
| **Mute / Unmute Synth Audio** | `M` | HUD `M:ON` / Pause menu |
| Pause / Resume / Quit | `Esc` or `P`, then `Q` | HUD `❚❚` |
| Restart sector | `R` | Pause menu |
| Live Physics Tuning Panel | `` ` `` / `~` | Includes `dashSpeed`, `dashMs`, `dashCooldownMs` |
| **AI Level Forge (Sector Select)** | `G` | Click `⚡ AI Level Forge` card |
| **Judge Unlock All (Sector Select)** | `U` | Unlocks all 5 campaign sectors |
| Erase saved progress | `R` twice on Title screen | — |

---

## Optional AI Bonus Track (`+15%`) & Offline Fallback Proof

Decodify integrates **two non-blocking runtime AI features** over `src/ai/client.ts` (FreeLLMAPI at `http://localhost:3001` by default via Vite's `/llm` dev proxy, or any OpenAI-compatible `/v1` endpoint in `.env.local`):

1. **AI Level Forge (`[G]` on Sector Select — `src/ai/oracle.ts`):** Requests a structured `44×15` JSON `LevelDef` using our registered entities, validates it with `validateLevel()` + `checkPlayabilityHeuristics()` (solid ground under spawn & goal, valid entity whitelist), retries **once** with validator errors on schema mistakes, registers via `registerLevel('ai-vault')`, and launches immediately.
2. **Reactive Oracle NPC (`enhanceNpcDialogue`):** Launches every stage with hand-authored lines immediately and asynchronously upgrades Oracle's lines via `askLines()` based on live telemetry (deaths, shards, coins) while guarding `npc.active && scene.sys.isActive()`.

### Configuring Live AI Locally (Never Commit `.env.local`)
```bash
cp .env.example .env.local
# Option A (Default): Run FreeLLMAPI locally on http://localhost:3001
# VITE_AI_BASE_URL=/llm/v1
# VITE_AI_API_KEY=<your-freellmapi-key>
# VITE_AI_MODEL=auto
# FREELLMAPI_URL=http://localhost:3001
#
# Option B (OpenAI-compatible provider, e.g. Gemini / Groq):
# FREELLMAPI_URL=https://generativelanguage.googleapis.com/v1beta/openai
# VITE_AI_BASE_URL=/llm
# VITE_AI_API_KEY=<your-local-key>
# VITE_AI_MODEL=gemini-2.0-flash
```

### Guaranteed Offline Behavior
- **Zero crashes, zero 25-second hangs, zero console errors:** `checkAiHealth()` probes `/models` with a `2.5s` timeout (and short-circuits immediately in static `dist/` builds where Vite's `/llm` dev proxy is absent).
- When the AI server is stopped or `.env.local` is absent, pressing **`G`** immediately synthesizes a deterministic, `validateLevel()`-verified stage via `src/ai/proceduralFallback.ts` (`[AI: OFFLINE SEED]` badge in HUD), and all NPCs display their authored dialogue.

---

## Asset & Audio Credits

- **Visuals & Sprites:** 100% original procedural Canvas 2D pixel art generated at boot in `src/core/textures.ts` and `src/core/background.ts` (no third-party image files or external font dependencies).
- **Audio & Music:** 100% original procedural Web Audio API synthesis in `src/core/synth.ts` (no external `.wav`/`.ogg` files; zero licensing restrictions; headless-safe).
- **Engine Baseline:** Built on the official Decode December starter kit (`Forkship/Decodify_Starter`, Phaser 3.90 + TypeScript + Vite).

---

## Verification Commands

```bash
npm run check      # Identity check, secret scan, validate, typecheck, unit tests, production build
npm run test:e2e   # Playwright headless Chromium smoke & progression verification
```
