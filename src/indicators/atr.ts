import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Average True Range. Outputs: [ATR] */
export function atr(period: number = 14): IndicatorDescriptor {
  return {
    name: `ATR(${period})`,
    outputs: [`ATR(${period})`],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const cache: number[] = new Array(n).fill(NaN);
      if (n < 2) return (i) => [cache[i]];

      // True Range
      const tr: number[] = new Array(n).fill(0);
      tr[0] = candles[0].high - candles[0].low;
      for (let i = 1; i < n; i++) {
        const c = candles[i];
        const prevClose = candles[i - 1].close;
        tr[i] = Math.max(
          c.high - c.low,
          Math.abs(c.high - prevClose),
          Math.abs(c.low - prevClose),
        );
      }

      // Initial ATR = SMA of first `period` TRs
      if (n >= period) {
        let sum = 0;
        for (let i = 0; i < period; i++) sum += tr[i];
        cache[period - 1] = sum / period;

        // Wilder's smoothing
        for (let i = period; i < n; i++) {
          cache[i] = (cache[i - 1] * (period - 1) + tr[i]) / period;
        }
      }

      return (index: number) => [cache[index]];
    },
  };
}
