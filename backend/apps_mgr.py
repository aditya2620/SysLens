"""Cross-platform installed & system applications inspector for Syslens."""

from __future__ import annotations

import os
import time
from datetime import datetime
from pathlib import Path
from typing import Any

import psutil


def _detect_stack(install_dir: str | None, name: str = "") -> str:
    """Heuristically detect the technology stack of an application from its install folder."""
    if not install_dir or not os.path.isdir(install_dir):
        low = name.lower()
        if any(k in low for k in ("microsoft edge", "chrome", "brave")):
            return "Chromium / C++"
        return "Native / Unknown"

    norm = install_dir.lower()
    if "\\windows\\systemapps" in norm or "\\windowsapps\\" in norm:
        return "UWP / WinUI"

    entries: set[str] = set()
    try:
        with os.scandir(install_dir) as it:
            for idx, entry in enumerate(it):
                entries.add(entry.name.lower())
                if idx > 150:
                    break
    except OSError:
        return "Native / Restricted"

    if any("app.asar" in e or e == "electron.exe" for e in entries) or (
        "resources" in entries and "chrome_100_percent.pak" in entries
    ):
        return "Electron (Node + Chromium)"
    if "libcef.dll" in entries or "chrome_elf.dll" in entries:
        return "Chromium / CEF"
    if "webview2loader.dll" in entries:
        return "WebView2 / Hybrid"
    if any(e.startswith("qt6") or e.startswith("qt5") or "libqt" in e for e in entries):
        return "Qt (C++)"
    if any(e.endswith(".runtimeconfig.json") or e in {"coreclr.dll", "clr.dll"} for e in entries):
        return ".NET (C#)"
    if "jvm.dll" in entries or "jre" in entries or any(e.endswith(".jar") for e in entries):
        return "Java / JVM"
    if any(e.startswith("python3") or e == "python.exe" for e in entries):
        return "Python"
    if "node.exe" in entries or "node_modules" in entries:
        return "Node.js"
    if any(e.startswith("vcruntime") or e.startswith("msvcp") for e in entries):
        return "C / C++ (MSVC)"
    return "Native Binary"


