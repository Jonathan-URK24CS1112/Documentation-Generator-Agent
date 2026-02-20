# The Processing Pipeline

Every request travels through five distinct stages. This document explains each one in detail — what it does, how it does it, and why.

```
  [ 1. Upload ]  ──▶  [ 2. Parse ]  ──▶  [ 3. Compress ]  ──▶  [ 4. Generate ]  ──▶  [ 5. Render ]
   Browser UI        parser.py            parser.py             generator.py          React frontend
```

---

## Stage 1 — Upload

**Where:** `FileUploadPanel.tsx` → `src/app/api/generate/route.ts`

The user drags and drops (or clicks to browse) source files. `react-dropzone` handles the file selection and delivers a list of native `File` objects to the component.

### Client-side validation

Before anything leaves the browser, each file is checked:

```typescript
// src/components/FileUploadPanel.tsx
const ACCEPTED_EXTENSIONS: Record<string, string> = {
  ".py": "Python",  ".ts": "TypeScript",  ".js": "JavaScript",
  ".go": "Go",      ".rs": "Rust",        // … etc.
};
```

The file's language is resolved by extension and stored in the `UploadedFile` type:

```typescript
// src/types/index.ts
export interface UploadedFile {
  file: File;     // native File object
  id: string;     // stable React key
  name: string;
  size: number;   // bytes
  lang: string;   // resolved language name
}
```

When the user clicks **Generate docs**, all files are packed into a single `multipart/form-data` `FormData` object and POSTed to `/api/generate` (the Next.js proxy).

### Server-side validation (backend)

`main.py` enforces hard limits before any parsing occurs:

```python
MAX_FILE_SIZE = 512 * 1024   # 512 KB per file
MAX_FILES     = 30           # max files per request
```

Files exceeding the size limit return HTTP 413. Files that can't be decoded as UTF-8 return HTTP 422.

---

## Stage 2 — Parse

**Where:** `backend/parser.py`

This is the most technically interesting stage. Instead of forwarding raw source code to the LLM, we extract the **structural skeleton**: what exists in the file, not the full implementation.

### Python — AST-based parsing

For `.py` files, Python's standard library `ast` module gives us a full parse tree at zero extra cost.

```python
def _parse_python(source: str, filename: str) -> FileContext:
    tree = ast.parse(source)
    # Walk the module body (top-level nodes only)
    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            # Extract: name, full signature, return type, decorators, docstring
            ...
        elif isinstance(node, ast.ClassDef):
            # Extract: name, base classes, docstring, all methods
            ...
```

The key insight is that `ast.unparse(node.args)` reconstructs the exact signature from the parse tree — types, defaults, `*args`, `**kwargs` — without touching the implementation body.

**What we extract per function:**

| Field | Example |
|---|---|
| `signature` | `def process(data: list[str], limit: int = 100) -> dict` |
| `docstring` | First 3 lines only (keeps compression tight) |
| `decorators` | `@staticmethod`, `@app.route("/")`, etc. |
| `is_async` | `True` / `False` |
| `lineno` | Source line number |

### Other languages — regex-based parsing

For TypeScript, JavaScript, Go, Rust, etc., we use a set of compiled regex patterns:

```python
_JS_FUNC_RE     = re.compile(r'(?:export\s+)?(?:async\s+)?(?:function\s+(\w+)|...)')
_JS_CLASS_RE    = re.compile(r'(?:export\s+)?class\s+(\w+)(?:\s+extends\s+(\w+))?')
_JS_IMPORT_RE   = re.compile(r"^import\s+.+?(?:from\s+['\"].+?['\"])?;?$")
_TS_INTERFACE_RE = re.compile(r'(?:export\s+)?interface\s+(\w+)')
_TS_TYPE_RE     = re.compile(r'(?:export\s+)?type\s+(\w+)\s*=')
```

TypeScript interfaces and type aliases are surfaced as lightweight `ClassInfo` entries (annotated with `(interface)` and `(type)` suffixes) so the LLM can document them properly.

### The `FileContext` data model

Everything extracted is stored in a pure Python dataclass hierarchy — no LLM, no I/O:

```python
@dataclass
class FileContext:
    filename:         str
    language:         str
    imports:          list[str]          # up to 20
    module_docstring: Optional[str]
    classes:          list[ClassInfo]
    functions:        list[FunctionInfo]
    raw_snippet:      str                # first ~40 lines (fallback)
    total_lines:      int
```

