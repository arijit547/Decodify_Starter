import { aiConfig, ask, askLines } from '@/ai/client';
import { buildProceduralFallbackLevel } from '@/ai/proceduralFallback';
import { KNOWN_ENTITY_TYPES } from '@/content/catalog';
import { bus } from '@/core/EventBus';
import { kindForChar } from '@/data/legend';
import { registerLevel } from '@/levels/worlds';
import { validateLevel } from '@/utils/validateLevel';
import type { LevelDef } from '@/types';

export type AiVaultSource = 'live-ai' | 'offline-seed';

export interface VaultGenerationResult {
  level: LevelDef;
  source: AiVaultSource;
  seed: number;
}

export interface OracleRuntimeStatus {
  mode: 'online' | 'offline' | 'idle';
  label: string;
}

const KNOWN_SET = new Set<string>(KNOWN_ENTITY_TYPES);
const HEALTH_CACHE_MS = 5_000;

let cachedHealth: { ok: boolean; at: number } | null = null;
let currentStatus: OracleRuntimeStatus = { mode: 'idle', label: 'AI: STANDBY' };

export function getAiStatus(): OracleRuntimeStatus {
  return currentStatus;
}

function setAiStatus(mode: OracleRuntimeStatus['mode'], label: string): void {
  currentStatus = { mode, label };
  bus.emit('ai:status', currentStatus);
}

/**
 * Returns false immediately in static production builds (`vite preview` / `dist/`)
 * when `baseUrl` points at the dev-only Vite `/llm` proxy, preventing spurious 404
 * console errors while keeping `npm run dev` and custom `VITE_AI_BASE_URL` endpoints active.
 */
export function isAiEndpointConfigured(): boolean {
  const { baseUrl } = aiConfig();
  const isProd = Boolean(import.meta.env?.PROD);
  if (isProd && baseUrl.startsWith('/llm')) return false;
  return true;
}

/**
 * Fast, non-throwing health probe against `/llm/v1/models` (or configured `/v1`)
 * so offline judges never wait 25 seconds for a dead gateway timeout (`EC-11`).
 */
