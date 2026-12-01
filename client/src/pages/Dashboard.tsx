import { Link } from "react-router-dom";
import { useExpiringQuery, useLowStockQuery, useSummaryQuery } from "../store/api";
import { daysUntil, formatDate } from "../utils";

// Stock changes from other users, so the dashboard polls every 30 seconds.
const POLL = { pollingInterval: 30_000 };

export default function Dashboard() {
  const { data: summary, isLoading } = useSummaryQuery(undefined, POLL);
  const { data: lowStock = [] } = useLowStockQuery(undefined, POLL);
  const { data: expiring = [] } = useExpiringQuery(30, POLL);

  if (isLoading) return <p>Loading...</p>;

  return (
    <>
      <h1>Dashboard</h1>
      <div className="stats">
        <Stat label="Medicines" value={summary?.totalMedicines} />
        <Stat label="Usable units" value={summary?.usableUnits} />
        <Stat label="Low stock" value={summary?.lowStockCount} tone={summary?.lowStockCount ? "warn" : undefined} />
        <Stat label="Batches expiring in 30 days" value={summary?.expiringSoonBatches} tone={summary?.expiringSoonBatches ? "warn" : undefined} />
        <Stat label="Expired units on shelf" value={summary?.expiredUnits} tone={summary?.expiredUnits ? "danger" : undefined} />
      </div>

      <div className="grid-2">
        <section className="card">
          <h2>Low stock</h2>
          {lowStock.length === 0 ? (
            <p className="muted">Everything is above its reorder level.</p>
          ) : (
            <table>
              <thead><tr><th>Medicine</th><th>Stock</th><th>Reorder at</th></tr></thead>
              <tbody>
                {lowStock.map((m) => (
                  <tr key={m.id}>
                    <td><Link to={`/medicines/${m.id}`}>{m.name}</Link></td>
                    <td className="danger-text">{m.stock} {m.unit}</td>
                    <td>{m.reorderLevel}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>

        <section className="card">
          <h2>Expiring soon</h2>
          {expiring.length === 0 ? (
            <p className="muted">No batches expire in the next 30 days.</p>
          ) : (
            <table>
              <thead><tr><th>Medicine</th><th>Batch</th><th>Qty</th><th>Expires</th></tr></thead>
              <tbody>
                {expiring.map((b) => (
                  <tr key={b.id}>
                    <td><Link to={`/medicines/${b.medicine.id}`}>{b.medicine.name}</Link></td>
                    <td>{b.batchNo}</td>
                    <td>{b.quantity}</td>
                    <td className="warn-text">{formatDate(b.expiryDate)} ({daysUntil(b.expiryDate)}d)</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>
    </>
  );
}

function Stat({ label, value, tone }: { label: string; value?: number; tone?: "warn" | "danger" }) {
  return (
    <div className={`stat card ${tone ?? ""}`}>
      <div className="stat-value">{value?.toLocaleString() ?? "–"}</div>
      <div className="muted">{label}</div>
    </div>
  );
}
