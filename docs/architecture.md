# Architecture

Docsmith is a two-process monorepo: a **Next.js 16** frontend and a **FastAPI** backend. They are intentionally separate — the browser never communicates with the backend or holds any API keys.

---

## System Overview

```
Browser
  │
  │  HTTPS (or HTTP in dev)
  ▼
┌─────────────────────────────────────────────────────────┐
│  Next.js 16  (port 3000)                                │
│                                                         │
│  src/app/page.tsx          ← root page, state machine   │
│  src/components/           ← UI components              │
│  src/app/api/generate/     ← server-side proxy route    │
└────────────────────┬────────────────────────────────────┘
                     │  HTTP POST  multipart/form-data
                     │  (server-to-server, never browser-to-backend)
                     ▼
┌─────────────────────────────────────────────────────────┐
│  FastAPI  (port 8000)                                   │
│                                                         │
│  main.py       ← request validation, orchestration      │
│  parser.py     ← AST + regex semantic compression       │
│  generator.py  ← Groq API call, structured prompt       │
└─────────────────────────────────────────────────────────┘
                     │  HTTPS
                     ▼
             Groq API  (llama-3.3-70b-versatile)
```

---

## Frontend

### Stack
- **Next.js 16.1.6** with the App Router and Turbopack
- **React 19** with `"use client"` components throughout (all UI is interactive)
- **TypeScript** with strict mode
- **Tailwind CSS v4** for layout/spacing; inline styles for design-token values

### Directory layout

```
src/
├── app/
│   ├── layout.tsx              ← HTML shell, Geist font, metadata
│   ├── page.tsx                ← Root page — owns all state
│   ├── globals.css             ← Design system: CSS variables, chip utilities, animations
│   └── api/
│       └── generate/
│           └── route.ts        ← Next.js server-side proxy to FastAPI
└── components/
    ├── Header.tsx              ← Top bar: wordmark, status indicator, reset button
    ├── FileUploadPanel.tsx     ← Upload UI (hero + compact modes)
    └── DocsPanel.tsx           ← Documentation reader + toolbar
```

### State machine (`page.tsx`)

All application state lives in a single page component. There are no external state managers (Zustand, Redux, etc.) — the interaction model is simple enough that `useState` is sufficient.

```
         ┌──────────┐
         │  idle    │  files=[], docs="", hasGenerated=false
         └────┬─────┘
              │ user drops files
         ┌────▼─────┐
         │  ready   │  files=[...], isGenerating=false
         └────┬─────┘
              │ user clicks Generate
         ┌────▼──────────┐
         │  generating   │  isGenerating=true, streamed to DocsPanel
         └────┬──────────┘
              │ response received
         ┌────▼─────┐
         │  done    │  hasGenerated=true, docs="# ..."
         └────┬─────┘
              │ user clicks Reset
         └────▶  idle
```

Key state fields:

| Field | Type | Role |
|---|---|---|
| `files` | `UploadedFile[]` | Files queued for processing |
| `docs` | `string` | Raw Markdown returned by the backend |
| `isGenerating` | `boolean` | Controls loading state in both panels |
| `hasGenerated` | `boolean` | Triggers the layout split (full-width → sidebar) |
| `error` | `string \| null` | Surfaced inline in the upload panel |

### Proxy route (`src/app/api/generate/route.ts`)

The browser posts files to `/api/generate` — a **Next.js Route Handler** that runs server-side. It forwards the exact `multipart/form-data` body to the FastAPI backend at `BACKEND_URL` (an environment variable never sent to the client).

This is the critical security boundary: **the Groq API key and backend URL never leave the server**.

```
Browser  ──POST /api/generate──▶  Next.js server  ──POST /generate──▶  FastAPI
                                  (reads BACKEND_URL from process.env)
```

---

## Backend

### Stack
- **FastAPI 0.115** — async, auto-documented, typed
- **Uvicorn** with `--reload` in development
- **python-dotenv** — loads `backend/.env` at startup
- **groq** SDK — thin wrapper over the Groq REST API
- Standard library **`ast`** module for Python parsing — no external parser needed

### Module responsibilities

| Module | Responsibility | Calls LLM? |
|---|---|---|
| `main.py` | HTTP, CORS, validation, orchestration | No |
| `parser.py` | Structural extraction and compression | No |
| `generator.py` | System prompt + Groq API call | **Yes** |

This separation is intentional: `parser.py` is a pure function (no I/O, no side-effects) and can be unit-tested in isolation. Only `generator.py` talks to the outside world.

### CORS policy

Allowed origins are read from `ALLOWED_ORIGINS` in `backend/.env` (comma-separated). The default is `http://localhost:3000,http://127.0.0.1:3000`. In production, set this to your actual frontend domain.

---

## Security Model

| Concern | Mitigation |
|---|---|
| API key exposure | Key lives in `backend/.env`, never in frontend env vars, never sent to browser |
| `.env` committed to git | `backend/.gitignore` and root `.gitignore` both explicitly exclude all `.env` files; only `*.example` templates are tracked |
| Browser → backend direct calls | Blocked by CORS (origin not in allow-list); proxy architecture means the backend URL isn't even known client-side |
| Oversized uploads | 512 KB per file hard limit in `main.py`; max 30 files per request |
| Backend exposed to network | `HOST` defaults to `127.0.0.1` — localhost only; must be explicitly changed to bind to an external interface |

---

## Design System

Defined entirely in `src/app/globals.css` as CSS custom properties. Components reference variables — never raw hex values — so the entire theme can be changed in one place.

### Key variables

```css
/* Surfaces (darkest → lightest) */
--bg-base      #111111   page background
--bg-panel     #161616   header
--bg-card      #1a1a1a   primary card surface
--bg-elevated  #252525   nested elements, code blocks

/* Typography */
--text-pri     #f0f0f0   headings, active labels
--text-sec     #909090   body text, descriptions
--text-muted   #555555   captions, disabled states

/* Colour chips (all heavily desaturated) */
--chip-cool    #1c2228   blue-grey tint  → AST label
--chip-warm    #272520   amber tint      → LLM label
--chip-sage    #1c2420   green tint      → compression label

/* Geometry */
--radius-md    10px
--radius-lg    14px
--radius-xl    20px
--radius-pill  9999px
```