export async function checkAiHealth(timeoutMs = 2500): Promise<boolean> {
  if (!isAiEndpointConfigured()) {
    return false;
  }

  const now = Date.now();
  if (cachedHealth && now - cachedHealth.at < HEALTH_CACHE_MS) {
    return cachedHealth.ok;
  }

  const { baseUrl, apiKey } = aiConfig();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const res = await fetch(`${baseUrl.replace(/\/+$/, '')}/models`, {
      method: 'GET',
      headers: apiKey ? { Authorization: `Bearer ${apiKey}` } : {},
      signal: controller.signal,
    });
    const ok = res.ok;
    cachedHealth = { ok, at: Date.now() };
    return ok;
  } catch {
    cachedHealth = { ok: false, at: Date.now() };
    return false;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Playability guard layered on top of `validateLevel()` so LLM hallucinations
 * (floating goals, unknown entities, instant pit spawns) are caught cleanly (`EC-12`).
 */
export function checkPlayabilityHeuristics(level: LevelDef): string[] {
  const issues: string[] = [];
  const height = level.map.length;
  const width = level.map[0]?.length ?? 0;

  if (width < 32 || width > 120) {
    issues.push(`map width ${width} must be between 32 and 120 tiles`);
  }
  if (height < 13 || height > 20) {
    issues.push(`map height ${height} must be between 13 and 20 tiles`);
  }

  const kindAt = (tx: number, ty: number) => {
    const row = level.map[Math.floor(ty)];
    if (!row) return null;
    return kindForChar(level, row[Math.floor(tx)] ?? '.');
  };

  const hasSupportBelow = (tx: number, ty: number): boolean => {
    const col = Math.floor(tx);
    for (let dy = 1; dy <= 2; dy++) {
      const kind = kindAt(col, Math.floor(ty) + dy);
      if (kind === 'solid' || kind === 'oneway') return true;
    }
    return false;
  };

  const startKind = kindAt(level.playerStart.x, level.playerStart.y);
  if (startKind === 'solid' || startKind === 'spike') {
    issues.push('playerStart cannot be inside a solid or spike tile');
  } else if (!hasSupportBelow(level.playerStart.x, level.playerStart.y)) {
    issues.push('playerStart has no solid or oneway support underneath');
  }

  const objects = level.objects ?? [];
  let goalCol: number | null = null;
  const bridgeCols = new Set<number>();

  for (const obj of objects) {
    if (!KNOWN_SET.has(obj.type)) {
      issues.push(`unknown entity type "${obj.type}"`);
    }
    if (obj.x < 0 || obj.y < 0 || obj.x >= width || obj.y >= height) {
      issues.push(`object "${obj.type}" at (${obj.x}, ${obj.y}) is outside map bounds`);
    }
    if (obj.type === 'block.phase' || obj.type === 'enemy.hover') {
      bridgeCols.add(Math.floor(obj.x));
    }
    if (obj.type === 'platform.moving') {
      const startC = Math.floor(obj.x);
      const dx = Math.ceil(Math.abs(Number(obj.dx ?? 0)));
      for (let c = startC - 1; c <= startC + dx + 1; c++) bridgeCols.add(c);
    }
    if (obj.type === 'goal') {
      goalCol = Math.floor(obj.x);
      const goalKind = kindAt(obj.x, obj.y);
      if (goalKind === 'solid' || goalKind === 'spike') {
        issues.push('goal cannot sit inside a solid or spike tile');
      } else if (!hasSupportBelow(obj.x, obj.y)) {
        issues.push('goal must stand directly above solid or oneway ground');
      }
    }
  }

  if (goalCol === null) {
    issues.push('level must include a goal object');
  } else {
    // Verify no uncrossable horizontal chasm (> 6 empty columns without ground or bridge)
    const left = Math.max(0, Math.min(Math.floor(level.playerStart.x), goalCol));
    const right = Math.min(width - 1, Math.max(Math.floor(level.playerStart.x), goalCol));
    let emptyRun = 0;
    let maxGap = 0;
    for (let c = left; c <= right; c++) {
      let colHasSupport = bridgeCols.has(c);
      if (!colHasSupport) {
        for (let r = 0; r < height; r++) {
          const kind = kindAt(c, r);
          if (kind === 'solid' || kind === 'oneway') {
            colHasSupport = true;
            break;
          }
        }
      }
      if (colHasSupport) {
        emptyRun = 0;
      } else {
        emptyRun += 1;
        if (emptyRun > maxGap) maxGap = emptyRun;
      }
    }
    if (maxGap > 6) {
      issues.push(`horizontal gap of ${maxGap} tiles exceeds safe jump/dash reach (max 6)`);
    }
  }

  return issues;
}

const LEVEL_SYSTEM_PROMPT = `You design compact 2D platformer levels for Decodify.
Return ONE valid JSON object ONLY (no markdown fences, no prose).
Exact schema:
{
  "id": "ai-vault",
  "world": 3,
  "name": string,
  "theme": "cyber" | "core" | "dusk",
  "playerStart": { "x": number, "y": number },
  "legend": { "#": "solid", "=": "oneway", "^": "spike", "S": "spring" },
  "map": string[], // 44 columns x 15 rows, every row exact same length
  "objects": [ { "type": string, "x": number, "y": number, ... } ],
  "hint": string
}
Allowed object types ONLY: coin, pickup.shard, checkpoint, block.phase (extra "bit": 0|1), enemy.walker, enemy.hover (extra "axis": "x"|"y", "span": 3), enemy.sentinel (extra "shieldBit": 0|1), hazard.pulse, npc.keeper, goal.
Strict rules:
- '.' is empty. Bottom two rows (13, 14) have solid '#' ground with jumpable gaps (max 5 tiles).
- playerStart at x:2, y:12 with '#' directly below it.
- Exactly one 'goal' object near right edge (x:41, y:12) with '#' directly below it.
- Include 3 'pickup.shard' objects, 1 'checkpoint', 2-4 'block.phase' objects, 2-3 enemies, and 5-8 'coin' objects.`;

function parseCandidate(raw: string | null): { level?: LevelDef; errors: string[] } {
  if (!raw) return { errors: ['empty response from model'] };

  const cleaned = raw
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return { errors: ['response was not valid JSON'] };
  }

  const struct = validateLevel(parsed, 'ai-vault');
  if (struct.errors.length > 0) return { errors: struct.errors };

  const candidate = parsed as LevelDef;
  const playIssues = checkPlayabilityHeuristics(candidate);
  if (playIssues.length > 0) return { errors: playIssues };

  return { level: { ...candidate, id: 'ai-vault', world: 3 }, errors: [] };
}

