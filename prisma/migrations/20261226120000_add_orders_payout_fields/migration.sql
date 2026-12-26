-- AlterTable
ALTER TABLE "Orders" ADD COLUMN     "payoutStatus" TEXT NOT NULL DEFAULT 'NOT_SENT',
ADD COLUMN     "sellerAmount" DECIMAL(12,2);
