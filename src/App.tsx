import { useEffect, useState, useCallback, useMemo } from "react";
import { Candle, Timeframe, IndicatorDescriptor, parseSymbolId } from "@/core/types";
import { registerProvider, getProvider } from "@/core/registry";
import { cacheGet, cacheSet, cacheMerge } from "@/core/cache";
import {
  IndicatorConfig,
  configKey,
  buildIndicator,
  loadIndicators,
  saveIndicators,
} from "@/core/indicator-registry";
import { yahooProvider } from "@/providers/yahoo";
import CandleChart from "@/components/CandleChart";
import Toolbar from "@/components/Toolbar";
import Watchlist from "@/components/Watchlist";
import IndicatorMenu from "@/components/IndicatorMenu";

registerProvider(yahooProvider);

const TIMEFRAME_MS: Record<Timeframe, number> = {
  "1m": 60_000,
  "5m": 5 * 60_000,
  "15m": 15 * 60_000,
  "30m": 30 * 60_000,
  "1h": 3600_000,
  "4h": 4 * 3600_000,
  "1D": 86400_000,
  "1W": 7 * 86400_000,
  "1M": 30 * 86400_000,
};

function snapTime(time: number, tf: Timeframe): number {
  return Math.floor(time / TIMEFRAME_MS[tf]) * TIMEFRAME_MS[tf];
}

function normalizeCandles(candles: Candle[], tf: Timeframe): Candle[] {
  return candles.map((c) => ({ ...c, time: snapTime(c.time, tf) }));
}

const DEFAULT_WATCHLIST = ["YAHOO:NVDA", "YAHOO:AAPL", "YAHOO:MSFT", "YAHOO:TSLA", "YAHOO:GOOG"];
const WATCHLIST_KEY = "trolling_view_watchlist";
const SYMBOL_KEY = "trolling_view_active_symbol";

function loadWatchlist(): string[] {
  try {
    const raw = localStorage.getItem(WATCHLIST_KEY);
    return raw ? JSON.parse(raw) : DEFAULT_WATCHLIST;
  } catch { return DEFAULT_WATCHLIST; }
}

function saveWatchlist(list: string[]): void {
  localStorage.setItem(WATCHLIST_KEY, JSON.stringify(list));
}

function loadActiveSymbol(): string {
  return localStorage.getItem(SYMBOL_KEY) || "YAHOO:NVDA";
}

