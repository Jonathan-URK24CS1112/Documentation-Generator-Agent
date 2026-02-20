# API Reference

The Docsmith backend exposes a minimal REST API. There are two endpoints.

**Base URL (development):** `http://localhost:8000`

> The browser never calls these endpoints directly. All calls are proxied through
> the Next.js route handler at `/api/generate`. See [architecture.md](architecture.md).

---

## `GET /health`

Returns the service status. Useful for health checks and confirming the backend is reachable.

### Request

No parameters, no body.

```
GET /health
```

### Response

```json
HTTP 200 OK

{
  "status": "ok"
}
```

---

## `POST /generate`

Accepts one or more source files, parses them, compresses them, and returns AI-generated Markdown documentation.

### Request

**Content-Type:** `multipart/form-data`

| Field | Type | Required | Description |
|---|---|---|---|
| `files` | `File[]` | Yes | One or more source files. Each must be a readable text file ≤ 512 KB. |

**Constraints:**
- Maximum **30 files** per request
- Maximum **512 KB** per file
- Files must be **UTF-8 decodable text**

### Response — success

```json
HTTP 200 OK
Content-Type: application/json

{
  "documentation": "# MyModule\n\n## Overview\n...",
  "files_processed": 2
}
```

| Field | Type | Description |
|---|---|---|
| `documentation` | `string` | Full Markdown documentation string |
| `files_processed` | `integer` | Number of files successfully parsed and included |

### Response — errors

| HTTP Status | When | Example `detail` |
|---|---|---|
| `400 Bad Request` | No files sent, or empty file list | `"No files uploaded."` |
| `400 Bad Request` | More than 30 files | `"Max 30 files per request."` |
| `413 Content Too Large` | A file exceeds 512 KB | `"report.py exceeds the 512 KB limit."` |
| `422 Unprocessable Entity` | File can't be decoded as UTF-8 | `"Could not decode binary.so as text."` |
| `500 Internal Server Error` | `GROQ_API_KEY` not set | `"GROQ_API_KEY is not set. Add it to backend/.env"` |
| `500 Internal Server Error` | Groq API error | `"LLM error: <upstream message>"` |
| `503 Service Unavailable` | Backend unreachable (frontend proxy only) | `"Cannot reach the backend."` |

All error responses follow FastAPI's default shape:

```json
{
  "detail": "Human-readable error message"
}
```

---

## Next.js Proxy Endpoint

The frontend does not call the FastAPI backend directly. It calls a Next.js Route Handler that proxies the request server-side.

### `POST /api/generate`

| Config | Value |
|---|---|
| Runtime | `nodejs` (not Edge — needed for streaming multipart) |
| Max duration | 60 seconds |
| Backend target | `process.env.BACKEND_URL` (default `http://localhost:8000`) |

The proxy forwards the `multipart/form-data` body unchanged and returns the backend's JSON response (or a friendly error if the backend is unreachable).

---

## Environment Variables

### `backend/.env`

| Variable | Default | Description |
|---|---|---|
| `GROQ_API_KEY` | *(required)* | API key from [console.groq.com](https://console.groq.com) |
| `ALLOWED_ORIGINS` | `http://localhost:3000,http://127.0.0.1:3000` | Comma-separated list of allowed CORS origins |
| `HOST` | `127.0.0.1` | Uvicorn bind address. Use `0.0.0.0` to expose to the network. |
| `PORT` | `8000` | Uvicorn port |

### `.env.local`

| Variable | Default | Description |
|---|---|---|
| `BACKEND_URL` | `http://localhost:8000` | URL the Next.js proxy forwards requests to |
| `NEXT_PUBLIC_APP_NAME` | `docsmith` | App name (safe to expose to the browser) |

---

## Switching the LLM Model

The model is a default parameter in `generator.py`:

```python
def generate_documentation(
    compressed_context: str,
    model: str = "llama-3.3-70b-versatile"
) -> str:
```

To switch models, change the default or pass a different value when calling the function. Any Groq-hosted model that supports the Chat Completions API works. Current options at time of writing:

| Model | Speed | Quality | Notes |
|---|---|---|---|
| `llama-3.3-70b-versatile` | Fast | High | Default — best balance |
| `llama-3.1-8b-instant` | Very fast | Good | Lower latency, useful for large batches |
| `mixtral-8x7b-32768` | Fast | High | Large context window |
