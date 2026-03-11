import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

/** Average Directional Index. Outputs: [ADX, +DI, -DI] */
export function adx(period: number = 14): IndicatorDescriptor {
  return {
    name: `ADX(${period})`,
    outputs: ["ADX", "+DI", "-DI"],
    placement: "separate_pane",
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const adxCache: number[] = new Array(n).fill(NaN);
      const pdiCache: number[] = new Array(n).fill(NaN);
      const ndiCache: number[] = new Array(n).fill(NaN);

      if (n < period + 1) return (i) => [adxCache[i], pdiCache[i], ndiCache[i]];

      // True Range, +DM, -DM
      const tr: number[] = new Array(n).fill(0);
      const pdm: number[] = new Array(n).fill(0);
      const ndm: number[] = new Array(n).fill(0);

      for (let i = 1; i < n; i++) {
        const c = candles[i];
        const p = candles[i - 1];
        tr[i] = Math.max(c.high - c.low, Math.abs(c.high - p.close), Math.abs(c.low - p.close));

        const upMove = c.high - p.high;
        const downMove = p.low - c.low;
        pdm[i] = upMove > downMove && upMove > 0 ? upMove : 0;
        ndm[i] = downMove > upMove && downMove > 0 ? downMove : 0;
      }

      // Smoothed sums (Wilder's)
      let smoothTR = 0;
      let smoothPDM = 0;
      let smoothNDM = 0;

      for (let i = 1; i <= period; i++) {
        smoothTR += tr[i];
        smoothPDM += pdm[i];
        smoothNDM += ndm[i];
      }

      pdiCache[period] = smoothTR > 0 ? (smoothPDM / smoothTR) * 100 : 0;
      ndiCache[period] = smoothTR > 0 ? (smoothNDM / smoothTR) * 100 : 0;

      const dx: number[] = new Array(n).fill(NaN);
      const diSum = pdiCache[period] + ndiCache[period];
      dx[period] = diSum > 0 ? Math.abs(pdiCache[period] - ndiCache[period]) / diSum * 100 : 0;

      for (let i = period + 1; i < n; i++) {
        smoothTR = smoothTR - smoothTR / period + tr[i];
        smoothPDM = smoothPDM - smoothPDM / period + pdm[i];
        smoothNDM = smoothNDM - smoothNDM / period + ndm[i];

        pdiCache[i] = smoothTR > 0 ? (smoothPDM / smoothTR) * 100 : 0;
        ndiCache[i] = smoothTR > 0 ? (smoothNDM / smoothTR) * 100 : 0;

        const s = pdiCache[i] + ndiCache[i];
        dx[i] = s > 0 ? Math.abs(pdiCache[i] - ndiCache[i]) / s * 100 : 0;
      }

      // ADX = smoothed DX (Wilder's, seeded at 2*period-1)
      const adxStart = 2 * period - 1;
      if (n > adxStart) {
        let sum = 0;
        for (let i = period; i < adxStart; i++) {
          sum += (isNaN(dx[i]) ? 0 : dx[i]);
        }
        // need one more
        sum += (isNaN(dx[adxStart]) ? 0 : dx[adxStart]);
        adxCache[adxStart] = sum / period;

        for (let i = adxStart + 1; i < n; i++) {
          adxCache[i] = (adxCache[i - 1] * (period - 1) + (isNaN(dx[i]) ? 0 : dx[i])) / period;
        }
      }

      return (index: number) => [adxCache[index], pdiCache[index], ndiCache[index]];
    },
  };
}
