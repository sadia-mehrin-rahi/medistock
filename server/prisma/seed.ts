import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();
const DAY = 24 * 60 * 60 * 1000;
const daysFromNow = (n: number) => new Date(Date.now() + n * DAY);

const medicines = [
  { name: "Napa 500mg", genericName: "Paracetamol", category: "Analgesic", unit: "tablet", reorderLevel: 200 },
  { name: "Napa Extra", genericName: "Paracetamol + Caffeine", category: "Analgesic", unit: "tablet", reorderLevel: 150 },
  { name: "Seclo 20mg", genericName: "Omeprazole", category: "Antacid", unit: "capsule", reorderLevel: 150 },
  { name: "Maxpro 20mg", genericName: "Esomeprazole", category: "Antacid", unit: "tablet", reorderLevel: 100 },
  { name: "Azithrocin 500mg", genericName: "Azithromycin", category: "Antibiotic", unit: "tablet", reorderLevel: 60 },
  { name: "Ciprocin 500mg", genericName: "Ciprofloxacin", category: "Antibiotic", unit: "tablet", reorderLevel: 80 },
  { name: "Fexo 120mg", genericName: "Fexofenadine", category: "Antihistamine", unit: "tablet", reorderLevel: 100 },
  { name: "Alatrol 10mg", genericName: "Cetirizine", category: "Antihistamine", unit: "tablet", reorderLevel: 100 },
  { name: "Orsaline-N", genericName: "Oral Rehydration Salts", category: "Electrolyte", unit: "sachet", reorderLevel: 300 },
  { name: "Insulin Mixtard 30", genericName: "Human Insulin", category: "Antidiabetic", unit: "vial", reorderLevel: 20 },
  { name: "Comet 500mg", genericName: "Metformin", category: "Antidiabetic", unit: "tablet", reorderLevel: 150 },
  { name: "Osartil 50mg", genericName: "Losartan", category: "Antihypertensive", unit: "tablet", reorderLevel: 100 },
];

async function main() {
  // Clear in child-to-parent order because of foreign keys.
  await prisma.stockMovement.deleteMany();
  await prisma.batch.deleteMany();
  await prisma.medicine.deleteMany();
  await prisma.user.deleteMany();

  const [admin, pharmacist] = await Promise.all([
    prisma.user.create({
      data: { name: "Admin", email: "admin@medistock.local", role: "ADMIN", passwordHash: await bcrypt.hash("admin1234", 10) },
    }),
    prisma.user.create({
      data: { name: "Pharmacist", email: "pharmacist@medistock.local", role: "PHARMACIST", passwordHash: await bcrypt.hash("pharma1234", 10) },
    }),
  ]);

  for (const [i, m] of medicines.entries()) {
    const medicine = await prisma.medicine.create({ data: m });

    // Two batches each: one long-dated, one with a mix of near-expiry, already expired and normal dates.
    const secondExpiry = i % 4 === 0 ? daysFromNow(12) : i % 5 === 0 ? daysFromNow(-10) : daysFromNow(90 + i * 7);
    const batchPlans = [
      { batchNo: `B${1000 + i}-A`, received: m.reorderLevel * 2, expiry: daysFromNow(365 + i * 10), daysAgo: 150 },
      { batchNo: `B${1000 + i}-B`, received: Math.round(m.reorderLevel * 1.2), expiry: secondExpiry, daysAgo: 60 },
    ];

    for (const plan of batchPlans) {
      const receivedAt = daysFromNow(-plan.daysAgo);
      // Dispense part of each batch over the following months so the usage chart has data.
      const dispenses = [0.15, 0.2, 0.1].map((p, k) => ({
        qty: Math.max(1, Math.round(plan.received * p)),
        at: new Date(receivedAt.getTime() + (k + 1) * 25 * DAY),
      })).filter((d) => d.at < new Date());
      const dispensedTotal = dispenses.reduce((s, d) => s + d.qty, 0);

      const batch = await prisma.batch.create({
        data: {
          medicineId: medicine.id,
          batchNo: plan.batchNo,
          quantity: plan.received - dispensedTotal,
          expiryDate: plan.expiry,
          receivedAt,
        },
      });

      await prisma.stockMovement.create({
        data: { type: "IN", quantity: plan.received, medicineId: medicine.id, batchId: batch.id, userId: admin.id, createdAt: receivedAt, note: "Opening stock" },
      });
      for (const d of dispenses) {
        await prisma.stockMovement.create({
          data: { type: "OUT", quantity: d.qty, medicineId: medicine.id, batchId: batch.id, userId: pharmacist.id, createdAt: d.at },
        });
      }
    }
  }

  console.log("Seeded. Log in with admin@medistock.local / admin1234 or pharmacist@medistock.local / pharma1234");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
