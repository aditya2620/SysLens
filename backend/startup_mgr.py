"""Cross-platform Startup Bloat & Open Network Ports inspector for Syslens."""

from __future__ import annotations

import os
import socket
from pathlib import Path
from typing import Any

import psutil


def _extract_exe_name(command: str) -> str:
    cmd = command.strip()
    if cmd.startswith('"'):
        end = cmd.find('"', 1)
        if end != -1:
            cmd = cmd[1:end]
    else:
        cmd = cmd.split()[0] if cmd else ""
    return Path(cmd).name.lower() if cmd else ""


def _running_by_name() -> dict[str, dict[str, Any]]:
    by_name: dict[str, dict[str, Any]] = {}
    for proc in psutil.process_iter(["pid", "name", "memory_info"]):
        try:
            name = (proc.info.get("name") or "").lower()
            mem = proc.info.get("memory_info")
            ram_mb = round((mem.rss / (1024 * 1024)), 1) if mem else 0.0
            entry = by_name.setdefault(name, {"pids": [], "ram_mb": 0.0})
            entry["pids"].append(proc.info["pid"])
            entry["ram_mb"] = round(entry["ram_mb"] + ram_mb, 1)
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue
    return by_name


def _classify_startup_impact(name: str, exe_name: str) -> str:
    low = f"{name} {exe_name}".lower()
    if any(k in low for k in ("securityhealth", "defender", "onedrive", "audio", "realtek", "intel", "nvidia", "amd")):
        return "system"
    return "optional"


def list_startup_apps() -> dict[str, Any]:
    """List apps configured to auto-start on boot with live running status and RAM."""
    running = _running_by_name()
    items: list[dict[str, Any]] = []

    if os.name == "nt":
        import winreg

        run_keys = [
            (winreg.HKEY_CURRENT_USER, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", "Registry (Current User)"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\Microsoft\Windows\CurrentVersion\Run", "Registry (All Users)"),
            (winreg.HKEY_LOCAL_MACHINE, r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Run", "Registry (32-bit)"),
        ]
        for root, path, label in run_keys:
            try:
                with winreg.OpenKey(root, path) as key:
                    _, val_count, _ = winreg.QueryInfoKey(key)
                    for i in range(val_count):
                        try:
                            name, cmd, _ = winreg.EnumValue(key, i)
                            exe_name = _extract_exe_name(str(cmd))
                            proc_match = running.get(exe_name)
                            items.append(
                                {
                                    "name": str(name),
                                    "command": str(cmd),
                                    "source": label,
                                    "impact": _classify_startup_impact(str(name), exe_name),
                                    "is_running": proc_match is not None,
                                    "ram_mb": proc_match["ram_mb"] if proc_match else 0.0,
                                    "pids": proc_match["pids"] if proc_match else [],
                                }
                            )
                        except OSError:
                            continue
            except OSError:
                continue

        startup_dir = os.path.expandvars(r"%APPDATA%\Microsoft\Windows\Start Menu\Programs\Startup")
        if os.path.isdir(startup_dir):
            try:
                with os.scandir(startup_dir) as it:
                    for entry in it:
                        if entry.name.lower() == "desktop.ini":
                            continue
                        stem = Path(entry.name).stem.lower()
                        proc_match = running.get(f"{stem}.exe")
                        items.append(
                            {
                                "name": Path(entry.name).stem,
                                "command": entry.path,
                                "source": "Startup Folder",
                                "impact": _classify_startup_impact(entry.name, stem),
                                "is_running": proc_match is not None,
                                "ram_mb": proc_match["ram_mb"] if proc_match else 0.0,
                                "pids": proc_match["pids"] if proc_match else [],
                            }
                        )
            except OSError:
                pass
    else:
        autostart_dirs = [
            (os.path.expanduser("~/.config/autostart"), "User Autostart"),
            ("/etc/xdg/autostart", "System Autostart"),
        ]
        for folder, label in autostart_dirs:
            if not os.path.isdir(folder):
                continue
            try:
                with os.scandir(folder) as it:
                    for entry in it:
                        if not entry.name.endswith(".desktop"):
                            continue
                        name = Path(entry.name).stem
                        cmd = ""
                        try:
                            with open(entry.path, "r", encoding="utf-8", errors="ignore") as f:
                                for line in f:
                                    if line.startswith("Name="):
                                        name = line.split("=", 1)[1].strip()
                                    elif line.startswith("Exec="):
                                        cmd = line.split("=", 1)[1].strip()
                        except OSError:
                            continue
                        exe_name = _extract_exe_name(cmd)
                        proc_match = running.get(exe_name)
                        items.append(
                            {
                                "name": name,
                                "command": cmd or entry.path,
                                "source": label,
                                "impact": _classify_startup_impact(name, exe_name),
                                "is_running": proc_match is not None,
                                "ram_mb": proc_match["ram_mb"] if proc_match else 0.0,
                                "pids": proc_match["pids"] if proc_match else [],
                            }
                        )
            except OSError:
                continue

    items.sort(key=lambda x: (not x["is_running"], -x["ram_mb"], x["name"].lower()))
    return {
        "count": len(items),
        "running_count": sum(1 for i in items if i["is_running"]),
        "total_ram_mb": round(sum(i["ram_mb"] for i in items), 1),
        "items": items,
    }


def list_open_ports(limit: int = 150) -> dict[str, Any]:
    """List active listening and established TCP/UDP sockets mapped to processes."""
    pid_names: dict[int, str] = {}
    for proc in psutil.process_iter(["pid", "name"]):
        try:
            pid_names[proc.info["pid"]] = proc.info.get("name") or "unknown"
        except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess):
            continue

    ports: list[dict[str, Any]] = []
    seen: set[tuple[Any, ...]] = set()
    try:
        conns = psutil.net_connections(kind="inet")
    except (psutil.AccessDenied, PermissionError, RuntimeError, OSError):
        conns = []
        for proc in psutil.process_iter(["pid"]):
            try:
                for pc in proc.net_connections(kind="inet"):
                    conns.append((proc.info["pid"], pc))
            except (psutil.NoSuchProcess, psutil.AccessDenied, psutil.ZombieProcess, RuntimeError, OSError):
                continue

    for item in conns:
        if isinstance(item, tuple):
            pid, c = item
        else:
            c = item
            pid = c.pid or 0
        if not c.laddr:
            continue
        proto = "TCP" if c.type == socket.SOCK_STREAM else "UDP"
        status = c.status or ("LISTEN" if proto == "UDP" else "UNKNOWN")
        if status not in {"LISTEN", "ESTABLISHED", "NONE"}:
            continue
        key = (pid, proto, c.laddr.ip, c.laddr.port, status)
        if key in seen:
            continue
        seen.add(key)
        remote = f"{c.raddr.ip}:{c.raddr.port}" if c.raddr else "—"
        ports.append(
            {
                "pid": pid,
                "process_name": pid_names.get(pid, "System" if pid == 0 else "unknown"),
                "protocol": proto,
                "local_addr": c.laddr.ip,
                "port": c.laddr.port,
                "remote_addr": remote,
                "status": "LISTEN" if status == "NONE" else status,
            }
        )

    ports.sort(key=lambda p: (p["status"] != "LISTEN", p["port"]))
    return {"count": len(ports), "ports": ports[:limit]}
