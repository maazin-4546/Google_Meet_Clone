const globalService = require("../../services/global");
const ChatMessage = require("../../models/chatMessage");
const User = require("../../models/user");

module.exports = (io, socket) => {
    socket.on("chat-message", async ({ meetingId, message }) => {
        try {
            const roomId = (meetingId || socket.data.meetingId)?.toString();
            const text = message?.trim();
            if (!roomId || !text || !socket.userId) return;

            const chatMessage = await globalService.create({
                model: ChatMessage,
                data: {
                    meeting: roomId,
                    user: socket.userId,
                    message: text,
                },
            });

            const user = await globalService.findById({
                model: User,
                id: socket.userId,
                projection: { fullName: 1, profilePicture: 1 },
            });

            const payload = {
                message: chatMessage.message,
                senderId: String(socket.userId),
                socketId: socket.id,
                fullName: user?.fullName || "User",
                profilePicture: user?.profilePicture || "",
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
