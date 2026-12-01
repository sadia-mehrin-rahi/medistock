import { Router } from "express";
import { Prisma } from "@prisma/client";
import { z } from "zod";
import { prisma } from "../lib/prisma";
import { requireAuth, requireRole } from "../middleware/auth";
import { AppError, asyncHandler, idParam, pageMeta, paginationQuery } from "../utils/http";

const router = Router();
router.use(requireAuth);

const stockInBody = z.object({
  medicineId: z.coerce.number().int().positive(),
  batchNo: z.string().trim().min(1).max(40),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  expiryDate: z.coerce.date().refine((d) => d > new Date(), "Expiry date must be in the future"),
  note: z.string().trim().max(200).optional(),
});

const stockOutBody = z.object({
  medicineId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  note: z.string().trim().max(200).optional(),
});

const movementsQuery = paginationQuery.extend({
  medicineId: z.coerce.number().int().positive().optional(),
  type: z.enum(["IN", "OUT", "ADJUST"]).optional(),
});

// Receive stock. If the batch already exists we add to it, but only if the expiry matches:
// two different expiry dates under one batch number means a data entry mistake.
router.post(
  "/in",
  asyncHandler(async (req, res) => {
    const body = stockInBody.parse(req.body);
    const userId = req.user!.id;

    const result = await prisma.$transaction(async (tx) => {
      const medicine = await tx.medicine.findUnique({ where: { id: body.medicineId } });
      if (!medicine) throw new AppError(404, "Medicine not found");

      const existing = await tx.batch.findUnique({
        where: { medicineId_batchNo: { medicineId: body.medicineId, batchNo: body.batchNo } },
      });

      if (existing && existing.expiryDate.getTime() !== body.expiryDate.getTime()) {
        throw new AppError(409, "This batch number already exists with a different expiry date");
      }

      const batch = existing
        ? await tx.batch.update({
            where: { id: existing.id },
            data: { quantity: { increment: body.quantity } },
          })
        : await tx.batch.create({
            data: {
              medicineId: body.medicineId,
              batchNo: body.batchNo,
              quantity: body.quantity,
              expiryDate: body.expiryDate,
            },
          });

      await tx.stockMovement.create({
        data: {
          type: "IN",
          quantity: body.quantity,
          note: body.note,
          medicineId: body.medicineId,
          batchId: batch.id,
          userId,
        },
      });

      return batch;
    });

    res.status(201).json(result);
  }),
);

// Dispense stock using FEFO (first expiry, first out): the batch closest to expiry goes first,
// so less medicine is wasted. Expired batches are never dispensed.
router.post(
  "/out",
  asyncHandler(async (req, res) => {
    const body = stockOutBody.parse(req.body);
    const userId = req.user!.id;

    const allocations = await prisma.$transaction(async (tx) => {
      const batches = await tx.batch.findMany({
        where: { medicineId: body.medicineId, quantity: { gt: 0 }, expiryDate: { gt: new Date() } },
        orderBy: { expiryDate: "asc" },
      });

      const available = batches.reduce((sum, b) => sum + b.quantity, 0);
      if (available < body.quantity) {
        throw new AppError(409, `Not enough usable stock: requested ${body.quantity}, available ${available}`);
      }

      let remaining = body.quantity;
      const taken: { batchId: number; batchNo: string; quantity: number }[] = [];

      for (const batch of batches) {
        if (remaining === 0) break;
        const take = Math.min(batch.quantity, remaining);

        // Conditional update: only succeeds if the batch still has enough stock.
        // If another request dispensed from the same batch in the meantime, count is 0
        // and the whole transaction rolls back instead of letting stock go negative.
        const updated = await tx.batch.updateMany({
          where: { id: batch.id, quantity: { gte: take } },
          data: { quantity: { decrement: take } },
        });
        if (updated.count !== 1) {
          throw new AppError(409, "Stock changed while dispensing, please try again");
        }

        await tx.stockMovement.create({
          data: {
            type: "OUT",
            quantity: take,
            note: body.note,
            medicineId: body.medicineId,
            batchId: batch.id,
            userId,
          },
        });

        taken.push({ batchId: batch.id, batchNo: batch.batchNo, quantity: take });
        remaining -= take;
      }

      return taken;
    });

    res.status(201).json({ dispensed: body.quantity, allocations });
  }),
);

