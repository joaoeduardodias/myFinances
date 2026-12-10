-- CreateEnum
CREATE TYPE "PurchasePaymentMethod" AS ENUM ('CASH', 'CARD', 'BOOKLET');

-- CreateEnum
CREATE TYPE "PurchaseDecision" AS ENUM ('PENDING', 'BOUGHT', 'WAITING');

-- AlterEnum
ALTER TYPE "NotificationKind" ADD VALUE 'PURCHASE_AFFORDABLE';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "dependents" INTEGER;

-- CreateTable
CREATE TABLE "purchase_simulations" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "description" TEXT NOT NULL,
    "total_cents" INTEGER NOT NULL,
    "installments" INTEGER NOT NULL,
    "payment_method" "PurchasePaymentMethod" NOT NULL,
    "first_due_date" DATE,
    "decision" "PurchaseDecision" NOT NULL DEFAULT 'PENDING',
    "alert_active" BOOLEAN NOT NULL DEFAULT false,
    "alerted_at" TIMESTAMP(3),
    "recurrence_id" TEXT,
    "comment" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "purchase_simulations_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "purchase_simulations_user_id_created_at_idx" ON "purchase_simulations"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "purchase_simulations" ADD CONSTRAINT "purchase_simulations_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "purchase_simulations" ADD CONSTRAINT "purchase_simulations_recurrence_id_fkey" FOREIGN KEY ("recurrence_id") REFERENCES "recurrences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

