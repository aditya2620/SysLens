"""Safe cleanup & Recycle Bin operations for Prism."""

from __future__ import annotations

import os
from typing import Any

from send2trash import send2trash

from safety_rules import classify_path


def _path_size(path: str) -> int:
    if os.path.isfile(path):
        try:
            return os.path.getsize(path)
        except OSError:
            return 0
    total = 0
    for root, _, files in os.walk(path):
        for f in files:
            try:
                total += os.path.getsize(os.path.join(root, f))
            except OSError:
                continue
    return total


def recycle_paths(paths: list[str]) -> dict[str, Any]:
    """Move approved non-danger paths to the Windows Recycle Bin."""
    recycled: list[str] = []
    blocked: list[dict[str, str]] = []
    errors: list[dict[str, str]] = []
    freed_bytes = 0

    for raw in paths:
        norm = os.path.abspath(raw)
        if not os.path.exists(norm):
            errors.append({"path": norm, "error": "Path does not exist"})
            continue

        verdict = classify_path(norm, is_dir=os.path.isdir(norm))
        if verdict.level == "danger":
            blocked.append({"path": norm, "reason": verdict.reason})
            continue

        size = _path_size(norm)
        try:
            send2trash(norm)
            if os.path.exists(norm):
                errors.append({"path": norm, "error": "Item could not be moved to Recycle Bin (it may be locked or protected)."})
                continue
            recycled.append(norm)
            freed_bytes += size
        except Exception as exc:
            errors.append({"path": norm, "error": str(exc)})

    return {
        "recycled": recycled,
        "blocked": blocked,
        "errors": errors,
        "freed_bytes": freed_bytes,
    }


def get_safe_cleanup_suggestions() -> list[dict[str, Any]]:
    """Scan common Windows or Linux temp & cache locations for safe cleanup suggestions."""
    if os.name == "nt":
        candidates = [
            ("User Temp Folder", os.environ.get("TEMP") or os.path.expanduser("~\\AppData\\Local\\Temp")),
            ("Windows Temp Folder", "C:\\Windows\\Temp"),
            ("npm Cache", os.path.expanduser("~\\AppData\\Local\\npm-cache")),
            ("pip Cache", os.path.expanduser("~\\AppData\\Local\\pip\\cache")),
        ]
    else:
        candidates = [
            ("System Temp (/tmp)", "/tmp"),
            ("User Cache (~/.cache)", os.path.expanduser("~/.cache")),
            ("pip Cache", os.path.expanduser("~/.cache/pip")),
            ("npm Cache", os.path.expanduser("~/.npm/_cacache")),
        ]

    suggestions: list[dict[str, Any]] = []
    for label, folder in candidates:
        if not folder or not os.path.isdir(folder):
            continue
        items: list[dict[str, Any]] = []
        total = 0
        try:
            with os.scandir(folder) as it:
                for entry in it:
                    try:
                        sz = entry.stat(follow_symlinks=False).st_size if entry.is_file(follow_symlinks=False) else _path_size(entry.path)
                        total += sz
                        items.append({"name": entry.name, "path": entry.path, "size_bytes": sz})
                    except OSError:
                        continue
        except OSError:
            continue

        items.sort(key=lambda x: x["size_bytes"], reverse=True)
        suggestions.append(
            {
                "label": label,
                "path": folder,
                "total_bytes": total,
                "item_count": len(items),
                "top_items": items[:15],
            }
        )

    return suggestions
