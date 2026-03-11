import { Market, Candle, Timeframe } from "./types";

// ---------------------------------------------------------------------------
// Well-known markets
// ---------------------------------------------------------------------------

export const US_STOCK: Market = {
  name: "US Stock",
  timezone: "America/New_York",
  openTime: { hour: 9, minute: 30 },
  closeTime: { hour: 16, minute: 0 },
  tradingDays: [1, 2, 3, 4, 5], // Mon–Fri
  pollIntervalMs: 5_000,
};

export const CRYPTO_247: Market = {
  name: "Crypto",
  timezone: "UTC",
  openTime: { hour: 0, minute: 0 },
  closeTime: { hour: 0, minute: 0 }, // 0–0 means 24h
  tradingDays: [0, 1, 2, 3, 4, 5, 6],
  pollIntervalMs: 5_000,
};

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** Check if a market trades 24/7 (no filtering needed). */
function is24h(market: Market): boolean {
  return (
    market.tradingDays.length === 7 &&
    market.openTime.hour === 0 &&
    market.openTime.minute === 0 &&
    market.closeTime.hour === 0 &&
    market.closeTime.minute === 0
  );
}

/** Convert a UTC timestamp to local {hour, minute, dayOfWeek} in the market's timezone. */
function toMarketLocal(ms: number, timezone: string) {
  const d = new Date(ms);
  // Use Intl to get components in the market's timezone
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    hour: "numeric",
    minute: "numeric",
    weekday: "short",
    hour12: false,
  }).formatToParts(d);

  let hour = 0, minute = 0, weekday = "";
  for (const p of parts) {
    if (p.type === "hour") hour = Number(p.value);
    if (p.type === "minute") minute = Number(p.value);
    if (p.type === "weekday") weekday = p.value;
  }
  // hour "24" → 0 in some locales
  if (hour === 24) hour = 0;

  const dayMap: Record<string, number> = {
    Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6,
  };
  return { hour, minute, dayOfWeek: dayMap[weekday] ?? 0 };
}

/** Is a given timestamp during market open hours? */
export function isMarketOpen(market: Market, ms: number): boolean {
  if (is24h(market)) return true;

  const { hour, minute, dayOfWeek } = toMarketLocal(ms, market.timezone);

  if (!market.tradingDays.includes(dayOfWeek)) return false;

  const t = hour * 60 + minute;
  const open = market.openTime.hour * 60 + market.openTime.minute;
  const close = market.closeTime.hour * 60 + market.closeTime.minute;

  return t >= open && t < close;
}

const INTRADAY: Set<Timeframe> = new Set(["1m", "5m", "15m", "30m", "1h", "4h"]);

/** Filter out candles outside market hours. Only applies to intraday timeframes. */
export function filterMarketHours(
  candles: Candle[],
  timeframe: Timeframe,
  market: Market,
): Candle[] {
  if (is24h(market)) return candles;
  if (!INTRADAY.has(timeframe)) return candles;
  return candles.filter((c) => isMarketOpen(market, c.time));
}
