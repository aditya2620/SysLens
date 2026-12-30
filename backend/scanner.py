"""Fast disk and directory tree scanner for Prism."""

from __future__ import annotations

import os
import time
from pathlib import Path
from typing import Any

import psutil

from safety_rules import classify_path


def get_drives_overview() -> list[dict[str, Any]]:
    """Return disk partitions and usage stats."""
    drives: list[dict[str, Any]] = []
    for part in psutil.disk_partitions(all=False):
        try:
            usage = psutil.disk_usage(part.mountpoint)
            drives.append(
                {
                    "device": part.device,
                    "mountpoint": part.mountpoint,
                    "fstype": part.fstype,
                    "total_bytes": usage.total,
                    "used_bytes": usage.used,
                    "free_bytes": usage.free,
                    "percent_used": round(usage.percent, 1),
                }
            )
        except (PermissionError, OSError):
            continue
    return drives


def _dir_size_fast(path: str, max_depth: int = 4, depth: int = 0) -> tuple[int, int]:
    """Compute directory size and file count using os.scandir with bounded depth."""
    total_size = 0
    file_count = 0
    try:
        with os.scandir(path) as it:
            for entry in it:
                try:
                    if entry.is_symlink():
                        continue
                    if entry.is_file(follow_symlinks=False):
                        total_size += entry.stat(follow_symlinks=False).st_size
                        file_count += 1
                    elif entry.is_dir(follow_symlinks=False):
                        if depth < max_depth:
                            sub_size, sub_count = _dir_size_fast(entry.path, max_depth, depth + 1)
                            total_size += sub_size
                            file_count += sub_count
                except (PermissionError, OSError):
                    continue
    except (PermissionError, OSError):
        pass
    return total_size, file_count


def scan_directory(target_path: str, max_items: int = 100, max_depth: int = 3) -> dict[str, Any]:
    """Scan a directory's immediate children, calculate sizes, and attach safety tags."""
    started = time.perf_counter()
    resolved = os.path.abspath(os.path.expanduser(target_path))
    if not os.path.exists(resolved):
        raise FileNotFoundError(f"Path does not exist: {resolved}")

    children: list[dict[str, Any]] = []
    total_bytes = 0
    safe_bytes = 0
    review_bytes = 0
    danger_bytes = 0

    try:
        with os.scandir(resolved) as it:
            for entry in it:
                try:
                    if entry.is_symlink():
                        continue
                    is_dir = entry.is_dir(follow_symlinks=False)
                    if is_dir:
                        size_bytes, item_count = _dir_size_fast(entry.path, max_depth=max_depth)
                    else:
                        size_bytes = entry.stat(follow_symlinks=False).st_size
                        item_count = 1

                    verdict = classify_path(entry.path, is_dir=is_dir)
                    total_bytes += size_bytes
                    if verdict.level == "safe":
                        safe_bytes += size_bytes
                    elif verdict.level == "review":
                        review_bytes += size_bytes
                    else:
                        danger_bytes += size_bytes

                    children.append(
                        {
                            "name": entry.name,
                            "path": entry.path,
                            "is_dir": is_dir,
                            "size_bytes": size_bytes,
                            "item_count": item_count,
                            "safety": verdict.level,
                            "category": verdict.category,
                            "reason": verdict.reason,
                        }
                    )
                except (PermissionError, OSError):
                    continue
    except PermissionError as exc:
        raise PermissionError(f"Access denied scanning {resolved}") from exc

    children.sort(key=lambda x: x["size_bytes"], reverse=True)
    parent = str(Path(resolved).parent) if Path(resolved).parent != Path(resolved) else None
    elapsed_ms = round((time.perf_counter() - started) * 1000, 1)

    return {
        "path": resolved,
        "parent": parent,
        "total_bytes": total_bytes,
        "summary": {
            "safe_bytes": safe_bytes,
            "review_bytes": review_bytes,
            "danger_bytes": danger_bytes,
        },
        "elapsed_ms": elapsed_ms,
        "total_children": len(children),
        "children": children[:max_items],
    }


def suggest_paths(query: str, include_files: bool = False, limit: int = 20) -> list[str]:
    """Return fast Windows/Linux Explorer-style path autocomplete suggestions."""
    raw = (query or "").strip()
    if not raw:
        drives = [d["mountpoint"] for d in get_drives_overview()]
        home = os.path.expanduser("~")
        return [home, *[d for d in drives if d != home]][:limit]

    expanded = os.path.expanduser(raw)
    ends_with_sep = expanded.endswith(("\\", "/"))

    if ends_with_sep or os.path.isdir(expanded):
        if ends_with_sep:
            parent_dir = expanded
            prefix = ""
        else:
            parent_dir = os.path.dirname(expanded) or expanded
            prefix = os.path.basename(expanded).lower()
    else:
        parent_dir = os.path.dirname(expanded)
        prefix = os.path.basename(expanded).lower()

    if not parent_dir or not os.path.isdir(parent_dir):
        return []

    dirs: list[str] = []
    files: list[str] = []
    try:
        with os.scandir(parent_dir) as it:
            for entry in it:
                try:
                    if prefix and not entry.name.lower().startswith(prefix):
                        continue
                    if entry.is_dir(follow_symlinks=False):
                        dirs.append(entry.path)
                    elif include_files and entry.is_file(follow_symlinks=False):
                        files.append(entry.path)
                except OSError:
                    continue
    except OSError:
        return []

    dirs.sort(key=str.lower)
    files.sort(key=str.lower)
    return (dirs + files)[:limit]
