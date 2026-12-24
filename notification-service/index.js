require("dotenv").config(); // load .env before anything reads process.env
const express = require("express")
const { Worker } = require("bullmq")
const { prisma } = require("./lib/prisma")
const { Redis } = require("ioredis");


const redisConnection = {
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT) || 6379
}

const publisher = new Redis({
    // ioredis takes host and port at the top level
    ...redisConnection
})

const notifyUser=async(userId)=>{
    await publisher.publish("notify-user",JSON.stringify({ userId }));
}



new Worker("notification", async (notification) => { // notification is queue name 

    try {
        let {authorId, userId,bookId,message} = notification.data;

        console.log(`${authorId} ${userId} ${message} ${bookId}`)
        const notificationData = await prisma.notifications.create({

            data: {
                userId: authorId,
                notification: message,
                bookId: bookId,
                fromUserId:userId
            }
        })

        await notifyUser(authorId); // the receiver of the notification
        return notificationData
    }
    catch (e) {
        console.log("error", e);
    }
}, {
    connection: redisConnection
})



const app = express()
const port = Number(process.env.PORT) || 3000


let server;
const startup = () => {
    console.log(`Gracefully starting the server on ${port}...`)
    server = app.listen(port, () => {
        console.log("Server started")
    })
}

const shutDown = () => {
    server.close(() => {
        console.log("Gracefully Shutting down the server...");
        process.exit(0);
    });

}

try {
    startup()
} catch (err) {
    console.log("error starting up the service", err);
}

process.on('SIGINT', shutDown);
process.on('SIGTERM', shutDown);