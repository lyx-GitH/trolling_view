import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Stochastic Oscillator. Outputs: [%K, %D] (0–100) */
export function stochastic(
  kPeriod: number = 14,
  dPeriod: number = 3,
  smooth: number = 3,
): IndicatorDescriptor {
  return {
    name: `Stoch(${kPeriod},${dPeriod},${smooth})`,
    outputs: ["%K", "%D"],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      // Raw %K
      const rawK: number[] = new Array(n).fill(NaN);
      for (let i = kPeriod - 1; i < n; i++) {
        let hi = -Infinity;
        let lo = Infinity;
        for (let j = i - kPeriod + 1; j <= i; j++) {
          if (candles[j].high > hi) hi = candles[j].high;
          if (candles[j].low < lo) lo = candles[j].low;
        }
        rawK[i] = hi === lo ? 50 : ((candles[i].close - lo) / (hi - lo)) * 100;
      }

      // Smoothed %K (SMA of rawK)
      const kLine: number[] = new Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (isNaN(rawK[i])) continue;
        // Check if we have `smooth` consecutive values ending at i
        let sum = 0;
        let valid = true;
        for (let j = 0; j < smooth; j++) {
          const idx = i - j;
          if (idx < 0 || isNaN(rawK[idx])) { valid = false; break; }
          sum += rawK[idx];
        }
        if (valid) kLine[i] = sum / smooth;
      }

      // %D = SMA of %K
      const dLine: number[] = new Array(n).fill(NaN);
      for (let i = 0; i < n; i++) {
        if (isNaN(kLine[i])) continue;
        let sum = 0;
        let valid = true;
        for (let j = 0; j < dPeriod; j++) {
          const idx = i - j;
          if (idx < 0 || isNaN(kLine[idx])) { valid = false; break; }
          sum += kLine[idx];
        }
        if (valid) dLine[i] = sum / dPeriod;
      }

      return (index: number) => [kLine[index], dLine[index]];
    },
  };
}
