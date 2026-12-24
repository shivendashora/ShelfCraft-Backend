/*
  Warnings:

  - A unique constraint covering the columns `[thumbnailId]` on the table `Book` will be added. If there are existing duplicate values, this will fail.
  - Added the required column `thumbnailId` to the `Book` table without a default value. This is not possible if the table is not empty.

*/
-- AlterTable
ALTER TABLE "Book" ADD COLUMN     "thumbnailId" INTEGER NOT NULL;

-- CreateTable
CREATE TABLE "Thumbnails" (
    "id" SERIAL NOT NULL,
    "thumbnailPath" TEXT NOT NULL,

    CONSTRAINT "Thumbnails_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "Book_thumbnailId_key" ON "Book"("thumbnailId");

-- AddForeignKey
ALTER TABLE "Book" ADD CONSTRAINT "Book_thumbnailId_fkey" FOREIGN KEY ("thumbnailId") REFERENCES "Thumbnails"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
