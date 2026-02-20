"use client";

import { useRef, useState } from "react";
import ReactMarkdown from "react-markdown";
import remarkGfm from "remark-gfm";
import rehypeHighlight from "rehype-highlight";
import { Copy, Download, CheckCheck } from "lucide-react";

interface DocsPanelProps {
  docs: string;
  isLoading: boolean;
}

export function DocsPanel({ docs, isLoading }: DocsPanelProps) {
  const [copied, setCopied] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);

  const handleCopy = async () => {
    await navigator.clipboard.writeText(docs);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = () => {
    const blob = new Blob([docs], { type: "text/markdown" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "documentation.md";
    a.click();
    URL.revokeObjectURL(url);
  };

  const wordCount = docs.split(/\s+/).filter(Boolean).length;
  const readMins = Math.max(1, Math.ceil(wordCount / 200));

  return (
    <div className="flex flex-col h-full" style={{ background: "var(--bg-base)", padding: "16px", gap: "12px" }}>
      {/* ── Toolbar card ── */}
      <div
        className="flex items-center justify-between shrink-0"
        style={{
          background: "var(--bg-panel)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "10px 16px",
          height: "52px",
        }}
      >
        <div className="flex items-center gap-3">
          <span
            style={{
              color: "var(--text-pri)",
              fontSize: "0.82rem",
              fontWeight: 700,
              letterSpacing: "-0.02em",
            }}
          >
            Output
          </span>
          {docs && !isLoading && (
            <>
              <span style={{ color: "var(--border-mid)" }}>·</span>
              <span className="chip chip-zinc">{readMins} min read</span>
              <span className="chip chip-cool">{wordCount.toLocaleString()} words</span>
            </>
          )}
        </div>

        {docs && !isLoading && (
          <div className="flex items-center gap-2">
            <button
              onClick={handleCopy}
              className="flex items-center gap-1.5 transition-all duration-150"
              style={{
                color: copied ? "var(--chip-sage-text)" : "var(--text-muted)",
                fontSize: "0.72rem",
                letterSpacing: "0.03em",
                background: copied ? "var(--chip-sage)" : "var(--bg-elevated)",
                border: `1px solid ${copied ? "rgba(122,171,138,0.25)" : "var(--border)"}`,
                borderRadius: "var(--radius-pill)",
                cursor: "pointer",
                padding: "5px 11px",
                transition: "all 0.15s",
              }}
              onMouseEnter={(e) => { if (!copied) { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-pri)"; el.style.borderColor = "var(--border-mid)"; } }}
              onMouseLeave={(e) => { if (!copied) { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-muted)"; el.style.borderColor = "var(--border)"; } }}
            >
              {copied ? <CheckCheck size={11} /> : <Copy size={11} />}
              {copied ? "Copied!" : "Copy"}
            </button>

            <button
              onClick={handleDownload}
              className="flex items-center gap-1.5 transition-all duration-150"
              style={{
                color: "var(--text-muted)",
                fontSize: "0.72rem",
                letterSpacing: "0.03em",
                background: "var(--bg-elevated)",
                border: "1px solid var(--border)",
                borderRadius: "var(--radius-pill)",
                cursor: "pointer",
                padding: "5px 11px",
              }}
              onMouseEnter={(e) => { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-pri)"; el.style.borderColor = "var(--border-mid)"; }}
              onMouseLeave={(e) => { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-muted)"; el.style.borderColor = "var(--border)"; }}
            >
              <Download size={11} />
              Download .md
            </button>
          </div>
        )}
      </div>

      {/* ── Content area ── */}
      <div
        className="flex-1 overflow-y-auto"
        ref={contentRef}
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
        }}
      >
        {/* Loading */}
        {isLoading && !docs && (
          <div className="flex flex-col items-center justify-center h-full gap-5"
            style={{ animation: "fade-in 0.3s ease both", minHeight: "300px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                border: "2px solid var(--border-mid)",
                borderTopColor: "var(--text-sec)",
                borderRadius: "50%",
                animation: "spin 0.85s linear infinite",
              }}
            />
            <div className="text-center">
              <p style={{ color: "var(--text-pri)", fontSize: "0.875rem", fontWeight: 600, letterSpacing: "-0.02em" }}>
                Generating documentation
              </p>
              <p style={{ color: "var(--text-muted)", fontSize: "0.72rem", marginTop: "6px" }}>
                Parsing AST · Compressing · Calling LLM
              </p>
            </div>
            <div className="flex gap-1.5 mt-2">
              {[0, 1, 2].map((i) => (
                <span
                  key={i}
                  style={{
                    width: "6px",
                    height: "6px",
                    borderRadius: "50%",
                    background: "var(--border-bright)",
                    animation: `pulse-dot 1.2s ease-in-out ${i * 0.2}s infinite`,
                    display: "inline-block",
                  }}
                />
              ))}
            </div>
          </div>
        )}

        {/* Placeholder (no docs, no loading) */}
        {!isLoading && !docs && (
          <div className="flex flex-col items-center justify-center h-full gap-3" style={{ minHeight: "300px", animation: "fade-in 0.3s ease both" }}>
            <span style={{ fontSize: "2rem", opacity: 0.15 }}>&#x7B; &#x7D;</span>
            <p style={{ color: "var(--text-dim)", fontSize: "0.8rem" }}>Documentation will appear here</p>
          </div>
        )}

        {/* Docs output */}
        {docs && (
          <div
            className="prose-dark"
            style={{
              maxWidth: "820px",
              margin: "0 auto",
              padding: "2.5rem 3rem 4rem",
              fontSize: "0.875rem",
              animation: "fade-in-up 0.4s ease both",
            }}
          >
            <ReactMarkdown remarkPlugins={[remarkGfm]} rehypePlugins={[rehypeHighlight]}>
              {docs}
            </ReactMarkdown>

            {/* End marker */}
            <div
              className="flex items-center gap-3 mt-12 pt-5 border-t"
              style={{ borderColor: "var(--border)" }}
            >
              <span className="chip chip-zinc">End of document</span>
              <button
                onClick={() => contentRef.current?.scrollTo({ top: 0, behavior: "smooth" })}
                className="flex items-center gap-1.5 transition-all duration-150"
                style={{
                  color: "var(--text-muted)",
                  fontSize: "0.71rem",
                  background: "var(--bg-elevated)",
                  border: "1px solid var(--border)",
                  borderRadius: "var(--radius-pill)",
                  cursor: "pointer",
                  padding: "5px 11px",
                  marginLeft: "auto",
                }}
                onMouseEnter={(e) => { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-pri)"; el.style.borderColor = "var(--border-mid)"; }}
                onMouseLeave={(e) => { const el = e.currentTarget as HTMLButtonElement; el.style.color = "var(--text-muted)"; el.style.borderColor = "var(--border)"; }}
              >
                ↑ Back to top
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
