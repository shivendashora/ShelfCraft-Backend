require("dotenv").config(); // load .env before anything reads process.env
const express = require("express");
const { booksRoute } = require("./routes/books-route/booksRoute");
const { authRoute } = require("./routes/auth-route/authRoute");
const { commentRoute } = require("./routes/comment-route/comment-route");
const { notificationRoute } = require("./routes/notification-route/notifications");
const path = require("path")
const cors = require("cors");
const {prisma} = require("./lib/prisma");
const { seedDb } = require("./seed/seedScript");
const { orderRoute } = require("./routes/order-route/handleOrder");
const port = Number(process.env.PORT) || 8000


const app = express();

// allow the Vite frontend to call this API from the browser
app.use(cors({ origin: process.env.CORS_ORIGIN || "http://localhost:5173" }));

app.use(express.json()) // Implemented to handle json data
app.use(express.urlencoded({ extended: false }))
app.use("/uploads", express.static(path.join(__dirname, "uploads")));

console.log(__dirname);
app.use(booksRoute);
app.use(authRoute);
app.use("/orders",orderRoute);
app.use("/comment", commentRoute);
app.use(notificationRoute);

app.get("/", (req, res) => {
    res.json({
        "message": "Backend running Successfully"
    })
})

app.get("/health", (req, res) => {
    res.json({
        "message": "health router up and running"
    })
})



let server;
const start = async () => {
    await seedDb();
    server = app.listen(port, (err) => {
        if (err) {
            console.log(err);
        }
        else {
            console.log(`Server running on port ${port}`);
        }
    })
}

start().catch(async(err)=>{
    console.log(err);
})

const gracefulShutdown = async () => {
    console.log("Closing server...");

    server.close(async (err) => {
        if (err) {
            console.log(err);
        }

        await prisma.$disconnect();
        console.log("Prisma disconnected");
    });
};

process.on("SIGINT", gracefulShutdown);
process.on("SIGTERM", gracefulShutdown);




