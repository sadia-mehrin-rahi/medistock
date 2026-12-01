import { Router } from "express";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth } from "../middleware/auth";
import { asyncHandler } from "../utils/http";

const router = Router();
router.use(requireAuth);

const DAY = 24 * 60 * 60 * 1000;

type LowStockRow = { id: number; name: string; unit: string; reorderLevel: number; stock: number };
type MonthlyRow = { month: string; received: number; dispensed: number };
type StockRow = {
  name: string;
  genericName: string;
  category: string;
  unit: string;
  reorderLevel: number;
  stock: number;
  nextExpiry: Date | null;
};

// Medicines whose usable stock is below their reorder level.
// Done in SQL so the database does the grouping, not Node.
function lowStockQuery() {
  return prisma.$queryRaw<LowStockRow[]>`
    SELECT m.id, m.name, m.unit, m."reorderLevel",
           COALESCE(SUM(b.quantity) FILTER (WHERE b."expiryDate" > NOW()), 0)::int AS stock
    FROM "Medicine" m
    LEFT JOIN "Batch" b ON b."medicineId" = m.id
    GROUP BY m.id
    HAVING COALESCE(SUM(b.quantity) FILTER (WHERE b."expiryDate" > NOW()), 0) < m."reorderLevel"
    ORDER BY stock ASC, m.name ASC
  `;
}

router.get(
  "/summary",
  asyncHandler(async (_req, res) => {
    const now = new Date();
    const in30 = new Date(now.getTime() + 30 * DAY);

    const [totalMedicines, usable, expired, expiringSoon, lowStock] = await Promise.all([
      prisma.medicine.count(),
      prisma.batch.aggregate({ where: { expiryDate: { gt: now } }, _sum: { quantity: true } }),
      prisma.batch.aggregate({
        where: { expiryDate: { lte: now }, quantity: { gt: 0 } },
        _sum: { quantity: true },
      }),
      prisma.batch.count({ where: { expiryDate: { gt: now, lte: in30 }, quantity: { gt: 0 } } }),
      lowStockQuery(),
    ]);

    res.json({
      totalMedicines,
      usableUnits: usable._sum.quantity ?? 0,
      expiredUnits: expired._sum.quantity ?? 0,
      expiringSoonBatches: expiringSoon,
      lowStockCount: lowStock.length,
    });
  }),
);

router.get(
  "/low-stock",
  asyncHandler(async (_req, res) => {
    res.json(await lowStockQuery());
  }),
);

router.get(
  "/expiring",
  asyncHandler(async (req, res) => {
    const { days } = z
      .object({ days: z.coerce.number().int().min(1).max(365).default(30) })
      .parse(req.query);
    const now = new Date();

    const batches = await prisma.batch.findMany({
      where: { quantity: { gt: 0 }, expiryDate: { gt: now, lte: new Date(now.getTime() + days * DAY) } },
      orderBy: { expiryDate: "asc" },
      include: { medicine: { select: { id: true, name: true, unit: true } } },
    });
    res.json(batches);
  }),
);

router.get(
  "/monthly-usage",
  asyncHandler(async (req, res) => {
    const { months } = z
      .object({ months: z.coerce.number().int().min(1).max(24).default(6) })
      .parse(req.query);

    // generate_series makes sure months with zero activity still show up as 0 on the chart.
    const rows = await prisma.$queryRaw<MonthlyRow[]>`
      WITH months AS (
        SELECT generate_series(
          date_trunc('month', NOW()) - make_interval(months => ${months - 1}::int),
          date_trunc('month', NOW()),
          interval '1 month'
        ) AS month
      )
      SELECT to_char(mo.month, 'YYYY-MM') AS month,
             COALESCE(SUM(sm.quantity) FILTER (WHERE sm.type = 'IN'), 0)::int  AS received,
             COALESCE(SUM(sm.quantity) FILTER (WHERE sm.type = 'OUT'), 0)::int AS dispensed
      FROM months mo
      LEFT JOIN "StockMovement" sm ON date_trunc('month', sm."createdAt") = mo.month
      GROUP BY mo.month
      ORDER BY mo.month
    `;
    res.json(rows);
  }),
);

function csvCell(value: unknown) {
  const text = value instanceof Date ? value.toISOString().slice(0, 10) : String(value ?? "");
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

router.get(
  "/stock.csv",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.$queryRaw<StockRow[]>`
      SELECT m.name, m."genericName", m.category, m.unit, m."reorderLevel",
             COALESCE(SUM(b.quantity) FILTER (WHERE b."expiryDate" > NOW()), 0)::int AS stock,
             MIN(b."expiryDate") FILTER (WHERE b."expiryDate" > NOW() AND b.quantity > 0) AS "nextExpiry"
      FROM "Medicine" m
      LEFT JOIN "Batch" b ON b."medicineId" = m.id
      GROUP BY m.id
      ORDER BY m.name
    `;

    const header = ["Name", "Generic name", "Category", "Unit", "Reorder level", "Usable stock", "Next expiry"];
    const lines = rows.map((r) =>
      [r.name, r.genericName, r.category, r.unit, r.reorderLevel, r.stock, r.nextExpiry].map(csvCell).join(","),
    );

    const date = new Date().toISOString().slice(0, 10);
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader("Content-Disposition", `attachment; filename="stock-report-${date}.csv"`);
    res.send([header.join(","), ...lines].join("\n"));
  }),
);

export default router;
