import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Simple Moving Average over `period` candles, using close price. */
export function sma(period: number): IndicatorDescriptor {
  return {
    name: `SMA(${period})`,
    outputs: [`SMA(${period})`],
    placement: "overlay",
    fn(candles: Candle[]): BoundIndicator {
      // Precompute cache on bind — O(n) once, O(1) per lookup
      const cache: number[] = new Array(candles.length);
      let sum = 0;

      for (let i = 0; i < candles.length; i++) {
        sum += candles[i].close;
        if (i < period - 1) {
          cache[i] = NaN;
        } else {
          if (i >= period) sum -= candles[i - period].close;
          cache[i] = sum / period;
        }
      }

      return (index: number) => [cache[index]];
    },
  };
}
