const router = require("express").Router();
const { prisma } = require("../../lib/prisma");
const { isAuthenticated,upload } = require("../../middlewares/commonMiddleWare");
const { redis } = require("ioredis");


//fetching books data from db (public: anyone can browse)
router.get("/books/getListedBooks", async (req, res) => {
    console.log("fetching listed books from db...");
    const skip = Number(req.query.skip);
    const limit = Number(req.query.limit);


    try {
        const booksData = await prisma.book.findMany({
            where: {
                stock: { gt: 0 },
                price: { lte: 500 },
            },
            orderBy: { createdAt: "desc" },
            take: limit || 5,
            skip: skip || 0,
            select: {
                id: true,
                title: true,
                price: true,
                description: true,
                stock: true,
                author: {
                    select: { id: true, name: true }
                },
                thumbnails:{
                    select:{
                        thumbnailPath:true
                    }
                }
            },
        });

        // e.g. http://localhost:8000 (or SERVER_URL from .env when deployed)
        const serverUrl = process.env.SERVER_URL || `${req.protocol}://${req.get("host")}`;

        const data = booksData.map(({ thumbnails, ...book }) => {
            const storedPath = thumbnails?.thumbnailPath;
            let thumbnailPath = null;

            if (storedPath?.startsWith("http")) {
                thumbnailPath = storedPath; // seeded books already have a full image url
            } else if (storedPath) {
                // normalise Windows backslashes and make sure it starts with a single "/"
                const urlPath = "/" + storedPath.replace(/\\/g, "/").replace(/^\/+/, "");
                thumbnailPath = serverUrl + encodeURI(urlPath);
            }

            return { ...book, thumbnailPath };
        });

        return res.json({
            "message": "Successfully fetched books data",
            "skip": skip,
            "limit": limit,
            "data": data
        })
    }
    catch (e) {
        console.log(e);
        return res.status(500).json({
            "message": "Unable to fetch books data"
        })

    }
})


router.post("/books/addBooks", isAuthenticated,upload.single('thumbnail'), async (req, res) => {
    console.log("Adding books to db...");
    const { title, description, price, stock } = req.body;
    const  file  = req.file

    if (!file) {
    return res.status(400).json({ message: "Thumbnail image is required" });
    }
    
    try {
        const existing = await prisma.book.findFirst({
            where: {
                title: title,
            }
        })

        if (existing) {
            return res.status(400).json({
                "message": "Book already exists"
            })
        }
        

        // use the exact name multer saved the file under (see commonMiddleWare.js)
        const thumbnailPath = `/uploads/${file.filename}`;

        const thumbnailRecord = await prisma.thumbnails.create({
            
            data:{thumbnailPath : thumbnailPath}
        })

        const bookRecord = await prisma.book.create({
            data: {
                title,
                description,
                price: Number(price),
                stock: Number(stock),
                authorId: req.user.id, 
                thumbnailId : Number(thumbnailRecord.id)
            }
        });
        return res.status(201).json({
            "message": "Successfully added book data",
            "data": bookRecord
        })
    }
    catch (e) {
        console.log(e);
        return res.status(500).json({ message: "Something went wrong" });
    }
})


router.put("/books/updateBooks/:id", isAuthenticated, async (req, res) => {
    try {
        const bookId = Number(req.params.id);
        const { title, description, price, stock } = req.body;

        if (!Number.isInteger(bookId) || bookId <= 0) {
            return res.status(400).json({
                message: "Invalid book ID"
            });
        }

        const numericPrice = Number(price);
        const numericStock = Number(stock);

        if (
            !Number.isFinite(numericPrice) ||
            !Number.isInteger(numericStock) ||
            numericPrice < 0 ||
            numericStock < 0
        ) {
            return res.status(400).json({
                message: "Invalid price or stock"
            });
        }

        // Check whether book exists and belongs to user
        const bookData = await prisma.book.findFirst({
            where: {
                id: bookId,
                authorId: req.user.id
            }
        });

        if (!bookData) {
            return res.status(404).json({
                message: "Book does not exist or you don't have permission to update it"
            });
        }

        if (
            bookData.title === title &&
            bookData.description === description &&
            bookData.price === numericPrice &&
            bookData.stock === numericStock
        ) {
            return res.status(400).json({
                message: "Nothing to update. Data is already up to date."
            });
        }


        const updatedBookData = await prisma.book.update({
            where: {
                id: bookId
            },
            data: {
                title,
                description,
                price: numericPrice,
                stock: numericStock
            }
        });

        return res.status(200).json({
            message: "Successfully updated book data",
            data: updatedBookData
        });

    } catch (error) {
        console.error("Book update error:", error);

        return res.status(500).json({
            message: "Failed to update book"
        });
    }
});

router.delete("/books/deleteBook/:id", isAuthenticated, async (req, res) => {
    try {
        const bookId = Number(req.params.id);

        if (!Number.isInteger(bookId) || bookId <= 0) {
            return res.status(400).json({
                message: "Invalid book ID"
            });
        }

        const bookData = await prisma.book.findFirst({
            where: {
                id: bookId,
                authorId: req.user.id
            }
        });

        if (!bookData) {
            return res.status(404).json({
                message: "Book does not exist or you don't have permission to delete it"
            });
        }

        // Delete the book
        const deletedBook = await prisma.book.delete({
            where: {
                id: bookId
            }
        });

        

        return res.status(200).json({
            message: "Book successfully deleted",
            data: deletedBook
        });

    } catch (error) {
        console.error("Book deletion error:", error);

        return res.status(500).json({
            message: "Failed to delete book"
        });
    }
});



module.exports = {
    booksRoute: router
}
