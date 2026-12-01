import { useState } from "react";
import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useAppSelector } from "../store";
import { errorMessage, useMonthlyUsageQuery } from "../store/api";

export default function Reports() {
  const [months, setMonths] = useState(6);
  const { data = [], error } = useMonthlyUsageQuery(months);
  const token = useAppSelector((s) => s.auth.token);
  const [downloadError, setDownloadError] = useState("");

  // The CSV endpoint needs the auth header, so we fetch it as a blob instead of using a plain link.
  async function downloadCsv() {
    setDownloadError("");
    try {
      const base = import.meta.env.VITE_API_URL ?? "/api";
      const res = await fetch(`${base}/reports/stock.csv`, { headers: { Authorization: `Bearer ${token}` } });
      if (!res.ok) throw new Error(`Download failed (${res.status})`);
      const blob = await res.blob();
      const name = res.headers.get("Content-Disposition")?.match(/filename="(.+)"/)?.[1] ?? "stock-report.csv";
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = name;
      a.click();
      URL.revokeObjectURL(url);
    } catch (e) {
      setDownloadError(e instanceof Error ? e.message : "Download failed");
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Reports</h1>
        <button className="primary" onClick={downloadCsv}>Download stock report (CSV)</button>
      </div>
      {downloadError && <p className="error">{downloadError}</p>}

      <section className="card">
        <div className="page-head">
          <h2>Received vs dispensed per month</h2>
          <select value={months} onChange={(e) => setMonths(Number(e.target.value))}>
            <option value={3}>Last 3 months</option>
            <option value={6}>Last 6 months</option>
            <option value={12}>Last 12 months</option>
          </select>
        </div>
        {error && <p className="error">{errorMessage(error)}</p>}
        <div style={{ width: "100%", height: 320 }}>
          <ResponsiveContainer>
            <BarChart data={data}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} />
              <XAxis dataKey="month" />
              <YAxis />
              <Tooltip />
              <Legend />
              <Bar dataKey="received" name="Received" fill="#2a7de1" />
              <Bar dataKey="dispensed" name="Dispensed" fill="#f08c2e" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </section>
    </>
  );
}
