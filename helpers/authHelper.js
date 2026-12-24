const jwt = require("jsonwebtoken");
const bcrypt = require("bcryptjs");
const signature = process.env.SIGNATURE;

if (!signature) {
    throw new Error("SIGNATURE is not set. Copy .env.example to .env and set it.");
}

const generateToken=(UserId)=>{
    console.log("Generating token...");

    if(!UserId){
        return 
    }
    const token = jwt.sign({
        "exp" : Math.floor(Date.now() / 1000) + (30 * 60),
        "data":UserId,
        "type":"access"
    },signature);

    const refreshToken = jwt.sign({
        "exp" : Math.floor(Date.now() / 1000) + (60 * 60),
        "data":UserId,
        "type":"refresh"
    },signature);

    return {
        "access_token"  : token,
        "refresh_token" : refreshToken
    }


}

const hashPassword = async (password)=>{
    console.log('hashing password...');
    return await bcrypt.hash(password, 10);
}

// type stops a refresh token being used as an access token, and the other way round
const decodeToken=(token, type = "access")=>{
    const payload = jwt.verify(token, signature); // throws if token is fake or expired
    if (payload.type !== type) {
        throw new Error(`Expected a ${type} token`);
    }
    return payload.data;
}

const verifyPassword = async (password,hashedPassword)=>{
    console.log("Verifying password...");
    return await bcrypt.compare(password, hashedPassword);
}

module.exports={
    generateToken,
    verifyPassword,
    hashPassword,
    decodeToken
}