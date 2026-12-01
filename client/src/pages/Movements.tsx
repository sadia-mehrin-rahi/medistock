import { useState } from "react";
import { Link } from "react-router-dom";
import Pagination from "../components/Pagination";
import { errorMessage, useMovementsQuery } from "../store/api";
import type { MovementType } from "../types";
import { formatDate } from "../utils";

export default function Movements() {
  const [page, setPage] = useState(1);
  const [type, setType] = useState<"" | MovementType>("");
  const { data, isFetching, error } = useMovementsQuery({ page, pageSize: 15, type: type || undefined });

  return (
    <>
      <h1>Stock history</h1>
      <div className="toolbar">
        <select value={type} onChange={(e) => { setType(e.target.value as "" | MovementType); setPage(1); }}>
          <option value="">All movements</option>
          <option value="IN">Received</option>
          <option value="OUT">Dispensed</option>
          <option value="ADJUST">Adjusted</option>
        </select>
        {isFetching && <span className="muted">Loading...</span>}
      </div>
      {error && <p className="error">{errorMessage(error)}</p>}
      <div className="card">
        <table>
          <thead><tr><th>Date</th><th>Medicine</th><th>Type</th><th>Qty</th><th>Batch</th><th>By</th><th>Note</th></tr></thead>
          <tbody>
            {data?.data.map((m) => (
              <tr key={m.id}>
                <td>{formatDate(m.createdAt)}</td>
                <td><Link to={`/medicines/${m.medicine.id}`}>{m.medicine.name}</Link></td>
                <td><span className={`badge ${m.type}`}>{m.type}</span></td>
                <td>{m.quantity} {m.medicine.unit}</td>
                <td>{m.batch.batchNo}</td>
                <td>{m.user.name}</td>
                <td className="muted">{m.note ?? ""}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <Pagination meta={data?.meta} onPage={setPage} />
      </div>
    </>
  );
}