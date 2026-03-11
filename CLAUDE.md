# Trolling View

Personal TradingView clone.

## Core Concepts

- **Feed** is the fundamental atom: `(Source:Symbol, Timeframe) → CandleSeries`
- **SymbolId** uses prefixed format: `"BINANCE:BTCUSDT"`, `"YAHOO:AAPL"`
- **Indicators** are curried pure functions: `λ Candle[] → λ index → number[]`
  - Outer call binds series + precomputes cache
  - Inner call is O(1) lookup
  - Output named `"Histogram"` → renders as bars; anything else → line
  - Optional `.meta` on BoundIndicator for legend stats (e.g. R²)
  - To add a new indicator, use `/add-indicator` or see `skills/add-indicator/SKILL.md`

## Tech Stack

- TypeScript, React, Vite
- `@/*` path alias maps to `src/*`

## Project Structure

```
src/core/         — types.ts (data schema), registry.ts (provider registry),
                    indicator-registry.ts (indicator templates + persistence)
src/indicators/   — indicator implementations (sma.ts, ...)
src/providers/    — DataProvider implementations
src/components/   — React UI components
skills/           — Claude Code skills (add-indicator, ...)
```

## Commands

- `npm run dev` — start dev server
- `npm run build` — type-check + production build
- `npx tsc --noEmit` — type-check only
