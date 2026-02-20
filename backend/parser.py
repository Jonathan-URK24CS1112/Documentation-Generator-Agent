"""
parser.py — Semantic compression of source files.

Instead of sending raw code to the LLM, we extract the structural skeleton:
function/class signatures, docstrings, imports, and cross-references.
This reduces token usage and improves accuracy.
"""

from __future__ import annotations

import ast
import re
from dataclasses import dataclass, field
from pathlib import Path
from typing import Optional


# ---------------------------------------------------------------------------
# Data model
# ---------------------------------------------------------------------------

@dataclass
class FunctionInfo:
    name: str
    signature: str
    docstring: Optional[str]
    decorators: list[str]
    is_async: bool
    lineno: int

@dataclass
class ClassInfo:
    name: str
    bases: list[str]
    docstring: Optional[str]
    methods: list[FunctionInfo]
    lineno: int

@dataclass
class FileContext:
    filename: str
    language: str
    imports: list[str]
    module_docstring: Optional[str]
    classes: list[ClassInfo]
    functions: list[FunctionInfo]
    raw_snippet: str          # first ~40 lines as fallback context
    total_lines: int


# ---------------------------------------------------------------------------
# Python parser (AST-based)
# ---------------------------------------------------------------------------

def _extract_docstring(node: ast.AST) -> Optional[str]:
    if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef, ast.Module)):
        body = node.body  # type: ignore[attr-defined]
        if body and isinstance(body[0], ast.Expr) and isinstance(body[0].value, ast.Constant):
            doc = body[0].value.value
            if isinstance(doc, str):
                # Trim to first 3 lines to keep compression tight
                lines = doc.strip().splitlines()
                return " ".join(lines[:3]).strip()
    return None

def _func_signature(node: ast.FunctionDef | ast.AsyncFunctionDef) -> str:
    args = ast.unparse(node.args)
    ret = f" -> {ast.unparse(node.returns)}" if node.returns else ""
    prefix = "async def" if isinstance(node, ast.AsyncFunctionDef) else "def"
    return f"{prefix} {node.name}({args}){ret}"

def _parse_python(source: str, filename: str) -> FileContext:
    try:
        tree = ast.parse(source)
    except SyntaxError as e:
        return FileContext(
            filename=filename, language="Python",
            imports=[], module_docstring=f"[parse error: {e}]",
            classes=[], functions=[],
            raw_snippet="\n".join(source.splitlines()[:40]),
            total_lines=source.count("\n"),
        )

    imports: list[str] = []
    classes: list[ClassInfo] = []
    functions: list[FunctionInfo] = []

    for node in ast.walk(tree):
        if isinstance(node, (ast.Import, ast.ImportFrom)):
            imports.append(ast.unparse(node))

    for node in tree.body:
        if isinstance(node, (ast.FunctionDef, ast.AsyncFunctionDef)):
            functions.append(FunctionInfo(
                name=node.name,
                signature=_func_signature(node),
                docstring=_extract_docstring(node),
                decorators=[ast.unparse(d) for d in node.decorator_list],
                is_async=isinstance(node, ast.AsyncFunctionDef),
                lineno=node.lineno,
            ))
        elif isinstance(node, ast.ClassDef):
            methods: list[FunctionInfo] = []
            for child in node.body:
                if isinstance(child, (ast.FunctionDef, ast.AsyncFunctionDef)):
                    methods.append(FunctionInfo(
                        name=child.name,
                        signature=_func_signature(child),
                        docstring=_extract_docstring(child),
                        decorators=[ast.unparse(d) for d in child.decorator_list],
                        is_async=isinstance(child, ast.AsyncFunctionDef),
                        lineno=child.lineno,
                    ))
            classes.append(ClassInfo(
                name=node.name,
                bases=[ast.unparse(b) for b in node.bases],
                docstring=_extract_docstring(node),
                methods=methods,
                lineno=node.lineno,
            ))

    return FileContext(
        filename=filename,
        language="Python",
        imports=imports[:20],  # cap at 20
        module_docstring=_extract_docstring(tree),
        classes=classes,
        functions=functions,
        raw_snippet="\n".join(source.splitlines()[:40]),
        total_lines=source.count("\n"),
    )


# ---------------------------------------------------------------------------
# Generic / regex-based parser for JS/TS and others
# ---------------------------------------------------------------------------

