"use client";

import { useState } from "react";
import { FileUploadPanel } from "@/components/FileUploadPanel";
import { DocsPanel } from "@/components/DocsPanel";
import { Header } from "@/components/Header";
import { UploadedFile } from "@/types";

export default function Home() {
  const [files, setFiles] = useState<UploadedFile[]>([]);
  const [docs, setDocs] = useState<string>("");
  const [isGenerating, setIsGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [hasGenerated, setHasGenerated] = useState(false);

  const handleGenerate = async () => {
    if (files.length === 0) return;

    setIsGenerating(true);
    setError(null);
    setDocs("");

    try {
      const formData = new FormData();
      files.forEach((f) => formData.append("files", f.file));

      const res = await fetch("/api/generate", {
        method: "POST",
        body: formData,
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.error || "Generation failed");
      }

      const data = await res.json();
      setDocs(data.documentation);
      setHasGenerated(true);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setIsGenerating(false);
    }
  };

  const handleReset = () => {
    setFiles([]);
    setDocs("");
    setError(null);
    setHasGenerated(false);
  };

  return (
    <div className="flex flex-col min-h-screen" style={{ background: "var(--bg-base)" }}>
      <Header onReset={handleReset} hasContent={hasGenerated || files.length > 0} />

      <main
        className="flex flex-1 overflow-hidden"
        style={{ height: "calc(100vh - 56px)" }}
      >
        {/* Left panel — upload */}
        <div
          className="flex flex-col"
          style={{
            width: hasGenerated ? "400px" : "100%",
            maxWidth: hasGenerated ? "400px" : undefined,
            transition: "width 0.5s cubic-bezier(0.4, 0, 0.2, 1), max-width 0.5s cubic-bezier(0.4, 0, 0.2, 1)",
            flexShrink: 0,
            overflow: "hidden",
          }}
        >
          <FileUploadPanel
            files={files}
            onFilesChange={setFiles}
            onGenerate={handleGenerate}
            isGenerating={isGenerating}
            error={error}
            compact={hasGenerated}
          />
        </div>

        {/* Right panel — docs */}
        {(hasGenerated || isGenerating) && (
          <div className="flex-1 overflow-hidden" style={{ minWidth: 0 }}>
            <DocsPanel docs={docs} isLoading={isGenerating} />
          </div>
        )}
      </main>
    </div>
  );
}

