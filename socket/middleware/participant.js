const globalService = require("../../services/global");
const MeetingParticipant = require("../../models/meetingParticipant");

const socketParticipantAuth = async (socket, next) => {
    try {
        const { meetingId, participantId, displayName } = socket.handshake.auth || {};

        if (!meetingId || !participantId || !displayName) {
            return next(new Error("unauthorized"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: {
                _id: participantId,
                meetingId,
                displayName,
                joinStatus: "accepted",
            },
        });

        if (!participant) {
            return next(new Error("unauthorized"));
        }

        socket.participantId = String(participantId);
        socket.displayName = displayName;
        socket.meetingId = String(meetingId);
        socket.isHost = participant.isHost;
        next();
    } catch (error) {
        next(new Error("unauthorized"));
    }
};

module.exports = socketParticipantAuth;
