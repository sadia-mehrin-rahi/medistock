import type { PageMeta } from "../types";

export default function Pagination({ meta, onPage }: { meta?: PageMeta; onPage: (page: number) => void }) {
  if (!meta) return null;
  return (
    <div className="pagination">
      <button disabled={meta.page <= 1} onClick={() => onPage(meta.page - 1)}>Previous</button>
      <span>
        Page {meta.page} of {meta.totalPages} · {meta.total} total
      </span>
      <button disabled={meta.page >= meta.totalPages} onClick={() => onPage(meta.page + 1)}>Next</button>
    </div>
  );
}
