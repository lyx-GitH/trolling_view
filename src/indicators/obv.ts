import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** On Balance Volume. Outputs: [OBV] */
export function obv(): IndicatorDescriptor {
  return {
    name: "OBV",
    outputs: ["OBV"],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const cache: number[] = new Array(n).fill(0);
      if (n === 0) return (i) => [cache[i]];

      cache[0] = candles[0].volume;
      for (let i = 1; i < n; i++) {
        if (candles[i].close > candles[i - 1].close) {
          cache[i] = cache[i - 1] + candles[i].volume;
        } else if (candles[i].close < candles[i - 1].close) {
          cache[i] = cache[i - 1] - candles[i].volume;
        } else {
          cache[i] = cache[i - 1];
        }
      }

      return (index: number) => [cache[index]];
    },
  };
}
