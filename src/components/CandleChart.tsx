import { useRef, useEffect, useState, useCallback, useMemo } from "react";
import { Candle, IndicatorDescriptor, BoundIndicator } from "@/core/types";

// ---------------------------------------------------------------------------
// Colors
// ---------------------------------------------------------------------------
const C = {
  bg: "#131722",
  grid: "#1e222d",
  text: "#787b86",
  textStrong: "#d1d4dc",
  crosshair: "#758696",
  upBody: "#26a69a",
  upWick: "#26a69a",
  downBody: "#ef5350",
  downWick: "#ef5350",
  upVolume: "rgba(38,166,154,0.3)",
  downVolume: "rgba(239,83,80,0.3)",
  priceLine: "#2962ff",
  priceLineBg: "#2962ff",
  axisBorder: "#2a2e39",
};

const LINE_COLORS = [
  "#2962ff", "#ff6d00", "#ab47bc", "#00bcd4", "#ffca28", "#e91e63", "#8bc34a",
];

const PRICE_AXIS_W = 80;
const TIME_AXIS_H = 28;
const VOLUME_H_RATIO = 0.12;
const PER_PANE_RATIO = 0.15;   // each separate_pane indicator gets this fraction
const MAX_SEP_RATIO = 0.50;    // cap total separate pane area
const MIN_BAR_W = 2;
const MAX_BAR_W = 40;
const DEFAULT_BAR_W = 8;
const BODY_RATIO = 0.7;
const PRICE_PADDING = 0.05;

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function formatPrice(p: number): string {
  if (p >= 1000) return p.toFixed(1);
  if (p >= 1) return p.toFixed(2);
  return p.toFixed(4);
}

function formatNum(p: number): string {
  if (Math.abs(p) >= 1000) return p.toFixed(1);
  if (Math.abs(p) >= 1) return p.toFixed(2);
  if (Math.abs(p) >= 0.01) return p.toFixed(4);
  return p.toFixed(6);
}

function formatVolume(v: number): string {
  if (v >= 1e9) return (v / 1e9).toFixed(2) + "B";
  if (v >= 1e6) return (v / 1e6).toFixed(2) + "M";
  if (v >= 1e3) return (v / 1e3).toFixed(1) + "K";
  return String(Math.round(v));
}

function formatDate(ms: number, showTime: boolean): string {
  const d = new Date(ms);
  const mon = d.toLocaleString("en", { month: "short" });
  const day = d.getDate();
  if (showTime) {
    const hh = String(d.getHours()).padStart(2, "0");
    const mm = String(d.getMinutes()).padStart(2, "0");
    return `${mon} ${day} ${hh}:${mm}`;
  }
  return `${mon} ${day}, ${d.getFullYear()}`;
}

