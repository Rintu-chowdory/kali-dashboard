const API_BASE = "http://127.0.0.1:8765";

export async function fetchHostMetrics({ signal } = {}) {
  const response = await fetch(`${API_BASE}/api/metrics`, {
    method: "GET",
    cache: "no-store",
    signal,
  });
  if (!response.ok) {
    throw new Error(`Monitor API returned HTTP ${response.status}`);
  }
  return response.json();
}
