const jwt = require("jsonwebtoken");
const User = require("../models/user");
const { sendError } = require("../utils/responseWrapper");

const optionalAuthUser = async (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader) return next();

        if (!authHeader.startsWith("Bearer ")) {
            return sendError(res, req.__("unauthorized"), null, 401);
        }

        const token = authHeader.slice(7).trim();
        if (!token) return sendError(res, req.__("unauthorized"), null, 401);

        const decoded = jwt.verify(token, process.env.JWT_SECRET);
        const user = await User.findOne({
            _id: decoded.id,
            isActive: true,
            isVerified: true,
        }).select("_id fullName");

        if (!user) return sendError(res, req.__("unauthorized"), null, 401);

        req.userId = user._id;
        req.user = user;
        next();
    } catch (error) {
        return sendError(res, req.__("unauthorized"), null, 401);
    }
};

module.exports = optionalAuthUser;