function formatFullDate(ms: number): string {
  const d = new Date(ms);
  const mon = d.toLocaleString("en", { month: "short" });
  return `${mon} ${d.getDate()}, ${d.getFullYear()} ${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

function niceInterval(range: number, targetTicks: number): number {
  const rough = range / targetTicks;
  const mag = Math.pow(10, Math.floor(Math.log10(rough)));
  const norm = rough / mag;
  let nice: number;
  if (norm <= 1.5) nice = 1;
  else if (norm <= 3) nice = 2;
  else if (norm <= 7) nice = 5;
  else nice = 10;
  return nice * mag;
}

// ---------------------------------------------------------------------------
// Component
// ---------------------------------------------------------------------------
interface Props {
  candles: Candle[];
  symbol?: string;
  indicators?: IndicatorDescriptor[];
}

interface BoundInfo {
  desc: IndicatorDescriptor;
  bound: BoundIndicator;
  colorOffset: number; // index into LINE_COLORS for first output
}

/** Per-pane layout computed for each separate_pane indicator */
interface PaneLayout {
  sep: BoundInfo;
  top: number;
  height: number;
  min: number;
  max: number;
}

function paneToY(pane: PaneLayout, val: number): number {
  return pane.top + pane.height - ((val - pane.min) / (pane.max - pane.min)) * pane.height;
}

export default function CandleChart({ candles, symbol, indicators = [] }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);

  const [barWidth, setBarWidth] = useState(DEFAULT_BAR_W);
  const [offset, setOffset] = useState(0);
  const [mouse, setMouse] = useState<{ x: number; y: number } | null>(null);
  const [dragging, setDragging] = useState(false);
  const dragStartRef = useRef<{ x: number; offset: number } | null>(null);
  const [dims, setDims] = useState({ w: 800, h: 500 });

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.floor(width), h: Math.floor(height) });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Bind indicators to full candle array
  const boundIndicators = useMemo<BoundInfo[]>(() => {
    if (candles.length === 0) return [];
    let colorIdx = 0;
    return indicators.map((desc) => {
      const info: BoundInfo = { desc, bound: desc.fn(candles), colorOffset: colorIdx };
      colorIdx += desc.outputs.length;
      return info;
    });
  }, [candles, indicators]);

  const overlays = boundIndicators.filter((b) => b.desc.placement === "overlay");
  const separates = boundIndicators.filter((b) => b.desc.placement === "separate_pane");
  const hasSeparate = separates.length > 0;

  // Layout — each separate indicator gets its own sub-pane
  const chartW = dims.w - PRICE_AXIS_W;
  const totalH = dims.h - TIME_AXIS_H;
  const totalSepRatio = Math.min(separates.length * PER_PANE_RATIO, MAX_SEP_RATIO);
  const separateH = hasSeparate ? Math.floor(totalH * totalSepRatio) : 0;
  const mainH = totalH - separateH;
  const volumeH = Math.floor(mainH * VOLUME_H_RATIO);
  const priceH = mainH - volumeH;
  const paneH = separates.length > 0 ? Math.floor(separateH / separates.length) : 0;
  const visibleCount = Math.max(1, Math.floor(chartW / barWidth));

  const endIdx = Math.min(candles.length, candles.length - offset);
  const startIdx = Math.max(0, endIdx - visibleCount);
  const visible = candles.slice(startIdx, endIdx);

  // Price range (include overlay indicator values)
  let minPrice = Infinity;
  let maxPrice = -Infinity;
  let maxVolume = 0;
  for (let i = 0; i < visible.length; i++) {
    const c = visible[i];
    if (c.low < minPrice) minPrice = c.low;
    if (c.high > maxPrice) maxPrice = c.high;
    if (c.volume > maxVolume) maxVolume = c.volume;
    for (const ov of overlays) {
      const vals = ov.bound(startIdx + i);
      for (const v of vals) {
        if (!isNaN(v)) {
          if (v < minPrice) minPrice = v;
          if (v > maxPrice) maxPrice = v;
        }
      }
    }
  }
  const priceRange = maxPrice - minPrice || 1;
  const padded = priceRange * PRICE_PADDING;
  const pLow = minPrice - padded;
  const pHigh = maxPrice + padded;

  // Per-pane value ranges for separate indicators
  const paneLayouts: PaneLayout[] = useMemo(() => {
    return separates.map((sep, idx) => {
      const top = mainH + idx * paneH;
      const height = paneH;
      let min = Infinity;
      let max = -Infinity;
      for (let i = 0; i < visible.length; i++) {
        const vals = sep.bound(startIdx + i);
        for (const v of vals) {
          if (!isNaN(v)) {
            if (v < min) min = v;
            if (v > max) max = v;
          }
        }
      }
      if (!isFinite(min)) { min = -1; max = 1; }
      const sp = (max - min) * 0.1 || 1;
      min -= sp;
      max += sp;
      return { sep, top, height, min, max };
    });
  }, [separates, mainH, paneH, visible, startIdx]);

  // Coordinate transforms
  const priceToY = useCallback(
    (price: number) => priceH - ((price - pLow) / (pHigh - pLow)) * priceH,
    [priceH, pLow, pHigh],
  );
  const volumeToH = useCallback(
    (vol: number) => maxVolume > 0 ? (vol / maxVolume) * volumeH : 0,
    [maxVolume, volumeH],
  );
  const barX = useCallback(
    (i: number) => (i + 0.5) * barWidth,
    [barWidth],
  );

  const hoveredVisIdx = mouse && mouse.x < chartW ? Math.floor(mouse.x / barWidth) : -1;
  const hoveredCandle = hoveredVisIdx >= 0 && hoveredVisIdx < visible.length ? visible[hoveredVisIdx] : null;
  const hoveredGlobalIdx = hoveredVisIdx >= 0 ? startIdx + hoveredVisIdx : -1;

  // ---------------------------------------------------------------------------
  // Draw
  // ---------------------------------------------------------------------------
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || visible.length === 0) return;
    const dpr = window.devicePixelRatio || 1;
    canvas.width = dims.w * dpr;
    canvas.height = dims.h * dpr;
    const ctx = canvas.getContext("2d")!;
    ctx.scale(dpr, dpr);

    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, dims.w, dims.h);

    // --- Horizontal grid + price labels ---
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    ctx.font = "11px monospace";
    ctx.textAlign = "left";
    ctx.textBaseline = "middle";
    const niceStep = niceInterval(pHigh - pLow, 6);
    const firstTick = Math.ceil(pLow / niceStep) * niceStep;
    for (let p = firstTick; p <= pHigh; p += niceStep) {
      const y = Math.round(priceToY(p)) + 0.5;
      if (y < 0 || y > priceH) continue;
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(chartW, y);
      ctx.stroke();
      ctx.fillStyle = C.text;
      ctx.fillText(formatPrice(p), chartW + 8, y);
    }

    // --- Vertical grid + time labels ---
    const barStep = Math.max(1, Math.floor(80 / barWidth));
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    for (let i = 0; i < visible.length; i += barStep) {
      const x = Math.round(barX(i)) + 0.5;
      ctx.strokeStyle = C.grid;
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, totalH);
      ctx.stroke();
      ctx.fillStyle = C.text;
      ctx.fillText(formatDate(visible[i].time, barWidth > 15), x, totalH + 6);
    }

    // --- Axis borders ---
    ctx.strokeStyle = C.axisBorder;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(chartW + 0.5, 0);
    ctx.lineTo(chartW + 0.5, totalH);
    ctx.moveTo(0, totalH + 0.5);
    ctx.lineTo(chartW, totalH + 0.5);
    ctx.moveTo(0, priceH + 0.5);
    ctx.lineTo(chartW, priceH + 0.5);
    // Border at top of each separate pane
    for (const pane of paneLayouts) {
      ctx.moveTo(0, pane.top + 0.5);
      ctx.lineTo(chartW, pane.top + 0.5);
    }
    ctx.stroke();

    // --- Volume bars ---
    const bodyW = Math.max(1, barWidth * BODY_RATIO);
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      const x = barX(i);
      const isUp = c.close >= c.open;
      const vH = volumeToH(c.volume);
      ctx.fillStyle = isUp ? C.upVolume : C.downVolume;
      ctx.fillRect(x - bodyW / 2, mainH - vH, bodyW, vH);
    }

    // --- Candles ---
    for (let i = 0; i < visible.length; i++) {
      const c = visible[i];
      const x = barX(i);
      const isUp = c.close >= c.open;
      const wickX = Math.round(x) + 0.5;
      ctx.strokeStyle = isUp ? C.upWick : C.downWick;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(wickX, priceToY(c.high));
      ctx.lineTo(wickX, priceToY(c.low));
      ctx.stroke();
      const oY = priceToY(c.open);
      const cY = priceToY(c.close);
      ctx.fillStyle = isUp ? C.upBody : C.downBody;
      ctx.fillRect(x - bodyW / 2, Math.min(oY, cY), bodyW, Math.max(1, Math.abs(oY - cY)));
    }

    // --- Overlay indicators ---
    for (const ov of overlays) {
      for (let outIdx = 0; outIdx < ov.desc.outputs.length; outIdx++) {
        const color = LINE_COLORS[(ov.colorOffset + outIdx) % LINE_COLORS.length];
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.beginPath();
        let started = false;
        for (let i = 0; i < visible.length; i++) {
          const val = ov.bound(startIdx + i)[outIdx];
          if (isNaN(val)) { started = false; continue; }
          const x = barX(i);
          const y = priceToY(val);
          if (!started) { ctx.moveTo(x, y); started = true; }
          else ctx.lineTo(x, y);
        }
        ctx.stroke();
      }
    }

    // --- Separate pane indicators (each in its own sub-pane) ---
    for (const pane of paneLayouts) {
      const { sep, min: pMin, max: pMax } = pane;

      // Clip to pane area
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, pane.top, chartW, pane.height);
      ctx.clip();

      // Zero line if range crosses zero
      if (pMin < 0 && pMax > 0) {
        const zeroY = Math.round(paneToY(pane, 0)) + 0.5;
        ctx.strokeStyle = C.grid;
        ctx.lineWidth = 1;
        ctx.setLineDash([2, 2]);
        ctx.beginPath();
        ctx.moveTo(0, zeroY);
        ctx.lineTo(chartW, zeroY);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Draw outputs
      for (let outIdx = 0; outIdx < sep.desc.outputs.length; outIdx++) {
        const color = LINE_COLORS[(sep.colorOffset + outIdx) % LINE_COLORS.length];
        const isHisto = sep.desc.outputs[outIdx] === "Histogram";

        if (isHisto) {
          const zeroY = paneToY(pane, 0);
          for (let i = 0; i < visible.length; i++) {
            const val = sep.bound(startIdx + i)[outIdx];
            if (isNaN(val)) continue;
            const x = barX(i);
            const y = paneToY(pane, val);
            const isPos = val >= 0;
            const prevVal = i > 0 ? sep.bound(startIdx + i - 1)[outIdx] : 0;
            if (isPos) {
              ctx.fillStyle = val >= prevVal ? "#26a69a" : "rgba(38,166,154,0.5)";
            } else {
              ctx.fillStyle = val <= prevVal ? "#ef5350" : "rgba(239,83,80,0.5)";
            }
            ctx.fillRect(x - bodyW / 2, Math.min(y, zeroY), bodyW, Math.abs(y - zeroY));
          }
        } else {
          ctx.strokeStyle = color;
          ctx.lineWidth = 1;
          ctx.beginPath();
          let started = false;
          for (let i = 0; i < visible.length; i++) {
            const val = sep.bound(startIdx + i)[outIdx];
            if (isNaN(val)) { started = false; continue; }
            const x = barX(i);
            const y = paneToY(pane, val);
            if (!started) { ctx.moveTo(x, y); started = true; }
            else ctx.lineTo(x, y);
          }
          ctx.stroke();
        }
      }

      ctx.restore();

      // Pane y-axis labels
      ctx.font = "10px monospace";
      ctx.textAlign = "left";
      ctx.textBaseline = "middle";
      ctx.fillStyle = C.text;
      const sepStep = niceInterval(pMax - pMin, 3);
      const sepFirst = Math.ceil(pMin / sepStep) * sepStep;
      for (let v = sepFirst; v <= pMax; v += sepStep) {
        const y = Math.round(paneToY(pane, v)) + 0.5;
        if (y < pane.top || y > pane.top + pane.height) continue;
        ctx.fillText(formatNum(v), chartW + 4, y);
      }
    }

    // --- Current price line ---
    const lastCandle = candles[candles.length - 1];
    if (lastCandle) {
      const curY = Math.round(priceToY(lastCandle.close)) + 0.5;
      if (curY >= 0 && curY <= priceH) {
        ctx.setLineDash([4, 3]);
        ctx.strokeStyle = C.priceLine;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(0, curY);
        ctx.lineTo(chartW, curY);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.fillStyle = C.priceLineBg;
        ctx.fillRect(chartW + 1, curY - 10, PRICE_AXIS_W - 2, 20);
        ctx.fillStyle = "#fff";
        ctx.font = "11px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(formatPrice(lastCandle.close), chartW + 8, curY);
      }
    }

    // --- Right-side indicator labels (overlay) ---
    const lastGlobalIdx = candles.length - 1;
    for (const ov of overlays) {
      const vals = ov.bound(lastGlobalIdx);
      for (let j = 0; j < ov.desc.outputs.length; j++) {
        const v = vals[j];
        if (isNaN(v)) continue;
        const y = Math.round(priceToY(v));
        if (y < 0 || y > priceH) continue;
        const color = LINE_COLORS[(ov.colorOffset + j) % LINE_COLORS.length];
        // Small colored tag on the price axis
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(chartW + 1, y - 8, PRICE_AXIS_W - 2, 16);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff";
        ctx.font = "10px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(formatPrice(v), chartW + 4, y);
      }
    }

    // --- Right-side indicator labels (separate panes) ---
    for (const pane of paneLayouts) {
      const { sep } = pane;
      const vals = sep.bound(lastGlobalIdx);
      for (let j = 0; j < sep.desc.outputs.length; j++) {
        const v = vals[j];
        if (isNaN(v)) continue;
        const y = Math.round(paneToY(pane, v));
        if (y < pane.top || y > pane.top + pane.height) continue;
        const color = LINE_COLORS[(sep.colorOffset + j) % LINE_COLORS.length];
        ctx.fillStyle = color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(chartW + 1, y - 8, PRICE_AXIS_W - 2, 16);
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#fff";
        ctx.font = "10px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(formatNum(v), chartW + 4, y);
      }
    }

    // --- Crosshair ---
    if (mouse && mouse.x < chartW && mouse.y < totalH) {
      ctx.setLineDash([4, 3]);
      ctx.strokeStyle = C.crosshair;
      ctx.lineWidth = 0.5;
      ctx.beginPath();
      ctx.moveTo(0, mouse.y + 0.5);
      ctx.lineTo(chartW, mouse.y + 0.5);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(mouse.x + 0.5, 0);
      ctx.lineTo(mouse.x + 0.5, totalH);
      ctx.stroke();
      ctx.setLineDash([]);

      // Price at cursor (only in price area)
      if (mouse.y <= priceH) {
        const cursorPrice = pLow + ((priceH - mouse.y) / priceH) * (pHigh - pLow);
        ctx.fillStyle = "#363a45";
        ctx.fillRect(chartW + 1, mouse.y - 10, PRICE_AXIS_W - 2, 20);
        ctx.fillStyle = C.textStrong;
        ctx.font = "11px monospace";
        ctx.textAlign = "left";
        ctx.textBaseline = "middle";
        ctx.fillText(formatPrice(cursorPrice), chartW + 8, mouse.y);
      }

      // Value at cursor — find which pane the mouse is in
      for (const pane of paneLayouts) {
        if (mouse.y > pane.top && mouse.y <= pane.top + pane.height) {
          const cursorVal = pane.min + ((pane.top + pane.height - mouse.y) / pane.height) * (pane.max - pane.min);
          ctx.fillStyle = "#363a45";
          ctx.fillRect(chartW + 1, mouse.y - 10, PRICE_AXIS_W - 2, 20);
          ctx.fillStyle = C.textStrong;
          ctx.font = "10px monospace";
          ctx.textAlign = "left";
          ctx.textBaseline = "middle";
          ctx.fillText(formatNum(cursorVal), chartW + 4, mouse.y);
          break;
        }
      }

      // Date at cursor
      const barIdx = Math.floor(mouse.x / barWidth);
      if (barIdx >= 0 && barIdx < visible.length) {
        const dateLabel = formatDate(visible[barIdx].time, true);
        const dtw = ctx.measureText(dateLabel).width;
        ctx.fillStyle = "#363a45";
        ctx.fillRect(mouse.x - dtw / 2 - 4, totalH + 1, dtw + 8, TIME_AXIS_H - 2);
        ctx.fillStyle = C.textStrong;
        ctx.font = "11px monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "top";
        ctx.fillText(dateLabel, mouse.x, totalH + 6);
      }
    }

    // --- OHLCV + indicator legend ---
    const infoIdx = hoveredGlobalIdx >= 0 ? hoveredGlobalIdx : candles.length - 1;
    const infoCandle = candles[infoIdx];
    if (infoCandle) {
      const isUp = infoCandle.close >= infoCandle.open;
      const valColor = isUp ? C.upBody : C.downBody;
      ctx.textAlign = "left";
      ctx.textBaseline = "top";

      let x = 12;
      const y = 12;
      const lineH = 16;

      // Symbol
      ctx.font = "bold 14px monospace";
      if (symbol) {
        ctx.fillStyle = C.textStrong;
        ctx.fillText(symbol, x, y);
        x += ctx.measureText(symbol).width + 16;
      }

      // OHLCV
      ctx.font = "12px monospace";
      const ohlcv = [
        { l: "O", v: formatPrice(infoCandle.open) },
        { l: "H", v: formatPrice(infoCandle.high) },
        { l: "L", v: formatPrice(infoCandle.low) },
        { l: "C", v: formatPrice(infoCandle.close) },
        { l: "Vol", v: formatVolume(infoCandle.volume) },
      ];
      for (const item of ohlcv) {
        ctx.fillStyle = C.text;
        ctx.fillText(item.l + " ", x, y + 2);
        x += ctx.measureText(item.l + " ").width;
        ctx.fillStyle = valColor;
        ctx.fillText(item.v, x, y + 2);
        x += ctx.measureText(item.v).width + 10;
      }

      // Date on second line when hovering
      let legendY = y + lineH;
      if (hoveredCandle) {
        ctx.fillStyle = C.text;
        ctx.font = "11px monospace";
        ctx.fillText(formatFullDate(hoveredCandle.time), 12, legendY);
        legendY += lineH;
      }

      // Overlay indicator values
      ctx.font = "11px monospace";
      for (const ov of overlays) {
        let lx = 12;
        const vals = ov.bound(infoIdx);
        ctx.fillStyle = C.text;
        ctx.fillText(ov.desc.name + "  ", lx, legendY);
        lx += ctx.measureText(ov.desc.name + "  ").width;
        // Meta stats (e.g. R², growth rate)
        if (ov.bound.meta) {
          for (const [k, v] of Object.entries(ov.bound.meta)) {
            const tag = `${k}=${v} `;
            ctx.fillStyle = "#ffca28";
            ctx.fillText(tag, lx, legendY);
            lx += ctx.measureText(tag).width;
          }
        }
        for (let j = 0; j < ov.desc.outputs.length; j++) {
          const color = LINE_COLORS[(ov.colorOffset + j) % LINE_COLORS.length];
          const v = vals[j];
          const label = ov.desc.outputs[j] + " ";
          ctx.fillStyle = C.text;
          ctx.fillText(label, lx, legendY);
          lx += ctx.measureText(label).width;
          ctx.fillStyle = color;
          ctx.fillText(isNaN(v) ? "—" : formatPrice(v), lx, legendY);
          lx += ctx.measureText(isNaN(v) ? "—" : formatPrice(v)).width + 10;
        }
        legendY += lineH;
      }

      // Separate pane legends (each drawn at the top of its own pane)
      for (const pane of paneLayouts) {
        const { sep } = pane;
        let lx = 12;
        const ly = pane.top + 4;
        const vals = sep.bound(infoIdx);
        ctx.font = "11px monospace";
        ctx.fillStyle = C.text;
        ctx.fillText(sep.desc.name + "  ", lx, ly);
        lx += ctx.measureText(sep.desc.name + "  ").width;
        // Meta stats
        if (sep.bound.meta) {
          for (const [k, v] of Object.entries(sep.bound.meta)) {
            const tag = `${k}=${v} `;
            ctx.fillStyle = "#ffca28";
            ctx.fillText(tag, lx, ly);
            lx += ctx.measureText(tag).width;
          }
        }
        for (let j = 0; j < sep.desc.outputs.length; j++) {
          const color = LINE_COLORS[(sep.colorOffset + j) % LINE_COLORS.length];
          const v = vals[j];
          const label = sep.desc.outputs[j] + " ";
          ctx.fillStyle = C.text;
          ctx.fillText(label, lx, ly);
          lx += ctx.measureText(label).width;
          ctx.fillStyle = color;
          ctx.fillText(isNaN(v) ? "—" : formatNum(v), lx, ly);
          lx += ctx.measureText(isNaN(v) ? "—" : formatNum(v)).width + 10;
        }
      }
    }
  }, [visible, dims, barWidth, mouse, priceToY, volumeToH, barX,
    chartW, totalH, mainH, priceH, volumeH, pLow, pHigh,
    candles, symbol, hoveredCandle, hoveredGlobalIdx,
    overlays, separates, hasSeparate, startIdx, boundIndicators, paneLayouts]);

  // ---------------------------------------------------------------------------
  // Event handlers
  // ---------------------------------------------------------------------------
  const handleWheel = useCallback(
    (e: React.WheelEvent) => {
      e.preventDefault();
      const zoomFactor = e.deltaY > 0 ? 0.9 : 1.1;
      setBarWidth((bw) => Math.min(MAX_BAR_W, Math.max(MIN_BAR_W, bw * zoomFactor)));
    },
    [],
  );

  const handleMouseDown = useCallback(
    (e: React.MouseEvent) => {
      setDragging(true);
      dragStartRef.current = { x: e.clientX, offset };
    },
    [offset],
  );

  const handleMouseMove = useCallback(
    (e: React.MouseEvent) => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (!rect) return;
      setMouse({ x: e.clientX - rect.left, y: e.clientY - rect.top });
      if (dragging && dragStartRef.current) {
        const dx = e.clientX - dragStartRef.current.x;
        const barsMoved = Math.round(dx / barWidth);
        setOffset(Math.max(0, Math.min(candles.length - 10, dragStartRef.current.offset + barsMoved)));
      }
    },
    [dragging, barWidth, candles.length],
  );

  const handleMouseUp = useCallback(() => {
    setDragging(false);
    dragStartRef.current = null;
  }, []);

  const handleMouseLeave = useCallback(() => {
    setMouse(null);
    setDragging(false);
    dragStartRef.current = null;
  }, []);

  return (
    <div ref={containerRef} style={{ width: "100%", height: "100%", cursor: dragging ? "grabbing" : "crosshair" }}>
      <canvas
        ref={canvasRef}
        style={{ width: dims.w, height: dims.h, display: "block" }}
        onWheel={handleWheel}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseLeave}
      />
    </div>
  );
}
