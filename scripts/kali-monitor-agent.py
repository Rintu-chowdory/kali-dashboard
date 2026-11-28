#!/usr/bin/env python3
"""Read-only localhost telemetry API for the rintu@kali dashboard.

Exposes only aggregate host metrics, Docker container summaries and Ollama model
metadata. It never accepts commands or exposes environment variables/logs.
"""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import urlparse
import json
import os
import shutil
import subprocess
import time
import urllib.request

HOST = "127.0.0.1"
PORT = 8765
ALLOWED_ORIGINS = {
    "https://rintu-chowdory.github.io",
    "http://127.0.0.1:5173",
    "http://localhost:5173",
}

def read_cpu():
    with open("/proc/stat", "r", encoding="ascii") as f:
        values = list(map(int, f.readline().split()[1:]))
    idle = values[3] + (values[4] if len(values) > 4 else 0)
    return sum(values), idle

def cpu_percent():
    first = read_cpu()
    time.sleep(0.12)
    second = read_cpu()
    total = second[0] - first[0]
    idle = second[1] - first[1]
    return round(max(0.0, min(100.0, (1 - idle / total) * 100)), 1) if total > 0 else 0.0

def memory_stats():
    values = {}
    with open("/proc/meminfo", "r", encoding="ascii") as f:
        for line in f:
            key, raw = line.split(":", 1)
            if key in {"MemTotal", "MemAvailable"}:
                values[key] = int(raw.strip().split()[0]) * 1024
    total = values.get("MemTotal", 0)
    available = values.get("MemAvailable", 0)
    used = total - available
    return {
        "totalBytes": total,
        "usedBytes": used,
        "usedPercent": round(used / total * 100, 1) if total else 0,
    }

def docker_containers():
    try:
        result = subprocess.run(
            ["docker", "ps", "-a", "--format", "{{json .}}"],
            capture_output=True, text=True, timeout=2, check=False,
        )
        if result.returncode != 0:
            return {"available": False, "error": "Docker CLI unavailable or permission denied", "containers": []}
        containers = []
        for line in result.stdout.splitlines():
            try:
                item = json.loads(line)
                containers.append({
                    "id": item.get("ID", "")[:12],
                    "name": item.get("Names", ""),
                    "image": item.get("Image", ""),
                    "state": item.get("State", "unknown"),
                    "status": item.get("Status", ""),
                    "ports": item.get("Ports", ""),
                })
            except json.JSONDecodeError:
                continue
        return {"available": True, "containers": containers}
    except (OSError, subprocess.TimeoutExpired):
        return {"available": False, "error": "Docker did not respond", "containers": []}

def ollama_models():
    try:
        request = urllib.request.Request("http://172.17.0.1:11434/api/tags")
        with urllib.request.urlopen(request, timeout=1.5) as response:
            payload = json.load(response)
        models = [{
            "name": item.get("name", "unknown"),
            "sizeBytes": item.get("size", 0),
            "modifiedAt": item.get("modified_at"),
        } for item in payload.get("models", [])]
        return {"available": True, "models": models}
    except Exception:
        return {"available": False, "models": []}

def snapshot():
    disk = shutil.disk_usage("/")
    uptime = 0.0
    try:
        with open("/proc/uptime", "r", encoding="ascii") as f:
            uptime = float(f.read().split()[0])
    except (OSError, ValueError):
        pass
    return {
        "timestamp": time.time(),
        "host": os.uname().nodename,
        "system": {
            "cpuPercent": cpu_percent(),
            "memory": memory_stats(),
            "disk": {
                "totalBytes": disk.total,
                "usedBytes": disk.used,
                "usedPercent": round(disk.used / disk.total * 100, 1) if disk.total else 0,
            },
            "uptimeSeconds": int(uptime),
        },
        "docker": docker_containers(),
        "ollama": ollama_models(),
    }

class Handler(BaseHTTPRequestHandler):
    server_version = "RintuKaliMonitor/1.0"

    def send_json(self, status, payload, origin=None):
        body = json.dumps(payload).encode("utf-8")
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Content-Length", str(len(body)))
        self.send_header("Cache-Control", "no-store")
        if origin in ALLOWED_ORIGINS:
            self.send_header("Access-Control-Allow-Origin", origin)
            self.send_header("Vary", "Origin")
        self.end_headers()
        self.wfile.write(body)

    def do_OPTIONS(self):
        origin = self.headers.get("Origin", "")
        if origin not in ALLOWED_ORIGINS:
            return self.send_json(403, {"error": "origin_not_allowed"})
        self.send_response(204)
        self.send_header("Access-Control-Allow-Origin", origin)
        self.send_header("Access-Control-Allow-Methods", "GET, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Max-Age", "600")
        if self.headers.get("Access-Control-Request-Private-Network") == "true":
            self.send_header("Access-Control-Allow-Private-Network", "true")
        self.send_header("Vary", "Origin")
        self.end_headers()

    def do_GET(self):
        origin = self.headers.get("Origin", "")
        if origin and origin not in ALLOWED_ORIGINS:
            return self.send_json(403, {"error": "origin_not_allowed"})
        path = urlparse(self.path).path
        if path == "/api/health":
            return self.send_json(200, {"ok": True, "service": "rintu-kali-monitor"})
        if path == "/api/metrics":
            try:
                return self.send_json(200, snapshot(), origin)
            except Exception:
                return self.send_json(500, {"error": "metrics_collection_failed"}, origin)
        return self.send_json(404, {"error": "not_found"}, origin)

    def do_POST(self):
        self.send_json(405, {"error": "read_only_api"})

    def log_message(self, fmt, *args):
        print("%s - %s" % (self.address_string(), fmt % args), flush=True)

if __name__ == "__main__":
    print(f"Rintu Kali Monitor listening on http://{HOST}:{PORT} (read-only)", flush=True)
    ThreadingHTTPServer((HOST, PORT), Handler).serve_forever()
