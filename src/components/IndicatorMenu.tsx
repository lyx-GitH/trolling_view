import { useState, useRef, useEffect } from "react";
import {
  IndicatorConfig,
  IndicatorTemplate,
  INDICATOR_TEMPLATES,
  configKey,
} from "@/core/indicator-registry";

interface Props {
  configs: IndicatorConfig[];
  onAdd: (cfg: IndicatorConfig) => void;
  onRemove: (key: string) => void;
}

export default function IndicatorMenu({ configs, onAdd, onRemove }: Props) {
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<IndicatorTemplate | null>(null);
  const [params, setParams] = useState<number[]>([]);
  const menuRef = useRef<HTMLDivElement>(null);

  // Close on outside click
  useEffect(() => {
    if (!open) return;
    const handler = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
        setEditing(null);
      }
    };
    document.addEventListener("mousedown", handler);
    return () => document.removeEventListener("mousedown", handler);
  }, [open]);

  const handleSelect = (tmpl: IndicatorTemplate) => {
    setEditing(tmpl);
    setParams([...tmpl.defaults]);
  };

  const handleAdd = () => {
    if (!editing) return;
    onAdd({ type: editing.type, params });
    setEditing(null);
    setOpen(false);
  };

  return (
    <div ref={menuRef} style={{ position: "relative" }}>
      <button
        onClick={() => setOpen(!open)}
        style={{
          background: "transparent",
          color: "#787b86",
          border: "1px solid #2a2e39",
          borderRadius: 4,
          padding: "4px 10px",
          fontFamily: "monospace",
          fontSize: 12,
          cursor: "pointer",
        }}
      >
        Indicators
      </button>

      {open && (
        <div style={{
          position: "absolute",
          top: "100%",
          left: 0,
          marginTop: 4,
          background: "#1e222d",
          border: "1px solid #2a2e39",
          borderRadius: 6,
          minWidth: 260,
          zIndex: 100,
          boxShadow: "0 4px 12px rgba(0,0,0,0.5)",
        }}>
          {/* Active indicators */}
          {configs.length > 0 && (
            <div style={{ borderBottom: "1px solid #2a2e39" }}>
              <div style={{ padding: "6px 12px", fontSize: 10, color: "#787b86", fontFamily: "monospace" }}>
                ACTIVE
              </div>
              {configs.map((cfg) => {
                const key = configKey(cfg);
                return (
                  <div
                    key={key}
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "6px 12px",
                      fontFamily: "monospace",
                      fontSize: 12,
                      color: "#d1d4dc",
                    }}
                  >
                    <span>{cfg.type.toUpperCase()}({cfg.params.join(", ")})</span>
                    <button
                      onClick={() => onRemove(key)}
                      style={{
                        background: "transparent",
                        border: "none",
                        color: "#ef5350",
                        cursor: "pointer",
                        fontFamily: "monospace",
                        fontSize: 12,
                        padding: "0 4px",
                      }}
                    >
                      x
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Add new */}
          {!editing ? (
            <div>
              <div style={{ padding: "6px 12px", fontSize: 10, color: "#787b86", fontFamily: "monospace" }}>
                ADD INDICATOR
              </div>
              {INDICATOR_TEMPLATES.map((tmpl) => (
                <div
                  key={tmpl.type}
                  onClick={() => handleSelect(tmpl)}
                  style={{
                    padding: "8px 12px",
                    fontFamily: "monospace",
                    fontSize: 12,
                    color: "#d1d4dc",
                    cursor: "pointer",
                  }}
                  onMouseEnter={(e) => e.currentTarget.style.background = "#2a2e39"}
                  onMouseLeave={(e) => e.currentTarget.style.background = "transparent"}
                >
                  {tmpl.label}
                </div>
              ))}
            </div>
          ) : (
            <div style={{ padding: "8px 12px" }}>
              <div style={{ fontFamily: "monospace", fontSize: 12, color: "#d1d4dc", marginBottom: 8 }}>
                {editing.label}
              </div>
              {editing.paramNames.map((name, i) => (
                <div key={name} style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 6 }}>
                  <label style={{ fontFamily: "monospace", fontSize: 11, color: "#787b86", width: 60 }}>
                    {name}
                  </label>
                  <input
                    type="number"
                    value={params[i]}
                    onChange={(e) => {
                      const next = [...params];
                      next[i] = Number(e.target.value);
                      setParams(next);
                    }}
                    style={{
                      background: "#131722",
                      color: "#d1d4dc",
                      border: "1px solid #2a2e39",
                      borderRadius: 4,
                      padding: "3px 6px",
                      fontFamily: "monospace",
                      fontSize: 12,
                      width: 60,
                      outline: "none",
                    }}
                  />
                </div>
              ))}
              <div style={{ display: "flex", gap: 6, marginTop: 8 }}>
                <button
                  onClick={handleAdd}
                  style={{
                    background: "#2962ff",
                    color: "#fff",
                    border: "none",
                    borderRadius: 4,
                    padding: "4px 12px",
                    fontFamily: "monospace",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  Add
                </button>
                <button
                  onClick={() => setEditing(null)}
                  style={{
                    background: "transparent",
                    color: "#787b86",
                    border: "1px solid #2a2e39",
                    borderRadius: 4,
                    padding: "4px 12px",
                    fontFamily: "monospace",
                    fontSize: 11,
                    cursor: "pointer",
                  }}
                >
                  Back
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
