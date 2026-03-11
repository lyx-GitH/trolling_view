import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/**
 * Volume Weighted Average Price.
 * Resets each trading day (detected by date change).
 * Outputs: [VWAP]
 */
export function vwap(): IndicatorDescriptor {
  return {
    name: "VWAP",
    outputs: ["VWAP"],
    placement: "overlay",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const cache: number[] = new Array(n).fill(NaN);
      if (n === 0) return (i) => [cache[i]];

      let cumPV = 0;
      let cumVol = 0;
      let prevDate = new Date(candles[0].time).toDateString();

      for (let i = 0; i < n; i++) {
        const c = candles[i];
        const curDate = new Date(c.time).toDateString();

        // Reset on new day
        if (curDate !== prevDate) {
          cumPV = 0;
          cumVol = 0;
          prevDate = curDate;
        }

        const typical = (c.high + c.low + c.close) / 3;
        cumPV += typical * c.volume;
        cumVol += c.volume;
        cache[i] = cumVol > 0 ? cumPV / cumVol : typical;
      }

      return (index: number) => [cache[index]];
    },
  };
}
