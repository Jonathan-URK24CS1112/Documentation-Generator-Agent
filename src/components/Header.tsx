"use client";

import { RotateCcw } from "lucide-react";

interface HeaderProps {
  onReset: () => void;
  hasContent: boolean;
}

export function Header({ onReset, hasContent }: HeaderProps) {
  return (
    <header
      className="flex items-center justify-between px-5 border-b relative z-10 shrink-0"
      style={{
        height: "56px",
        background: "var(--bg-panel)",
        borderColor: "var(--border)",
      }}
    >
      {/* Wordmark */}
      <div className="flex items-center gap-3">
        {/* Logo mark */}
        <div
          className="flex items-center justify-center"
          style={{
            width: "28px",
            height: "28px",
            background: "var(--bg-elevated)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-mid)",
            flexShrink: 0,
          }}
        >
          <span style={{ fontSize: "0.72rem", fontWeight: 800, color: "var(--text-pri)", letterSpacing: "-0.05em" }}>D</span>
        </div>
        <span
          style={{
            color: "var(--text-pri)",
            fontSize: "0.9rem",
            fontWeight: 700,
            letterSpacing: "-0.03em",
          }}
        >
          Docsmith
        </span>
        {/* Beta chip */}
        <span className="chip chip-zinc" style={{ marginLeft: "2px" }}>beta</span>
      </div>

      {/* Right */}
      <div className="flex items-center gap-2">
        {/* Status indicator */}
        <div
          className="flex items-center gap-2 px-3 py-1.5"
          style={{
            background: "var(--bg-elevated)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-pill)",
          }}
        >
          <span
            style={{
              width: "6px",
              height: "6px",
              borderRadius: "50%",
              background: "var(--chip-sage-text)",
              animation: "pulse-dot 2s ease-in-out infinite",
              display: "inline-block",
            }}
          />
          <span style={{ color: "var(--text-muted)", fontSize: "0.68rem", letterSpacing: "0.05em" }}>Groq · llama-3.3-70b</span>
        </div>

        {hasContent && (
          <button
            onClick={onReset}
            className="flex items-center gap-1.5 transition-all duration-150"
            style={{
              color: "var(--text-muted)",
              fontSize: "0.72rem",
              letterSpacing: "0.04em",
              background: "var(--bg-elevated)",
              border: "1px solid var(--border)",
              borderRadius: "var(--radius-pill)",
              cursor: "pointer",
              padding: "6px 12px",
            }}
            onMouseEnter={(e) => {
              const el = e.currentTarget as HTMLButtonElement;
              el.style.color = "var(--text-pri)";
              el.style.borderColor = "var(--border-mid)";
            }}
            onMouseLeave={(e) => {
              const el = e.currentTarget as HTMLButtonElement;
              el.style.color = "var(--text-muted)";
              el.style.borderColor = "var(--border)";
            }}
          >
            <RotateCcw size={10} />
            Reset
          </button>
        )}
      </div>
    </header>
  );
}
