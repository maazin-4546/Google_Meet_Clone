const globalService = require("../../services/global");
const MeetingParticipant = require("../../models/meetingParticipant");
const elevenLabsStt = require("../../services/elevenLabsStt");
const meetingEvents = require("./meeting.events");
const webrtcEvents = require("./webrtc.events");
const chatEvents = require("./chat.events");
const screenEvents = require("./screen.events");
const subtitleEvents = require("./subtitle.events");

const registerSocketEvents = (io, socket) => {
    meetingEvents(io, socket);
    webrtcEvents(io, socket);
    chatEvents(io, socket);
    screenEvents(io, socket);
    subtitleEvents(io, socket);

    socket.on("disconnect", async () => {
        try {
            elevenLabsStt.closeSession(socket.id);

            const { meetingId, participantId } = socket.data;

            if (meetingId && participantId) {
                await globalService.updateOne({
                    model: MeetingParticipant,
                    filter: { meetingId, _id: participantId },
                    update: {
                        isActive: false,
                        socketId: null,
                        leftAt: new Date(),
                    },
                });

                socket.to(meetingId).emit("user-left", {
                    socketId: socket.id,
                    participantId,
                });
            }

            console.log("Disconnected:", socket.id);
        } catch (error) {
            console.log("disconnect error:", error.message);
        }
    });
};

module.exports = registerSocketEvents;
