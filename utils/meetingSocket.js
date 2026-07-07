const formatJoinRequest = (participant, meeting) => ({
    participantId: participant._id,
    displayName: participant.displayName,
    joinStatus: participant.joinStatus,
    requestedAt: participant.createdAt,
    meetingId: meeting?._id?.toString?.() || meeting?.toString?.() || meeting,
    meetingCode: meeting?.meetingCode || null,
});

const emitJoinRequest = (io, meeting, participant) => {
    if (!io || !participant?._id || !meeting) return;

    const meetingId = meeting._id?.toString?.() || meeting.toString?.() || meeting;

    io.to(String(meetingId)).emit("join-request", {
        participantId: participant._id,
        displayName: participant.displayName,
        meetingId,
        meetingCode: meeting.meetingCode,
    });
};

const emitJoinResponse = (io, participantId, payload) => {
    if (!io || !participantId) return;
    io.to(String(participantId)).emit("join-response", payload);
};

module.exports = {
    formatJoinRequest,
    emitJoinRequest,
    emitJoinResponse,
};
