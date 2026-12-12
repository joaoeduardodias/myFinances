-- CreateEnum
CREATE TYPE "GoalCategory" AS ENUM ('TRAVEL', 'RESERVE', 'ASSETS', 'INVESTMENTS', 'OTHER');

-- CreateEnum
CREATE TYPE "GoalMode" AS ENUM ('MANUAL', 'LINKED');

-- CreateEnum
CREATE TYPE "GoalStatus" AS ENUM ('ACTIVE', 'PAUSED', 'COMPLETED', 'ARCHIVED');

-- CreateEnum
CREATE TYPE "GoalContributionKind" AS ENUM ('DEPOSIT', 'WITHDRAWAL');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.

ALTER TYPE "NotificationKind" ADD VALUE 'GOAL_REMINDER';
ALTER TYPE "NotificationKind" ADD VALUE 'GOAL_COMPLETED';

-- CreateTable
CREATE TABLE "savings_goals" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" "GoalCategory" NOT NULL,
    "target_cents" INTEGER NOT NULL,
    "deadline_month" TEXT,
    "monthly_cents" INTEGER NOT NULL DEFAULT 0,
    "annual_rate" DOUBLE PRECISION,
    "mode" "GoalMode" NOT NULL,
    "status" "GoalStatus" NOT NULL DEFAULT 'ACTIVE',
    "completed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "savings_goals_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_sources" (
    "id" TEXT NOT NULL,
    "goal_id" TEXT NOT NULL,
    "investment_id" TEXT,
    "account_id" TEXT,

    CONSTRAINT "goal_sources_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_contributions" (
    "id" TEXT NOT NULL,
    "goal_id" TEXT NOT NULL,
    "kind" "GoalContributionKind" NOT NULL,
    "amount_cents" INTEGER NOT NULL,
    "date" DATE NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "goal_contributions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "goal_snapshots" (
    "goal_id" TEXT NOT NULL,
    "month" TEXT NOT NULL,
    "saved_cents" INTEGER NOT NULL,

    CONSTRAINT "goal_snapshots_pkey" PRIMARY KEY ("goal_id","month")
);

-- CreateIndex
CREATE INDEX "savings_goals_user_id_idx" ON "savings_goals"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "goal_sources_investment_id_key" ON "goal_sources"("investment_id");

-- CreateIndex
CREATE UNIQUE INDEX "goal_sources_account_id_key" ON "goal_sources"("account_id");

-- CreateIndex
CREATE INDEX "goal_sources_goal_id_idx" ON "goal_sources"("goal_id");

-- CreateIndex
CREATE INDEX "goal_contributions_goal_id_idx" ON "goal_contributions"("goal_id");

-- AddForeignKey
ALTER TABLE "savings_goals" ADD CONSTRAINT "savings_goals_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_investment_id_fkey" FOREIGN KEY ("investment_id") REFERENCES "investments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_account_id_fkey" FOREIGN KEY ("account_id") REFERENCES "accounts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "goal_snapshots" ADD CONSTRAINT "goal_snapshots_goal_id_fkey" FOREIGN KEY ("goal_id") REFERENCES "savings_goals"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Exactly one target per source, and contributions are always positive (the kind carries the sign).
ALTER TABLE "goal_sources" ADD CONSTRAINT "goal_sources_one_target" CHECK (("investment_id" IS NULL) <> ("account_id" IS NULL));
ALTER TABLE "goal_contributions" ADD CONSTRAINT "goal_contributions_amount_positive" CHECK ("amount_cents" > 0);
