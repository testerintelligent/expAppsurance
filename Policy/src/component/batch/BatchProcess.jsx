import React, { useCallback, useEffect, useState } from "react";
import { Snackbar, Alert } from "@mui/material";
import api from "../../utils/api";

const formatDateTime = (d) =>
  d
    ? new Date(d).toLocaleString("en-US", {
        month: "2-digit", day: "2-digit", year: "numeric",
        hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false,
      })
    : "";

const downloadCsv = (filename, rows) => {
  const csv = rows
    .map((r) => r.map((v) => `"${String(v ?? "").replace(/"/g, '""')}"`).join(","))
    .join("\r\n");
  const url = URL.createObjectURL(new Blob([csv], { type: "text/csv;charset=utf-8" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
};

const btn = (enabled) => ({
  background: enabled ? "#1a8fb4" : "#c9ced4",
  color: "#fff",
  border: "none",
  borderRadius: 2,
  padding: "2px 6px",
  fontSize: 11,
  fontWeight: 600,
  cursor: enabled ? "pointer" : "default",
  marginRight: 3,
  whiteSpace: "nowrap",
});

const th = { padding: "6px 8px", textAlign: "left", fontSize: 11, fontWeight: 600, color: "#1f5fa6", background: "#f3f6f9", borderBottom: "1px solid #d7dbe2", borderRight: "1px solid #e3e8ee", whiteSpace: "nowrap" };
const td = { padding: "5px 8px", fontSize: 12, color: "#2d3e52", borderBottom: "1px solid #eef1f4", borderRight: "1px solid #eef1f4", whiteSpace: "nowrap" };

const summaryText = (s = {}) =>
  `${s.succeeded || 0} renewed, ${s.activated || 0} activated, ${s.failed || 0} failed`;

const statusText = (p) => {
  if (!p.lastRunStatus) return "Not available";
  if (p.running) return "In Progress...";
  return `${p.lastRunStatus} (${summaryText(p.lastRunSummary)})`;
};

const statusColor = (p) => {
  if (p.running) return "#b97d00";
  if (p.lastRunStatus === "Completed") return "#2b7a3e";
  if (["Failed", "Completed with errors", "Stopped"].includes(p.lastRunStatus)) return "#c62828";
  return "#2d3e52";
};

export default function BatchProcess() {
  const [processes, setProcesses] = useState([]);
  const [selected, setSelected] = useState(null);
  const [message, setMessage] = useState(null); // { severity, text }
  const [watching, setWatching] = useState([]); // codes started from this screen, awaiting completion

  const load = useCallback(async () => {
    try {
      const res = await api.get("/api/batches");
      const list = res.data || [];
      setProcesses(list);

      // Announce runs started here once they finish
      setWatching((codes) => {
        const done = list.filter((p) => codes.includes(p.code) && !p.running && p.lastRunFinishedAt);
        done.forEach((p) =>
          setMessage({
            severity: p.lastRunStatus === "Completed" ? "success" : "warning",
            text: `${p.name} ${p.lastRunStatus.toLowerCase()} at ${formatDateTime(p.lastRunFinishedAt)}: ${summaryText(p.lastRunSummary)}`,
          })
        );
        return codes.filter((c) => !done.some((p) => p.code === c));
      });
    } catch (err) {
      setMessage({ severity: "error", text: err.response?.data?.message || "Unable to load batch processes" });
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  // Refresh every 1.5 seconds while a batch is running or a run we started hasn't reported back
  const polling = watching.length > 0 || processes.some((p) => p.running);
  useEffect(() => {
    if (!polling) return undefined;
    const id = setInterval(load, 1500);
    return () => clearInterval(id);
  }, [polling, load]);

  const call = async (request, successText) => {
    try {
      await request();
      if (successText) setMessage({ severity: "success", text: successText });
    } catch (err) {
      setMessage({ severity: "error", text: err.response?.data?.message || "Request failed" });
    } finally {
      load();
    }
  };

  const runBatch = (p) =>
    call(async () => {
      await api.post(`/api/batches/${p.code}/run`);
      setWatching((codes) => [...new Set([...codes, p.code])]);
    }, `${p.name} started`);
  const stopBatch = (p) => call(() => api.post(`/api/batches/${p.code}/stop`), `Stop requested for ${p.name}`);
  const setSchedule = (p, enabled) => call(() => api.post(`/api/batches/${p.code}/schedule`, { enabled }));

  const downloadHistory = async (p) => {
    try {
      const res = await api.get(`/api/batches/${p.code}/history`);
      const rows = [["Run Started", "Run Completed", "Trigger", "Status", "Processed", "Renewed", "Activated", "Failed", "Policy Number", "Result", "Renewal Policy Number", "Old Expiry", "New Effective", "New Expiry", "Message"]];
      (res.data || []).forEach((run) => {
        const base = [formatDateTime(run.startedAt), formatDateTime(run.finishedAt), run.trigger, run.status, run.processed, run.succeeded, run.activated || 0, run.failed];
        if (!run.items?.length) rows.push([...base, "", "", "", "", "", "", run.error || ""]);
        run.items?.forEach((i) =>
          rows.push([...base, i.policyNumber, i.result, i.renewalPolicyNumber || "", formatDateTime(i.oldExpiryDate), formatDateTime(i.newEffectiveDate), formatDateTime(i.newExpiryDate), i.message || ""])
        );
      });
      downloadCsv(`${p.code}_history.csv`, rows);
    } catch (err) {
      setMessage({ severity: "error", text: "Unable to download history" });
    }
  };

  const downloadAll = () => {
    const rows = [["Batch Process", "Description", "Last Run", "Last Run Completed", "Last Run Status", "Next Scheduled Run", "Schedule", "Cron"]];
    processes.forEach((p) =>
      rows.push([p.name, p.description, formatDateTime(p.lastRunAt), formatDateTime(p.lastRunFinishedAt), statusText(p), formatDateTime(p.nextScheduledRun), p.scheduleEnabled ? "Enabled" : "Disabled", p.cron])
    );
    downloadCsv("batch_processes.csv", rows);
  };

  return (
    <div style={{ maxWidth: 1400 }}>
      <div style={{ fontSize: 16, fontWeight: 700, color: "#2d3e52", marginBottom: 10 }}>Batch Process Info</div>

      <div style={{ border: "1px solid #d7dbe2", background: "#fff" }}>
        <div style={{ background: "#f3f6f9", padding: "7px 12px", borderBottom: "1px solid #d7dbe2", fontSize: 12, fontWeight: 700, color: "#6b7c93" }}>
          Processes
        </div>

        <div style={{ display: "flex", gap: 6, padding: "8px 10px" }}>
          <button style={btn(true)} onClick={load}>Refresh</button>
          <button style={btn(processes.length > 0)} disabled={!processes.length} onClick={downloadAll}>Download</button>
        </div>

        <div style={{ overflowX: "auto" }}>
          <table style={{ width: "100%", borderCollapse: "collapse" }}>
            <thead>
              <tr>
                <th style={th}>Batch Process</th>
                <th style={th}>Description</th>
                <th style={{ ...th, color: "#2d3e52" }}>Action</th>
                <th style={th}>Last Run</th>
                <th style={th}>Last Run Completed</th>
                <th style={th}>Last Run Status</th>
                <th style={th}>Next Scheduled Run</th>
                <th style={{ ...th, color: "#2d3e52" }}>Schedule</th>
                <th style={{ ...th, color: "#2d3e52" }}>Cron - S M H DOM M DOW</th>
              </tr>
            </thead>
            <tbody>
              {processes.length === 0 && (
                <tr><td style={{ ...td, textAlign: "center", color: "#7a8796", padding: 20 }} colSpan={9}>No batch processes</td></tr>
              )}
              {processes.map((p) => (
                <tr
                  key={p.code}
                  onClick={() => setSelected(p.code)}
                  style={{ background: selected === p.code ? "#cfe8fb" : "#fff", cursor: "default" }}
                >
                  <td style={td}>{p.name}</td>
                  <td style={{ ...td, whiteSpace: "normal" }}>{p.description}</td>
                  <td style={td}>
                    <button style={btn(!p.running)} disabled={p.running} onClick={() => runBatch(p)}>Run</button>
                    <button style={btn(p.running)} disabled={!p.running} onClick={() => stopBatch(p)}>Stop</button>
                    <button style={btn(true)} onClick={() => downloadHistory(p)}>Download History</button>
                  </td>
                  <td style={td}>{formatDateTime(p.lastRunAt)}</td>
                  <td style={td}>{p.running ? "" : formatDateTime(p.lastRunFinishedAt)}</td>
                  <td style={{ ...td, color: statusColor(p), fontWeight: 600 }}>{statusText(p)}</td>
                  <td style={td}>{formatDateTime(p.nextScheduledRun)}</td>
                  <td style={td}>
                    <button style={btn(p.scheduleEnabled)} disabled={!p.scheduleEnabled} onClick={() => setSchedule(p, false)}>Stop</button>
                    <button style={btn(!p.scheduleEnabled)} disabled={p.scheduleEnabled} onClick={() => setSchedule(p, true)}>Start</button>
                  </td>
                  <td style={td}>{p.cron}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      <Snackbar open={Boolean(message)} autoHideDuration={4000} onClose={() => setMessage(null)} anchorOrigin={{ vertical: "bottom", horizontal: "center" }}>
        {message ? <Alert onClose={() => setMessage(null)} severity={message.severity} sx={{ width: "100%" }}>{message.text}</Alert> : <span />}
      </Snackbar>
    </div>
  );
}
