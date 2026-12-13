"""Running process analyzer & safe termination using psutil."""

from __future__ import annotations

import os
from typing import Any, Literal

import psutil

ProcessRisk = Literal["critical", "trusted", "safe_to_end", "unknown"]

CRITICAL_PROCESSES: dict[str, str] = {
    "system": "Windows NT Kernel & System process. Never terminate.",
    "system idle process": "CPU idle loop accounting. Not a real killable process.",
    "registry": "Windows Registry kernel hive manager.",
    "smss.exe": "Session Manager Subsystem — initializes Windows user sessions.",
    "csrss.exe": "Client/Server Runtime Subsystem — critical Windows console & GUI core.",
    "wininit.exe": "Windows Initialization Process — launches core services.",
    "winlogon.exe": "Windows Logon Manager — handles sign-in and lock screen.",
    "services.exe": "Service Control Manager — manages all Windows background services.",
    "lsass.exe": "Local Security Authority — enforces Windows security & logins.",
    "svchost.exe": "Service Host — runs essential Windows system services.",
    "dwm.exe": "Desktop Window Manager — renders Windows desktop & compositing.",
    "explorer.exe": "Windows Shell & File Explorer — taskbar, desktop, and folders.",
    "audiodg.exe": "Windows Audio Device Graph Isolation.",
    "spoolsv.exe": "Print Spooler service.",
    "taskmgr.exe": "Windows Task Manager.",
    "msmpeng.exe": "Windows Defender Antivirus engine.",
    "securityhealthservice.exe": "Windows Security Health service.",
    "systemd": "Linux init system & service manager. Never terminate.",
    "init": "System init process (PID 1). Never terminate.",
    "kthreadd": "Linux kernel thread daemon.",
    "systemd-journald": "Linux system log daemon.",
    "systemd-udevd": "Linux device manager daemon.",
    "dbus-daemon": "Linux D-Bus message bus daemon.",
}

TRUSTED_PROCESSES: dict[str, str] = {
    "chrome.exe": "Google Chrome web browser.",
    "msedge.exe": "Microsoft Edge web browser.",
    "firefox.exe": "Mozilla Firefox web browser.",
    "code.exe": "Visual Studio Code editor.",
    "electron.exe": "Electron desktop app runtime.",
    "node.exe": "Node.js JavaScript runtime.",
    "python.exe": "Python interpreter.",
    "pythonw.exe": "Python background interpreter.",
    "pwsh.exe": "PowerShell 7 shell.",
    "powershell.exe": "Windows PowerShell.",
    "cmd.exe": "Windows Command Prompt.",
    "windowsterminal.exe": "Windows Terminal.",
    "wt.exe": "Windows Terminal.",
    "discord.exe": "Discord chat & voice client.",
    "spotify.exe": "Spotify music player.",
    "steam.exe": "Steam gaming client.",
    "onedrive.exe": "Microsoft OneDrive cloud sync.",
}

SAFE_TO_END_HINTS: dict[str, str] = {
    "acrotray.exe": "Adobe Acrobat tray helper — safe to close if not using Acrobat.",
    "ccleaner64.exe": "CCleaner background monitor.",
    "cortana.exe": "Cortana assistant background process.",
    "gamebar.exe": "Xbox Game Bar overlay.",
    "yourphone.exe": "Phone Link background sync.",
    "phoneexperiencehost.exe": "Microsoft Phone Link host.",
    "searchapp.exe": "Windows Search UI cache (restarts automatically if needed).",
    "microsoftedgeupdate.exe": "Edge auto-updater.",
    "googleupdate.exe": "Google auto-updater.",
}


def _classify_process(name: str, exe: str | None) -> tuple[ProcessRisk, str]:
    low = name.lower()
    if low in CRITICAL_PROCESSES:
        return "critical", CRITICAL_PROCESSES[low]
    if low in SAFE_TO_END_HINTS:
        return "safe_to_end", SAFE_TO_END_HINTS[low]
    if low in TRUSTED_PROCESSES:
        return "trusted", TRUSTED_PROCESSES[low]
    if exe and exe.lower().startswith("c:\\windows\\"):
        return "critical", "Windows OS executable located inside C:\\Windows."
    if exe and exe.startswith(("/sbin/", "/usr/sbin/", "/lib/systemd/")):
        return "critical", "Core Linux system daemon."
    return "unknown", "Third-party or background application process."


def list_processes(limit: int = 150) -> list[dict[str, Any]]:
    """Return running processes sorted by memory usage descending."""
    results: list[dict[str, Any]] = []
    for proc in psutil.process_iter(["pid", "name", "exe", "memory_info", "cpu_percent", "status", "username"]):
        try:
            info = proc.info
            name = info.get("name") or "unknown"
            exe = info.get("exe")
            mem_info = info.get("memory_info")
            mem_mb = round((mem_info.rss / (1024 * 1024)), 1) if mem_info else 0.0
            cpu = round(info.get("cpu_percent") or 0.0, 1)
            risk, description = _classify_process(name, exe)

            results.append(
                {
                    "pid": info["pid"],
                    "name": name,
                    "exe": exe,
                    "memory_mb": mem_mb,
                    "cpu_percent": cpu,
                    "status": info.get("status") or "running",
                    "username": info.get("username"),
                    "risk": risk,
                    "description": description,
                    "can_terminate": risk != "critical" and info["pid"] != os.getpid(),
                }
            )
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    results.sort(key=lambda p: p["memory_mb"], reverse=True)
    return results[:limit]


def terminate_process(pid: int) -> dict[str, Any]:
    """Safely terminate a non-critical process."""
    if pid == os.getpid():
        raise PermissionError("Cannot terminate Syslens's own backend process.")

    try:
        proc = psutil.Process(pid)
        name = proc.name()
        exe = None
        try:
            exe = proc.exe()
        except (psutil.AccessDenied, psutil.NoSuchProcess):
            pass

        risk, reason = _classify_process(name, exe)
        if risk == "critical":
            raise PermissionError(f"Refusing to terminate critical system process '{name}': {reason}")

        proc.terminate()
        proc.wait(timeout=3)
        return {"terminated": True, "pid": pid, "name": name}
    except psutil.NoSuchProcess as exc:
        raise FileNotFoundError(f"Process {pid} no longer exists.") from exc
    except psutil.AccessDenied as exc:
        raise PermissionError(f"Access denied terminating PID {pid}. Try running as administrator.") from exc


def find_locking_processes(target_path: str, max_duration_s: float = 0.35) -> list[dict[str, Any]]:
    """Find processes that have open file handles or executables matching target_path."""
    import time

    started = time.perf_counter()
    norm_target = os.path.normpath(target_path).lower()
    is_file = os.path.isfile(target_path)
    matches: list[dict[str, Any]] = []

    for proc in psutil.process_iter(["pid", "name", "exe"]):
        if time.perf_counter() - started > max_duration_s:
            break
        try:
            exe = proc.info.get("exe")
            if exe and os.path.normpath(exe).lower().startswith(norm_target):
                matches.append({"pid": proc.info["pid"], "name": proc.info["name"], "match": exe})
                continue
            if not is_file:
                continue
            for f in proc.open_files():
                if os.path.normpath(f.path).lower().startswith(norm_target):
                    matches.append({"pid": proc.info["pid"], "name": proc.info["name"], "match": f.path})
                    break
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    return matches
