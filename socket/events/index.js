const globalService = require("../../services/global");
const MeetingParticipant = require("../../models/meetingParticipant");
const meetingEvents = require("./meeting.events");
const webrtcEvents = require("./webrtc.events");
const chatEvents = require("./chat.events");
const screenEvents = require("./screen.events");

const registerSocketEvents = (io, socket) => {
    meetingEvents(io, socket);
    webrtcEvents(io, socket);
    chatEvents(io, socket);
    screenEvents(io, socket);

    socket.on("disconnect", async () => {
        try {
            const { meetingId, userId } = socket.data;

            if (meetingId) {
                await globalService.updateOne({
                    model: MeetingParticipant,
                    filter: { meeting: meetingId, user: userId },
                    update: {
                        isActive: false,
                        socketId: null,
                        leftAt: new Date(),
                    },
                });

                socket.to(meetingId).emit("user-left", {
                    socketId: socket.id,
                    userId,
                });
            }

            console.log("Disconnected:", socket.id);
        } catch (error) {
            console.log("disconnect error:", error.message);
        }
    });
};

module.exports = registerSocketEvents;
