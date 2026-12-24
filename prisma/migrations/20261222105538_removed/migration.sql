/*
  Warnings:

  - Added the required column `toUserId` to the `notifications` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "notifications" ADD COLUMN     "toUserId" INTEGER NOT NULL;
