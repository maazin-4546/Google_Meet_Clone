const socketAuth = require("./middleware/auth");
const registerSocketEvents = require("./events");

const initSocketHandlers = (io) => {
    io.use(socketAuth);

    io.on("connection", (socket) => {
        if (socket.userId) {
            socket.join(String(socket.userId));
        }
        console.log("Connected:", socket.id, "user:", socket.userId);
        registerSocketEvents(io, socket);
    });
};

module.exports = initSocketHandlers;
