/**
 * Core data schema for Trolling View.
 *
 * The fundamental unit is a Feed: (Source:Symbol, Timeframe) → CandleSeries
 */

// ---------------------------------------------------------------------------
// Symbol & Timeframe
// ---------------------------------------------------------------------------

/** A fully-qualified symbol, e.g. "BINANCE:BTCUSDT" or "YAHOO:AAPL" */
export interface SymbolId {
  source: string; // "BINANCE", "YAHOO", "CSV", ...
  ticker: string; // "BTCUSDT", "AAPL", ...
}

export function parseSymbolId(raw: string): SymbolId {
  const idx = raw.indexOf(":");
  if (idx === -1) throw new Error(`Invalid symbol format: "${raw}". Expected "SOURCE:TICKER".`);
  return { source: raw.slice(0, idx), ticker: raw.slice(idx + 1) };
}

export function formatSymbolId(id: SymbolId): string {
  return `${id.source}:${id.ticker}`;
}

/** Standard timeframe intervals */
export type Timeframe =
  | "1m" | "5m" | "15m" | "30m"
  | "1h" | "4h"
  | "1D" | "1W" | "1M";

// ---------------------------------------------------------------------------
// Market — defines trading hours for a group of instruments
// ---------------------------------------------------------------------------

export interface TimeOfDay {
  hour: number;   // 0–23
  minute: number; // 0–59
}

export interface Market {
  name: string;
  timezone: string;          // IANA timezone, e.g. "America/New_York"
  openTime: TimeOfDay;       // local time when market opens
  closeTime: TimeOfDay;      // local time when market closes
  tradingDays: number[];     // 0=Sun, 1=Mon, ..., 6=Sat
  pollIntervalMs: number;    // live data refresh rate (e.g. 5000 = 5s)
}

// ---------------------------------------------------------------------------
// Candle
// ---------------------------------------------------------------------------

/** A single OHLCV candle */
export interface Candle {
  /** Unix timestamp in milliseconds (start of the interval) */
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

// ---------------------------------------------------------------------------
// Feed — the true atom of the app
// ---------------------------------------------------------------------------

/** Uniquely identifies a data feed */
export interface FeedId {
  symbol: SymbolId;
  timeframe: Timeframe;
}

export function formatFeedId(id: FeedId): string {
  return `${formatSymbolId(id.symbol)}:${id.timeframe}`;
}

/** A time-ordered series of candles for one feed */
export interface CandleSeries {
  feed: FeedId;
  candles: Candle[];
}

// ---------------------------------------------------------------------------
// DataProvider — abstraction over data sources
// ---------------------------------------------------------------------------

/** Maximum lookback duration (in ms) a provider supports per timeframe. */
export type TimeframeLimits = Partial<Record<Timeframe, number>>;

export interface DataProvider {
  readonly name: string;

  /** The market this provider's instruments trade on. */
  readonly market: Market;

  /** Max historical range per timeframe. Used to clamp fetch requests. */
  readonly limits: TimeframeLimits;

  /** Fetch historical candles. `from`/`to` are unix ms timestamps. */
  fetchCandles(
    ticker: string,
    timeframe: Timeframe,
    from: number,
    to: number,
  ): Promise<Candle[]>;

  /** Optional: subscribe to real-time candle updates */
  subscribe?(
    ticker: string,
    timeframe: Timeframe,
    onCandle: (candle: Candle) => void,
  ): () => void; // returns unsubscribe function
}

// ---------------------------------------------------------------------------
// Indicator — curried: λ Candle[] → λ index → number[]
//
// The outer call binds the series (and may precompute a cache).
// The inner call evaluates at a specific bar index.
// Returns number[] to support multi-output indicators (e.g. Bollinger Bands).
// Single-output indicators simply return [value].
// ---------------------------------------------------------------------------

/**
 * A bound indicator — the result of applying an indicator to a series.
 * Call it with a bar index to get values at that bar.
 * Returns one number per output line (e.g. SMA → [value], BB → [upper, mid, lower]).
 *
 * Optional `meta`: key-value stats computed during binding (e.g. R², growth rate).
 * The chart displays these in the legend next to the indicator name.
 */
export type BoundIndicator = ((index: number) => number[]) & {
  meta?: Record<string, string>;
};

/**
 * An indicator factory: takes a candle series, returns a BoundIndicator.
 * The outer call is where caching/precomputation happens.
 */
export type IndicatorFn = (candles: Candle[]) => BoundIndicator;

/** Where the indicator should render */
export type IndicatorPlacement = "overlay" | "separate_pane";

export interface IndicatorDescriptor {
  name: string;
  /** Names for each output line, e.g. ["SMA"] or ["Upper", "Middle", "Lower"] */
  outputs: string[];
  placement: IndicatorPlacement;
  fn: IndicatorFn;
}
