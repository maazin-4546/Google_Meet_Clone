const resolveMeetingInfo = (participant, meeting) => {
    const meetingRef = meeting || participant?.meeting;

    if (!meetingRef) {
        return { meetingId: null, meetingCode: null };
    }

    const meetingId = meetingRef._id?.toString?.() || meetingRef.toString?.() || meetingRef;
    const meetingCode = meetingRef.meetingCode || null;

    return { meetingId, meetingCode };
};

const formatJoinRequest = (participant, meeting) => {
    const user = participant.user || {};
    const { meetingId, meetingCode } = resolveMeetingInfo(participant, meeting);

    return {
        participantId: participant._id,
        userId: user._id?.toString?.() || user._id,
        fullName: user.fullName,
        email: user.email,
        profilePicture: user.profilePicture,
        joinStatus: participant.joinStatus,
        requestedAt: participant.createdAt,
        meetingId,
        meetingCode,
    };
};

const emitJoinRequest = (io, meeting, participant, user) => {
    if (!io || !participant?._id || !user?._id || !meeting) return;

    const { meetingId, meetingCode } = resolveMeetingInfo(participant, meeting);

    io.to(String(meetingId)).emit("join-request", {
        participantId: participant._id,
        userId: user._id?.toString?.() || user._id,
        fullName: user.fullName,
        email: user.email,
        profilePicture: user.profilePicture,
        meetingId,
        meetingCode,
    });
};

const emitJoinResponse = (io, userId, payload) => {
    if (!io || !userId) return;
    const room = String(userId);
    io.to(room).emit("join-response", payload);
};

module.exports = {
    formatJoinRequest,
    emitJoinRequest,
    emitJoinResponse,
};
