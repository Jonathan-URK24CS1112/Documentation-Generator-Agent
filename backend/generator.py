"""
generator.py — Sends the compressed code context to the LLM and returns Markdown documentation.
"""

from __future__ import annotations

import os
from groq import Groq

SYSTEM_PROMPT = """\
You are a senior software engineer writing precise, clean technical documentation.
Given a structural summary of one or more source files, produce a well-organised Markdown document.

Rules:
- Be accurate. Only document what is explicitly present in the summary.
- Use ## for file-level sections, ### for classes, #### for functions.
- For every public function and class, include: purpose, parameters (with types if available), return value, and any important notes.
- Add a brief module overview at the top.
- Include a "Quick Reference" table at the end listing all public exports (function/class name + one-line description).
- Do NOT invent parameters or behaviour not present in the summary.
- Use fenced code blocks with the correct language tag for any code examples.
- Keep prose tight. No filler text.
"""

def generate_documentation(compressed_context: str, model: str = "llama-3.3-70b-versatile") -> str:
    api_key = os.getenv("GROQ_API_KEY")
    if not api_key:
        raise EnvironmentError("GROQ_API_KEY is not set. Add it to backend/.env")

    client = Groq(api_key=api_key)

    user_message = (
        "Generate documentation for the following codebase summary.\n\n"
        + compressed_context
    )

    response = client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": SYSTEM_PROMPT},
            {"role": "user", "content": user_message},
        ],
        temperature=0.2,
        max_tokens=4096,
    )

    return response.choices[0].message.content or ""
