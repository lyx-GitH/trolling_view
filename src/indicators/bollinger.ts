import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/**
 * Bollinger Bands: Middle = SMA(period), Upper/Lower = Middle ± mult × stddev.
 * Outputs: [Upper, Middle, Lower]
 */
export function bollinger(period: number = 20, mult: number = 2): IndicatorDescriptor {
  return {
    name: `BB(${period},${mult})`,
    outputs: ["Upper", "Middle", "Lower"],
    placement: "overlay",
    fn(candles: Candle[]): BoundIndicator {
      const upper: number[] = new Array(candles.length);
      const middle: number[] = new Array(candles.length);
      const lower: number[] = new Array(candles.length);

      for (let i = 0; i < candles.length; i++) {
        if (i < period - 1) {
          upper[i] = middle[i] = lower[i] = NaN;
          continue;
        }

        // SMA
        let sum = 0;
        for (let j = i - period + 1; j <= i; j++) sum += candles[j].close;
        const sma = sum / period;

        // Standard deviation
        let sqSum = 0;
        for (let j = i - period + 1; j <= i; j++) {
          const d = candles[j].close - sma;
          sqSum += d * d;
        }
        const std = Math.sqrt(sqSum / period);

        middle[i] = sma;
        upper[i] = sma + mult * std;
        lower[i] = sma - mult * std;
      }

      return (index: number) => [upper[index], middle[index], lower[index]];
    },
  };
}
