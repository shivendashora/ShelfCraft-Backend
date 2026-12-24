const router = require("express").Router();
const { prisma } = require("../../lib/prisma");
const { isAuthenticated } = require("../../middlewares/commonMiddleWare");
const { Redis } = require("ioredis");

const subscriber = new Redis({
    // ioredis takes host and port at the top level
    host: process.env.REDIS_HOST || "127.0.0.1",
    port: Number(process.env.REDIS_PORT) || 6379
});

// userId -> list of that user's open streams (one per tab)
const connectionMap = new Map()

const addConnection = (userId, res) => {
    const list = connectionMap.get(userId) ?? [];
    list.push(res);
    connectionMap.set(userId, list);
}

// removes only this stream, so closing one tab never drops the user's other tabs
const removeConnection = (userId, res) => {
    const list = (connectionMap.get(userId) ?? []).filter((connection) => connection !== res);
    if (list.length > 0) connectionMap.set(userId, list);
    else connectionMap.delete(userId);
}

const getNotificationsCommon=async(userId)=>{

    try {
        const notifications = await prisma.notifications.findMany({
            where: {
                userId: userId
            },
            include: {
                user: { select: { name: true } },
                fromUser: { select: { name: true } }
            },
            orderBy:{
                "createdAt":"desc"
            }
        });

        const finalNotificationData = notifications.map(({
            id,
            notification,
            userId,
            fromUserId,
            bookId,
            user,
            isSeen,
            fromUser
        }) => ({
            id,
            notification,
            userId,
            fromUserId,
            isSeen,
            bookId,
            name: user.name,
            ...(fromUser && { from_user_name: fromUser.name })
        }));

        return finalNotificationData;

    } catch (e) {
        console.log(e);
        // no res here: the caller catches this and handles the connection
        throw e;
    }

}

subscriber.subscribe("notify-user",(err)=>{
    if(err){
        console.log(err);
    }
    console.log("subscribed successfully");
})

subscriber.on("message", async (channel, message) => {
    try {
        const msgData = JSON.parse(message);

        let userId = Number(msgData.userId);

        const userConnections = connectionMap.get(userId);

        if (userConnections && userConnections.length > 0) {
            const notifications = await getNotificationsCommon(userId);

            // send the update to every open tab of this user
            for (const userConnection of userConnections) {
                userConnection.write(
                    `data: ${JSON.stringify(notifications)}\n\n`
                );
            }
        }

    } catch (error) {
        console.log(error);
    }
});



router.get("/getNotifications", isAuthenticated, async (req, res) => {

    const userId = Number(req.user.id);

    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");

    res.flushHeaders();
    addConnection(userId, res);

    try {
        const notifications = await getNotificationsCommon(userId);
        res.write(`data: ${JSON.stringify(notifications)}\n\n`);

    } catch (error) {
        console.log(error);
        res.end();
        removeConnection(userId, res);
    }

    req.on("close", () => {
        removeConnection(userId, res);
    });
});


router.patch("/updateNotificationSeenStatus",isAuthenticated,async(req,res)=>{
    
    const userId = req.user.id
    try{
        // update() needs a unique field in where; userId is not unique, so use updateMany
        const notificationSeenDataUpdated = await prisma.notifications.updateMany({
            where:{
                userId : userId,
                isSeen : false
            },
            data:{
                isSeen:true
            }
        })
        return res.status(200).json({
            "message":"Successfully Updated notification data",
            "updated": notificationSeenDataUpdated.count
        })
    }
    catch(e){
        console.log(e);
        return res.status(500).json({
            "message":"Could not update notification data"
        })

    }

})


module.exports = {
    notificationRoute: router
}
