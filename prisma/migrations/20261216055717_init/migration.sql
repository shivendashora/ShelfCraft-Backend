-- DropForeignKey
ALTER TABLE "Book" DROP CONSTRAINT "Book_thumbnailId_fkey";

-- AddForeignKey
ALTER TABLE "Book" ADD CONSTRAINT "Book_thumbnailId_fkey" FOREIGN KEY ("thumbnailId") REFERENCES "Thumbnails"("id") ON DELETE CASCADE ON UPDATE CASCADE;
