/*
  Warnings:

  - You are about to drop the column `toUserId` on the `Comments` table. All the data in the column will be lost.
  - You are about to drop the column `toUserId` on the `notifications` table. All the data in the column will be lost.

*/
-- DropForeignKey
ALTER TABLE "Comments" DROP CONSTRAINT "Comments_toUserId_fkey";

-- AlterTable
ALTER TABLE "Comments" DROP COLUMN "toUserId";

-- AlterTable
ALTER TABLE "notifications" DROP COLUMN "toUserId";