If a Python file has a syntax error, parsing degrades gracefully: the error message is stored in `module_docstring` and the first 40 raw lines are preserved as `raw_snippet`.

---

## Stage 3 — Compress

**Where:** `backend/parser.py → compress_to_prompt()`

The list of `FileContext` objects is serialised into a single terse text block. This is what the LLM actually sees.

```python
def compress_to_prompt(contexts: list[FileContext]) -> str:
    for ctx in contexts:
        # One block per file
        "## File: main.py  [Python, 142 lines]"
        "Module: FastAPI backend for Docsmith"
        "Imports: fastapi, uvicorn, dotenv … (+3 more)"

        "\nClass `MyClass` extends BaseClass: Brief docstring"
        "  - def __init__(self, name: str) -> None"
        "  - async def process(self, data: list) -> dict"

        "\nFunction `health() -> dict`  # Returns OK status"
```

### Why this matters

A real-world Python module of 500 lines might be reduced to ~60 lines of structured context. Benefits:

| Metric | Raw code | Compressed context |
|---|---|---|
| Token count (500-line file) | ~4,000 tokens | ~400 tokens |
| LLM accuracy | Lower (needle in haystack) | Higher (signal only) |
| Latency | Slower | Faster |
| Cost | Higher | ~10× cheaper |

Caps applied during compression:
- Max 20 imports per file
- Max 8 imports shown in the prompt (rest noted as `+N more`)
- Max 12 methods per class
- Max 20 top-level functions per file
- Raw snippet included only if no structural data was extracted

---

## Stage 4 — Generate

**Where:** `backend/generator.py`

The compressed context is handed to `llama-3.3-70b-versatile` via the Groq API. A tightly scoped system prompt defines the exact output format.

### System prompt

```
You are a senior software engineer writing precise, clean technical documentation.
Given a structural summary of one or more source files, produce a well-organised Markdown document.

Rules:
- Be accurate. Only document what is explicitly present in the summary.
- Use ## for file-level sections, ### for classes, #### for functions.
- For every public function and class, include: purpose, parameters (with types
  if available), return value, and any important notes.
- Add a brief module overview at the top.
- Include a "Quick Reference" table at the end listing all public exports.
- Do NOT invent parameters or behaviour not present in the summary.
- Use fenced code blocks with the correct language tag for any code examples.
- Keep prose tight. No filler text.
```

The instruction **"Do NOT invent parameters"** is the most important line. Without it, LLMs hallucinate plausible-sounding but incorrect signatures. By pairing this rule with the structured compression (which provides exact signatures), hallucination is nearly eliminated.

### API call

```python
def generate_documentation(compressed_context: str, model: str = "llama-3.3-70b-versatile") -> str:
    api_key = os.getenv("GROQ_API_KEY")
    client = Groq(api_key=api_key)

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user",   "content": "Generate documentation for the following codebase summary.\n\n" + compressed_context},
        ],
        temperature=0.2,    # low randomness = consistent structure
        max_tokens=4096,
    )
    return response.choices[0].message.content
```

`temperature=0.2` is deliberately low — we want structured, repeatable output, not creative prose.

### Why Groq

Groq's inference hardware (LPUs) delivers responses in 1–3 seconds for this context size. A comparable GPT-4o call takes 8–15 seconds. For a demo, that difference is significant.

---

## Stage 5 — Render

**Where:** `src/components/DocsPanel.tsx`

The raw Markdown string returned by the backend is rendered in the browser using the `react-markdown` pipeline:

```
Markdown string
    │
    ▼  react-markdown
    │  (parses CommonMark)
    │
    ▼  remark-gfm
    │  (adds tables, strikethrough, task lists)
    │
    ▼  rehype-highlight
    │  (applies highlight.js syntax highlighting to fenced code blocks)
    │
    ▼  .prose-dark CSS class
       (typography, spacing, table styling — defined in globals.css)
```

### Syntax highlighting

`rehype-highlight` detects the language tag from fenced code blocks (` ```python `, ` ```typescript `, etc.) and applies highlight.js token classes. The `github-dark.css` highlight.js theme is overridden in `globals.css` to match Docsmith's dark design system.

### Post-generation UX

Once docs are rendered, the panel offers:
- **Copy to clipboard** — copies the raw Markdown string
- **Download .md** — creates a `Blob` and triggers a browser download
- **Word count + read time** — calculated client-side from the Markdown string
- **Back to top** — smooth-scrolls the content container
