import { askLines } from '@/ai/client';

/**
 * The Oracle: the one character whose dialogue is written at runtime by a
 * language model, reacting to how *this* attempt is going.
 *
 * What the model decides: the wording of three short lines.
 * What the game guarantees: the Oracle always has authored lines first, the
 * request never blocks play, bad or empty replies are discarded, and replies
 * are cached so a respawn never re-asks.
 */

export interface OracleContext {
  levelId: string;
  levelName: string;
  deaths: number;
  shards: number;
  shardTotal: number;
}

const MAX_LINES = 3;
const MAX_CHARS = 90;

/**
 * The Oracle only calls out when an endpoint is configured (`VITE_AI_BASE_URL`
 * in `.env.local`), or when the page is opened with `?ai=1`. Without that the
 * game makes no network requests at all, so an offline build has a clean
 * console and the authored lines are used.
 */
export function aiEnabled(): boolean {
  try {
    const configured = import.meta.env?.VITE_AI_BASE_URL;
    if (typeof configured === 'string' && configured.length > 0) return true;
    if (typeof window !== 'undefined') {
      return new URLSearchParams(window.location.search).get('ai') === '1';
    }
  } catch {
    // fall through
  }
  return false;
}

const cache = new Map<string, string[]>();
const inflight = new Set<string>();

/** Deaths are bucketed so the Oracle reacts to "struggling", not every death. */
function mood(deaths: number): 'fresh' | 'trying' | 'struggling' {
  if (deaths === 0) return 'fresh';
  if (deaths < 3) return 'trying';
  return 'struggling';
}

function cacheKey(ctx: OracleContext): string {
  return `${ctx.levelId}:${mood(ctx.deaths)}:${ctx.shards}`;
}

/** Keep only short, printable, non-empty lines. Exported for tests. */
export function sanitizeLines(lines: string[] | null): string[] | null {
  if (!lines) return null;
  const clean = lines
    .map((line) =>
      line
        .replace(/^["'“”\s]+|["'“”\s]+$/g, '')
        .replace(/[*_`#]/g, '')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter((line) => line.length >= 3 && !/^(sure|here|okay|certainly)\b/i.test(line))
    .map((line) => (line.length > MAX_CHARS ? `${line.slice(0, MAX_CHARS - 1).trimEnd()}…` : line))
    .slice(0, MAX_LINES);
  return clean.length > 0 ? clean : null;
}

export function buildPrompt(ctx: OracleContext): string {
  const situation = {
    fresh: 'They have not died yet this attempt.',
    trying: `They have died ${ctx.deaths} time(s) this attempt.`,
    struggling: `They have died ${ctx.deaths} times this attempt and may be frustrated.`,
  }[mood(ctx.deaths)];

  return [
    `The level is "${ctx.levelName}".`,
    situation,
    `They have found ${ctx.shards} of ${ctx.shardTotal} cipher shards here.`,
    'Write exactly 3 short lines of dialogue (under 70 characters each) reacting to that.',
    'Be cryptic but kind; hint that pressing X shifts the signal phase if they are struggling.',
    'One line per row. No numbering, no quotes, no stage directions.',
  ].join(' ');
}

const SYSTEM =
  'You are the Oracle, a half-erased voice trapped in a scrambled radio broadcast called the Static. ' +
  'You speak to Pix, a small decoder robot trying to restore the signal by collecting cipher shards. ' +
  'You talk in short, warm, slightly glitchy lines, sometimes with radio words like "static", "frequency", "over".';

/**
 * Get Oracle lines for this situation. Calls `apply` at most once, later,
 * only if the model answered with usable lines. Never throws.
 */
export function requestOracleLines(ctx: OracleContext, apply: (lines: string[]) => void): void {
  if (!aiEnabled()) return;
  const key = cacheKey(ctx);
  const cached = cache.get(key);
  if (cached) {
    apply(cached);
    return;
  }
  if (inflight.has(key)) return;
  inflight.add(key);

  askLines(buildPrompt(ctx), { system: SYSTEM, temperature: 0.9 })
    .then((raw) => {
      const lines = sanitizeLines(raw);
      if (!lines) return;
      cache.set(key, lines);
      apply(lines);
    })
    .catch(() => undefined)
    .finally(() => inflight.delete(key));
}
