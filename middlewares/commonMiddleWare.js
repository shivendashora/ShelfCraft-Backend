const { decodeToken } = require("../helpers/authHelper");
const { prisma } = require("../lib/prisma");
const multer = require("multer");

const isAuthenticated = async (req, res, next) => {
    const authHeader = req.headers.authorization;          
    if (!authHeader || !authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ message: "Not authenticated" });
    }

    const token = authHeader.split(" ")[1];

    try {
        const userId = decodeToken(token);                  

        const user = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true, name: true, email: true }   // don't load the password
        });

        if (!user) {
            return res.status(401).json({ message: "User doesn't exist" });
        }

        req.user = user;   
        next();
    } catch (e) {
        return res.status(401).json({ message: "Invalid or expired token" });
    }
}

const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, './uploads/');
    },
    filename: function (req, file, cb) {
        cb(null, file.originalname + '-' + Date.now() + '.jpg');
    }
});

const upload = multer({ storage })

module.exports = { isAuthenticated,upload };