router.get(
  "/movements",
  asyncHandler(async (req, res) => {
    const q = movementsQuery.parse(req.query);
    const where: Prisma.StockMovementWhereInput = {
      ...(q.medicineId ? { medicineId: q.medicineId } : {}),
      ...(q.type ? { type: q.type } : {}),
    };

    const [total, data] = await prisma.$transaction([
      prisma.stockMovement.count({ where }),
      prisma.stockMovement.findMany({
        where,
        orderBy: { createdAt: "desc" },
        skip: (q.page - 1) * q.pageSize,
        take: q.pageSize,
        include: {
          medicine: { select: { id: true, name: true, unit: true } },
          batch: { select: { batchNo: true } },
          user: { select: { name: true } },
        },
      }),
    ]);

    res.json({ data, meta: pageMeta(q.page, q.pageSize, total) });
  }),
);

const correctBatchBody = z.object({
  batchNo: z.string().trim().min(1).max(40).optional(),
  expiryDate: z.coerce.date().optional(),
  reason: z.string().trim().min(5, "Please give a reason (at least 5 characters)").max(200),
});

// Fix a data entry mistake in batch number or expiry date.
// Quantity can't be changed here; every change is logged with the old value and a reason.
router.patch(
  "/batches/:id",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const { id } = idParam.parse(req.params);
    const body = correctBatchBody.parse(req.body);
    const userId = req.user!.id;

    const updated = await prisma.$transaction(async (tx) => {
      const batch = await tx.batch.findUnique({ where: { id } });
      if (!batch) throw new AppError(404, "Batch not found");

      const changes: { field: string; oldValue: string; newValue: string }[] = [];

      if (body.batchNo !== undefined && body.batchNo !== batch.batchNo) {
        changes.push({ field: "batchNo", oldValue: batch.batchNo, newValue: body.batchNo });
      }
      if (body.expiryDate && body.expiryDate.getTime() !== batch.expiryDate.getTime()) {
        changes.push({
          field: "expiryDate",
          oldValue: batch.expiryDate.toISOString().slice(0, 10),
          newValue: body.expiryDate.toISOString().slice(0, 10),
        });
      }

      if (changes.length === 0) throw new AppError(400, "Nothing changed");

      await tx.batchCorrection.createMany({
        data: changes.map((c) => ({ ...c, batchId: id, userId, reason: body.reason })),
      });

      return tx.batch.update({
        where: { id },
        data: { batchNo: body.batchNo, expiryDate: body.expiryDate },
      });
    });

    res.json(updated);
  }),
);

const adjustBody = z.object({
  batchId: z.coerce.number().int().positive(),
  quantity: z.coerce.number().int().positive().max(1_000_000),
  reason: z.enum(["DAMAGED", "LOST", "COUNT_CORRECTION"]),
  note: z.string().trim().max(200).optional(),
});

// Remove stock that can't be dispensed: damaged, lost, or found missing in a physical count.
// Works on expired batches too, so expired stock can be written off.
router.post(
  "/adjust",
  requireRole("ADMIN"),
  asyncHandler(async (req, res) => {
    const body = adjustBody.parse(req.body);
    const userId = req.user!.id;

    const movement = await prisma.$transaction(async (tx) => {
      const batch = await tx.batch.findUnique({ where: { id: body.batchId } });
      if (!batch) throw new AppError(404, "Batch not found");

      // Same safety as dispensing: only succeeds if the batch still has enough stock.
      const updated = await tx.batch.updateMany({
        where: { id: batch.id, quantity: { gte: body.quantity } },
        data: { quantity: { decrement: body.quantity } },
      });
      if (updated.count !== 1) {
        throw new AppError(409, `This batch only has ${batch.quantity} left`);
      }

      return tx.stockMovement.create({
        data: {
          type: "ADJUST",
          quantity: body.quantity,
          note: body.note ? `${body.reason}: ${body.note}` : body.reason,
          medicineId: batch.medicineId,
          batchId: batch.id,
          userId,
        },
      });
    });

    res.status(201).json(movement);
  }),
);

export default router;
