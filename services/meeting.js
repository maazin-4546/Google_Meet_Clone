const Meeting = require("../models/meeting");
const MeetingParticipant = require("../models/meetingParticipant");
const globalService = require("./global");
const { generateMeetingCode, buildMeetingLink } = require("../utils/meeting");

exports.formatParticipant = (participant) => ({
    id: participant.user._id,
    fullName: participant.user.fullName,
    email: participant.user.email,
    profilePicture: participant.user.profilePicture,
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
    host: meeting.host,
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

exports.createMeetingRecord = async ({ title, type, status, hostId, description, scheduledAt, endAt, googleCalendarLink }) => {
    const meetingCode = generateMeetingCode();
    const meetingLink = buildMeetingLink(meetingCode);

    return globalService.create({
        model: Meeting,
        data: {
            title: title || "",
            meetingCode,
            meetingLink,
            host: hostId,
            type,
            status,
            description: description || "",
            scheduledAt,
            endAt,
            googleCalendarLink: googleCalendarLink || "",
        },
    });
};

exports.addHostParticipant = async (meetingId, userId) => {
    await globalService.create({
        model: MeetingParticipant,
        data: {
            meeting: meetingId,
            user: userId,
            joinStatus: "accepted",
            isActive: true,
            joinedAt: new Date(),
        },
    });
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

exports.buildJoinResponse = (meeting, joinStatus) => ({
    joinStatus,
    meeting: formatMeetingResponse(meeting),
});