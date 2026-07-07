const globalService = require("../../services/global");
const ChatMessage = require("../../models/chatMessage");

module.exports = (io, socket) => {
    socket.on("chat-message", async ({ meetingId, message }) => {
        try {
            const roomId = (meetingId || socket.data.meetingId)?.toString();
            const text = message?.trim();
            if (!roomId || !text || !socket.participantId) return;

            const chatMessage = await globalService.create({
                model: ChatMessage,
                data: {
                    meetingId: roomId,
                    participantId: socket.participantId,
                    displayName: socket.displayName,
                    message: text,
                },
            });

            const payload = {
                message: chatMessage.message,
                senderId: socket.participantId,
                displayName: socket.displayName,
                socketId: socket.id,
                createdAt: chatMessage.createdAt,
            };

            socket.emit("chat-message", payload);
            socket.to(roomId).emit("chat-message", payload);
        } catch (error) {
            console.log("chat-message error:", error.message);
            socket.emit("chat-error", { message: "Failed to send message" });
        }
    });
};
