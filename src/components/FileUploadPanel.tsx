"use client";

import { useCallback, useRef } from "react";
import { useDropzone } from "react-dropzone";
import { UploadCloud, X, FileCode, AlertCircle, Loader2, ArrowRight, Braces, Cpu, Layers } from "lucide-react";
import { UploadedFile } from "@/types";

const ACCEPTED_EXTENSIONS: Record<string, string> = {
  ".py": "Python", ".js": "JavaScript", ".jsx": "JavaScript",
  ".ts": "TypeScript", ".tsx": "TypeScript", ".go": "Go",
  ".rs": "Rust", ".java": "Java", ".rb": "Ruby", ".php": "PHP",
  ".cs": "C#", ".cpp": "C++", ".c": "C", ".swift": "Swift",
  ".kt": "Kotlin", ".json": "JSON", ".yaml": "YAML",
  ".yml": "YAML", ".toml": "TOML", ".md": "Markdown",
};

function getLang(filename: string): string {
  const ext = "." + filename.split(".").pop()?.toLowerCase();
  return ACCEPTED_EXTENSIONS[ext] ?? "Text";
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

interface FileUploadPanelProps {
  files: UploadedFile[];
  onFilesChange: (files: UploadedFile[]) => void;
  onGenerate: () => void;
  isGenerating: boolean;
  error: string | null;
  compact: boolean;
}

export function FileUploadPanel({
  files,
  onFilesChange,
  onGenerate,
  isGenerating,
  error,
  compact,
}: FileUploadPanelProps) {
  const idCounter = useRef(0);

  const onDrop = useCallback(
    (accepted: File[]) => {
      const newFiles: UploadedFile[] = accepted.map((file) => ({
        file,
        id: String(idCounter.current++),
        name: file.name,
        size: file.size,
        lang: getLang(file.name),
      }));
      onFilesChange([...files, ...newFiles]);
    },
    [files, onFilesChange]
  );

  const { getRootProps, getInputProps, isDragActive } = useDropzone({
    onDrop,
    multiple: true,
    noClick: false,
  });

  const removeFile = (id: string) => {
    onFilesChange(files.filter((f) => f.id !== id));
  };

  const canGenerate = files.length > 0 && !isGenerating;

  /* ── COMPACT mode (after first generation) ── */
  if (compact) {
    return (
      <div className="flex flex-col h-full" style={{ background: "var(--bg-base)", padding: "12px", gap: "10px" }}>
        {/* Compact dropzone */}
        <div
          {...getRootProps()}
          className="flex items-center gap-2.5 cursor-pointer transition-all duration-150"
          style={{
            background: isDragActive ? "var(--bg-elevated)" : "var(--bg-surface)",
            border: `1px dashed ${isDragActive ? "var(--border-bright)" : "var(--border-mid)"}`,
            borderRadius: "var(--radius-md)",
            padding: "10px 14px",
          }}
        >
          <input {...getInputProps()} />
          <UploadCloud size={13} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
          <span style={{ color: "var(--text-muted)", fontSize: "0.75rem" }}>
            {isDragActive ? "Drop files…" : "Add more files"}
          </span>
        </div>

        {/* File list card */}
        <div
          className="flex-1 overflow-y-auto"
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-md)",
            padding: "6px",
          }}
        >
          {files.length === 0 && (
            <p style={{ color: "var(--text-muted)", fontSize: "0.73rem", padding: "10px 12px" }}>No files added yet.</p>
          )}
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center gap-2 group px-2.5 py-2 rounded transition-colors duration-100"
              style={{ borderRadius: "var(--radius-sm)" }}
              onMouseEnter={(e) => (e.currentTarget as HTMLDivElement).style.background = "var(--bg-hover)"}
              onMouseLeave={(e) => (e.currentTarget as HTMLDivElement).style.background = "transparent"}
            >
              <FileCode size={11} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
              <span className="flex-1 truncate" style={{ color: "var(--text-sec)", fontSize: "0.75rem" }}>{f.name}</span>
              <span className="chip chip-zinc">{f.lang}</span>
              <button
                onClick={() => removeFile(f.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", padding: "2px", lineHeight: 1 }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.color = "var(--text-pri)")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.color = "var(--text-muted)")}
              >
                <X size={10} />
              </button>
            </div>
          ))}
        </div>

        {error && (
          <div className="flex items-start gap-2 px-3 py-2.5"
            style={{ background: "var(--error-bg)", border: "1px solid var(--error-border)", color: "var(--error-text)", fontSize: "0.75rem", borderRadius: "var(--radius-md)" }}>
            <AlertCircle size={12} className="mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {/* Generate button */}
        <button
          onClick={onGenerate}
          disabled={!canGenerate}
          className="flex items-center justify-between transition-all duration-150"
          style={{
            background: canGenerate ? "var(--text-pri)" : "var(--bg-surface)",
            color: canGenerate ? "#111111" : "var(--text-muted)",
            border: `1px solid ${canGenerate ? "transparent" : "var(--border)"}`,
            borderRadius: "var(--radius-md)",
            padding: "10px 16px",
            cursor: canGenerate ? "pointer" : "not-allowed",
            fontSize: "0.8rem",
            fontWeight: 600,
            letterSpacing: "0.02em",
          }}
          onMouseEnter={(e) => { if (canGenerate) (e.currentTarget as HTMLButtonElement).style.background = "#e0e0e0"; }}
          onMouseLeave={(e) => { if (canGenerate) (e.currentTarget as HTMLButtonElement).style.background = "var(--text-pri)"; }}
        >
          <span>{isGenerating ? "Generating…" : "Regenerate docs"}</span>
          {!isGenerating && <ArrowRight size={13} />}
          {isGenerating && <Loader2 size={13} className="animate-spin" />}
        </button>
      </div>
    );
  }

  /* ── HERO mode (initial state) ── */
  return (
    <div
      className="flex flex-col h-full overflow-y-auto"
      style={{ background: "var(--bg-base)", padding: "16px", gap: "12px" }}
    >
      {/* ── Hero card ── */}
      <div
        style={{
          background: "var(--bg-card)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-xl)",
          padding: "28px 28px 24px",
          flexShrink: 0,
        }}
      >
        {/* Big heading */}
        <div
          style={{
            fontSize: "clamp(2.8rem, 6vw, 5.5rem)",
            fontWeight: 800,
            lineHeight: 0.9,
            letterSpacing: "-0.05em",
            color: "var(--text-pri)",
            marginBottom: "18px",
          }}
        >
          .docs
        </div>
        <p style={{ color: "var(--text-sec)", fontSize: "0.82rem", lineHeight: 1.65, maxWidth: "360px" }}>
          Upload source files and get structured technical documentation — powered by AST parsing and LLM.
        </p>

        {/* Stat chips row */}
        <div className="flex flex-wrap items-center gap-2 mt-5">
          <span className="chip chip-cool"><Braces size={10} />AST parsing</span>
          <span className="chip chip-warm"><Cpu size={10} />Groq LLM</span>
          <span className="chip chip-sage"><Layers size={10} />Semantic compression</span>
        </div>
      </div>

      {/* ── Language chips card ── */}
      <div
        style={{
          background: "var(--bg-card-alt)",
          border: "1px solid var(--border)",
          borderRadius: "var(--radius-lg)",
          padding: "14px 18px",
          flexShrink: 0,
        }}
      >
        <p style={{ color: "var(--text-muted)", fontSize: "0.67rem", letterSpacing: "0.08em", textTransform: "uppercase", marginBottom: "10px" }}>Supported languages</p>
        <div className="flex flex-wrap gap-1.5">
          {["Python", "TypeScript", "JavaScript", "Go", "Rust", "Java", "C++", "Swift", "Kotlin", "Ruby"].map((lang) => (
            <span key={lang} className="chip chip-zinc">{lang}</span>
          ))}
          <span className="chip" style={{ background: "transparent", color: "var(--text-muted)", border: "1px dashed var(--border)" }}>+more</span>
        </div>
      </div>

      {/* ── Dropzone card ── */}
      <div
        {...getRootProps()}
        className="cursor-pointer transition-all duration-200"
        style={{
          background: isDragActive ? "var(--bg-elevated)" : "var(--bg-card)",
          border: `1.5px dashed ${isDragActive ? "var(--border-bright)" : "var(--border-mid)"}`,
          borderRadius: "var(--radius-lg)",
          padding: "32px 24px",
          textAlign: "center",
          flexShrink: 0,
          boxShadow: isDragActive ? "inset 0 0 0 1px var(--bg-elevated)" : "none",
        }}
      >
        <input {...getInputProps()} />
        <div
          className="mx-auto mb-3 flex items-center justify-center"
          style={{
            width: "42px",
            height: "42px",
            background: "var(--bg-elevated)",
            borderRadius: "var(--radius-md)",
            border: "1px solid var(--border-mid)",
          }}
        >
          <UploadCloud size={18} style={{ color: isDragActive ? "var(--text-pri)" : "var(--text-sec)" }} />
        </div>
        <p style={{ color: isDragActive ? "var(--text-pri)" : "var(--text-sec)", fontSize: "0.875rem", fontWeight: 500 }}>
          {isDragActive ? "Release to add files" : "Click to browse or drag & drop"}
        </p>
        <p style={{ color: "var(--text-muted)", fontSize: "0.72rem", marginTop: "5px" }}>
          .py · .ts · .js · .go · .rs · .java and more
        </p>
      </div>

      {/* ── File list card ── */}
      {files.length > 0 && (
        <div
          style={{
            background: "var(--bg-card)",
            border: "1px solid var(--border)",
            borderRadius: "var(--radius-lg)",
            padding: "6px",
            flexShrink: 0,
          }}
        >
          <div className="px-3 pt-2 pb-1.5 flex items-center justify-between">
            <span style={{ color: "var(--text-muted)", fontSize: "0.67rem", letterSpacing: "0.08em", textTransform: "uppercase" }}>Files</span>
            <span className="chip chip-zinc">{files.length}</span>
          </div>
          {files.map((f) => (
            <div
              key={f.id}
              className="flex items-center gap-2.5 px-3 py-2 group rounded transition-colors"
              style={{ borderRadius: "var(--radius-sm)" }}
              onMouseEnter={(e) => (e.currentTarget as HTMLDivElement).style.background = "var(--bg-hover)"}
              onMouseLeave={(e) => (e.currentTarget as HTMLDivElement).style.background = "transparent"}
            >
              <FileCode size={12} style={{ color: "var(--text-muted)", flexShrink: 0 }} />
              <span className="flex-1 truncate" style={{ color: "var(--text-sec)", fontSize: "0.8rem" }}>{f.name}</span>
              <span style={{ color: "var(--text-muted)", fontSize: "0.68rem" }}>{formatBytes(f.size)}</span>
              <span className="chip chip-zinc">{f.lang}</span>
              <button
                onClick={() => removeFile(f.id)}
                className="opacity-0 group-hover:opacity-100 transition-opacity"
                style={{ color: "var(--text-muted)", background: "none", border: "none", cursor: "pointer", padding: "2px", lineHeight: 1 }}
                onMouseEnter={(e) => ((e.currentTarget as HTMLButtonElement).style.color = "var(--text-pri)")}
                onMouseLeave={(e) => ((e.currentTarget as HTMLButtonElement).style.color = "var(--text-muted)")}
              >
                <X size={11} />
              </button>
            </div>
          ))}
        </div>
      )}

      {error && (
        <div className="flex items-start gap-2 px-3 py-2.5"
          style={{ background: "var(--error-bg)", border: "1px solid var(--error-border)", color: "var(--error-text)", fontSize: "0.78rem", borderRadius: "var(--radius-md)" }}>
          <AlertCircle size={13} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* ── Generate CTA ── */}
      {files.length > 0 && (
        <button
          onClick={onGenerate}
          disabled={!canGenerate}
          className="flex items-center justify-between transition-all duration-200"
          style={{
            background: canGenerate ? "var(--text-pri)" : "var(--bg-surface)",
            color: canGenerate ? "#111111" : "var(--text-muted)",
            border: `1px solid ${canGenerate ? "transparent" : "var(--border)"}`,
            borderRadius: "var(--radius-lg)",
            padding: "14px 20px",
            cursor: canGenerate ? "pointer" : "not-allowed",
            fontSize: "0.875rem",
            fontWeight: 700,
            letterSpacing: "-0.01em",
            boxShadow: canGenerate ? "var(--shadow-md)" : "none",
          }}
          onMouseEnter={(e) => { if (canGenerate) (e.currentTarget as HTMLButtonElement).style.background = "#dcdcdc"; }}
          onMouseLeave={(e) => { if (canGenerate) (e.currentTarget as HTMLButtonElement).style.background = "var(--text-pri)"; }}
        >
          <span>{isGenerating ? "Generating documentation…" : `Generate docs · ${files.length} file${files.length !== 1 ? "s" : ""}`}</span>
          {!isGenerating && <ArrowRight size={16} />}
          {isGenerating && <Loader2 size={15} className="animate-spin" />}
        </button>
      )}

      {/* ── Footer info ── */}
      <div
        className="flex items-center justify-between mt-auto"
        style={{ paddingTop: "4px", paddingBottom: "2px" }}
      >
        <span style={{ color: "var(--text-dim)", fontSize: "0.65rem", letterSpacing: "0.06em", textTransform: "uppercase" }}>AST · Semantic Compression · LLM</span>
        <span className="chip chip-zinc">llama-3.3-70b</span>
      </div>
    </div>
  );
}
