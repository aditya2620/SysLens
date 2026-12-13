"""Local rule-based file & process intelligence engine for Prism (100% offline, no external AI APIs)."""

from __future__ import annotations

import os
from pathlib import Path
from typing import Any

from process_mgr import CRITICAL_PROCESSES, SAFE_TO_END_HINTS, TRUSTED_PROCESSES, find_locking_processes
from safety_rules import classify_path


def explain_with_ai(
    query: str,
    target_path: str | None = None,
    process_name: str | None = None,
) -> dict[str, Any]:
    """Analyze a file, folder, or running process using Prism's local rule engine."""
    if target_path:
        resolved = os.path.abspath(target_path)
        is_dir = os.path.isdir(resolved)
        verdict = classify_path(resolved, is_dir=is_dir)
        name = Path(resolved).name or resolved

        details: list[str] = [
            f"**{name}** is classified as **{verdict.level.upper()}** ({verdict.category}).",
            verdict.reason,
        ]

        if os.path.exists(resolved):
            if not is_dir:
                try:
                    size_mb = os.path.getsize(resolved) / (1024 * 1024)
                    details.append(f"Size on disk: {size_mb:.2f} MB.")
                except OSError:
                    pass
            locking = find_locking_processes(resolved)
            if locking:
                proc_list = ", ".join(f"{p['name']} (PID {p['pid']})" for p in locking[:5])
                details.append(f"Currently used/locked by: {proc_list}.")

        return {
            "source": "local-rule-engine",
            "safety": verdict.level,
            "category": verdict.category,
            "explanation": " ".join(details),
        }

    if process_name:
        low = process_name.lower()
        if low in CRITICAL_PROCESSES:
            return {
                "source": "local-rule-engine",
                "safety": "danger",
                "category": "Critical Windows Process",
                "explanation": f"**{process_name}**: {CRITICAL_PROCESSES[low]}",
            }
        if low in SAFE_TO_END_HINTS:
            return {
                "source": "local-rule-engine",
                "safety": "safe",
                "category": "Optional Helper",
                "explanation": f"**{process_name}**: {SAFE_TO_END_HINTS[low]}",
            }
        if low in TRUSTED_PROCESSES:
            return {
                "source": "local-rule-engine",
                "safety": "review",
                "category": "Trusted Application",
                "explanation": f"**{process_name}**: {TRUSTED_PROCESSES[low]}",
            }
        return {
            "source": "local-rule-engine",
            "safety": "review",
            "category": "Background Process",
            "explanation": (
                f"**{process_name}** is not in Syslens's built-in Windows critical list. "
                "Check its executable path in the Processes tab before ending it."
            ),
        }

    return {
        "source": "local-rule-engine",
        "safety": "review",
        "category": "Local Inspector",
        "explanation": (
            f"Syslens runs 100% locally without external AI APIs. "
            f"Enter a file/folder path or process name above to inspect \"{query}\" using Syslens's built-in rules and lock detection."
        ),
    }
