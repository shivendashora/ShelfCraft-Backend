-- AlterTable
ALTER TABLE "Comments" ADD COLUMN     "replyCommentId" INTEGER;

-- AddForeignKey
ALTER TABLE "Comments" ADD CONSTRAINT "Comments_replyCommentId_fkey" FOREIGN KEY ("replyCommentId") REFERENCES "Comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;