function App() {
  const [symbol, setSymbolRaw] = useState(loadActiveSymbol);
  const [timeframe, setTimeframe] = useState<Timeframe>("1D");
  const [candles, setCandles] = useState<Candle[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastPoll, setLastPoll] = useState<number | null>(null);
  const [watchlist, setWatchlistRaw] = useState<string[]>(loadWatchlist);

  const setSymbol = useCallback((s: string) => {
    setSymbolRaw(s);
    localStorage.setItem(SYMBOL_KEY, s);
  }, []);

  const setWatchlist = useCallback((updater: string[] | ((prev: string[]) => string[])) => {
    setWatchlistRaw((prev) => {
      const next = typeof updater === "function" ? updater(prev) : updater;
      saveWatchlist(next);
      return next;
    });
  }, []);

  // Update browser tab title with symbol and latest price
  useEffect(() => {
    const { ticker } = parseSymbolId(symbol);
    const lastClose = candles[candles.length - 1]?.close;
    document.title = lastClose != null ? `${ticker} ${lastClose.toFixed(2)}` : ticker;
  }, [symbol, candles]);

  // Per-symbol indicator configs, loaded from localStorage
  const [indicatorConfigs, setIndicatorConfigs] = useState<IndicatorConfig[]>(() =>
    loadIndicators(symbol),
  );

  // Reload configs when symbol changes
  useEffect(() => {
    setIndicatorConfigs(loadIndicators(symbol));
  }, [symbol]);

  // Save whenever configs change
  useEffect(() => {
    saveIndicators(symbol, indicatorConfigs);
  }, [symbol, indicatorConfigs]);

  // Build IndicatorDescriptors from configs
  const indicators: IndicatorDescriptor[] = useMemo(() =>
    indicatorConfigs
      .map(buildIndicator)
      .filter((d): d is IndicatorDescriptor => d != null),
    [indicatorConfigs],
  );

  const handleAddIndicator = useCallback((cfg: IndicatorConfig) => {
    setIndicatorConfigs((prev) => {
      const key = configKey(cfg);
      if (prev.some((c) => configKey(c) === key)) return prev; // no duplicates
      return [...prev, cfg];
    });
  }, []);

  const handleRemoveIndicator = useCallback((key: string) => {
    setIndicatorConfigs((prev) => prev.filter((c) => configKey(c) !== key));
  }, []);

  const fetchFull = useCallback(async (sym: string, tf: Timeframe) => {
    const { source, ticker } = parseSymbolId(sym);
    const provider = getProvider(source);
    const now = Date.now();
    const maxRange = provider.limits[tf] || 365 * 24 * 60 * 60 * 1000;
    const raw = await provider.fetchCandles(ticker, tf, now - maxRange, now);
    return normalizeCandles(raw, tf);
  }, []);

  // Load candles
  useEffect(() => {
    let cancelled = false;

    const cached = cacheGet(symbol, timeframe);
    if (cached && cached.length > 0) {
      setCandles(cached);
      setLoading(false);
      setError(null);
      fetchFull(symbol, timeframe)
        .then((data) => {
          if (cancelled) return;
          cacheSet(symbol, timeframe, data);
          setCandles(data);
        })
        .catch(() => {});
    } else {
      setLoading(true);
      setError(null);
      fetchFull(symbol, timeframe)
        .then((data) => {
          if (cancelled) return;
          cacheSet(symbol, timeframe, data);
          setCandles(data);
        })
        .catch((e) => { if (!cancelled) setError(e.message); })
        .finally(() => { if (!cancelled) setLoading(false); });
    }

    return () => { cancelled = true; };
  }, [symbol, timeframe, fetchFull]);

  // Live polling
  useEffect(() => {
    const { source, ticker } = parseSymbolId(symbol);
    const provider = getProvider(source);
    const interval = provider.market.pollIntervalMs;

    const poll = async () => {
      try {
        const now = Date.now();
        const lookback = timeframe === "1m" ? 5 * 60_000
          : timeframe === "5m" ? 30 * 60_000
          : timeframe === "15m" ? 2 * 3600_000
          : timeframe === "30m" ? 4 * 3600_000
          : timeframe === "1h" ? 8 * 3600_000
          : timeframe === "4h" ? 2 * 86400_000
          : 7 * 86400_000;

        const raw = await provider.fetchCandles(ticker, timeframe, now - lookback, now);
        setLastPoll(Date.now());
        const fresh = normalizeCandles(raw, timeframe);
        if (fresh.length === 0) return;

        const merged = cacheMerge(symbol, timeframe, fresh);
        setCandles(merged);
      } catch {}
    };

    const id = setInterval(poll, interval);
    return () => clearInterval(id);
  }, [symbol, timeframe]);

  // Watchlist background polling
  useEffect(() => {
    const others = watchlist.filter((s) => s !== symbol);
    if (others.length === 0) return;

    const pollOthers = async () => {
      for (const sym of others) {
        try {
          const { source, ticker } = parseSymbolId(sym);
          const provider = getProvider(source);
          const now = Date.now();
          const raw = await provider.fetchCandles(ticker, timeframe, now - 7 * 86400_000, now);
          cacheSet(sym, timeframe, normalizeCandles(raw, timeframe));
        } catch {}
      }
    };

    pollOthers();
    const id = setInterval(pollOthers, 30_000);
    return () => clearInterval(id);
  }, [watchlist, symbol, timeframe]);

  const handleSymbolChange = useCallback((sym: string) => {
    setSymbol(sym);
    setWatchlist((prev) => prev.includes(sym) ? prev : [...prev, sym]);
  }, []);

  const handleRemoveSymbol = useCallback((sym: string) => {
    setWatchlist((prev) => prev.filter((s) => s !== sym));
  }, []);

  return (
    <div style={{ background: "#131722", color: "#d1d4dc", height: "100vh", display: "flex", flexDirection: "column" }}>
      <Toolbar
        symbol={symbol}
        timeframe={timeframe}
        lastPoll={lastPoll}
        onSymbolChange={handleSymbolChange}
        onTimeframeChange={setTimeframe}
      >
        <IndicatorMenu
          configs={indicatorConfigs}
          onAdd={handleAddIndicator}
          onRemove={handleRemoveIndicator}
        />
      </Toolbar>
      <div style={{ flex: 1, display: "flex", overflow: "hidden" }}>
        <Watchlist
          symbols={watchlist}
          activeSymbol={symbol}
          timeframe={timeframe}
          onSelect={setSymbol}
          onRemove={handleRemoveSymbol}
          onReorder={setWatchlist}
        />
        <div style={{ flex: 1 }}>
          {loading && (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center" }}>
              Loading {symbol}...
            </div>
          )}
          {error && (
            <div style={{ height: "100%", display: "flex", alignItems: "center", justifyContent: "center", color: "#ef5350" }}>
              Error: {error}
            </div>
          )}
          {!loading && !error && (
            <CandleChart candles={candles} symbol={symbol} indicators={indicators} />
          )}
        </div>
      </div>
    </div>
  );
}

export default App;
