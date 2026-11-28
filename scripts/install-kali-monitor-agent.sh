#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
AGENT="$ROOT/scripts/kali-monitor-agent.py"
DEST="$HOME/.local/bin/kali-monitor-agent.py"
UNIT_DIR="$HOME/.config/systemd/user"
UNIT="$UNIT_DIR/rintu-kali-monitor.service"

mkdir -p "$HOME/.local/bin" "$UNIT_DIR"
install -m 0755 "$AGENT" "$DEST"

cat > "$UNIT" <<EOF
[Unit]
Description=Rintu Kali Dashboard - read-only local telemetry
After=default.target

[Service]
Type=simple
ExecStart=/usr/bin/python3 $DEST
Restart=on-failure
RestartSec=3

[Install]
WantedBy=default.target
EOF

systemctl --user daemon-reload
systemctl --user enable --now rintu-kali-monitor.service
printf '\nInstalled and started the read-only monitor.\n'
printf 'Health check: curl http://127.0.0.1:8765/api/health\n'
printf 'Stop it: systemctl --user disable --now rintu-kali-monitor.service\n'
