import { Fragment, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { useAppSelector } from "../store";
import {
  errorMessage,
  useAdjustStockMutation,
  useCorrectBatchMutation,
  useDeleteMedicineMutation,
  useMedicineQuery,
  useMovementsQuery,
  useStockInMutation,
  useStockOutMutation,
  useUpdateMedicineMutation,
} from "../store/api";
import type { AdjustReason, Batch, MedicineDetail as MedicineDetailType, MedicineInput } from "../types";

// Which batch row has a form open, and which form. Only one at a time.
type BatchAction = { batchId: number; mode: "edit" | "adjust" } | null;
import { daysUntil, formatDate } from "../utils";

export default function MedicineDetail() {
  const id = Number(useParams().id);
  const navigate = useNavigate();
  const isAdmin = useAppSelector((s) => s.auth.user?.role === "ADMIN");
  const { data: medicine, isLoading, error } = useMedicineQuery(id, { skip: !Number.isInteger(id) });
  const { data: history } = useMovementsQuery({ page: 1, pageSize: 8, medicineId: id });
  const [deleteMedicine, deleteState] = useDeleteMedicineMutation();
  const [editing, setEditing] = useState(false);
  const [batchAction, setBatchAction] = useState<BatchAction>(null);

  const toggleAction = (batchId: number, mode: "edit" | "adjust") =>
    setBatchAction((cur) => (cur?.batchId === batchId && cur.mode === mode ? null : { batchId, mode }));

  if (isLoading) return <p>Loading...</p>;
  if (error || !medicine) return <p className="error">{errorMessage(error) || "Medicine not found"}</p>;

  async function onDelete() {
    if (!window.confirm(`Delete ${medicine!.name}?`)) return;
    try {
      await deleteMedicine(id).unwrap();
      navigate("/medicines");
    } catch {
      // Shown below.
    }
  }

  return (
    <>
      <Link to="/medicines" className="muted">← All medicines</Link>
      <div className="page-head">
        <div>
          <h1>{medicine.name}</h1>
          <p className="muted">{medicine.genericName} · {medicine.category}</p>
        </div>
        {isAdmin && (
          <div className="actions">
            <button onClick={() => setEditing((v) => !v)}>{editing ? "Cancel" : "Edit"}</button>
            <button className="danger" onClick={onDelete} disabled={deleteState.isLoading}>Delete</button>
          </div>
        )}
      </div>
      {deleteState.error && <p className="error">{errorMessage(deleteState.error)}</p>}
      {editing && <EditMedicineForm medicine={medicine} onDone={() => setEditing(false)} />}

      <div className="stats">
        <div className={`stat card ${medicine.lowStock ? "danger" : ""}`}>
          <div className="stat-value">{medicine.totalStock}</div>
          <div className="muted">Usable {medicine.unit}s</div>
        </div>
        <div className="stat card">
          <div className="stat-value">{medicine.reorderLevel}</div>
          <div className="muted">Reorder level</div>
        </div>
      </div>

      <div className="grid-2">
        <StockInForm medicineId={id} />
        <StockOutForm medicineId={id} max={medicine.totalStock} unit={medicine.unit} />
      </div>

      <section className="card">
        <h2>Batches (dispensed in this order)</h2>
        <table>
          <thead>
            <tr><th>Batch</th><th>Quantity</th><th>Expiry</th><th>Status</th>{isAdmin && <th></th>}</tr>
          </thead>
          <tbody>
            {medicine.batches.map((b) => {
              const days = daysUntil(b.expiryDate);
              const status = days <= 0 ? "Expired" : days <= 30 ? `Expires in ${days}d` : "OK";
              const open = batchAction?.batchId === b.id ? batchAction.mode : null;
              return (
                <Fragment key={b.id}>
                  <tr>
                    <td>{b.batchNo}</td>
                    <td>{b.quantity}</td>
                    <td>{formatDate(b.expiryDate)}</td>
                    <td className={days <= 0 ? "danger-text" : days <= 30 ? "warn-text" : ""}>{status}</td>
                    {isAdmin && (
                      <td>
                        <div className="actions">
                          <button onClick={() => toggleAction(b.id, "edit")}>{open === "edit" ? "Close" : "Edit details"}</button>
                          <button onClick={() => toggleAction(b.id, "adjust")}>{open === "adjust" ? "Close" : "Adjust"}</button>
                        </div>
                      </td>
                    )}
                  </tr>
                  {open && (
                    <tr>
                      <td colSpan={5} className="inline-form">
                        {open === "edit" ? (
                          <BatchEditForm batch={b} medicineId={medicine.id} onDone={() => setBatchAction(null)} />
                        ) : (
                          <AdjustForm batch={b} medicineId={medicine.id} unit={medicine.unit} onDone={() => setBatchAction(null)} />
                        )}
                      </td>
                    </tr>
                  )}
                </Fragment>
              );
            })}
            {medicine.batches.length === 0 && <tr><td colSpan={5} className="muted">No stock yet.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="card">
        <h2>Recent movements</h2>
        <table>
          <thead><tr><th>Date</th><th>Type</th><th>Qty</th><th>Batch</th><th>By</th></tr></thead>
          <tbody>
            {history?.data.map((m) => (
              <tr key={m.id}>
                <td>{formatDate(m.createdAt)}</td>
                <td><span className={`badge ${m.type}`}>{m.type}</span></td>
                <td>{m.quantity}</td>
                <td>{m.batch.batchNo}</td>
                <td>{m.user.name}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </>
  );
}

function EditMedicineForm({ medicine, onDone }: { medicine: MedicineDetailType; onDone: () => void }) {
  const [form, setForm] = useState<MedicineInput>({
    name: medicine.name,
    genericName: medicine.genericName,
    category: medicine.category,
    unit: medicine.unit,
    reorderLevel: medicine.reorderLevel,
  });
  const [update, { isLoading, error }] = useUpdateMedicineMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await update({ id: medicine.id, ...form }).unwrap();
      onDone();
    } catch {
      // Shown below.
    }
  }

  return (
    <form className="card form-grid" onSubmit={onSubmit}>
      <label>Brand name<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required /></label>
      <label>Generic name<input value={form.genericName} onChange={(e) => setForm({ ...form, genericName: e.target.value })} required /></label>
      <label>Category<input value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} required /></label>
      <label>Unit<input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required /></label>
      <label>Reorder level<input type="number" min={0} value={form.reorderLevel} onChange={(e) => setForm({ ...form, reorderLevel: Number(e.target.value) })} required /></label>
      <div className="form-actions">
        {error && <p className="error">{errorMessage(error)}</p>}
        <button className="primary" disabled={isLoading}>{isLoading ? "Saving..." : "Save changes"}</button>
      </div>
    </form>
  );
}

function BatchEditForm({ batch, medicineId, onDone }: { batch: Batch; medicineId: number; onDone: () => void }) {
  const original = { batchNo: batch.batchNo, expiryDate: batch.expiryDate.slice(0, 10) };
  const [form, setForm] = useState({ ...original, reason: "" });
  const [correct, { isLoading, error }] = useCorrectBatchMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      // Only send the fields that actually changed, so the log only records real changes.
      await correct({
        id: batch.id,
        medicineId,
        reason: form.reason,
        batchNo: form.batchNo !== original.batchNo ? form.batchNo : undefined,
        expiryDate: form.expiryDate !== original.expiryDate ? form.expiryDate : undefined,
      }).unwrap();
      onDone();
    } catch {
      // Shown below.
    }
  }

  return (
    <form className="form-grid" onSubmit={onSubmit}>
      <label>Batch number<input value={form.batchNo} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} required /></label>
      <label>Expiry date<input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} required /></label>
      <label>Reason for the correction<input value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value })} required minLength={5} placeholder="e.g. Typo when receiving stock" /></label>
      <div className="form-actions">
        {error && <p className="error">{errorMessage(error)}</p>}
        <button className="primary" disabled={isLoading}>{isLoading ? "Saving..." : "Save correction"}</button>
      </div>
    </form>
  );
}

