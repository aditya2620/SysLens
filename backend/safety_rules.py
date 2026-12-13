"""Rule-based safety classification engine for Prism.

Classifies file and directory paths into three tiers:
- 'danger': Critical OS, boot, driver, or program files. Hardcoded untouchable.
- 'safe': Temp files, logs, build artifacts, and regenerable developer/browser caches.
- 'review': User files, downloads, installers, archives, or unknown items.
"""

from __future__ import annotations

import os
from dataclasses import dataclass
from pathlib import Path
from typing import Literal

SafetyLevel = Literal["safe", "review", "danger"]


@dataclass(frozen=True)
class SafetyVerdict:
    level: SafetyLevel
    category: str
    reason: str


# Hardcoded protected Windows & Linux system path prefixes (lowercased, normalized)
PROTECTED_PATH_PREFIXES = (
    "c:\\windows\\system32",
    "c:\\windows\\syswow64",
    "c:\\windows\\winsxs",
    "c:\\windows\\boot",
    "c:\\windows\\servicing",
    "c:\\windows\\fonts",
    "c:\\windows\\inf",
    "c:\\windows\\drivers",
    "c:\\program files",
    "c:\\program files (x86)",
    "c:\\programdata\\microsoft\\windows",
    "c:\\recovery",
    "c:\\$recycle.bin",
    "c:\\system volume information",
    "/bin",
    "/sbin",
    "/usr/bin",
    "/usr/sbin",
    "/lib",
    "/lib64",
    "/boot",
    "/etc",
    "/sys",
    "/proc",
    "/dev",
)

PROTECTED_EXACT_NAMES = {
    "pagefile.sys",
    "hiberfil.sys",
    "swapfile.sys",
    "bootmgr",
    "bootnxt",
    "ntldr",
    "ntuser.dat",
    "usrclass.dat",
}

PROTECTED_EXTENSIONS = {
    ".sys",
    ".drv",
    ".efi",
    ".mui",
}

# Regenerable developer & app caches (safe to delete)
SAFE_DIR_NAMES = {
    "node_modules",
    "__pycache__",
    ".pytest_cache",
    ".mypy_cache",
    ".ruff_cache",
    ".next",
    ".nuxt",
    ".parcel-cache",
    ".turbo",
    ".gradle",
    "temp",
    "tmp",
    "cache",
    "caches",
    "code cache",
    "gpucache",
    "shadercache",
    "crashdumps",
}

SAFE_PATH_MARKERS = (
    "\\appdata\\local\\temp",
    "\\windows\\temp",
    "\\windows\\prefetch",
    "\\appdata\\local\\microsoft\\windows\\inetcache",
    "\\appdata\\local\\google\\chrome\\user data\\default\\cache",
    "\\appdata\\local\\microsoft\\edge\\user data\\default\\cache",
    "\\appdata\\local\\npm-cache",
    "\\appdata\\local\\pip\\cache",
    "\\appdata\\local\\yarn\\cache",
    "\\.npm\\_cacache",
    "/.cache/",
    "/.npm/",
    "/var/tmp/",
    "/var/cache/",
)

SAFE_EXTENSIONS = {
    ".tmp",
    ".temp",
    ".log",
    ".dmp",
    ".bak",
    ".old",
    ".chk",
}

REVIEW_EXTENSIONS = {
    ".zip",
    ".rar",
    ".7z",
    ".tar",
    ".gz",
    ".iso",
    ".img",
    ".exe",
    ".msi",
    ".msix",
    ".dmg",
}


def classify_path(raw_path: str, is_dir: bool = False) -> SafetyVerdict:
    """Classify a filesystem path into safe, review, or danger."""
    norm = os.path.abspath(os.path.expanduser(raw_path)).lower()
    name = Path(norm).name
    ext = Path(norm).suffix

    # 1. Hardcoded untouchable system files & directories
    if name in PROTECTED_EXACT_NAMES:
        return SafetyVerdict(
            level="danger",
            category="System Critical",
            reason=f"'{name}' is a core Windows system or registry file.",
        )

    for prefix in PROTECTED_PATH_PREFIXES:
        if norm == prefix or norm.startswith(prefix + os.sep):
            return SafetyVerdict(
                level="danger",
                category="OS / Program Files",
                reason="Located inside a protected Windows or Program Files directory.",
            )

    if not is_dir and ext in PROTECTED_EXTENSIONS:
        return SafetyVerdict(
            level="danger",
            category="System Driver / Binary",
            reason=f"'{ext}' files are low-level drivers or boot binaries.",
        )

    # 2. Known safe-to-delete temp & cache locations
    for marker in SAFE_PATH_MARKERS:
        if marker in norm:
            return SafetyVerdict(
                level="safe",
                category="Temp / App Cache",
                reason="Temporary or regenerable application cache.",
            )

    if is_dir and name in SAFE_DIR_NAMES:
        if name in {"node_modules", "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".next", ".nuxt", ".gradle", ".turbo", ".parcel-cache"}:
            return SafetyVerdict(
                level="safe",
                category="Dev Cache",
                reason=f"'{name}' is a regenerable developer build/package cache.",
            )
        return SafetyVerdict(
            level="safe",
            category="Temp / Cache",
            reason=f"'{name}' holds temporary or cached data.",
        )

    if not is_dir and ext in SAFE_EXTENSIONS:
        return SafetyVerdict(
            level="safe",
            category="Logs & Temp Files",
            reason=f"'{ext}' files are typically logs, dumps, or temporary leftovers.",
        )

    # 3. Review-first categories
    if "\\downloads" in norm or "/downloads" in norm:
        return SafetyVerdict(
            level="review",
            category="Downloads",
            reason="Downloaded file — verify you no longer need it before recycling.",
        )

    if not is_dir and ext in REVIEW_EXTENSIONS:
        return SafetyVerdict(
            level="review",
            category="Archive / Installer",
            reason=f"'{ext}' archives or installers can often be removed once extracted/installed.",
        )

    if norm.startswith("c:\\windows"):
        return SafetyVerdict(
            level="danger",
            category="Windows Directory",
            reason="Inside the Windows directory — keep untouched unless verified.",
        )

    return SafetyVerdict(
        level="review",
        category="User / App Data",
        reason="General file or folder — review contents before deleting.",
    )
