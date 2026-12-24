const router = require("express").Router()
const { generateToken, hashPassword, verifyPassword, decodeToken } = require("../../helpers/authHelper");
const { prisma } = require("../../lib/prisma");
const { upload } = require("../../middlewares/commonMiddleWare");

//user sign up route 
// upload.none() parses multipart/form-data (FormData) with text fields only
router.post("/auth/sign-up", upload.none(), async (req, res) => {
    console.log("User to be added..", req.body?.email); // never log the password

    try {

        const { name, email, password } = req.body ?? {};

        if (!name || !email || !password) {
            return res.status(400).json({
                "message": "name, email and password are required"
            })
        }

        const hashed_password = await hashPassword(password);

        const userData = await prisma.user.create({
            data: {
                name: name,
                email: email,
                password: hashed_password
            }
        })

        // never send the password hash back
        const { password: _, ...safeUser } = userData;

        return res.json({
            "message": "Sucessfully Signed up User",
            "data": safeUser
        })
    }

    catch (e) {
        console.log(e);
        res.status(500).json({
            "message": "Could not add user"
        })
    }
})

//user sig in route 
router.post("/auth/sign-in", upload.none(), async (req, res) => {
    console.log("User to be signed in", req.body?.email); // never log the password


    try {

        const { email, password } = req.body ?? {};

        if (!email || !password) {
            return res.status(400).json({
                "message": "email and password are required"
            })
        }

        const userData = await prisma.user.findUnique({
            where: { email: email }
        })

        if (!userData || !(await verifyPassword(password, userData.password))) {
            return res.status(401).json({
                "message": "Invalid email or password"
            })
        }

        const { access_token, refresh_token } = generateToken(userData.id);

        return res.status(200).json({
            "message": "Successfull user sign-in",
            "access_token": access_token,
            "refresh_token": refresh_token,
            "type": "bearer",
            // who logged in, so the frontend can show their name (never the password)
            "user": { id: userData.id, name: userData.name, email: userData.email }
        })
    }

    catch (e) {
        console.log(e);
        return res.status(500).json({
            "message": "Could not access server"
        })
    }
})

// swaps a valid refresh token for a new access + refresh token pair
router.post("/auth/refresh", async (req, res) => {
    const { refresh_token } = req.body ?? {};

    if (!refresh_token) {
        return res.status(400).json({
            "message": "refresh_token is required"
        })
    }

    let userId;
    try {
        userId = decodeToken(refresh_token, "refresh");
    }
    catch (e) {
        return res.status(401).json({
            "message": "Session expired, please sign in again"
        })
    }

    try {
        const userData = await prisma.user.findUnique({
            where: { id: userId },
            select: { id: true }
        })

        if (!userData) {
            return res.status(401).json({
                "message": "User doesn't exist"
            })
        }

        const { access_token, refresh_token: new_refresh_token } = generateToken(userData.id);

        return res.status(200).json({
            "message": "Token refreshed",
            "access_token": access_token,
            "refresh_token": new_refresh_token,
            "type": "bearer"
        })
    }
    catch (e) {
        console.log(e);
        return res.status(500).json({
            "message": "Could not access server"
        })
    }
})

module.exports = {
    authRoute: router
}

