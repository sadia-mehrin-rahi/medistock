export type Role = "ADMIN" | "PHARMACIST";

export interface User {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface AuthResponse {
  token: string;
  user: User;
}

export interface PageMeta {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface Paginated<T> {
  data: T[];
  meta: PageMeta;
}

export interface Medicine {
  id: number;
  name: string;
  genericName: string;
  category: string;
  unit: string;
  reorderLevel: number;
  totalStock: number;
  lowStock: boolean;
}

export interface Batch {
  id: number;
  batchNo: string;
  quantity: number;
  expiryDate: string;
  receivedAt: string;
}

export interface MedicineDetail extends Medicine {
  batches: Batch[];
}

export type MedicineInput = Pick<Medicine, "name" | "genericName" | "category" | "unit" | "reorderLevel">;

export type MovementType = "IN" | "OUT" | "ADJUST";
export type AdjustReason = "DAMAGED" | "LOST" | "COUNT_CORRECTION";

export interface Movement {
  id: number;
  type: MovementType;
  quantity: number;
  note: string | null;
  createdAt: string;
  medicine: { id: number; name: string; unit: string };
  batch: { batchNo: string };
  user: { name: string };
}

export interface Summary {
  totalMedicines: number;
  usableUnits: number;
  expiredUnits: number;
  expiringSoonBatches: number;
  lowStockCount: number;
}

export interface LowStockRow {
  id: number;
  name: string;
  unit: string;
  reorderLevel: number;
  stock: number;
}

export interface ExpiringBatch extends Batch {
  medicine: { id: number; name: string; unit: string };
}

export interface MonthlyUsage {
  month: string;
  received: number;
  dispensed: number;
}