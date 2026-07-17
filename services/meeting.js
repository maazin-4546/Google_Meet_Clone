const Meeting = require("../models/meeting");
const MeetingParticipant = require("../models/meetingParticipant");
const globalService = require("./global");
const { generateMeetingCode, buildMeetingLink } = require("../utils/meeting");

exports.formatParticipant = (participant) => ({
    id: participant._id,
    displayName: participant.displayName,
    userId: participant.userId,
    isHost: participant.isHost,
    socketId: participant.socketId,
    joinStatus: participant.joinStatus,
    joinedAt: participant.joinedAt,
});

exports.formatMeetingResponse = (meeting) => ({
    id: meeting._id,
    meetingCode: meeting.meetingCode,
    meetingLink: meeting.meetingLink,
    title: meeting.title,
    type: meeting.type,
    status: meeting.status,
    hostParticipantId: meeting.hostParticipantId,
    description: meeting.description,
    scheduledAt: meeting.scheduledAt,
    endAt: meeting.endAt,
    googleCalendarLink: meeting.googleCalendarLink,
});

exports.getMeetingByCode = async (meetingCode) => {
    return globalService.findOne({
        model: Meeting,
        filter: {
            meetingCode: meetingCode.toUpperCase(),
            status: { $in: ["scheduled", "active"] },
        },
    });
};

exports.activateMeetingIfScheduled = async (meeting) => {
    if (meeting.status === "scheduled") {
        await globalService.updateById({
            model: Meeting,
            id: meeting._id,
            update: { status: "active" },
        });
        meeting.status = "active";
    }
};

exports.createMeetingRecord = async ({ title, type, status, description, scheduledAt, endAt, googleCalendarLink, createdByUserId, meetingCode }) => {
    const code = meetingCode || generateMeetingCode();
    const meetingLink = buildMeetingLink(code);

    return globalService.create({
        model: Meeting,
        data: {
            title: title || "",
            meetingCode: code,
            meetingLink,
            type,
            status,
            description: description || "",
            scheduledAt,
            endAt,
            googleCalendarLink: googleCalendarLink || "",
            createdByUserId: createdByUserId || null,
        },
    });
};

exports.createHostParticipant = async (meetingId, displayName, userId = null) => {
    const participant = await globalService.create({
        model: MeetingParticipant,
        data: {
            meetingId,
            userId,
            displayName,
            isHost: true,
            joinStatus: "accepted",
            isActive: false,
            joinedAt: new Date(),
        },
    });

    await globalService.updateById({
        model: Meeting,
        id: meetingId,
        update: { hostParticipantId: participant._id },
    });

    return participant;
};

exports.isMeetingHost = async (meetingId, { participantId, userId }) => {
    if (!userId && !participantId) return false;
    const identityFilter = userId ? { userId } : { _id: participantId };
    const participant = await globalService.findOne({
        model: MeetingParticipant,
        filter: { ...identityFilter, meetingId, isHost: true },
    });
    return Boolean(participant);
};

exports.prepareParticipantEntry = async (participantId) => {
    return globalService.updateById({
        model: MeetingParticipant,
        id: participantId,
        update: {
            isActive: false,
            joinedAt: new Date(),
            leftAt: null,
        },
    });
};

exports.buildJoinResponse = (meeting, joinStatus, participant) => ({
    joinStatus,
    meeting: exports.formatMeetingResponse(meeting),
    participantId: participant?._id,
    userId: participant?.userId,
    displayName: participant?.displayName,
    isHost: participant?.isHost || false,
});
