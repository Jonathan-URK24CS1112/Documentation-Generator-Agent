"""
main.py — FastAPI backend for Docsmith.

Endpoints:
  POST /generate   multipart/form-data, field: files (1..n)
  GET  /health
"""

from __future__ import annotations

import os
from pathlib import Path

from dotenv import load_dotenv
from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from parser import parse_file, compress_to_prompt
from generator import generate_documentation

load_dotenv(Path(__file__).parent / ".env")

# ---------------------------------------------------------------------------
# CORS — read allowed origins from env so production can restrict properly.
# Default to localhost dev origins only.
# ---------------------------------------------------------------------------
_raw_origins = os.getenv(
    "ALLOWED_ORIGINS",
    "http://localhost:3000,http://127.0.0.1:3000",
)
ALLOWED_ORIGINS: list[str] = [o.strip() for o in _raw_origins.split(",") if o.strip()]

app = FastAPI(title="Docsmith API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_methods=["POST", "GET"],
    allow_headers=["*"],
)

MAX_FILE_SIZE = 512 * 1024   # 512 KB per file
MAX_FILES = 30


@app.get("/health")
def health():
    return {"status": "ok"}


@app.post("/generate")
async def generate(files: list[UploadFile] = File(...)):
    if not files:
        raise HTTPException(status_code=400, detail="No files uploaded.")
    if len(files) > MAX_FILES:
        raise HTTPException(status_code=400, detail=f"Max {MAX_FILES} files per request.")

    contexts = []

    for upload in files:
        raw = await upload.read()

        if len(raw) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=413,
                detail=f"{upload.filename} exceeds the 512 KB limit.",
            )

        try:
            source = raw.decode("utf-8", errors="replace")
        except Exception:
            raise HTTPException(
                status_code=422,
                detail=f"Could not decode {upload.filename} as text.",
            )

        ctx = parse_file(upload.filename or "unknown", source)
        contexts.append(ctx)

    if not contexts:
        raise HTTPException(status_code=400, detail="No parseable files found.")

    compressed = compress_to_prompt(contexts)

    try:
        docs = generate_documentation(compressed)
    except EnvironmentError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"LLM error: {e}")

    return {"documentation": docs, "files_processed": len(contexts)}


if __name__ == "__main__":
    import uvicorn
    _host = os.getenv("HOST", "127.0.0.1")  # localhost only by default
    _port = int(os.getenv("PORT", "8000"))
    uvicorn.run("main:app", host=_host, port=_port, reload=True)
