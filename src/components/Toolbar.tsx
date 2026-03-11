import { useState, useCallback, useEffect } from "react";
import { Timeframe, formatSymbolId, parseSymbolId } from "@/core/types";

const TIMEFRAMES: Timeframe[] = ["1m", "5m", "15m", "30m", "1h", "4h", "1D", "1W", "1M"];

interface Props {
  symbol: string;
  timeframe: Timeframe;
  lastPoll: number | null;
  onSymbolChange: (symbol: string) => void;
  onTimeframeChange: (tf: Timeframe) => void;
  children?: React.ReactNode;
}

export default function Toolbar({ symbol, timeframe, lastPoll, onSymbolChange, onTimeframeChange, children }: Props) {
  const [input, setInput] = useState(symbol);
  const [error, setError] = useState(false);

  const submit = useCallback(() => {
    const raw = input.trim().toUpperCase();
    try {
      // Validate format
      const parsed = parseSymbolId(raw);
      setError(false);
      onSymbolChange(formatSymbolId(parsed));
    } catch {
      // If no source prefix, default to YAHOO
      if (raw && !raw.includes(":")) {
        setError(false);
        onSymbolChange(`YAHOO:${raw}`);
        setInput(`YAHOO:${raw}`);
      } else {
        setError(true);
      }
    }
  }, [input, onSymbolChange]);

  return (
    <div style={{
      display: "flex",
      alignItems: "center",
      gap: 8,
      padding: "6px 12px",
      background: "#1e222d",
      borderBottom: "1px solid #2a2e39",
      flexShrink: 0,
    }}>
      {/* Symbol input */}
      <input
        value={input}
        onChange={(e) => { setInput(e.target.value); setError(false); }}
        onKeyDown={(e) => e.key === "Enter" && submit()}
        onBlur={submit}
        spellCheck={false}
        style={{
          background: error ? "#2a1a1a" : "#131722",
          color: "#d1d4dc",
          border: `1px solid ${error ? "#ef5350" : "#2a2e39"}`,
          borderRadius: 4,
          padding: "4px 8px",
          fontFamily: "monospace",
          fontSize: 14,
          fontWeight: "bold",
          width: 180,
          outline: "none",
        }}
      />

      {/* Timeframe buttons */}
      <div style={{ display: "flex", gap: 2 }}>
        {TIMEFRAMES.map((tf) => (
          <button
            key={tf}
            onClick={() => onTimeframeChange(tf)}
            style={{
              background: tf === timeframe ? "#2962ff" : "transparent",
              color: tf === timeframe ? "#fff" : "#787b86",
              border: "none",
              borderRadius: 4,
              padding: "4px 8px",
              fontFamily: "monospace",
              fontSize: 12,
              cursor: "pointer",
            }}
          >
            {tf}
          </button>
        ))}
      </div>

      {/* Extra controls (indicator menu, etc.) */}
      {children}

      {/* Live poll indicator */}
      <div style={{ marginLeft: "auto" }}>
        <LiveIndicator lastPoll={lastPoll} />
      </div>
    </div>
  );
}

function LiveIndicator({ lastPoll }: { lastPoll: number | null }) {
  const [ago, setAgo] = useState("");
  const [flash, setFlash] = useState(false);

  // Flash green on each new poll
  useEffect(() => {
    if (lastPoll == null) return;
    setFlash(true);
    const t = setTimeout(() => setFlash(false), 600);
    return () => clearTimeout(t);
  }, [lastPoll]);

  // Update "X s ago" every second
  useEffect(() => {
    const tick = () => {
      if (lastPoll == null) { setAgo(""); return; }
      const s = Math.floor((Date.now() - lastPoll) / 1000);
      setAgo(`${s}s ago`);
    };
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [lastPoll]);

  if (lastPoll == null) return null;

  return (
    <div style={{ display: "flex", alignItems: "center", gap: 6, fontFamily: "monospace", fontSize: 11 }}>
      <div style={{
        width: 7,
        height: 7,
        borderRadius: "50%",
        background: flash ? "#26a69a" : "#787b86",
        transition: "background 0.3s",
      }} />
      <span style={{ color: "#787b86" }}>Live {ago}</span>
    </div>
  );
}
