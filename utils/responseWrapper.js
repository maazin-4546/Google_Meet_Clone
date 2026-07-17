exports.sendSuccess = (res, statusCode, message, data = undefined) => {
    return res.status(statusCode).send({
        success: true,
        message,
        data,
    });
};

exports.sendError = (res, message, error = null, statusCode = 400) => {
    return res.status(statusCode).send({
        success: false,
        message,
        ...(error && { error: error?.message || error }),
    });
};  