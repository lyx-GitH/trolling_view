import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Relative Strength Index. Outputs: [RSI] (0–100) */
export function rsi(period: number = 14): IndicatorDescriptor {
  return {
    name: `RSI(${period})`,
    outputs: [`RSI(${period})`],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const cache: number[] = new Array(n).fill(NaN);

      if (n < period + 1) return (i) => [cache[i]];

      let avgGain = 0;
      let avgLoss = 0;

      // Initial average over first `period` changes
      for (let i = 1; i <= period; i++) {
        const delta = candles[i].close - candles[i - 1].close;
        if (delta > 0) avgGain += delta;
        else avgLoss -= delta;
      }
      avgGain /= period;
      avgLoss /= period;

      cache[period] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);

      // Smoothed moving average (Wilder's method)
      for (let i = period + 1; i < n; i++) {
        const delta = candles[i].close - candles[i - 1].close;
        const gain = delta > 0 ? delta : 0;
        const loss = delta < 0 ? -delta : 0;
        avgGain = (avgGain * (period - 1) + gain) / period;
        avgLoss = (avgLoss * (period - 1) + loss) / period;
        cache[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      }

      return (index: number) => [cache[index]];
    },
  };
}