_JS_FUNC_RE = re.compile(
    r'(?:export\s+)?(?:async\s+)?(?:function\s+(\w+)|(?:const|let|var)\s+(\w+)\s*=\s*(?:async\s+)?\(?)',
    re.MULTILINE,
)
_JS_CLASS_RE = re.compile(r'(?:export\s+)?class\s+(\w+)(?:\s+extends\s+(\w+))?', re.MULTILINE)
_JS_IMPORT_RE = re.compile(r"^import\s+.+?(?:from\s+['\"].+?['\"])?;?$", re.MULTILINE)
_TS_INTERFACE_RE = re.compile(r'(?:export\s+)?interface\s+(\w+)', re.MULTILINE)
_TS_TYPE_RE = re.compile(r'(?:export\s+)?type\s+(\w+)\s*=', re.MULTILINE)
_JSDOC_RE = re.compile(r'/\*\*(.*?)\*/', re.DOTALL)


def _parse_generic(source: str, filename: str, language: str) -> FileContext:
    imports = _JS_IMPORT_RE.findall(source)[:20]
    func_names = [m.group(1) or m.group(2) for m in _JS_FUNC_RE.finditer(source)]
    class_matches = _JS_CLASS_RE.findall(source)
    interfaces = _TS_INTERFACE_RE.findall(source)
    type_aliases = _TS_TYPE_RE.findall(source)

    classes = [
        ClassInfo(name=name, bases=[base] if base else [], docstring=None, methods=[], lineno=0)
        for name, base in class_matches
    ]
    # Merge interfaces as lightweight classes
    for iface in interfaces:
        classes.append(ClassInfo(name=f"{iface} (interface)", bases=[], docstring=None, methods=[], lineno=0))
    for ta in type_aliases:
        classes.append(ClassInfo(name=f"{ta} (type)", bases=[], docstring=None, methods=[], lineno=0))

    functions = [
        FunctionInfo(name=name, signature=f"function {name}(...)", docstring=None,
                     decorators=[], is_async=False, lineno=0)
        for name in func_names if name
    ]

    return FileContext(
        filename=filename,
        language=language,
        imports=imports,
        module_docstring=None,
        classes=classes,
        functions=functions,
        raw_snippet="\n".join(source.splitlines()[:40]),
        total_lines=source.count("\n"),
    )


# ---------------------------------------------------------------------------
# Dispatch
# ---------------------------------------------------------------------------

_LANG_MAP: dict[str, str] = {
    "py": "Python",
    "js": "JavaScript", "jsx": "JavaScript",
    "ts": "TypeScript", "tsx": "TypeScript",
    "go": "Go",
    "rs": "Rust",
    "java": "Java",
    "rb": "Ruby",
    "php": "PHP",
    "cs": "C#",
    "cpp": "C++",
    "c": "C",
    "swift": "Swift",
    "kt": "Kotlin",
    "json": "JSON",
    "yaml": "YAML", "yml": "YAML",
    "toml": "TOML",
    "md": "Markdown",
}


def parse_file(filename: str, source: str) -> FileContext:
    ext = Path(filename).suffix.lstrip(".").lower()
    language = _LANG_MAP.get(ext, "Text")

    if language == "Python":
        return _parse_python(source, filename)
    else:
        return _parse_generic(source, filename, language)


# ---------------------------------------------------------------------------
# Compress to a prompt-friendly text block
# ---------------------------------------------------------------------------

def compress_to_prompt(contexts: list[FileContext]) -> str:
    parts: list[str] = []

    for ctx in contexts:
        block: list[str] = []
        block.append(f"## File: {ctx.filename}  [{ctx.language}, {ctx.total_lines} lines]")

        if ctx.module_docstring:
            block.append(f"Module: {ctx.module_docstring}")

        if ctx.imports:
            block.append(f"Imports: {', '.join(ctx.imports[:8])}" +
                         (f" … (+{len(ctx.imports)-8} more)" if len(ctx.imports) > 8 else ""))

        for cls in ctx.classes:
            line = f"\nClass `{cls.name}`"
            if cls.bases:
                line += f" extends {', '.join(cls.bases)}"
            if cls.docstring:
                line += f": {cls.docstring}"
            block.append(line)
            for m in cls.methods[:12]:
                block.append(f"  - {m.signature}" + (f"  # {m.docstring}" if m.docstring else ""))

        for fn in ctx.functions[:20]:
            line = f"\nFunction `{fn.signature}`"
            if fn.docstring:
                line += f"  # {fn.docstring}"
            block.append(line)

        # Attach raw snippet only if there's nothing else structural
        if not ctx.classes and not ctx.functions:
            block.append("\nCode preview:")
            block.append(ctx.raw_snippet)

        parts.append("\n".join(block))

    return "\n\n---\n\n".join(parts)
