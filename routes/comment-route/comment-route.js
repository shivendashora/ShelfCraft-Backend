const express = require("express");

const router = express.Router();
const { prisma } = require("../../lib/prisma");
const { isAuthenticated } = require("../../middlewares/commonMiddleWare");
const { Queue } = require("bullmq")
const notificationQueue = new Queue("notification",{
    connection : {
        host: process.env.REDIS_HOST || "127.0.0.1",
        port: Number(process.env.REDIS_PORT) || 6379
    }
})

const MAX_INT = 2147483647; // largest id a Postgres INTEGER column can hold


const triggerNotification = async (authorId,userId,bookId,message) => {

    await notificationQueue.add("notification",{
        "authorId":authorId,
        "userId":userId,
        "bookId":bookId,
        "message":message,
    },
    )

}


router.post("/:bookId", isAuthenticated, async (req, res) => {

    const bookId = Number(req.params.bookId);
    const userId = req.user.id;
    const { text } = req.body ?? {};
    const authorId = Number(req.body?.authorId); // the user receiving the comment or reply
    // id of the comment being replied to; null or missing for a normal comment
    const rawReplyCommentId = req.body?.replyCommentId;
    const replyCommentId = rawReplyCommentId === null || rawReplyCommentId === undefined ? null : Number(rawReplyCommentId);

    if (!Number.isInteger(bookId) || bookId <= 0 || bookId > MAX_INT) {
        return res.status(400).json({
            "message": "Invalid book ID"
        })
    }

    if (!Number.isInteger(authorId) || authorId <= 0 || authorId > MAX_INT) {
        return res.status(400).json({
            "message": "Invalid author ID"
        })
    }

    if (replyCommentId !== null && (!Number.isInteger(replyCommentId) || replyCommentId <= 0 || replyCommentId > MAX_INT)) {
        return res.status(400).json({
            "message": "Invalid reply comment ID"
        })
    }

    if (typeof text !== "string" || !text.trim()) {
        return res.status(400).json({
            "message": "Comment text is required"
        })
    }

    try {
        const book = await prisma.book.findUnique({
            where: { id: bookId },
            select: { id: true }
        })

        if (!book) {
            return res.status(404).json({
                "message": "Book does not exist"
            })
        }

        if (replyCommentId !== null) {
            const repliedComment = await prisma.comments.findUnique({
                where: { id: replyCommentId },
                select: { bookId: true }
            })

            // a reply has to answer a comment on the same book
            if (!repliedComment || repliedComment.bookId !== bookId) {
                return res.status(404).json({
                    "message": "Comment being replied to does not exist"
                })
            }
        }

        const author = await prisma.user.findUnique({
            where: { id: authorId },
            select: { id: true }
        })

        if (!author) {
            return res.status(404).json({
                "message": "Author does not exist"
            })
        }

        const comment = await prisma.comments.create({
            data: {
                text: text.trim(),
                userId : authorId,
                bookId : bookId,
                replyUserId : userId,
                replyCommentId : replyCommentId
            }
        });
 
        triggerNotification(
            authorId,
            userId,
            bookId,
            text.trim()
        );


        return res.status(201).json({
            "message": "Comment added successfully",
            "data": comment
        })
    } catch (e) {
        console.log(e);
        return res.status(500).json({
            "message": "Could not add comment"
        })
    }

})
router.get("/:bookId", isAuthenticated, async (req, res) => {

    const bookId = Number(req.params.bookId)
    const userId = Number(req.user.id)

    if (!Number.isInteger(bookId) || bookId <= 0 || bookId > MAX_INT) {
        return res.status(400).json({
            "message": "Invalid book ID"
        })
    }

    try {
        const book = await prisma.book.findUnique({
            where: { id: bookId },
            select: { id: true }
        })

        if (!book) {
            return res.status(404).json({
                "message": "Book does not exist"
            })
        }
        // one query: the names of the receiver (user) and writer (replyUser) come with each comment
        const comments = await prisma.comments.findMany({
            where:{
                bookId : bookId,
            },
            orderBy: { id: "asc" },
            include: {
                user: { select: { name: true } },
                replyUser: { select: { name: true } }
            }
        });

        const finalCommentData = comments.map(({ id, text, userId, bookId, replyUserId, replyCommentId, user, replyUser }) => ({
            id,
            text,
            bookId,
            userId, // receiver (the frontend uses the ids for the Reply button)
            replyUserId, // writer
            replyCommentId, // the comment this replies to, null for a normal comment
            name: user.name,
            ...(replyUser && { reply_user_name: replyUser.name })
        }));

        return res.status(200).json({
            "message": "Comment fetched successfully",
            "data": finalCommentData
        })
    } catch (e) {
        console.log(e);
        return res.status(500).json({
            "message": "Could fetch comments"
        })
    }

})


module.exports = {
    commentRoute: router
}
