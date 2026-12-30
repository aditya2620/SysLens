"""Developer & AI workspace cache radar for Syslens (early-stop fast scanner)."""

from __future__ import annotations

import os
import time
from datetime import datetime
from pathlib import Path
from typing import Any

DEV_CACHE_DIRS: dict[str, str] = {
    "node_modules": "Node.js packages",
    ".venv": "Python virtualenv",
    "venv": "Python virtualenv",
    "__pycache__": "Python bytecode",
    ".pytest_cache": "Pytest cache",
    ".mypy_cache": "Mypy cache",
    ".ruff_cache": "Ruff cache",
    ".next": "Next.js build",
    ".nuxt": "Nuxt build",
    ".turbo": "Turborepo cache",
    ".parcel-cache": "Parcel cache",
    ".gradle": "Gradle cache",
    "target": "Rust/Java build",
}

SKIP_ROOTS = {
    "windows",
    "program files",
    "program files (x86)",
    "programdata",
    "$recycle.bin",
    "system volume information",
    ".git",
    "appdata",
}


def _folder_size_fast(path: str, max_depth: int = 4, depth: int = 0) -> int:
    total = 0
    try:
        with os.scandir(path) as it:
            for entry in it:
                try:
                    if entry.is_symlink():
                        continue
                    if entry.is_file(follow_symlinks=False):
                        total += entry.stat(follow_symlinks=False).st_size
                    elif entry.is_dir(follow_symlinks=False) and depth < max_depth:
                        total += _folder_size_fast(entry.path, max_depth, depth + 1)
                except OSError:
                    continue
    except OSError:
        pass
    return total


def scan_dev_caches(
    target_path: str | None = None,
    max_depth: int = 5,
    max_duration_s: float = 6.0,
) -> dict[str, Any]:
    """Scan for developer caches using early-stop traversal."""
    started = time.perf_counter()
    resolved = os.path.abspath(os.path.expanduser(target_path or "~"))
    if not os.path.isdir(resolved):
        raise FileNotFoundError(f"Directory not found: {resolved}")

    results: list[dict[str, Any]] = []
    now = time.time()

    def _walk(current: str, depth: int) -> None:
        if depth > max_depth or (time.perf_counter() - started) > max_duration_s:
            return
        try:
            with os.scandir(current) as it:
                for entry in it:
                    if (time.perf_counter() - started) > max_duration_s:
                        return
                    try:
                        if entry.is_symlink() or not entry.is_dir(follow_symlinks=False):
                            continue
                        low = entry.name.lower()
                        if low in SKIP_ROOTS:
                            continue

                        if low in DEV_CACHE_DIRS:
                            # Skip generic 'target' unless Cargo.toml or pom.xml is alongside it
                            if low == "target":
                                parent_files = {f.lower() for f in os.listdir(current)}
                                if "cargo.toml" not in parent_files and "pom.xml" not in parent_files:
                                    continue

                            size_bytes = _folder_size_fast(entry.path)
                            if size_bytes < 1024 * 100:  # skip tiny <100 KB caches
                                continue

                            try:
                                parent_stat = os.stat(current)
                                mtime = max(parent_stat.st_mtime, entry.stat(follow_symlinks=False).st_mtime)
                            except OSError:
                                mtime = now

                            inactive_days = max(0, int((now - mtime) // 86400))
                            results.append(
                                {
                                    "name": entry.name,
                                    "kind": DEV_CACHE_DIRS[low],
                                    "project": Path(current).name or current,
                                    "path": entry.path,
                                    "size_bytes": size_bytes,
                                    "inactive_days": inactive_days,
                                    "last_modified": datetime.fromtimestamp(mtime).strftime("%Y-%m-%d"),
                                    "stale": inactive_days >= 30,
                                }
                            )
                            # Early stop: do not descend into node_modules/.venv/etc.
                            continue

                        _walk(entry.path, depth + 1)
                    except OSError:
                        continue
        except OSError:
            pass

    _walk(resolved, 0)
    results.sort(key=lambda r: r["size_bytes"], reverse=True)
    total_bytes = sum(r["size_bytes"] for r in results)
    stale_bytes = sum(r["size_bytes"] for r in results if r["stale"])
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)

    return {
        "path": resolved,
        "count": len(results),
        "total_bytes": total_bytes,
        "stale_bytes": stale_bytes,
        "elapsed_ms": elapsed_ms,
        "items": results[:150],
    }
