const { Server } = require("socket.io");
const registerSocketEvents = require("../socket/events");
const socketParticipantAuth = require("../socket/middleware/participant");

exports.initSocket = (server) => {
    const io = new Server(server, {
        cors: {
            origin: "*",
            methods: ["GET", "POST"],
        },
    });

    return io;
};

exports.initSocketHandlers = (io) => {
    io.use(socketParticipantAuth);

    io.on("connection", (socket) => {
        if (socket.participantId) {
            socket.join(socket.participantId);
        }
        console.log("Connected:", socket.id, "participant:", socket.participantId, socket.displayName);
        registerSocketEvents(io, socket);
    });
};