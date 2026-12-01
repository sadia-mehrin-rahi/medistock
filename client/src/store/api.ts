import {
  createApi,
  fetchBaseQuery,
  type BaseQueryFn,
  type FetchArgs,
  type FetchBaseQueryError,
} from "@reduxjs/toolkit/query/react";
import type { RootState } from "./index";
import { loggedOut } from "./authSlice";
import type {
  AdjustReason,
  AuthResponse,
  Batch,
  MovementType,
  ExpiringBatch,
  LowStockRow,
  Medicine,
  MedicineDetail,
  MedicineInput,
  MonthlyUsage,
  Movement,
  Paginated,
  Summary,
  User,
} from "../types";

const rawBaseQuery = fetchBaseQuery({
  baseUrl: import.meta.env.VITE_API_URL ?? "/api",
  prepareHeaders: (headers, { getState }) => {
    const token = (getState() as RootState).auth.token;
    if (token) headers.set("Authorization", `Bearer ${token}`);
    return headers;
  },
});

// If the token expires mid-session, any 401 logs the user out instead of leaving a broken screen.
const baseQuery: BaseQueryFn<string | FetchArgs, unknown, FetchBaseQueryError> = async (args, api, extra) => {
  const result = await rawBaseQuery(args, api, extra);
  if (result.error?.status === 401 && (api.getState() as RootState).auth.token) {
    api.dispatch(loggedOut());
  }
  return result;
};

export interface MedicineListArgs {
  page: number;
  pageSize: number;
  search?: string;
  category?: string;
}

export const api = createApi({
  reducerPath: "api",
  baseQuery,
  tagTypes: ["Medicine", "Stock", "Report"],
  endpoints: (build) => ({
    login: build.mutation<AuthResponse, { email: string; password: string }>({
      query: (body) => ({ url: "/auth/login", method: "POST", body }),
    }),
    register: build.mutation<AuthResponse, { name: string; email: string; password: string }>({
      query: (body) => ({ url: "/auth/register", method: "POST", body }),
    }),
    me: build.query<User, void>({ query: () => "/auth/me" }),

    medicines: build.query<Paginated<Medicine>, MedicineListArgs>({
      query: (params) => ({ url: "/medicines", params }),
      providesTags: (result) => [
        { type: "Medicine", id: "LIST" },
        ...(result?.data.map((m) => ({ type: "Medicine" as const, id: m.id })) ?? []),
      ],
    }),
    categories: build.query<string[], void>({
      query: () => "/medicines/categories",
      providesTags: [{ type: "Medicine", id: "LIST" }],
    }),
    medicine: build.query<MedicineDetail, number>({
      query: (id) => `/medicines/${id}`,
      providesTags: (_r, _e, id) => [{ type: "Medicine", id }],
    }),
    createMedicine: build.mutation<Medicine, MedicineInput>({
      query: (body) => ({ url: "/medicines", method: "POST", body }),
      invalidatesTags: [{ type: "Medicine", id: "LIST" }, "Report"],
    }),
    updateMedicine: build.mutation<Medicine, { id: number } & Partial<MedicineInput>>({
      query: ({ id, ...body }) => ({ url: `/medicines/${id}`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { id }) => [{ type: "Medicine", id }, { type: "Medicine", id: "LIST" }, "Report"],
    }),
    deleteMedicine: build.mutation<void, number>({
      query: (id) => ({ url: `/medicines/${id}`, method: "DELETE" }),
      invalidatesTags: [{ type: "Medicine", id: "LIST" }, "Report"],
    }),

    // Any stock change can affect stock totals, the history list and every report,
    // so all of them are invalidated and refetched.
    stockIn: build.mutation<unknown, { medicineId: number; batchNo: string; quantity: number; expiryDate: string; note?: string }>({
      query: (body) => ({ url: "/stock/in", method: "POST", body }),
      invalidatesTags: (_r, _e, { medicineId }) => [
        { type: "Medicine", id: medicineId },
        { type: "Medicine", id: "LIST" },
        "Stock",
        "Report",
      ],
    }),
    stockOut: build.mutation<{ dispensed: number; allocations: { batchNo: string; quantity: number }[] }, { medicineId: number; quantity: number; note?: string }>({
      query: (body) => ({ url: "/stock/out", method: "POST", body }),
      invalidatesTags: (_r, _e, { medicineId }) => [
        { type: "Medicine", id: medicineId },
        { type: "Medicine", id: "LIST" },
        "Stock",
        "Report",
      ],
    }),
    movements: build.query<Paginated<Movement>, { page: number; pageSize: number; medicineId?: number; type?: MovementType }>({
      query: (params) => ({ url: "/stock/movements", params }),
      providesTags: ["Stock"],
    }),
    // medicineId is not sent to the server; it is only used to refresh the right medicine page.
    correctBatch: build.mutation<Batch, { id: number; medicineId: number; batchNo?: string; expiryDate?: string; reason: string }>({
      query: ({ id, medicineId: _medicineId, ...body }) => ({ url: `/stock/batches/${id}`, method: "PATCH", body }),
      invalidatesTags: (_r, _e, { medicineId }) => [
        { type: "Medicine", id: medicineId },
        { type: "Medicine", id: "LIST" },
        "Stock",
        "Report",
      ],
    }),
    adjustStock: build.mutation<Movement, { batchId: number; medicineId: number; quantity: number; reason: AdjustReason; note?: string }>({
      query: ({ medicineId: _medicineId, ...body }) => ({ url: "/stock/adjust", method: "POST", body }),
      invalidatesTags: (_r, _e, { medicineId }) => [
        { type: "Medicine", id: medicineId },
        { type: "Medicine", id: "LIST" },
        "Stock",
        "Report",
      ],
    }),

    summary: build.query<Summary, void>({ query: () => "/reports/summary", providesTags: ["Report"] }),
    lowStock: build.query<LowStockRow[], void>({ query: () => "/reports/low-stock", providesTags: ["Report"] }),
    expiring: build.query<ExpiringBatch[], number>({
      query: (days) => ({ url: "/reports/expiring", params: { days } }),
      providesTags: ["Report"],
    }),
    monthlyUsage: build.query<MonthlyUsage[], number>({
      query: (months) => ({ url: "/reports/monthly-usage", params: { months } }),
      providesTags: ["Report"],
    }),
  }),
});

export const {
  useLoginMutation,
  useRegisterMutation,
  useMedicinesQuery,
  useCategoriesQuery,
  useMedicineQuery,
  useCreateMedicineMutation,
  useUpdateMedicineMutation,
  useDeleteMedicineMutation,
  useStockInMutation,
  useStockOutMutation,
  useMovementsQuery,
  useCorrectBatchMutation,
  useAdjustStockMutation,
  useSummaryQuery,
  useLowStockQuery,
  useExpiringQuery,
  useMonthlyUsageQuery,
} = api;

// Turns any RTK Query error into one readable sentence for the UI.
export function errorMessage(error: unknown): string {
  if (!error) return "";
  const e = error as FetchBaseQueryError;
  if (e.status === "FETCH_ERROR") return "Cannot reach the server. Is the API running?";
  const data = (e as { data?: { error?: string; details?: Record<string, string[]> } }).data;
  if (data?.details && typeof data.details === "object") {
    const first = Object.entries(data.details)[0];
    if (first) return `${first[0]}: ${first[1][0]}`;
  }
  return data?.error ?? "Something went wrong";
}