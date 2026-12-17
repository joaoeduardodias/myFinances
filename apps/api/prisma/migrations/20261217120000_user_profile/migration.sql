-- CreateEnum
CREATE TYPE "IncomeType" AS ENUM ('CLT', 'PUBLIC_SERVANT', 'SELF_EMPLOYED', 'BUSINESS_OWNER', 'RETIRED', 'OTHER');

-- CreateEnum
CREATE TYPE "MaritalStatus" AS ENUM ('SINGLE', 'PARTNERED', 'DATING');

-- CreateEnum
CREATE TYPE "BillSplit" AS ENUM ('EQUAL', 'PROPORTIONAL', 'MOSTLY_ME', 'MOSTLY_PARTNER', 'SEPARATE');

-- CreateEnum
CREATE TYPE "DependentKind" AS ENUM ('CHILD', 'PARENT', 'OTHER');

-- CreateEnum
CREATE TYPE "SupportPayment" AS ENUM ('BANK', 'CASH');

-- CreateEnum
CREATE TYPE "AdviceStyle" AS ENUM ('DIRECT', 'EDUCATIONAL');

-- CreateTable
CREATE TABLE "user_profiles" (
    "user_id" TEXT NOT NULL,
    "income_type" "IncomeType",
    "income_varies" BOOLEAN,
    "marital_status" "MaritalStatus",
    "bill_split" "BillSplit",
    "supports_someone" BOOLEAN,
    "support_who" TEXT,
    "support_monthly_cents" INTEGER,
    "support_payment" "SupportPayment",
    "main_goal" TEXT,
    "main_goal_deadline" TEXT,
    "advice_style" "AdviceStyle",
    "worry" TEXT,
    "completed_at" TIMESTAMP(3),
    "dismissed_at" TIMESTAMP(3),
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "user_profiles_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "dependents" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT,
    "kind" "DependentKind" NOT NULL,
    "birth_year" INTEGER,
    "monthly_cost_cents" INTEGER,
    "position" INTEGER NOT NULL,

    CONSTRAINT "dependents_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "dependents_user_id_position_idx" ON "dependents"("user_id", "position");

-- AddForeignKey
ALTER TABLE "user_profiles" ADD CONSTRAINT "user_profiles_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "dependents" ADD CONSTRAINT "dependents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Copy the dependents count into unnamed rows before dropping the column.
INSERT INTO "dependents" ("id", "user_id", "kind", "position")
SELECT gen_random_uuid(), u."id", 'OTHER', g.n - 1
FROM "users" u, generate_series(1, COALESCE(u."dependents", 0)) AS g(n);

-- AlterTable
ALTER TABLE "users" DROP COLUMN "dependents";
