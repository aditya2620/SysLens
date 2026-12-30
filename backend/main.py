"""FastAPI entry point for Prism backend."""

from __future__ import annotations

import os
from typing import Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from ai_classifier import explain_with_ai
from apps_mgr import list_applications
from cleanup import get_safe_cleanup_suggestions, recycle_paths
from dev_radar import scan_dev_caches
from duplicate_finder import find_duplicates
from process_mgr import find_locking_processes, list_processes, terminate_process
from scanner import get_drives_overview, scan_directory, suggest_paths
from startup_mgr import list_open_ports, list_startup_apps

app = FastAPI(
    title="Syslens API",
    description="Smart Disk & Process Intelligence Backend",
    version="0.1.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "null",
    ],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)


class AIExplainRequest(BaseModel):
    query: str
    target_path: Optional[str] = None
    process_name: Optional[str] = None


class RecycleRequest(BaseModel):
    paths: list[str]


class OpenFolderRequest(BaseModel):
    path: str


@app.get("/api/health")
def health() -> dict:
    return {"status": "ok", "service": "syslens-backend", "version": "0.1.0"}


@app.get("/api/system/overview")
def system_overview() -> dict:
    drives = get_drives_overview()
    home = os.path.expanduser("~")
    return {
        "home_dir": home,
        "drives": drives,
        "local_engine": True,
    }


@app.get("/api/scan")
def api_scan(
    path: str = Query(default_factory=lambda: os.path.expanduser("~")),
    max_items: int = Query(default=100, ge=1, le=500),
    max_depth: int = Query(default=3, ge=1, le=6),
) -> dict:
    try:
        return scan_directory(path, max_items=max_items, max_depth=max_depth)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@app.get("/api/paths/suggest")
def api_suggest_paths(
    q: str = Query(default=""),
    include_files: bool = Query(default=False),
) -> dict:
    return {"suggestions": suggest_paths(q, include_files=include_files)}


@app.get("/api/processes")
def api_processes(limit: int = Query(default=150, ge=10, le=500)) -> dict:
    procs = list_processes(limit=limit)
    return {"count": len(procs), "processes": procs}


@app.get("/api/applications")
def api_applications() -> dict:
    return list_applications()


@app.get("/api/startup")
def api_startup() -> dict:
    return list_startup_apps()


@app.get("/api/ports")
def api_ports(limit: int = Query(default=150, ge=10, le=500)) -> dict:
    return list_open_ports(limit=limit)


@app.get("/api/dev-radar")
def api_dev_radar(path: str = Query(default_factory=lambda: os.path.expanduser("~"))) -> dict:
    try:
        return scan_dev_caches(path)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/processes/{pid}/kill")
def api_kill_process(pid: int) -> dict:
    try:
        return terminate_process(pid)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
    except PermissionError as exc:
        raise HTTPException(status_code=403, detail=str(exc)) from exc


@app.get("/api/processes/locking")
def api_locking_processes(path: str = Query(...)) -> dict:
    return {"path": path, "processes": find_locking_processes(path)}


@app.get("/api/duplicates")
def api_duplicates(
    path: str = Query(default_factory=lambda: os.path.expanduser("~\\Downloads")),
    min_size_bytes: int = Query(default=1024, ge=1),
) -> dict:
    try:
        return find_duplicates(path, min_size_bytes=min_size_bytes)
    except FileNotFoundError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@app.post("/api/ai/explain")
def api_ai_explain(req: AIExplainRequest) -> dict:
    return explain_with_ai(
        query=req.query,
        target_path=req.target_path,
        process_name=req.process_name,
    )


@app.get("/api/cleanup/suggestions")
def api_cleanup_suggestions() -> dict:
    return {"suggestions": get_safe_cleanup_suggestions()}


@app.post("/api/cleanup/recycle")
def api_cleanup_recycle(req: RecycleRequest) -> dict:
    return recycle_paths(req.paths)


@app.post("/api/system/open-folder")
def api_open_folder(req: OpenFolderRequest) -> dict:
    import subprocess

    resolved = os.path.abspath(os.path.expanduser(req.path))
    if not os.path.exists(resolved):
        raise HTTPException(status_code=404, detail=f"Path not found: {resolved}")
    is_dir = os.path.isdir(resolved)
    folder = resolved if is_dir else os.path.dirname(resolved)
    if os.name == "nt":
        if is_dir:
            subprocess.Popen(["explorer", folder])
        else:
            subprocess.Popen(["explorer", "/select,", resolved])
    else:
        subprocess.Popen(["xdg-open", folder])
    return {"opened": folder}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
