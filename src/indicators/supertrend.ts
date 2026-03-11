import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/**
 * Supertrend indicator.
 * Outputs: [Supertrend, Direction]
 * Direction: 1 = bullish (line below price), -1 = bearish (line above price)
 */
export function supertrend(period: number = 10, multiplier: number = 3): IndicatorDescriptor {
  return {
    name: `ST(${period},${multiplier})`,
    outputs: ["Supertrend", "Direction"],
    placement: "overlay",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const stCache: number[] = new Array(n).fill(NaN);
      const dirCache: number[] = new Array(n).fill(NaN);

      if (n < period) return (i) => [stCache[i], dirCache[i]];

      // ATR via Wilder's
      const tr: number[] = new Array(n).fill(0);
      tr[0] = candles[0].high - candles[0].low;
      for (let i = 1; i < n; i++) {
        const c = candles[i];
        const pc = candles[i - 1].close;
        tr[i] = Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
      }

      const atr: number[] = new Array(n).fill(NaN);
      let atrSum = 0;
      for (let i = 0; i < period; i++) atrSum += tr[i];
      atr[period - 1] = atrSum / period;
      for (let i = period; i < n; i++) {
        atr[i] = (atr[i - 1] * (period - 1) + tr[i]) / period;
      }

      // Supertrend
      const upperBand: number[] = new Array(n).fill(0);
      const lowerBand: number[] = new Array(n).fill(0);

      for (let i = period - 1; i < n; i++) {
        const hl2 = (candles[i].high + candles[i].low) / 2;
        let ub = hl2 + multiplier * atr[i];
        let lb = hl2 - multiplier * atr[i];

        if (i > period - 1) {
          // Clamp bands
          if (lb > lowerBand[i - 1] || candles[i - 1].close < lowerBand[i - 1]) {
            // keep lb
          } else {
            lb = lowerBand[i - 1];
          }
          if (ub < upperBand[i - 1] || candles[i - 1].close > upperBand[i - 1]) {
            // keep ub
          } else {
            ub = upperBand[i - 1];
          }
        }

        upperBand[i] = ub;
        lowerBand[i] = lb;

        if (i === period - 1) {
          dirCache[i] = candles[i].close > ub ? 1 : -1;
        } else {
          const prevDir = dirCache[i - 1];
          if (prevDir === 1) {
            dirCache[i] = candles[i].close < lowerBand[i] ? -1 : 1;
          } else {
            dirCache[i] = candles[i].close > upperBand[i] ? 1 : -1;
          }
        }

        stCache[i] = dirCache[i] === 1 ? lowerBand[i] : upperBand[i];
      }

      return (index: number) => [stCache[index], dirCache[index]];
    },
  };
}
