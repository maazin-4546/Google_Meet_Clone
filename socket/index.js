const socketParticipantAuth = require("./middleware/participant");
const registerSocketEvents = require("./events");

const initSocketHandlers = (io) => {
    io.use(socketParticipantAuth);

    io.on("connection", (socket) => {
        if (socket.participantId) {
            socket.join(socket.participantId);
        }
        console.log("Connected:", socket.id, "participant:", socket.participantId, socket.displayName);
        registerSocketEvents(io, socket);
    });
};

module.exports = initSocketHandlers;