export interface GenerateVaultOptions {
  seed?: number;
  checkHealth?: () => Promise<boolean>;
  askRaw?: (prompt: string, system: string) => Promise<string | null>;
}

/**
 * Generates a playable `ai-vault` level via OpenAI-compatible `/v1` or FreeLLMAPI,
 * retrying once with validator feedback on schema errors, and falling back cleanly
 * to `buildProceduralFallbackLevel(seed)` when offline (`EC-11`, `EC-12`).
 */
export async function generateVaultLevel(
  options: GenerateVaultOptions = {},
): Promise<VaultGenerationResult> {
  const seed = options.seed ?? Math.floor(100 + Math.random() * 899);
  const healthFn = options.checkHealth ?? (() => checkAiHealth());
  const askRawFn =
    options.askRaw ?? ((prompt: string, system: string) => ask(prompt, { system, temperature: 0.6 }));

  const online = await healthFn();
  if (!online) {
    const fallback = buildProceduralFallbackLevel(seed);
    registerLevel(fallback);
    setAiStatus('offline', `AI: OFFLINE SEED #${seed}`);
    return { level: fallback, source: 'offline-seed', seed };
  }

  const basePrompt = `Generate Decodify Neural Vault #${seed} (44x15 tiles, theme "${seed % 2 === 0 ? 'cyber' : 'core'}"). Make jumps fun and fair with alternating [0]/[1] block.phase platforms.`;
  const firstRaw = await askRawFn(basePrompt, LEVEL_SYSTEM_PROMPT);
  const first = parseCandidate(firstRaw);

  if (first.level) {
    registerLevel(first.level);
    setAiStatus('online', `AI: LIVE GATEWAY #${seed}`);
    return { level: first.level, source: 'live-ai', seed };
  }

  // Single error-feedback retry (per docs/AI.md Section 4)
  const retryPrompt = `${basePrompt}\nPrevious attempt had errors:\n- ${first.errors.join('\n- ')}\nFix every error and return ONLY the corrected JSON object.`;
  const secondRaw = await askRawFn(retryPrompt, LEVEL_SYSTEM_PROMPT);
  const second = parseCandidate(secondRaw);

  if (second.level) {
    registerLevel(second.level);
    setAiStatus('online', `AI: LIVE GATEWAY #${seed}`);
    return { level: second.level, source: 'live-ai', seed };
  }

  const fallback = buildProceduralFallbackLevel(seed);
  registerLevel(fallback);
  setAiStatus('offline', `AI: FALLBACK SEED #${seed}`);
  return { level: fallback, source: 'offline-seed', seed };
}

export interface DialogueNpcTarget {
  npcName: string;
  active: boolean;
  setLines(lines: string[]): void;
}

export interface TelemetryContext {
  levelName: string;
  deaths: number;
  shards: number;
  coins: number;
}

export interface EnhanceNpcDeps {
  checkHealth?: () => Promise<boolean>;
  askLinesFn?: (prompt: string) => Promise<string[] | null>;
}

/**
 * Non-blocking background Oracle NPC dialogue enhancement (`Demo A`).
 * Never blocks gameplay and guards `npc.active` + `isSceneActive()` (`EC-13`).
 */
export async function enhanceNpcDialogue(
  npc: DialogueNpcTarget,
  ctx: TelemetryContext,
  isSceneActive: () => boolean,
  deps: EnhanceNpcDeps = {},
): Promise<boolean> {
  const healthFn = deps.checkHealth ?? (() => checkAiHealth());
  const askLinesFn =
    deps.askLinesFn ??
    ((prompt: string) =>
      askLines(prompt, {
        system: 'You write crisp, witty retro-cyber platformer NPC dialogue. Max 12 words per line.',
        temperature: 0.75,
      }));

  const online = await healthFn();
  if (!online) return false;

  const prompt = `You are ${npc.npcName}, an AI guide inside Decodify.
Stage: "${ctx.levelName}". Player telemetry: ${ctx.deaths} deaths, ${ctx.shards} cipher shards, ${ctx.coins} coins.
Write 3 short helpful lines (max 12 words each) reacting to their run. No quotes, no numbering.`;

  const lines = await askLinesFn(prompt);
  if (!lines || lines.length === 0) return false;
  if (!npc.active || !isSceneActive()) return false;

  const trimmed = lines.slice(0, 3).map((l) => l.slice(0, 72));
  npc.setLines(trimmed);
  return true;
}