def _activity_info(install_dir: str | None, is_running: bool) -> tuple[int | None, str | None, str]:
    """Return (inactive_days, last_active_iso, activity_status)."""
    if is_running:
        return 0, datetime.now().strftime("%Y-%m-%d"), "running"

    if not install_dir or not os.path.exists(install_dir):
        return None, None, "unknown"

    latest_ts = 0.0
    try:
        st = os.stat(install_dir)
        latest_ts = max(st.st_atime, st.st_mtime)
        if os.path.isdir(install_dir):
            with os.scandir(install_dir) as it:
                for idx, entry in enumerate(it):
                    if entry.name.lower().endswith((".exe", ".dll", ".so")) or idx < 15:
                        try:
                            est = entry.stat(follow_symlinks=False)
                            latest_ts = max(latest_ts, est.st_atime, est.st_mtime)
                        except OSError:
                            continue
                    if idx >= 30:
                        break
    except OSError:
        return None, None, "unknown"

    if latest_ts <= 0:
        return None, None, "unknown"

    days = max(0, int((time.time() - latest_ts) // 86400))
    iso = datetime.fromtimestamp(latest_ts).strftime("%Y-%m-%d")
    if days <= 14:
        status = "recent"
    elif days < 60:
        status = "idle"
    else:
        status = "unused_long_time"
    return days, iso, status


def _running_process_index() -> list[dict[str, Any]]:
    """Snapshot running processes with exe path, RAM, and CPU."""
    procs: list[dict[str, Any]] = []
    for proc in psutil.process_iter(["pid", "name", "exe", "memory_info", "cpu_percent"]):
        try:
            info = proc.info
            mem = info.get("memory_info")
            procs.append(
                {
                    "pid": info["pid"],
                    "name": (info.get("name") or "").lower(),
                    "exe": (info.get("exe") or "").lower(),
                    "ram_mb": round((mem.rss / (1024 * 1024)), 1) if mem else 0.0,
                    "cpu": round(info.get("cpu_percent") or 0.0, 1),
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue
    return procs


def _match_running_procs(
    app_name: str,
    install_dir: str | None,
    exe_hint: str | None,
    proc_index: list[dict[str, Any]],
) -> tuple[bool, list[int], float, float]:
    """Match an application to running processes."""
    norm_dir = os.path.normpath(install_dir).lower() if install_dir else ""
    hint_name = Path(exe_hint).name.lower() if exe_hint else ""
    clean_app = app_name.lower().split("(")[0].strip()

    pids: list[int] = []
    ram = 0.0
    cpu = 0.0

    for p in proc_index:
        matched = False
        if norm_dir and len(norm_dir) > 4 and p["exe"].startswith(norm_dir):
            matched = True
        elif hint_name and p["name"] == hint_name:
            matched = True
        elif len(clean_app) >= 4 and clean_app.replace(" ", "") in p["name"].replace(".exe", "").replace(" ", ""):
            matched = True

        if matched:
            pids.append(p["pid"])
            ram += p["ram_mb"]
            cpu += p["cpu"]

    return len(pids) > 0, pids, round(ram, 1), round(cpu, 1)


def _format_install_date(raw: str | None) -> str | None:
    if not raw:
        return None
    raw = raw.strip()
    if len(raw) == 8 and raw.isdigit():
        return f"{raw[:4]}-{raw[4:6]}-{raw[6:8]}"
    return raw


def _collect_windows_apps(proc_index: list[dict[str, Any]]) -> list[dict[str, Any]]:
    import winreg

    apps: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    reg_paths = [
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall"),
        (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall"),
    ]

    for root, subkey_path in reg_paths:
        try:
            with winreg.OpenKey(root, subkey_path) as key:
                count = winreg.QueryInfoKey(key)[0]
                for i in range(count):
                    try:
                        sub_name = winreg.EnumKey(key, i)
                        with winreg.OpenKey(key, sub_name) as sub:
                            def _val(field: str) -> Any:
                                try:
                                    return winreg.QueryValueEx(sub, field)[0]
                                except OSError:
                                    return None

                            name = _val("DisplayName")
                            if not name or not isinstance(name, str):
                                continue
                            if _val("SystemComponent") == 1:
                                continue

                            low_name = name.strip().lower()
                            if low_name in seen_names:
                                continue
                            seen_names.add(low_name)

                            install_loc = _val("InstallLocation")
                            display_icon = _val("DisplayIcon")
                            exe_hint = None
                            if isinstance(display_icon, str) and display_icon:
                                exe_hint = display_icon.split(",")[0].strip().strip('"')
                                if (not install_loc) and os.path.exists(exe_hint):
                                    install_loc = os.path.dirname(exe_hint)

                            publisher = _val("Publisher") or "Unknown"
                            version = _val("DisplayVersion") or "—"
                            install_date = _format_install_date(_val("InstallDate"))
                            est_kb = _val("EstimatedSize")
                            size_mb = round(est_kb / 1024, 1) if isinstance(est_kb, int) and est_kb > 0 else None

                            is_sys = (
                                "microsoft windows" in str(publisher).lower()
                                or (isinstance(install_loc, str) and install_loc.lower().startswith("c:\\windows\\"))
                            )
                            category = "system" if is_sys else "installed"
                            is_running, pids, ram_mb, cpu = _match_running_procs(name, install_loc, exe_hint, proc_index)
                            stack = _detect_stack(install_loc, name)
                            inactive_days, last_active, activity_status = _activity_info(install_loc, is_running)

                            apps.append(
                                {
                                    "name": name.strip(),
                                    "category": category,
                                    "publisher": str(publisher),
                                    "version": str(version),
                                    "stack": stack,
                                    "install_location": install_loc or None,
                                    "install_date": install_date,
                                    "size_mb": size_mb,
                                    "is_running": is_running,
                                    "pids": pids,
                                    "ram_mb": ram_mb,
                                    "cpu_percent": cpu,
                                    "inactive_days": inactive_days,
                                    "last_active": last_active,
                                    "activity_status": activity_status,
                                }
                            )
                    except OSError:
                        continue
        except OSError:
            continue

    # Built-in Windows System Apps (SystemApps + core utilities)
    system_apps_dir = r"C:\Windows\SystemApps"
    if os.path.isdir(system_apps_dir):
        try:
            with os.scandir(system_apps_dir) as it:
                for entry in it:
                    if not entry.is_dir():
                        continue
                    friendly = entry.name.split("_")[0].replace("Microsoft.", "").replace("Windows.", "")
                    if friendly.lower() in seen_names:
                        continue
                    seen_names.add(friendly.lower())
                    is_running, pids, ram_mb, cpu = _match_running_procs(friendly, entry.path, None, proc_index)
                    inactive_days, last_active, activity_status = _activity_info(entry.path, is_running)
                    apps.append(
                        {
                            "name": friendly,
                            "category": "system",
                            "publisher": "Microsoft Windows",
                            "version": "Built-in",
                            "stack": "UWP / WinUI",
                            "install_location": entry.path,
                            "install_date": None,
                            "size_mb": None,
                            "is_running": is_running,
                            "pids": pids,
                            "ram_mb": ram_mb,
                            "cpu_percent": cpu,
                            "inactive_days": inactive_days,
                            "last_active": last_active,
                            "activity_status": activity_status,
                        }
                    )
        except OSError:
            pass

    core_win_apps = [
        ("Windows Explorer", "explorer.exe", r"C:\Windows"),
        ("Task Manager", "Taskmgr.exe", r"C:\Windows\System32"),
        ("Windows Terminal / PowerShell", "powershell.exe", r"C:\Windows\System32\WindowsPowerShell\v1.0"),
        ("Command Prompt", "cmd.exe", r"C:\Windows\System32"),
        ("Notepad", "notepad.exe", r"C:\Windows\System32"),
        ("Microsoft Defender", "MsMpEng.exe", r"C:\ProgramData\Microsoft\Windows Defender"),
    ]
    for cname, cexe, cdir in core_win_apps:
        if cname.lower() in seen_names:
            continue
        seen_names.add(cname.lower())
        is_running, pids, ram_mb, cpu = _match_running_procs(cname, None, cexe, proc_index)
        inactive_days, last_active, activity_status = _activity_info(os.path.join(cdir, cexe), is_running)
        apps.append(
            {
                "name": cname,
                "category": "system",
                "publisher": "Microsoft Windows",
                "version": "OS Core",
                "stack": "C / C++ (Win32)",
                "install_location": cdir,
                "install_date": None,
                "size_mb": None,
                "is_running": is_running,
                "pids": pids,
                "ram_mb": ram_mb,
                "cpu_percent": cpu,
                "inactive_days": inactive_days,
                "last_active": last_active,
                "activity_status": activity_status,
            }
        )

    return apps


def _collect_linux_apps(proc_index: list[dict[str, Any]]) -> list[dict[str, Any]]:
    apps: list[dict[str, Any]] = []
    seen: set[str] = set()
    desktop_dirs = ["/usr/share/applications", os.path.expanduser("~/.local/share/applications")]

    for d in desktop_dirs:
        if not os.path.isdir(d):
            continue
        try:
            with os.scandir(d) as it:
                for entry in it:
                    if not entry.name.endswith(".desktop"):
                        continue
                    name = None
                    exec_cmd = None
                    categories = ""
                    try:
                        with open(entry.path, "r", encoding="utf-8", errors="ignore") as f:
                            for line in f:
                                if line.startswith("Name=") and not name:
                                    name = line.split("=", 1)[1].strip()
                                elif line.startswith("Exec=") and not exec_cmd:
                                    exec_cmd = line.split("=", 1)[1].strip().split()[0]
                                elif line.startswith("Categories="):
                                    categories = line.split("=", 1)[1].strip()
                    except OSError:
                        continue
                    if not name or name.lower() in seen:
                        continue
                    seen.add(name.lower())
                    is_sys = "System" in categories or (exec_cmd or "").startswith(("/bin/", "/sbin/", "/usr/sbin/"))
                    install_dir = os.path.dirname(exec_cmd) if exec_cmd and os.path.isabs(exec_cmd) else None
                    is_running, pids, ram_mb, cpu = _match_running_procs(name, install_dir, exec_cmd, proc_index)
                    inactive_days, last_active, activity_status = _activity_info(exec_cmd, is_running)
                    apps.append(
                        {
                            "name": name,
                            "category": "system" if is_sys else "installed",
                            "publisher": "Linux Package",
                            "version": "—",
                            "stack": _detect_stack(install_dir, name),
                            "install_location": install_dir or exec_cmd,
                            "install_date": None,
                            "size_mb": None,
                            "is_running": is_running,
                            "pids": pids,
                            "ram_mb": ram_mb,
                            "cpu_percent": cpu,
                            "inactive_days": inactive_days,
                            "last_active": last_active,
                            "activity_status": activity_status,
                        }
                    )
        except OSError:
            continue

    return apps


def list_applications() -> dict[str, Any]:
    """Return installed and system applications with stack, RAM, running status, and inactivity."""
    proc_index = _running_process_index()
    if os.name == "nt":
        apps = _collect_windows_apps(proc_index)
    else:
        apps = _collect_linux_apps(proc_index)

    # Sort: running apps by RAM desc first, then alphabetically
    apps.sort(key=lambda a: (not a["is_running"], -a["ram_mb"], a["name"].lower()))

    installed_count = sum(1 for a in apps if a["category"] == "installed")
    system_count = sum(1 for a in apps if a["category"] == "system")
    running_count = sum(1 for a in apps if a["is_running"])
    unused_count = sum(1 for a in apps if a["activity_status"] == "unused_long_time")

    return {
        "count": len(apps),
        "installed_count": installed_count,
        "system_count": system_count,
        "running_count": running_count,
        "unused_count": unused_count,
        "applications": apps,
    }
