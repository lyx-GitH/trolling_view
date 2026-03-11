import { Candle, Timeframe } from "./types";

/**
 * In-memory cache keyed by "SOURCE:TICKER:TIMEFRAME" → Candle[].
 * Avoids re-fetching when switching between symbols/timeframes.
 */

const store = new Map<string, Candle[]>();

function key(symbol: string, tf: Timeframe): string {
  return `${symbol}:${tf}`;
}

export function cacheGet(symbol: string, tf: Timeframe): Candle[] | undefined {
  return store.get(key(symbol, tf));
}

export function cacheSet(symbol: string, tf: Timeframe, candles: Candle[]): void {
  store.set(key(symbol, tf), candles);
}

/** Merge fresh candles into cached data (by timestamp). Returns the merged array. */
export function cacheMerge(symbol: string, tf: Timeframe, fresh: Candle[]): Candle[] {
  const prev = store.get(key(symbol, tf)) || [];
  const map = new Map(prev.map((c) => [c.time, c]));
  for (const c of fresh) {
    map.set(c.time, c);
  }
  const merged = [...map.values()].sort((a, b) => a.time - b.time);
  store.set(key(symbol, tf), merged);
  return merged;
}
