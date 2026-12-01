-- AlterEnum
ALTER TYPE "MovementType" ADD VALUE 'ADJUST';

-- CreateTable
CREATE TABLE "BatchCorrection" (
    "id" SERIAL NOT NULL,
    "batchId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "field" TEXT NOT NULL,
    "oldValue" TEXT NOT NULL,
    "newValue" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BatchCorrection_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "BatchCorrection_batchId_createdAt_idx" ON "BatchCorrection"("batchId", "createdAt");

-- AddForeignKey
ALTER TABLE "BatchCorrection" ADD CONSTRAINT "BatchCorrection_batchId_fkey" FOREIGN KEY ("batchId") REFERENCES "Batch"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "BatchCorrection" ADD CONSTRAINT "BatchCorrection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
