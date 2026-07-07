const globalService = require("../../services/global");
const Meeting = require("../../models/meeting");
const MeetingParticipant = require("../../models/meetingParticipant");
const User = require("../../models/user");

const getRoomId = (meetingId) => meetingId.toString();

const formatSocketUser = (user) => ({
    userId: user._id,
    fullName: user.fullName,
    profilePicture: user.profilePicture,
});

module.exports = (io, socket) => {
    socket.on("join-room", async ({ meetingId }, callback) => {
        try {
            if (!meetingId) {
                return callback?.({ success: false, message: "meetingId is required" });
            }

            const meeting = await globalService.findById({
                model: Meeting,
                id: meetingId,
            });

            if (!meeting || meeting.status === "ended") {
                return callback?.({ success: false, message: "Meeting not found or ended" });
            }

            if (meeting.status === "scheduled") {
                await globalService.updateById({
                    model: Meeting,
                    id: meetingId,
                    update: { status: "active" },
                });
            }

            const participant = await globalService.findOne({
                model: MeetingParticipant,
                filter: {
                    meeting: meetingId,
                    user: socket.userId,
                    joinStatus: "accepted",
                },
            });

            if (!participant) {
                return callback?.({ success: false, message: "Join request not accepted" });
            }

            const roomId = getRoomId(meetingId);
            socket.join(roomId);
            socket.data.meetingId = roomId;
            socket.data.userId = socket.userId;

            await globalService.updateById({
                model: MeetingParticipant,
                id: participant._id,
                update: { socketId: socket.id, isActive: true, leftAt: null },
            });

            const user = await globalService.findById({
                model: User,
                id: socket.userId,
                projection: { fullName: 1, profilePicture: 1 },
            });

            const activeParticipants = await globalService.findMany({
                model: MeetingParticipant,
                filter: {
                    meeting: meetingId,
                    joinStatus: "accepted",
                    isActive: true,
                    socketId: { $ne: null },
                },
                options: {
                    populate: { path: "user", select: "fullName profilePicture" },
                },
            });

            socket.emit("room-participants", {
                participants: activeParticipants
                    .filter((p) => p.socketId !== socket.id)
                    .map((p) => ({
                        socketId: p.socketId,
                        ...formatSocketUser(p.user),
                    })),
            });

            socket.to(roomId).emit("user-joined", {
                socketId: socket.id,
                ...formatSocketUser(user),
            });

            callback?.({ success: true, meetingId: roomId });
        } catch (error) {
            callback?.({ success: false, message: error.message });
        }
    });

    socket.on("leave-room", async ({ meetingId }) => {
        try {
            const roomId = getRoomId(meetingId || socket.data.meetingId);
            if (!roomId) return;

            await globalService.updateOne({
                model: MeetingParticipant,
                filter: { meeting: roomId, user: socket.userId },
                update: {
                    isActive: false,
                    socketId: null,
                    leftAt: new Date(),
                },
            });

            socket.to(roomId).emit("user-left", {
                socketId: socket.id,
                userId: socket.userId,
            });

            socket.leave(roomId);
            socket.data.meetingId = null;
        } catch (error) {
            console.log("leave-room error:", error.message);
        }
    });
};
