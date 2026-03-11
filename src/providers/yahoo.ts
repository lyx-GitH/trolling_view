import { Candle, DataProvider, Timeframe, TimeframeLimits } from "@/core/types";
import { US_STOCK, filterMarketHours } from "@/core/markets";

const DAY = 24 * 60 * 60 * 1000;

const TIMEFRAME_TO_INTERVAL: Record<Timeframe, string> = {
  "1m": "1m",
  "5m": "5m",
  "15m": "15m",
  "30m": "30m",
  "1h": "1h",
  "4h": "1h",
  "1D": "1d",
  "1W": "1wk",
  "1M": "1mo",
};

const YAHOO_LIMITS: TimeframeLimits = {
  "1m":  7 * DAY,
  "5m":  60 * DAY,
  "15m": 60 * DAY,
  "30m": 60 * DAY,
  "1h":  730 * DAY,
  "4h":  730 * DAY,
  "1D":  10 * 365 * DAY,
  "1W":  10 * 365 * DAY,
  "1M":  10 * 365 * DAY,
};

export const yahooProvider: DataProvider = {
  name: "YAHOO",
  market: US_STOCK,
  limits: YAHOO_LIMITS,

  async fetchCandles(
    ticker: string,
    timeframe: Timeframe,
    from: number,
    to: number,
  ): Promise<Candle[]> {
    const interval = TIMEFRAME_TO_INTERVAL[timeframe];

    const maxRange = YAHOO_LIMITS[timeframe];
    if (maxRange) {
      from = Math.max(from, to - maxRange);
    }

    const params = new URLSearchParams({
      ticker,
      interval,
      from: String(Math.floor(from / 1000)),
      to: String(Math.floor(to / 1000)),
    });
    const res = await fetch(`/api/yahoo/chart?${params}`);
    if (!res.ok) {
      const body = await res.json().catch(() => ({}));
      throw new Error(body.error || `Yahoo Finance error: ${res.status}`);
    }

    const candles: Candle[] = await res.json();
    return filterMarketHours(candles, timeframe, US_STOCK);
  },
};
