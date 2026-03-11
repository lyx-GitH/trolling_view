import { IndicatorDescriptor } from "./types";
import { sma } from "@/indicators/sma";
import { ema } from "@/indicators/ema";
import { bollinger } from "@/indicators/bollinger";
import { macd } from "@/indicators/macd";
import { rsi } from "@/indicators/rsi";
import { stochastic } from "@/indicators/stochastic";
import { atr } from "@/indicators/atr";
import { obv } from "@/indicators/obv";
import { adx } from "@/indicators/adx";
import { vwap } from "@/indicators/vwap";
import { supertrend } from "@/indicators/supertrend";

// ---------------------------------------------------------------------------
// Serializable indicator config — what gets saved to localStorage
// ---------------------------------------------------------------------------

export interface IndicatorConfig {
  type: string;       // "sma", "ema", "bollinger", "macd"
  params: number[];   // e.g. [20] for SMA(20), [20, 2] for BB(20,2)
}

/** Unique key for deduplication */
export function configKey(cfg: IndicatorConfig): string {
  return `${cfg.type}(${cfg.params.join(",")})`;
}

// ---------------------------------------------------------------------------
// Available indicator templates (for the "Add Indicator" menu)
// ---------------------------------------------------------------------------

export interface IndicatorTemplate {
  type: string;
  label: string;
  paramNames: string[];
  defaults: number[];
  build: (params: number[]) => IndicatorDescriptor;
}

export const INDICATOR_TEMPLATES: IndicatorTemplate[] = [
  {
    type: "sma",
    label: "SMA",
    paramNames: ["Period"],
    defaults: [20],
    build: ([period]) => sma(period),
  },
  {
    type: "ema",
    label: "EMA",
    paramNames: ["Period"],
    defaults: [50],
    build: ([period]) => ema(period),
  },
  {
    type: "bollinger",
    label: "Bollinger Bands",
    paramNames: ["Period", "StdDev"],
    defaults: [20, 2],
    build: ([period, mult]) => bollinger(period, mult),
  },
  {
    type: "macd",
    label: "MACD",
    paramNames: ["Fast", "Slow", "Signal"],
    defaults: [12, 26, 9],
    build: ([fast, slow, signal]) => macd(fast, slow, signal),
  },
  {
    type: "rsi",
    label: "RSI",
    paramNames: ["Period"],
    defaults: [14],
    build: ([period]) => rsi(period),
  },
  {
    type: "stochastic",
    label: "Stochastic",
    paramNames: ["%K", "%D", "Smooth"],
    defaults: [14, 3, 3],
    build: ([k, d, s]) => stochastic(k, d, s),
  },
  {
    type: "atr",
    label: "ATR",
    paramNames: ["Period"],
    defaults: [14],
    build: ([period]) => atr(period),
  },
  {
    type: "obv",
    label: "OBV",
    paramNames: [],
    defaults: [],
    build: () => obv(),
  },
  {
    type: "adx",
    label: "ADX",
    paramNames: ["Period"],
    defaults: [14],
    build: ([period]) => adx(period),
  },
  {
    type: "vwap",
    label: "VWAP",
    paramNames: [],
    defaults: [],
    build: () => vwap(),
  },
  {
    type: "supertrend",
    label: "Supertrend",
    paramNames: ["Period", "Multiplier"],
    defaults: [10, 3],
    build: ([period, mult]) => supertrend(period, mult),
  },
];

/** Build an IndicatorDescriptor from a saved config */
export function buildIndicator(cfg: IndicatorConfig): IndicatorDescriptor | null {
  const tmpl = INDICATOR_TEMPLATES.find((t) => t.type === cfg.type);
  if (!tmpl) return null;
  return tmpl.build(cfg.params);
}

// ---------------------------------------------------------------------------
// localStorage persistence — keyed per symbol
// ---------------------------------------------------------------------------

const STORAGE_KEY = "trolling_view_indicators";

function loadAll(): Record<string, IndicatorConfig[]> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
}

function saveAll(data: Record<string, IndicatorConfig[]>): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
}

export function loadIndicators(symbol: string): IndicatorConfig[] {
  return loadAll()[symbol] || [];
}

export function saveIndicators(symbol: string, configs: IndicatorConfig[]): void {
  const all = loadAll();
  all[symbol] = configs;
  saveAll(all);
}
