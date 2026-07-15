const globalService = require("../../services/global");
const Meeting = require("../../models/meeting");
const MeetingParticipant = require("../../models/meetingParticipant");
const elevenLabsStt = require("../../services/elevenLabsStt");

const getRoomId = (meetingId) => meetingId.toString();

const formatSocketParticipant = (participant) => ({
    participantId: participant._id,
    displayName: participant.displayName,
    isHost: participant.isHost,
});

module.exports = (io, socket) => {
    socket.on("join-room", async ({ meetingId }, callback) => {
        try {
            const roomMeetingId = meetingId || socket.meetingId;
            if (!roomMeetingId) {
                return callback?.({ success: false, message: "meetingId is required" });
            }

            if (String(roomMeetingId) !== String(socket.meetingId)) {
                return callback?.({ success: false, message: "Invalid meeting" });
            }

            const meeting = await globalService.findById({
                model: Meeting,
                id: roomMeetingId,
            });

            if (!meeting || meeting.status === "ended") {
                return callback?.({ success: false, message: "Meeting not found or ended" });
            }

            if (meeting.status === "scheduled") {
                await globalService.updateById({
                    model: Meeting,
                    id: roomMeetingId,
                    update: { status: "active" },
                });
            }

            const participant = await globalService.findOne({
                model: MeetingParticipant,
                filter: {
                    _id: socket.participantId,
                    meetingId: roomMeetingId,
                    joinStatus: "accepted",
                },
            });

            if (!participant) {
                return callback?.({ success: false, message: "Join request not accepted" });
            }

            const roomId = getRoomId(roomMeetingId);
            socket.join(roomId);
            socket.data.meetingId = roomId;
            socket.data.participantId = socket.participantId;

            await globalService.updateById({
                model: MeetingParticipant,
                id: participant._id,
                update: { socketId: socket.id, isActive: true, leftAt: null },
            });

            const activeParticipants = await globalService.findMany({
                model: MeetingParticipant,
                filter: {
                    meetingId: roomMeetingId,
                    joinStatus: "accepted",
                    isActive: true,
                    socketId: { $ne: null },
                },
            });

            socket.emit("room-participants", {
                participants: activeParticipants
                    .filter((p) => p.socketId !== socket.id)
                    .map((p) => ({
                        socketId: p.socketId,
                        ...formatSocketParticipant(p),
                    })),
            });

            socket.to(roomId).emit("user-joined", {
                socketId: socket.id,
                ...formatSocketParticipant(participant),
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

            if (elevenLabsStt.hasSession(socket.id)) {
                elevenLabsStt.closeSession(socket.id);
                socket.to(roomId).emit("subtitle-stopped", {
                    participantId: socket.participantId,
                    displayName: socket.displayName,
                    socketId: socket.id,
                    meetingId: roomId,
                });
            }

            await globalService.updateOne({
                model: MeetingParticipant,
                filter: { meetingId: roomId, _id: socket.participantId },
                update: {
                    isActive: false,
                    socketId: null,
                    leftAt: new Date(),
                },
            });

            socket.to(roomId).emit("user-left", {
                socketId: socket.id,
                participantId: socket.participantId,
            });

            socket.leave(roomId);
            socket.data.meetingId = null;
        } catch (error) {
            console.log("leave-room error:", error.message);
        }
    });
};
