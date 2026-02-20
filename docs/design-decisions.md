# Design Decisions

This document explains the significant technical choices made in Docsmith, the alternatives considered, and the tradeoffs involved.

---

## 1. Semantic compression instead of raw code

**Decision:** Parse source files into a structural summary before sending anything to the LLM.

**The alternative:** Send raw source code directly.

Sending raw code is the simplest approach and the one most projects take. We chose not to for several reasons:

**Token cost.** A 500-line Python file is roughly 4,000 tokens. After compression to signatures, docstrings, and import lists, the same file is ~400 tokens. That's a 10× reduction in cost per file, and means 10× more files can fit in a single context window.

**Accuracy.** LLMs performing "needle in a haystack" tasks (find the function signature buried in 500 lines of implementation) perform worse than when given structured data. By extracting the structure ourselves — using the deterministic Python `ast` module — the LLM receives a clean, unambiguous input. Hallucination of parameter names and types drops significantly.

**Privacy.** Some source files contain sensitive logic, proprietary algorithms, or inline credentials (bad practice, but it happens). Compression means only public-facing structure is transmitted, not implementation bodies.

**The tradeoff:** For languages without a dedicated parser (Go, Rust, C++), the regex-based fallback is less precise. It can miss anonymous functions and complex destructured declarations. The raw 40-line snippet is included as a fallback in these cases.

---

## 2. Two separate processes (Next.js + FastAPI), not one

**Decision:** Frontend and backend are separate services.

**The alternative:** A Next.js-only app using server actions or API routes to call the LLM directly.

We chose separation for three reasons:

**The right tool for each job.** Python has the `ast` module built in. Replicating Python's AST parser in JavaScript (e.g. using `@typescript-eslint/parser` and a Python AST equivalen) would require multiple heavy dependencies and still wouldn't support multi-language parity. The Python ecosystem simply owns this problem space.

**Extensibility.** The FastAPI backend is a standalone service. It can be called from a CLI, a VS Code extension, a GitHub Action, or any other client — not just this particular frontend.

**Independent scaling.** In a production scenario, LLM requests are slow and stateless. The backend can be deployed on a separate instance (or serverless function) without rebuilding the frontend.

**The tradeoff:** Two processes to start in development. This is mitigated by providing VS Code tasks (`.vscode/tasks.json`) that run both with a single command.

---

## 3. Next.js API route as a proxy (not direct browser → backend)

**Decision:** The browser POSTs to `/api/generate`, a Next.js server-side route handler that forwards to FastAPI.

**The alternative:** The browser calls `http://localhost:8000/generate` directly.

**Security.** If the browser called the backend directly, the backend URL would need to be a public `NEXT_PUBLIC_` env var — visible in the browser bundle. The proxy keeps `BACKEND_URL` server-side only. In production, this means you can place the backend behind a private VPC with no public IP.

**CORS simplification.** Without the proxy, the backend needs permissive CORS headers to accept browser requests. With the proxy, the only origin the backend needs to trust is the Next.js server — a machine, not a browser.

**The tradeoff:** One extra network hop per request. At localhost latency this is negligible (<1ms). In production on the same network it's still negligible.

---

## 4. Groq over OpenAI

**Decision:** Use the Groq API with `llama-3.3-70b-versatile`.

**The alternative:** OpenAI GPT-4o or GPT-4o-mini.

**Speed.** Groq's LPU (Language Processing Unit) inference hardware is the fastest available for open-weight models. A typical documentation request completes in 1–3 seconds. The equivalent OpenAI call takes 8–15 seconds. For a live demo, this is the difference between "wow" and "is it broken?".

**Cost.** Groq's free tier is generous. For a hackathon project there is effectively zero cost.

**Model quality.** `llama-3.3-70b-versatile` produces structured Markdown at a quality level comparable to GPT-4o-mini for this task. The system prompt's strict rules (no invention, exact structure) narrow the gap further.

**The tradeoff:** Groq has rate limits on the free tier. For high-volume usage, OpenAI or a self-hosted model would be more appropriate. The model is a single default parameter in `generator.py` — swapping it is a one-line change.

---

## 5. Single-file `parser.py` (no external parser libraries)

**Decision:** Use Python's stdlib `ast` module + hand-written regex. No tree-sitter, no `@babel/parser`, no ANTLR.

**The alternative:** Use `tree-sitter` (multi-language, production-grade parser) for all languages.

**Zero dependencies for the core parser.** The Python `ast` module is part of the standard library — no install, no version conflicts, no build toolchain. This matters in a hackathon where setup time costs you.

**Simplicity.** The parser is ~200 lines of readable Python with no external state. It's a pure function: `(filename, source) → FileContext`. It can be tested in a REPL with `ast.parse("def hello(): pass")`.

**The tradeoff:** Regex parsers for JavaScript/TypeScript miss complex patterns (nested destructuring, inferred types from usage). A tree-sitter-based parser would be more accurate. This is the clearest upgrade path for a post-hackathon improvement.

---

## 6. CSS variables + inline styles (no Tailwind for design tokens)

**Decision:** All design-system values (colours, radii, shadows) live in CSS custom properties in `globals.css`. Tailwind is used only for layout utilities (`flex`, `gap-2`, `overflow-hidden`).

**The alternative:** Use Tailwind's theme config (`tailwind.config.js`) for all values.

Tailwind v4 compiles to CSS variables internally anyway. By defining our own variables explicitly, we get:
- A single source of truth that works in both Tailwind classes and inline React styles
- Full IntelliSense on variable names in `.tsx` files
- Easy global theme changes without touching component files

**The tradeoff:** Slightly more verbose than pure Tailwind. The `style={{ color: "var(--text-sec)" }}` pattern is more typing than `className="text-zinc-400"`. We consider this worthwhile for the predictability it gives.

---

## Adding a New Language Parser

The parser is designed to be extended. Here's how to add proper support for a new language:

### Step 1 — Register the extension

In `backend/parser.py`, add the extension to `_LANG_MAP`:

```python
_LANG_MAP: dict[str, str] = {
    # existing entries…
    "ex":  "Elixir",
    "exs": "Elixir",
}
```

### Step 2 — Write a dedicated parser (optional but recommended)

For best results, write a `_parse_elixir(source, filename) -> FileContext` function. You can use regex, a Python binding to tree-sitter, or any other approach.

```python
def _parse_elixir(source: str, filename: str) -> FileContext:
    # Extract defmodule, def, defp, @moduledoc, @doc
    module_re = re.compile(r'defmodule\s+([\w.]+)')
    func_re   = re.compile(r'def\s+(\w+)\(([^)]*)\)')
    # … build and return FileContext
```

### Step 3 — Wire it into the dispatch function

```python
def parse_file(filename: str, source: str) -> FileContext:
    ext = Path(filename).suffix.lstrip(".").lower()
    language = _LANG_MAP.get(ext, "Text")

    if language == "Python":
        return _parse_python(source, filename)
    elif language == "Elixir":              # ← add this
        return _parse_elixir(source, filename)
    else:
        return _parse_generic(source, filename, language)
```

### Step 4 — Update the frontend display

In `src/components/FileUploadPanel.tsx`, add the extension to `ACCEPTED_EXTENSIONS`:

```typescript
const ACCEPTED_EXTENSIONS: Record<string, string> = {
  // existing entries…
  ".ex":  "Elixir",
  ".exs": "Elixir",
};
```

No other changes required.
