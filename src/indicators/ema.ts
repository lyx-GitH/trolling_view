import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Exponential Moving Average over `period` candles, using close price. */
export function ema(period: number): IndicatorDescriptor {
  return {
    name: `EMA(${period})`,
    outputs: [`EMA(${period})`],
    placement: "overlay",
    fn(candles: Candle[]): BoundIndicator {
      const cache: number[] = new Array(candles.length);
      const k = 2 / (period + 1);

      for (let i = 0; i < candles.length; i++) {
        if (i < period - 1) {
          cache[i] = NaN;
        } else if (i === period - 1) {
          // Seed with SMA
          let sum = 0;
          for (let j = 0; j < period; j++) sum += candles[j].close;
          cache[i] = sum / period;
        } else {
          cache[i] = candles[i].close * k + cache[i - 1] * (1 - k);
        }
      }

      return (index: number) => [cache[index]];
    },
  };
}

/** Raw EMA computation helper — returns cache array. Used by other indicators. */
export function computeEma(values: number[], period: number): number[] {
  const n = values.length;
  const cache: number[] = new Array(n).fill(NaN);
  const k = 2 / (period + 1);

  // Find first index where we have `period` consecutive valid values to seed SMA
  let seedEnd = -1;
  let run = 0;
  for (let i = 0; i < n; i++) {
    if (isNaN(values[i])) { run = 0; }
    else { run++; }
    if (run === period) { seedEnd = i; break; }
  }
  if (seedEnd === -1) return cache; // not enough data

  // Seed with SMA of those `period` values
  let sum = 0;
  for (let j = seedEnd - period + 1; j <= seedEnd; j++) sum += values[j];
  cache[seedEnd] = sum / period;

  // Continue EMA from there
  for (let i = seedEnd + 1; i < n; i++) {
    if (isNaN(values[i])) { cache[i] = NaN; continue; }
    const prev = cache[i - 1];
    if (isNaN(prev)) { cache[i] = values[i]; } // restart after gap
    else { cache[i] = values[i] * k + prev * (1 - k); }
  }

  return cache;
}
