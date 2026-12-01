import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { AppError, asyncHandler, idParam, pageMeta, paginationQuery } from "../utils/http";

const router = Router();
router.use(requireAuth);

const medicineBody = z.object({
  name: z.string().trim().min(2).max(120),
  genericName: z.string().trim().min(2).max(120),
  category: z.string().trim().min(2).max(60),
  unit: z.string().trim().min(1).max(20).default("tablet"),
  reorderLevel: z.coerce.number().int().min(0).max(1_000_000).default(50),
});

const listQuery = paginationQuery.extend({
  search: z.string().trim().max(100).optional(),
  category: z.string().trim().max(60).optional(),
  sort: z.enum(["name", "createdAt"]).default("name"),
});

// Usable stock = sum of quantities in batches that have not expired yet.
async function stockByMedicine(medicineIds: number[]) {
  if (medicineIds.length === 0) return new Map<number, number>();
  const rows = await prisma.batch.groupBy({
    by: ["medicineId"],
    where: { medicineId: { in: medicineIds }, expiryDate: { gt: new Date() } },
    _sum: { quantity: true },
  });
  return new Map(rows.map((r) => [r.medicineId, r._sum.quantity ?? 0]));
}

router.get(
  "/",
  asyncHandler(async (req, res) => {
    const q = listQuery.parse(req.query);

    const where: Prisma.MedicineWhereInput = {
      ...(q.category ? { category: q.category } : {}),
      ...(q.search
        ? {
            OR: [
              { name: { contains: q.search, mode: "insensitive" } },
              { genericName: { contains: q.search, mode: "insensitive" } },
            ],
          }
        : {}),
    };

    // Count and page in one transaction so total and rows come from the same snapshot.
    const [total, medicines] = await prisma.$transaction([
      prisma.medicine.count({ where }),
      prisma.medicine.findMany({
        where,
        orderBy: q.sort === "name" ? { name: "asc" } : { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
      }),
    ]);

    const stock = await stockByMedicine(medicines.map((m) => m.id));
    const data = medicines.map((m) => {
      const totalStock = stock.get(m.id) ?? 0;
      return { ...m, totalStock, lowStock: totalStock < m.reorderLevel };
    });

    res.json({ data, meta: pageMeta(q.page, q.pageSize, total) });
  }),
);

router.get(
  "/categories",
  asyncHandler(async (_req, res) => {
    const rows = await prisma.medicine.findMany({
      distinct: ["category"],
      select: { category: true },
      orderBy: { category: "asc" },
    });
    res.json(rows.map((r) => r.category));
  }),
);

router.get(
  "/:id",
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const medicine = await prisma.medicine.findUnique({
      where: { id },
      include: { batches: { where: { quantity: { gt: 0 } }, orderBy: { expiryDate: "asc" } } },
    });
    if (!medicine) throw new AppError(404, "Medicine not found");

    const now = new Date();
    const totalStock = medicine.batches
      .filter((b) => b.expiryDate > now)
      .reduce((sum, b) => sum + b.quantity, 0);

    res.json({ ...medicine, totalStock, lowStock: totalStock < medicine.reorderLevel });
  }),
);

router.post(
  "/",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const body = medicineBody.parse(req.body);
    const medicine = await prisma.medicine.create({ data: body });
    res.status(201).json(medicine);
  }),
);

router.patch(
  "/:id",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const body = medicineBody.partial().parse(req.body);
    if (Object.keys(body).length === 0) throw new AppError(400, "Nothing to update");
    const medicine = await prisma.medicine.update({ where: { id }, data: body });
    res.json(medicine);
  }),
);

router.delete(
  "/:id",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    // Deleting a medicine with stock history would break the audit trail, so we refuse it.
    const history = await prisma.stockMovement.count({ where: { medicineId: id } });
    if (history > 0) {
      throw new AppError(409, "This medicine has stock history and cannot be deleted");
    }
    await prisma.medicine.delete({ where: { id } });
    res.status(204).end();
  }),
);

export default router;
