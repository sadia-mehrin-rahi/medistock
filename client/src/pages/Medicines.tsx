import { useEffect, useState, type FormEvent } from "react";
import { Link } from "react-router-dom";
import Pagination from "../components/Pagination";
import { useAppSelector } from "../store";
import { errorMessage, useCategoriesQuery, useCreateMedicineMutation, useMedicinesQuery } from "../store/api";
import type { MedicineInput } from "../types";

function useDebounced<T>(value: T, ms = 350) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

export default function Medicines() {
  const isAdmin = useAppSelector((s) => s.auth.user?.role === "ADMIN");
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("");
  const [showForm, setShowForm] = useState(false);
  const debouncedSearch = useDebounced(search);

  // Search and filter are sent to the server; only one page of rows ever reaches the browser.
  const { data, isFetching, error } = useMedicinesQuery({
    page,
    pageSize: 10,
    search: debouncedSearch || undefined,
    category: category || undefined,
  });
  const { data: categories = [] } = useCategoriesQuery();

  useEffect(() => setPage(1), [debouncedSearch, category]);

  return (
    <>
      <div className="page-head">
        <h1>Medicines</h1>
        {isAdmin && <button className="primary" onClick={() => setShowForm((v) => !v)}>{showForm ? "Close" : "Add medicine"}</button>}
      </div>

      {showForm && <MedicineForm onDone={() => setShowForm(false)} />}

      <div className="toolbar">
        <input placeholder="Search by brand or generic name" value={search} onChange={(e) => setSearch(e.target.value)} />
        <select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All categories</option>
          {categories.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        {isFetching && <span className="muted">Loading...</span>}
      </div>

      {error && <p className="error">{errorMessage(error)}</p>}

      <div className="card">
        <table>
          <thead>
            <tr><th>Name</th><th>Generic</th><th>Category</th><th>Usable stock</th><th>Reorder at</th></tr>
          </thead>
          <tbody>
            {data?.data.map((m) => (
              <tr key={m.id}>
                <td><Link to={`/medicines/${m.id}`}>{m.name}</Link></td>
                <td>{m.genericName}</td>
                <td>{m.category}</td>
                <td className={m.lowStock ? "danger-text" : ""}>
                  {m.totalStock} {m.unit}{m.lowStock && " · low"}
                </td>
                <td>{m.reorderLevel}</td>
              </tr>
            ))}
            {data?.data.length === 0 && (
              <tr><td colSpan={5} className="muted">No medicines match your search.</td></tr>
            )}
          </tbody>
        </table>
        <Pagination meta={data?.meta} onPage={setPage} />
      </div>
    </>
  );
}

const empty: MedicineInput = { name: "", genericName: "", category: "", unit: "tablet", reorderLevel: 50 };

function MedicineForm({ onDone }: { onDone: () => void }) {
  const [form, setForm] = useState<MedicineInput>(empty);
  const [create, { isLoading, error }] = useCreateMedicineMutation();

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    try {
      await create(form).unwrap();
      setForm(empty);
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
        <button className="primary" disabled={isLoading}>{isLoading ? "Saving..." : "Save medicine"}</button>
      </div>
    </form>
  );
}
