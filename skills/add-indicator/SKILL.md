---
name: add-indicator
description: Add a new chart indicator to the Trolling View app. Use when asked to "add an indicator", "create an indicator", "implement [X] indicator", or "port [X] to an indicator".
argument-hint: <indicator-name> [description or formula]
allowed-tools: Read, Write, Edit, Bash, Glob, Grep
user-invocable: true
---

# Add Indicator to Trolling View

Create a new chart indicator following the project's FP indicator framework.

## Architecture Overview

The indicator system is a two-file pattern:

1. **Indicator function** — `src/indicators/<name>.ts`
2. **Registry entry** — `src/core/indicator-registry.ts`

No other files need to be modified. The chart, menu, serialization, and legend all
derive from the registry automatically.

## Core FP Contract

Every indicator is a curried pure function:

```
λ Candle[] → λ index → number[]
```

- **Outer call** (`fn`): receives the full candle array, precomputes a cache. Runs once per rebind.
- **Inner call** (`BoundIndicator`): O(1) lookup by bar index. Returns `number[]` (one value per output).

## Type Definitions (from `src/core/types.ts`)

```ts
interface Candle {
  time: number;    // unix ms
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
}

type BoundIndicator = ((index: number) => number[]) & {
  meta?: Record<string, string>;  // optional stats shown in legend (e.g. R², growth rate)
};

type IndicatorFn = (candles: Candle[]) => BoundIndicator;

interface IndicatorDescriptor {
  name: string;                    // display name, e.g. "SMA(20)"
  outputs: string[];               // one name per output line
  placement: "overlay" | "separate_pane";
  fn: IndicatorFn;
}
```

## Rendering Conventions

The chart renders outputs based on their **name** and the indicator's **placement**:

| Placement | Behavior |
|-----------|----------|
| `"overlay"` | Drawn on the price chart (same y-axis as candles) |
| `"separate_pane"` | Gets its own sub-pane below the price chart with its own y-axis |

| Output Name | Rendering |
|-------------|-----------|
| `"Histogram"` | Rendered as green/red bars (green=positive, red=negative, intensity by direction) |
| Anything else | Rendered as a colored line |

Multiple outputs in the same indicator share the same pane and y-axis.
Each separate_pane indicator gets its own independent sub-pane.

## Optional: Meta Stats

Attach `.meta` to the bound function to display computed stats in the legend:

```ts
const bound: BoundIndicator = (index) => [cache[index]];
bound.meta = { "R²": "0.98", "Period": "20" };
return bound;
```

Meta appears as yellow `key=value` tags in the legend next to the indicator name.

## Step-by-Step Process

### Step 1: Create the indicator file

Create `src/indicators/<name>.ts`. Follow this template:

```ts
import { Candle, BoundIndicator, IndicatorDescriptor } from "@/core/types";

export function myIndicator(param1: number = 14): IndicatorDescriptor {
  return {
    name: `MyInd(${param1})`,
    outputs: ["Value"],          // or ["Line", "Histogram"] for multi-output
    placement: "separate_pane",  // or "overlay"
    fn(candles: Candle[]): BoundIndicator {
      const n = candles.length;
      const cache: number[] = new Array(n).fill(NaN);

      // --- Precompute cache here ---
      for (let i = param1; i < n; i++) {
        cache[i] = /* your computation */;
      }

      // Optionally attach meta
      const bound: BoundIndicator = (index: number) => [cache[index]];
      // bound.meta = { "SomeStat": "value" };
      return bound;
    },
  };
}
```

### Step 2: Register in indicator-registry.ts

Edit `src/core/indicator-registry.ts`:

1. Add the import at the top:
```ts
import { myIndicator } from "@/indicators/<name>";
```

2. Add a template entry to the `INDICATOR_TEMPLATES` array:
```ts
{
  type: "myind",                // unique key (lowercase, used in localStorage)
  label: "My Indicator",        // display name in the Add Indicator menu
  paramNames: ["Period"],       // labels for parameter input fields
  defaults: [14],               // default parameter values
  build: ([period]) => myIndicator(period),
},
```

### Step 3: Type-check

Run `npx tsc --noEmit` to verify the build passes.

## Reference Implementations

Read these files for patterns matching your use case:

| Pattern | Example File | Key Feature |
|---------|-------------|-------------|
| Simple rolling window | `src/indicators/sma.ts` | O(n) precompute, single output |
| Multi-output overlay | `src/indicators/bollinger.ts` | [Upper, Middle, Lower] on price |
| Separate pane + histogram | `src/indicators/macd.ts` | Lines + "Histogram" output |
| Line + histogram same pane | `src/indicators/historical-volatility.ts` | `sigmaScore`: ["σ Score", "Histogram"] |
| No-param indicator | `src/indicators/vwap.ts` | Empty paramNames/defaults |
| Overlay with meta stats | `src/indicators/exp-fit.ts` | R², doubling time in legend |
| Heavy computation + meta | `src/indicators/lppl.ts` | Grid search + Nelder-Mead, tc/P(tc)/R² |
| Wilder's smoothing | `src/indicators/rsi.ts` | Exponential smoothing pattern |
| Multi-series (OHLC) | `src/indicators/atr.ts` | Uses high, low, close together |

## Checklist

Before finishing, verify:
- [ ] File created at `src/indicators/<name>.ts`
- [ ] Exports a function returning `IndicatorDescriptor`
- [ ] Import added to `src/core/indicator-registry.ts`
- [ ] Template entry added to `INDICATOR_TEMPLATES` array
- [ ] `type` field is unique (no collision with existing types)
- [ ] `npx tsc --noEmit` passes
- [ ] Params array in `build` destructuring matches `paramNames` length
