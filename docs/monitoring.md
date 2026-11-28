# Live Kali host monitoring

This feature adds an optional, read-only local telemetry agent to the existing GitHub Pages dashboard.

## Architecture

- The static React dashboard remains hosted on GitHub Pages.
- A small Python standard-library agent runs on the Kali host at `127.0.0.1:8765`.
- The browser requests aggregate host metrics from the local agent every 5 seconds.
- The API exposes CPU, memory, root-disk usage, uptime, Docker container summaries and Ollama model metadata.
- The API binds only to loopback, allows only the project's GitHub Pages origin and local Vite development origins, and has no command-execution or write endpoints.

The hosted dashboard cannot inspect a computer by itself. Real host telemetry is available only when the local agent is running on the same machine as the browser.

## Install on Kali

From the repository root:

```bash
bash scripts/install-kali-monitor-agent.sh
```

This installs a per-user systemd service and starts it. It does not use sudo and does not change Docker, Ollama, n8n, or any other service.

Check:

```bash
curl http://127.0.0.1:8765/api/health
curl http://127.0.0.1:8765/api/metrics
```

Stop and disable:

```bash
systemctl --user disable --now rintu-kali-monitor.service
```

## Development

Run the dashboard with `cd dashboard && npm run dev`. The local Vite origin is allowed by the agent. The dashboard automatically reports when the local agent is unavailable.

## Security notes

- The API binds to `127.0.0.1`, never `0.0.0.0`.
- Only GET and OPTIONS are implemented; POST is explicitly rejected.
- No shell command, environment variable, log, file, credential or application workflow endpoint is exposed.
- Docker access is read-only `docker ps -a` metadata.
- Ollama access is read-only `/api/tags` metadata.
- The agent does not install, start or stop Docker/Ollama/n8n.
