const bcrypt = require("bcrypt");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");

exports.hash = async (text) => {
    return await bcrypt.hash(text, 10);
}

exports.compare = async (plainText, hashedText) => {
    return await bcrypt.compare(plainText, hashedText);
};

exports.generateOTP = () => {
    return crypto.randomInt(100000, 1000000).toString();
};

exports.generateToken = (payload) => {
    return jwt.sign(payload, process.env.JWT_SECRET, { expiresIn: "12h" });    
};