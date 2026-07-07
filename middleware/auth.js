const jwt = require("jsonwebtoken");
const { sendError } = require("../utils/responseWrapper");

const authUser = (req, res, next) => {
    try {
        const authHeader = req.headers.authorization;

        if (!authHeader || !authHeader.startsWith("Bearer ")) {
            return sendError(res, req.__("unauthorized"));
        }

        const token = authHeader.split(" ")[1];
        const decoded = jwt.verify(token, process.env.JWT_SECRET);

        req.userId = decoded.id;
        next();
        
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("unauthorized"));
    }
};

module.exports = authUser;