"""Two-pass exact duplicate file detector (size grouping -> SHA-256 hash)."""

from __future__ import annotations

import hashlib
import os
from collections import defaultdict
from typing import Any


def _sha256_file(path: str, partial: bool = False) -> str:
    h = hashlib.sha256()
    with open(path, "rb") as f:
        if partial:
            h.update(f.read(65536))
        else:
            while chunk := f.read(1024 * 1024):
                h.update(chunk)
    return h.hexdigest()


def find_duplicates(target_path: str, min_size_bytes: int = 1024, max_files: int = 5000) -> dict[str, Any]:
    """Find exact duplicate files under target_path."""
    resolved = os.path.abspath(os.path.expanduser(target_path))
    if not os.path.isdir(resolved):
        raise FileNotFoundError(f"Directory not found: {resolved}")

    by_size: dict[int, list[str]] = defaultdict(list)
    scanned = 0

    for root, dirs, files in os.walk(resolved):
        # Skip heavy/protected system folders
        dirs[:] = [d for d in dirs if d.lower() not in {"$recycle.bin", "system volume information", "node_modules", ".git"}]
        for fname in files:
            if scanned >= max_files:
                break
            fpath = os.path.join(root, fname)
            try:
                if os.path.islink(fpath):
                    continue
                sz = os.path.getsize(fpath)
                if sz >= min_size_bytes:
                    by_size[sz].append(fpath)
                scanned += 1
            except OSError:
                continue
        if scanned >= max_files:
            break

    # Pass 2: partial hash for size collisions
    by_partial: dict[tuple[int, str], list[str]] = defaultdict(list)
    for sz, paths in by_size.items():
        if len(paths) < 2:
            continue
        for p in paths:
            try:
                by_partial[(sz, _sha256_file(p, partial=True))].append(p)
            except OSError:
                continue

    # Pass 3: full SHA-256 hash
    groups: list[dict[str, Any]] = []
    total_wasted = 0
    for (sz, _), paths in by_partial.items():
        if len(paths) < 2:
            continue
        by_full: dict[str, list[str]] = defaultdict(list)
        for p in paths:
            try:
                by_full[_sha256_file(p, partial=False)].append(p)
            except OSError:
                continue

        for digest, dup_paths in by_full.items():
            if len(dup_paths) < 2:
                continue
            dup_paths.sort(key=lambda p: (len(p), p))
            wasted = sz * (len(dup_paths) - 1)
            total_wasted += wasted
            groups.append(
                {
                    "hash": digest[:16],
                    "size_bytes": sz,
                    "wasted_bytes": wasted,
                    "keep": dup_paths[0],
                    "duplicates": dup_paths[1:],
                    "all_paths": dup_paths,
                }
            )

    groups.sort(key=lambda g: g["wasted_bytes"], reverse=True)
    return {
        "path": resolved,
        "scanned_files": scanned,
        "duplicate_groups": len(groups),
        "total_wasted_bytes": total_wasted,
        "groups": groups[:100],
    }
