# Syslens — Smart Disk & Process Utility

> **See your PC clearly.** An open-source, 100% local desktop & web utility for **Windows and Linux** that shows what's using your disk, classifies what's safe to clean, finds duplicate files, and identifies running processes.

![License](https://img.shields.io/badge/license-MIT-blue.svg)
![Platform](https://img.shields.io/badge/platform-Windows%20%7C%20Linux-informational)
![Stack](https://img.shields.io/badge/stack-Electron%20%7C%20React%20%7C%20Python-blueviolet)

---

## Features

- **Interactive Disk Explorer & Drill-Down Treemap** — Scan any drive or folder with Explorer-style path autocomplete, click any folder block in the treemap to dive inside, inspect inline file locks, bulk-select items, or open folders directly in your OS file manager.
- **Applications & Startup Inspector** — Separate **Installed Apps**, **System Apps**, and **Startup Apps** views showing live RAM usage, running PIDs, disk size, and apps inactive for 60+ days.
- **Dev & Cache Radar** — Fast early-stop scanner for stale `node_modules`, `.venv`, `venv`, `__pycache__`, `.gradle`, `.next`, and `target/` caches.
- **Processes & Open Ports** — Monitor live RAM/CPU usage, filter by risk (`Critical System`, `Trusted App`, `Safe to End`, `Background`), terminate non-critical tasks, and inspect listening/established TCP & UDP ports.
- **Duplicate File Detector** — Multi-pass size + SHA-256 hash scanner to find exact duplicates and reclaim wasted space.
- **Safe Cleanup Wizard** — Aggregates temp files and dev caches (`pip`, `npm`, `/tmp`, `Temp`) with **Select All** / per-group selection and Recycle Bin (`send2trash`) protection. **Never auto-deletes** and **hardcodes OS system paths as untouchable**.

---

## Getting Started (Windows & Linux)

### Prerequisites
- **Node.js** `v20+`
- **Python** `3.10+`

### 1. Clone & Install

```bash
git clone https://github.com/aditya2620/SysLens.git
cd SysLens

# Install root dev runner
npm install

# Install frontend dependencies
npm --prefix renderer install
```

#### Windows (PowerShell)
```powershell
cd backend
python -m venv venv
.\venv\Scripts\Activate.ps1
pip install -r requirements.txt
cd ..
```

#### Linux (bash/zsh)
```bash
cd backend
python3 -m venv venv
source venv/bin/activate
pip install -r requirements.txt
cd ..
```

### 2. Run the App

```bash
npm run dev
```

- **Web UI**: `http://localhost:5173`
- **Backend API**: `http://127.0.0.1:8000` (Swagger docs at `http://127.0.0.1:8000/docs`)

### 3. Run Tests

```bash
python -m pytest tests/backend -v
```

### 4. Automated Releases & Landing Page

- **GitHub Actions (`.github/workflows/release.yml`)**: Pushing a version tag (e.g. `git tag v0.1.0 && git push origin v0.1.0`) automatically builds Windows (`.exe`) and Linux (`.AppImage`, `.deb`) installers in clean environments and attaches them to **GitHub Releases**.
- **Static Download Page (`site/index.html`)**: Ready to deploy as a static site on **Render** or **GitHub Pages** (publish directory: `site`), linking directly to your latest GitHub Release.

### 5. Build Locally (`.exe` / `.AppImage`)

Install PyInstaller (`pip install pyinstaller`), then run:

```bash
npm run dist
```

This bundles the Python FastAPI backend with PyInstaller, compiles the React UI and Electron main process, and outputs the installer into `release/`.

---

## Safety Philosophy

> **Suggest, explain, confirm, then recycle.**

1. Critical OS paths are hardcoded as **Protected** and cannot be deleted through Syslens:
   - **Windows**: `C:\Windows\System32`, `SysWOW64`, `WinSxS`, `Boot`, `Program Files`, drivers, registry hives.
   - **Linux**: `/bin`, `/sbin`, `/usr/bin`, `/usr/sbin`, `/lib`, `/lib64`, `/boot`, `/etc`, `/sys`, `/proc`, `/dev`.
2. All deletions go to the **Recycle Bin / Trash** via `send2trash`—nothing is permanently erased.

---

## Architecture

- **`backend/`** — Python FastAPI + `psutil` + `send2trash` (`scanner.py`, `apps_mgr.py`, `startup_mgr.py`, `dev_radar.py`, `process_mgr.py`, `duplicate_finder.py`, `safety_rules.py`, `cleanup.py`)
- **`renderer/`** — React + TypeScript + Vite + Recharts UI
- **`electron/`** — Desktop shell that auto-launches the bundled Python backend in production
- **`tests/backend/`** — Pytest unit & API test suite

---

## Documentation

See [docs/ARCHITECTURE.md](./docs/ARCHITECTURE.md) for a full breakdown of how SysLens is built, how each module works, and why it runs locally.

---

## License

MIT License — see [LICENSE](./LICENSE).
