import { useCallback, useEffect, useState } from "react";
import { StatCard, Icon } from "./ui.jsx";
import { fetchHostMetrics } from "../lib/hostMonitor.js";
import "../monitoring.css";

function bytes(value = 0) {
  if (!value) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const index = Math.min(Math.floor(Math.log(value) / Math.log(1024)), units.length - 1);
  return (value / (1024 ** index)).toFixed(index ? 1 : 0) + " " + units[index];
}
function duration(seconds = 0) {
  const days = Math.floor(seconds / 86400);
  const hours = Math.floor((seconds % 86400) / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  return [days ? days + "d" : null, hours ? hours + "h" : null, minutes + "m"].filter(Boolean).join(" ");
}
function Metric({ label, value, detail, percent, accent = "var(--green)" }) {
  return <div className="panel monitor-metric"><div className="panel-title">{label}</div><div className="metric-number" style={{ color: accent }}>{value}</div><div className="monitor-meta">{detail}</div>{percent != null && <div className="metric-track" role="progressbar" aria-label={label} aria-valuenow={percent} aria-valuemin="0" aria-valuemax="100"><div className="metric-fill" style={{ width: Math.max(0, Math.min(100, percent)) + "%", background: accent }} /></div>}</div>;
}

export default function MonitoringTab() {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [lastUpdated, setLastUpdated] = useState(null);
  const refresh = useCallback(async (signal) => {
    setLoading(true);
    try { const result = await fetchHostMetrics({ signal }); setData(result); setError(""); setLastUpdated(new Date()); }
    catch (err) { if (err.name !== "AbortError") setError(err.message || "Local monitor unavailable"); }
    finally { if (!signal?.aborted) setLoading(false); }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    refresh(controller.signal);
    const timer = window.setInterval(() => refresh(controller.signal), 5000);
    return () => { controller.abort(); window.clearInterval(timer); };
  }, [refresh]);
  const memory = data?.system?.memory;
  const disk = data?.system?.disk;
  const docker = data?.docker;
  const ollama = data?.ollama;
  return <div className="fade-in">
    <div className="monitor-toolbar"><div><div className={"monitor-connection" + (data ? " online" : "")}><span className="dot" />{data ? "CONNECTED · " + data.host : "WAITING FOR LOCAL AGENT"}</div><div className="monitor-meta" style={{ marginTop: 6 }}>{lastUpdated ? "Last update: " + lastUpdated.toLocaleTimeString("en-GB") : "Refreshes automatically every 5 seconds"}</div></div><button className="monitor-action" onClick={() => refresh()} disabled={loading}>{loading ? "Refreshing…" : "↻ Refresh now"}</button></div>
    {error && !data && <div className="panel" style={{ marginBottom: 16 }}><div className="panel-title">LOCAL AGENT NOT CONNECTED</div><p className="monitor-error">The public dashboard cannot read your Kali computer by itself. Start the optional read-only agent on the Kali machine:</p><p className="monitor-code" style={{ marginTop: 12 }}>bash scripts/install-kali-monitor-agent.sh</p><p className="monitor-meta" style={{ marginTop: 10 }}>Then open this dashboard in a browser on that same machine. The agent listens only on 127.0.0.1:8765.</p><p className="monitor-meta" style={{ marginTop: 8 }}>Details: {error}</p></div>}
    {data && <>
      <div className="monitor-grid-live">
        <Metric label="CPU Usage" value={data.system.cpuPercent + "%"} detail="Current host CPU utilisation" percent={data.system.cpuPercent} />
        <Metric label="Memory" value={memory.usedPercent + "%"} detail={bytes(memory.usedBytes) + " / " + bytes(memory.totalBytes) + " used"} percent={memory.usedPercent} accent="var(--cyan)" />
        <Metric label="Root Disk" value={disk.usedPercent + "%"} detail={bytes(disk.usedBytes) + " / " + bytes(disk.totalBytes) + " used"} percent={disk.usedPercent} accent="var(--amber)" />
      </div>
      <div className="grid stat-grid-3" style={{ marginBottom: 16 }}>
        <StatCard icon={<Icon name="gauge" />} label="Host Uptime" value={duration(data.system.uptimeSeconds)} sub={data.host} accent="var(--cyan)" />
        <StatCard icon={<Icon name="docker" />} label="Docker Containers" value={docker.available ? docker.containers.length : "—"} sub={docker.available ? docker.containers.filter((c) => c.state === "running").length + " running" : docker.error} accent="var(--magenta)" />
        <StatCard icon={<Icon name="brain" />} label="Ollama Models" value={ollama.available ? ollama.models.length : "offline"} sub={ollama.available ? "Local model inventory" : "Ollama API not responding"} accent="var(--purple)" />
      </div>
      <div className="panel" style={{ marginBottom: 16 }}><div className="panel-title"><span>Docker Containers</span><span>{docker.available ? "READ-ONLY · docker ps -a" : "UNAVAILABLE"}</span></div>
        {!docker.available && <p className="monitor-empty">{docker.error}</p>}
        {docker.available && docker.containers.length === 0 && <p className="monitor-empty">No containers found.</p>}
        {docker.available && docker.containers.length > 0 && <div style={{ overflowX: "auto" }}><table className="monitor-table"><thead><tr><th>Name</th><th>Image</th><th>State</th><th>Status</th></tr></thead><tbody>{docker.containers.map((item) => <tr key={item.id}><td>{item.name}<div className="monitor-meta">{item.id}</div></td><td>{item.image}</td><td><span className={"monitor-pill " + item.state}>{item.state}</span></td><td>{item.status}</td></tr>)}</tbody></table></div>}
      </div>
      <div className="panel"><div className="panel-title"><span>Ollama Models</span><span>{ollama.available ? "LOCAL API · /api/tags" : "OFFLINE"}</span></div>
        {!ollama.available && <p className="monitor-empty">Ollama is not responding at 127.0.0.1:11434.</p>}
        {ollama.available && ollama.models.length === 0 && <p className="monitor-empty">No local models found.</p>}
        {ollama.available && ollama.models.map((model) => <div className="feed-row" key={model.name}><div className="feed-dot" style={{ background: "var(--purple)" }} /><div className="feed-text">{model.name}</div><div className="feed-time">{bytes(model.sizeBytes)}</div></div>)}
      </div>
    </>}
  </div>;
}