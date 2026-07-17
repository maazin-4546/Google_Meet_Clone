const jwt = require("jsonwebtoken");
const globalService = require("../../services/global");
const MeetingParticipant = require("../../models/meetingParticipant");

const socketParticipantAuth = async (socket, next) => {
    try {
        const { meetingId, participantId, displayName, token } = socket.handshake.auth || {};

        if (!meetingId || (!token && (!participantId || !displayName))) {
            return next(new Error("unauthorized"));
        }

        let identityFilter;
        if (token) {
            const decoded = jwt.verify(token, process.env.JWT_SECRET);
            identityFilter = { userId: decoded.id };
        } else {
            identityFilter = { _id: participantId, displayName };
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: {
                ...identityFilter,
                meetingId,
                joinStatus: "accepted",
            },
        });

        if (!participant) {
            return next(new Error("unauthorized"));
        }

        socket.participantId = String(participant._id);
        socket.userId = participant.userId ? String(participant.userId) : null;
        socket.displayName = participant.displayName;
        socket.meetingId = String(meetingId);
        socket.isHost = participant.isHost;
        next();
    } catch (error) {
        next(new Error("unauthorized"));
    }
};

module.exports = socketParticipantAuth;
