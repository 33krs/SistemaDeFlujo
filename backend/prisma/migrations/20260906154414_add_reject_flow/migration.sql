-- AlterTable
ALTER TABLE "Signature" ADD COLUMN     "action" TEXT NOT NULL DEFAULT 'approve',
ADD COLUMN     "reason" TEXT;
