# Docsmith

> Drop your source files. Get clean, structured documentation — instantly.

Docsmith is an AI-powered documentation generator. Upload any source file, and it returns a well-structured Markdown document covering every public function, class, parameter, and return type. It does this by **parsing your code structurally** (not sending raw text to the LLM), which keeps costs low, latency fast, and output accurate.

```
┌─────────────────┐     multipart/form-data      ┌──────────────────────────────┐
│   Browser UI    │  ──────────────────────────▶  │  Next.js API Route (proxy)   │
│  (Next.js 16)   │                               │  /api/generate               │
└─────────────────┘                               └──────────────┬───────────────┘
                                                                 │ HTTP POST
                                                  ┌──────────────▼───────────────┐
                                                  │   FastAPI backend            │
                                                  │   parse → compress → LLM     │
                                                  └──────────────────────────────┘
```

---

## Quick Start

### Prerequisites
- Node.js 18+ and npm
- Python 3.11+
- A free [Groq API key](https://console.groq.com)

### 1 — Frontend
```bash
npm install
cp .env.local.example .env.local
npm run dev          # http://localhost:3000
```

### 2 — Backend
```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Open .env and paste your GROQ_API_KEY
python main.py                  # http://localhost:8000
```

Both services must be running. The browser never talks to the backend directly.

---

## Stack

| Layer | Technology |
|---|---|
| Frontend | Next.js 16 (App Router), React 19, TypeScript, Tailwind CSS v4 |
| Backend | FastAPI 0.115, Python 3.11+, Uvicorn |
| Code parsing | Python `ast` module (Python files) · regex (JS/TS/Go/Rust/…) |
| LLM | Groq API — `llama-3.3-70b-versatile` |
| Markdown render | `react-markdown` + `remark-gfm` + `rehype-highlight` |

---

## How It Works (30-second version)

1. **Upload** — drag & drop source files (up to 30 files, 512 KB each)
2. **Parse** — the backend walks the AST (Python) or applies regex patterns (everything else) to extract function/class signatures, docstrings, and imports. **Raw code is never sent to the LLM.**
3. **Compress** — the extracted structure is serialised into a terse, token-efficient text block
4. **Generate** — `llama-3.3-70b-versatile` on Groq receives a strict system prompt and the compressed context, and returns structured Markdown
5. **Render** — the frontend renders the Markdown with syntax highlighting, copy-to-clipboard, and `.md` download

---

## Supported Languages

Python · TypeScript · JavaScript · Go · Rust · Java · C++ · C · C# · Swift · Kotlin · Ruby · PHP · JSON · YAML · TOML · Markdown

---

## Docs

| Document | What it covers |
|---|---|
| [Architecture](docs/architecture.md) | Full system design, component tree, data flow, security model |
| [Pipeline](docs/pipeline.md) | Deep dive: each of the 5 stages from upload to rendered output |
| [API Reference](docs/api-reference.md) | Backend endpoints, request/response shapes, error codes |
| [Design Decisions](docs/design-decisions.md) | Why this stack, why semantic compression, tradeoffs & extensibility |

---

## Environment Variables

| Variable | File | Description |
|---|---|---|
| `GROQ_API_KEY` | `backend/.env` | Groq API key (get one free at console.groq.com) |
| `ALLOWED_ORIGINS` | `backend/.env` | Comma-separated CORS origins (default: localhost:3000) |
| `HOST` | `backend/.env` | Uvicorn bind host (default: `127.0.0.1`) |
| `PORT` | `backend/.env` | Uvicorn port (default: `8000`) |
| `BACKEND_URL` | `.env.local` | URL the Next.js proxy forwards to (default: `http://localhost:8000`) |

