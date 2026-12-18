-- CreateEnum
CREATE TYPE "IncomeRange" AS ENUM ('UP_TO_3500', 'FROM_3500_TO_7500', 'FROM_7500_TO_15000', 'ABOVE_15000');

-- CreateEnum
CREATE TYPE "Activity" AS ENUM ('FREELANCE', 'INVESTMENTS', 'RENTALS', 'OWN_BUSINESS');

-- CreateEnum
CREATE TYPE "Household" AS ENUM ('ALONE', 'PARTNER_SHARED_BILLS', 'SUPPORTS_FAMILY');

-- CreateEnum
CREATE TYPE "MainPriority" AS ENUM ('GET_OUT_OF_DEBT', 'EMERGENCY_RESERVE', 'INVEST', 'DREAM_OR_TRIP');

-- AlterTable
ALTER TABLE "user_profiles" ADD COLUMN     "activities" "Activity"[],
ADD COLUMN     "activities_answered" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "dependents_count" INTEGER,
ADD COLUMN     "household" "Household",
ADD COLUMN     "income_range" "IncomeRange",
ADD COLUMN     "main_priority" "MainPriority",
ADD COLUMN     "monthly_income_cents" INTEGER;

