"""Unit and API tests for Prism backend."""

import os
import sys
from pathlib import Path

from fastapi.testclient import TestClient

BACKEND_DIR = str(Path(__file__).resolve().parents[2] / "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)

from main import app  # noqa: E402
from safety_rules import classify_path  # noqa: E402

client = TestClient(app)


def test_health():
    res = client.get("/api/health")
    assert res.status_code == 200
    assert res.json()["status"] == "ok"


def test_safety_rules_protect_windows_system():
    v1 = classify_path(r"C:\Windows\System32\kernel32.dll", is_dir=False)
    assert v1.level == "danger"

    v2 = classify_path(r"C:\Windows\System32", is_dir=True)
    assert v2.level == "danger"


def test_safety_rules_detect_safe_caches(tmp_path):
    nm = tmp_path / "node_modules"
    nm.mkdir()
    v = classify_path(str(nm), is_dir=True)
    assert v.level == "safe"

    log_file = tmp_path / "debug.log"
    log_file.write_text("hello")
    v_log = classify_path(str(log_file), is_dir=False)
    assert v_log.level == "safe"


def test_scan_and_duplicates(tmp_path):
    (tmp_path / "a.txt").write_bytes(b"x" * 2048)
    (tmp_path / "b.txt").write_bytes(b"x" * 2048)
    (tmp_path / "c.log").write_bytes(b"y" * 1024)

    scan_res = client.get("/api/scan", params={"path": str(tmp_path)})
    assert scan_res.status_code == 200
    data = scan_res.json()
    assert data["total_children"] == 3
    assert data["total_bytes"] == 2048 * 2 + 1024

    dup_res = client.get("/api/duplicates", params={"path": str(tmp_path), "min_size_bytes": 100})
    assert dup_res.status_code == 200
    dup_data = dup_res.json()
    assert dup_data["duplicate_groups"] == 1
    assert dup_data["total_wasted_bytes"] == 2048


def test_processes_endpoint():
    res = client.get("/api/processes", params={"limit": 20})
    assert res.status_code == 200
    body = res.json()
    assert body["count"] > 0
    assert "pid" in body["processes"][0]


def test_local_inspector_explain():
    res = client.post(
        "/api/ai/explain",
        json={"query": "What is svchost.exe?", "process_name": "svchost.exe"},
    )
    assert res.status_code == 200
    body = res.json()
    assert body["source"] == "local-rule-engine"
    assert "explanation" in body


def test_applications_endpoint():
    res = client.get("/api/applications")
    assert res.status_code == 200
    body = res.json()
    assert "applications" in body
    assert body["system_count"] >= 1
    assert isinstance(body["applications"], list)


def test_startup_and_ports_endpoints():
    s_res = client.get("/api/startup")
    assert s_res.status_code == 200
    assert "items" in s_res.json()

    p_res = client.get("/api/ports")
    assert p_res.status_code == 200
    assert "ports" in p_res.json()
