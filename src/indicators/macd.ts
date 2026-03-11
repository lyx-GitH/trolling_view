import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";
import { computeEma } from "./ema";

/**
 * MACD: fast EMA - slow EMA, with a signal line (EMA of MACD) and histogram.
 * Outputs: [MACD, Signal, Histogram]
 */
export function macd(
  fast: number = 12,
  slow: number = 26,
  signal: number = 9,
): IndicatorDescriptor {
  return {
    name: `MACD(${fast},${slow},${signal})`,
    outputs: ["MACD", "Signal", "Histogram"],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const closes = candles.map((c) => c.close);

      const fastEma = computeEma(closes, fast);
      const slowEma = computeEma(closes, slow);

      // MACD line = fast EMA - slow EMA
      const macdLine: number[] = new Array(candles.length);
      for (let i = 0; i < candles.length; i++) {
        macdLine[i] = fastEma[i] - slowEma[i];
      }

      // Signal line = EMA of MACD line
      const signalLine = computeEma(macdLine, signal);

      // Histogram = MACD - Signal
      const histogram: number[] = new Array(candles.length);
      for (let i = 0; i < candles.length; i++) {
        histogram[i] = macdLine[i] - signalLine[i];
      }

      return (index: number) => [macdLine[index], signalLine[index], histogram[index]];
    },
  };
}