const reasonLabels: Record<AdjustReason, string> = {
  DAMAGED: "Damaged",
  LOST: "Lost",
  COUNT_CORRECTION: "Physical count was lower",
};

function AdjustForm({ batch, medicineId, unit, onDone }: { batch: Batch; medicineId: number; unit: string; onDone: () => void }) {
  const [form, setForm] = useState<{ quantity: string; reason: AdjustReason; note: string }>({ quantity: "", reason: "DAMAGED", note: "" });
  const [adjust, { isLoading, error }] = useAdjustStockMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await adjust({
        batchId: batch.id,
        medicineId,
        quantity: Number(form.quantity),
        reason: form.reason,
        note: form.note || undefined,
      }).unwrap();
      onDone();
    } catch {
      // Shown below.
    }
  }

  return (
    <form className="form-grid" onSubmit={onSubmit}>
      <label>Remove quantity ({batch.quantity} {unit}s in this batch)
        <input type="number" min={1} max={batch.quantity} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required />
      </label>
      <label>Reason
        <select value={form.reason} onChange={(e) => setForm({ ...form, reason: e.target.value as AdjustReason })}>
          {Object.entries(reasonLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label>Note<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Optional" /></label>
      <div className="form-actions">
        {error && <p className="error">{errorMessage(error)}</p>}
        <button className="danger" disabled={isLoading}>{isLoading ? "Saving..." : "Remove from stock"}</button>
      </div>
    </form>
  );
}

function StockInForm({ medicineId }: { medicineId: number }) {
  const [form, setForm] = useState({ batchNo: "", quantity: "", expiryDate: "", note: "" });
  const [stockIn, { isLoading, error, isSuccess, reset }] = useStockInMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await stockIn({
        medicineId,
        batchNo: form.batchNo,
        quantity: Number(form.quantity),
        expiryDate: form.expiryDate,
        note: form.note || undefined,
      }).unwrap();
      setForm({ batchNo: "", quantity: "", expiryDate: "", note: "" });
    } catch {
      // Shown below.
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} onChange={() => isSuccess && reset()}>
      <h2>Receive stock</h2>
      <label>Batch number<input value={form.batchNo} onChange={(e) => setForm({ ...form, batchNo: e.target.value })} required /></label>
      <label>Quantity<input type="number" min={1} value={form.quantity} onChange={(e) => setForm({ ...form, quantity: e.target.value })} required /></label>
      <label>Expiry date<input type="date" value={form.expiryDate} onChange={(e) => setForm({ ...form, expiryDate: e.target.value })} required /></label>
      <label>Note<input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="Optional, e.g. supplier invoice" /></label>
      {error && <p className="error">{errorMessage(error)}</p>}
      {isSuccess && <p className="success">Stock received.</p>}
      <button className="primary" disabled={isLoading}>{isLoading ? "Saving..." : "Receive"}</button>
    </form>
  );
}

function StockOutForm({ medicineId, max, unit }: { medicineId: number; max: number; unit: string }) {
  const [quantity, setQuantity] = useState("");
  const [note, setNote] = useState("");
  const [stockOut, { isLoading, error, data, reset }] = useStockOutMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await stockOut({ medicineId, quantity: Number(quantity), note: note || undefined }).unwrap();
      setQuantity("");
      setNote("");
    } catch {
      // Shown below.
    }
  }

  return (
    <form className="card" onSubmit={onSubmit} onChange={() => data && reset()}>
      <h2>Dispense</h2>
      <p className="muted">Taken from the batch that expires first. {max} {unit}s available.</p>
      <label>Quantity<input type="number" min={1} max={max} value={quantity} onChange={(e) => setQuantity(e.target.value)} required /></label>
      <label>Note<input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional, e.g. ward or prescription no." /></label>
      {error && <p className="error">{errorMessage(error)}</p>}
      {data && (
        <p className="success">
          Dispensed {data.dispensed}: {data.allocations.map((a) => `${a.quantity} from ${a.batchNo}`).join(", ")}
        </p>
      )}
      <button className="primary" disabled={isLoading || max === 0}>{isLoading ? "Saving..." : "Dispense"}</button>
    </form>
  );
}