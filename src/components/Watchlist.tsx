import { useEffect, useState, useRef, useCallback } from "react";
import { Timeframe, parseSymbolId } from "@/core/types";
import { cacheGet } from "@/core/cache";

interface WatchlistItem {
  symbol: string;    // "YAHOO:NVDA"
  lastPrice: number | null;
  prevClose: number | null;
}

interface Props {
  symbols: string[];
  activeSymbol: string;
  timeframe: Timeframe;
  onSelect: (symbol: string) => void;
  onRemove: (symbol: string) => void;
  onReorder: (symbols: string[]) => void;
}

function formatPrice(p: number): string {
  if (p >= 1000) return p.toFixed(1);
  if (p >= 1) return p.toFixed(2);
  return p.toFixed(4);
}

export default function Watchlist({ symbols, activeSymbol, timeframe, onSelect, onRemove, onReorder }: Props) {
  const [items, setItems] = useState<Map<string, WatchlistItem>>(new Map());
  const [dragIdx, setDragIdx] = useState<number | null>(null);
  const [overIdx, setOverIdx] = useState<number | null>(null);
  const [hovered, setHovered] = useState<string | null>(null);
  const dragRef = useRef<{ startIdx: number } | null>(null);

  // Poll latest prices for all watchlist symbols
  useEffect(() => {
    const update = () => {
      const next = new Map<string, WatchlistItem>();
      for (const sym of symbols) {
        const cached = cacheGet(sym, timeframe);
        if (cached && cached.length > 0) {
          const last = cached[cached.length - 1];
          const prev = cached.length >= 2 ? cached[cached.length - 2] : null;
          next.set(sym, {
            symbol: sym,
            lastPrice: last.close,
            prevClose: prev ? prev.close : null,
          });
        } else {
          next.set(sym, { symbol: sym, lastPrice: null, prevClose: null });
        }
      }
      setItems(next);
    };

    update();
    const id = setInterval(update, 2000);
    return () => clearInterval(id);
  }, [symbols, timeframe]);

  const handleDragStart = useCallback((e: React.DragEvent, idx: number) => {
    dragRef.current = { startIdx: idx };
    setDragIdx(idx);
    e.dataTransfer.effectAllowed = "move";
    // Transparent drag image
    const img = new Image();
    img.src = "data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7";
    e.dataTransfer.setDragImage(img, 0, 0);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent, idx: number) => {
    e.preventDefault();
    e.dataTransfer.dropEffect = "move";
    setOverIdx(idx);
  }, []);

  const handleDrop = useCallback((e: React.DragEvent, dropIdx: number) => {
    e.preventDefault();
    if (dragRef.current == null) return;
    const fromIdx = dragRef.current.startIdx;
    if (fromIdx !== dropIdx) {
      const next = [...symbols];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(dropIdx, 0, moved);
      onReorder(next);
    }
    setDragIdx(null);
    setOverIdx(null);
    dragRef.current = null;
  }, [symbols, onReorder]);

  const handleDragEnd = useCallback(() => {
    setDragIdx(null);
    setOverIdx(null);
    dragRef.current = null;
  }, []);

  return (
    <div style={{
      width: 200,
      background: "#1e222d",
      borderRight: "1px solid #2a2e39",
      display: "flex",
      flexDirection: "column",
      flexShrink: 0,
      overflow: "hidden",
    }}>
      <div style={{
        padding: "8px 12px",
        fontSize: 12,
        fontFamily: "monospace",
        color: "#787b86",
        borderBottom: "1px solid #2a2e39",
        fontWeight: "bold",
      }}>
        WATCHLIST
      </div>
      <div style={{ flex: 1, overflowY: "auto" }}>
        {symbols.map((sym, idx) => {
          const item = items.get(sym);
          const isActive = sym === activeSymbol;
          const change = item?.lastPrice && item?.prevClose
            ? ((item.lastPrice - item.prevClose) / item.prevClose) * 100
            : null;
          const isUp = change != null && change >= 0;
          const isDragging = dragIdx === idx;
          const isOver = overIdx === idx && dragIdx !== idx;
          const isHovered = hovered === sym;

          return (
            <div
              key={sym}
              draggable
              onDragStart={(e) => handleDragStart(e, idx)}
              onDragOver={(e) => handleDragOver(e, idx)}
              onDrop={(e) => handleDrop(e, idx)}
              onDragEnd={handleDragEnd}
              onClick={() => onSelect(sym)}
              onMouseEnter={() => setHovered(sym)}
              onMouseLeave={() => setHovered(null)}
              style={{
                padding: "6px 8px 6px 12px",
                cursor: "grab",
                background: isActive ? "#2a2e39" : isHovered ? "#232732" : "transparent",
                borderLeft: isActive ? "2px solid #2962ff" : "2px solid transparent",
                borderTop: isOver ? "2px solid #2962ff" : "2px solid transparent",
                opacity: isDragging ? 0.4 : 1,
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                fontFamily: "monospace",
                fontSize: 12,
                transition: "border-top 0.1s",
              }}
            >
              <div style={{ display: "flex", flexDirection: "column", gap: 2, minWidth: 0 }}>
                <span style={{ color: "#d1d4dc", fontWeight: "bold", fontSize: 12 }}>
                  {parseSymbolId(sym).ticker}
                </span>
                <span style={{ color: "#787b86", fontSize: 10 }}>
                  {parseSymbolId(sym).source}
                </span>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
                <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-end", gap: 2 }}>
                  <span style={{ color: "#d1d4dc", fontSize: 12 }}>
                    {item?.lastPrice != null ? formatPrice(item.lastPrice) : "—"}
                  </span>
                  {change != null && (
                    <span style={{ color: isUp ? "#26a69a" : "#ef5350", fontSize: 10 }}>
                      {isUp ? "+" : ""}{change.toFixed(2)}%
                    </span>
                  )}
                </div>
                {/* Delete button — visible on hover */}
                <button
                  onClick={(e) => { e.stopPropagation(); onRemove(sym); }}
                  title="Remove"
                  style={{
                    background: "none",
                    border: "none",
                    color: "#787b86",
                    cursor: "pointer",
                    padding: "2px 4px",
                    fontSize: 14,
                    lineHeight: 1,
                    borderRadius: 3,
                    visibility: isHovered ? "visible" : "hidden",
                  }}
                  onMouseEnter={(e) => { e.currentTarget.style.color = "#ef5350"; e.currentTarget.style.background = "#2a2e39"; }}
                  onMouseLeave={(e) => { e.currentTarget.style.color = "#787b86"; e.currentTarget.style.background = "none"; }}
                >
                  ×
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
