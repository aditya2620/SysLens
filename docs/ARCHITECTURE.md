# SysLens — Architecture & How It Works

SysLens is a **100% local, cross-platform (Windows & Linux)** disk, process, and cleanup utility. Because it reads your local filesystem, running processes, and Recycle Bin/Trash, **both the backend and frontend run locally on your machine** rather than on a remote cloud server.

---

## System Overview

```
┌────────────────────────────────────────────────────────────┐
│                Electron / Browser UI (React)               │
│                  http://localhost:5173                     │
│  Dashboard · Disk Explorer · Applications · Dev & Cache Radar ·
  Processes & Ports · Duplicates · Safe Cleanup
└─────────────────────────────┬──────────────────────────────┘
                              │ HTTP REST (127.0.0.1:8000)
┌─────────────────────────────▼──────────────────────────────┐
│                 Python FastAPI Backend                     │
│  scanner.py · apps_mgr.py · startup_mgr.py · dev_radar.py ·│
│  safety_rules.py · process_mgr.py · duplicate_finder.py ·  │
│  cleanup.py                                                │
└─────────────────────────────┬──────────────────────────────┘
                              │
        ┌─────────────────────┼─────────────────────┐
        ▼                     ▼                     ▼
  Local Filesystem      OS Process Table      Recycle Bin / Trash
  (os.scandir, SHA256)  (psutil)              (send2trash)
```

---

## How Each Module Works

### 1. Disk Scanner (`backend/scanner.py`)
- **Drive Overview (`get_drives_overview`)**: Uses `psutil.disk_partitions()` and `psutil.disk_usage()` to list mounted drives/partitions with total, used, and free bytes.
- **Directory Tree Scan (`scan_directory`)**: Uses `os.scandir()` with bounded recursion (`max_depth=3`, `max_items=100`) to compute folder sizes quickly without following symlinks, sorts children largest-first, and attaches a safety classification to each item.

### 2. Safety Rule Engine (`backend/safety_rules.py`)
- **`classify_path(raw_path, is_dir)`**: Resolves the absolute normalized path (`os.path.abspath(os.path.expanduser(...))`) and classifies it into one of three tiers:
  - **`danger` (Protected)**: Hardcoded OS-critical paths (`C:\Windows\System32`, `Program Files`, `/bin`, `/sbin`, `/usr/bin`, `/etc`, `/boot`, drivers, `pagefile.sys`, etc.). Cannot be deleted through SysLens.
  - **`safe` (Safe to Clean)**: Regenerable developer/app caches (`node_modules`, `__pycache__`, `.gradle`, `pip`/`npm` caches), temp directories (`%TEMP%`, `/tmp`), and `.log`/`.tmp`/`.dmp` files.
  - **`review` (Review First)**: User files, `Downloads`, archives (`.zip`, `.iso`), and installers (`.exe`, `.msi`).

### 3. Running Process Analyzer (`backend/process_mgr.py`)
- **`list_processes()`**: Iterates active processes via `psutil.process_iter()`, sorted by RAM usage, and classifies each into `critical`, `trusted`, `safe_to_end`, or `unknown`.
- **`terminate_process(pid)`**: Refuses to kill `critical` OS processes (e.g. `csrss.exe`, `svchost.exe`, `systemd`, `init`) or SysLens itself.
- **`find_locking_processes(target_path)`**: Checks running executables and open file handles (`proc.open_files()`) within a `0.35s` time budget to identify which process may be locking a file.

### 4. Duplicate File Detector (`backend/duplicate_finder.py`)
- **`find_duplicates()`**: Uses a fast 3-stage pipeline (skipping `node_modules` and `.git`):
  1. Group files by exact byte size.
  2. Compute a 64 KB partial SHA-256 hash for size collisions.
  3. Compute the full SHA-256 hash only for partial-hash matches, recommending the shortest/first path to keep.

### 5. Safe Cleanup & Recycle Bin (`backend/cleanup.py`)
- **`get_safe_cleanup_suggestions()`**: Scans OS-specific temp and package-manager cache folders (`%TEMP%`, `C:\Windows\Temp`, `npm-cache`, `pip\cache` on Windows; `/tmp`, `~/.cache`, `~/.cache/pip`, `~/.npm/_cacache` on Linux).
- **`recycle_paths(paths)`**: Blocks any `danger`-classified path, moves approved items to the OS Recycle Bin / Trash using `send2trash`, and verifies whether the item was actually removed.

### 6. Applications & Startup Inspector (`backend/apps_mgr.py`, `backend/startup_mgr.py`)
- **`list_applications()`**: Reads installed and system apps (Windows Registry / `SystemApps` and Linux `.desktop` entries), matches active `psutil` processes for live RAM/CPU/PIDs, and flags apps inactive for 60+ days.
- **`list_startup_apps()` & `list_open_ports()`**: Lists boot-time Run/Autostart entries with live RAM impact, and maps listening/established TCP & UDP ports to owning processes.

### 7. Dev & Cache Radar (`backend/dev_radar.py`)
- **`scan_dev_caches()`**: Uses early-stop `os.scandir` traversal to locate `node_modules`, `.venv`, `venv`, `__pycache__`, `.gradle`, `.next`, and `target/` directories, flagging stale caches untouched for 30+ days.

---

## Security & Privacy Design
- **100% Local**: No telemetry, cloud uploads, or external AI API keys.
- **CORS Lockdown**: `backend/main.py` restricts browser origins to `http://localhost:5173`, `http://127.0.0.1:5173`, and `"null"` (packaged Electron `file://` window).
- **No Permanent Auto-Delete**: Every deletion requires explicit user confirmation and goes to the Recycle Bin / Trash via `send2trash`.

---

## Packaging & Distribution (Why Not Cloud Hosting?)
Because SysLens needs direct access to the end user's local drives and OS processes, **you should not host the app backend on Render/Heroku/Vercel** (hosting it in the cloud would only inspect the cloud container's disk, not the user's PC).

Instead, distribute SysLens as a **desktop installer** via **GitHub Releases**:
1. Build the standalone backend binary (`npm run build:backend` via PyInstaller).
2. Build the React UI & Electron main process (`npm run build:renderer && npm run build:electron`).
3. Package the `.exe` (Windows) or `.AppImage`/`.deb` (Linux) with `npx electron-builder` and attach it to a GitHub Release on `aditya2620/SysLens`.
