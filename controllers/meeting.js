const Meeting = require("../models/meeting");
const MeetingParticipant = require("../models/meetingParticipant");
const User = require("../models/user");
const globalService = require("../services/global");
const { sendSuccess, sendError } = require("../utils/responseWrapper");
const { generateMeetingCode, buildMeetingLink, buildGoogleCalendarLink } = require("../utils/meeting");
const { formatJoinRequest, emitJoinRequest, emitJoinResponse } = require("../utils/meetingSocket");

const formatParticipant = (participant) => ({
    id: participant.user._id,
    fullName: participant.user.fullName,
    email: participant.user.email,
    profilePicture: participant.user.profilePicture,
    socketId: participant.socketId,
    joinStatus: participant.joinStatus,
    joinedAt: participant.joinedAt,
});

const formatMeetingResponse = (meeting) => ({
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

const getMeetingByCode = async (meetingCode) => {
    return globalService.findOne({
        model: Meeting,
        filter: {
            meetingCode: meetingCode.toUpperCase(),
            status: { $in: ["scheduled", "active"] },
        },
    });
};

const activateMeetingIfScheduled = async (meeting) => {
    if (meeting.status === "scheduled") {
        await globalService.updateById({
            model: Meeting,
            id: meeting._id,
            update: { status: "active" },
        });
        meeting.status = "active";
    }
};

const createMeetingRecord = async ({ title, type, status, hostId, description, scheduledAt, endAt, googleCalendarLink }) => {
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

const addHostParticipant = async (meetingId, userId) => {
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

exports.startInstantMeeting = async (req, res) => {
    try {
        const { title } = req.body;

        const meeting = await createMeetingRecord({
            title,
            type: "instant",
            status: "active",
            hostId: req.userId,
        });

        await addHostParticipant(meeting._id, req.userId);

        return sendSuccess(res, 201, req.__("instant_meeting_created_successfully"), formatMeetingResponse(meeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.createMeetingForLater = async (req, res) => {
    try {
        const { title } = req.body;

        const meeting = await createMeetingRecord({
            title,
            type: "later",
            status: "scheduled",
            hostId: req.userId,
        });

        return sendSuccess(res, 201, req.__("meeting_for_later_created_successfully"), formatMeetingResponse(meeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.scheduleMeeting = async (req, res) => {
    try {
        const { title, description, scheduledAt, endAt } = req.body;

        if (!title || !scheduledAt || !endAt) {
            return sendError(res, req.__("required_fields"));
        }

        const startDate = new Date(scheduledAt);
        const endDate = new Date(endAt);

        if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
            return sendError(res, req.__("invalid_schedule_time"));
        }

        if (startDate >= endDate) {
            return sendError(res, req.__("invalid_schedule_time"));
        }

        const meetingCode = generateMeetingCode();
        const meetingLink = buildMeetingLink(meetingCode);
        const googleCalendarLink = buildGoogleCalendarLink({
            title,
            description,
            startAt: startDate,
            endAt: endDate,
            meetingLink,
        });

        const meeting = await createMeetingRecord({
            title,
            type: "scheduled",
            status: "scheduled",
            hostId: req.userId,
            description,
            scheduledAt: startDate,
            endAt: endDate,
            googleCalendarLink,
        });

        return sendSuccess(res, 201, req.__("meeting_scheduled_successfully"), formatMeetingResponse(meeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

const prepareParticipantEntry = async (participantId) => {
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

const respondJoin = (res, req, meeting, joinStatus, messageKey, statusCode = 200) => {
    return sendSuccess(res, statusCode, req.__(messageKey), {
        joinStatus,
        meeting: formatMeetingResponse(meeting),
    });
};

exports.joinMeeting = async (req, res) => {
    try {
        const { meetingCode } = req.params;
        const io = req.app.get("io");

        if (!meetingCode) {
            return sendError(res, req.__("required_fields"));
        }

        const meeting = await getMeetingByCode(meetingCode);
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        await activateMeetingIfScheduled(meeting);

        const isHost = meeting.host.toString() === req.userId.toString();
        const user = await globalService.findById({
            model: User,
            id: req.userId,
            projection: { fullName: 1, email: 1, profilePicture: 1 },
        });

        if (!user) {
            return sendError(res, req.__("user_not_found"));
        }

        let participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { meeting: meeting._id, user: req.userId },
        });

        if (isHost) {
            if (!participant) {
                participant = await globalService.create({
                    model: MeetingParticipant,
                    data: {
                        meeting: meeting._id,
                        user: req.userId,
                        joinStatus: "accepted",
                        isActive: false,
                        joinedAt: new Date(),
                    },
                });
            }

            await prepareParticipantEntry(participant._id);
            return respondJoin(res, req, meeting, "accepted", "meeting_joined_successfully");
        }

        if (participant?.joinStatus === "accepted") {
            await prepareParticipantEntry(participant._id);
            return respondJoin(res, req, meeting, "accepted", "meeting_joined_successfully");
        }

        if (participant?.joinStatus === "pending") {
            return respondJoin(res, req, meeting, "pending", "join_request_pending");
        }

        if (participant?.joinStatus === "rejected") {
            participant = await globalService.updateById({
                model: MeetingParticipant,
                id: participant._id,
                update: { joinStatus: "pending", isActive: false, leftAt: null },
            });

            if (!participant) {
                return sendError(res, req.__("join_request_not_found"));
            }

            emitJoinRequest(io, meeting, participant, user);
            return respondJoin(res, req, meeting, "pending", "join_request_sent");
        }

        participant = await globalService.create({
            model: MeetingParticipant,
            data: {
                meeting: meeting._id,
                user: req.userId,
                joinStatus: "pending",
                isActive: false,
            },
        });

        emitJoinRequest(io, meeting, participant, user);

        return respondJoin(res, req, meeting, "pending", "join_request_sent", 201);
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.getJoinRequests = async (req, res) => {
    try {
        const { meetingId } = req.params;

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        if (meeting.host.toString() !== req.userId.toString()) {
            return sendError(res, req.__("unauthorized"));
        }

        const requests = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meeting: meetingId, joinStatus: "pending" },
            options: {
                populate: { path: "user", select: "fullName email profilePicture" },
                sort: { createdAt: -1 },
            },
        });

        return sendSuccess(
            res,
            200,
            req.__("join_requests_fetched_successfully"),
            requests.map((request) => formatJoinRequest(request, meeting))
        );
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.acceptJoinRequest = async (req, res) => {
    try {
        const { meetingId, userId } = req.body;

        if (!meetingId || !userId) {
            return sendError(res, req.__("required_fields"));
        }

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        if (meeting.host.toString() !== req.userId.toString()) {
            return sendError(res, req.__("unauthorized"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { meeting: meetingId, user: userId, joinStatus: "pending" },
        });

        if (!participant) {
            return sendError(res, req.__("join_request_not_found"));
        }

        await globalService.updateById({
            model: MeetingParticipant,
            id: participant._id,
            update: { joinStatus: "accepted", joinedAt: new Date() },
        });

        emitJoinResponse(io, userId, {
            status: "accepted",
            meeting: formatMeetingResponse(meeting),
            meetingCode: meeting.meetingCode,
        });

        return sendSuccess(res, 200, req.__("join_request_accepted"), {
            userId,
            joinStatus: "accepted",
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.rejectJoinRequest = async (req, res) => {
    try {
        const { meetingId, userId } = req.body;

        if (!meetingId || !userId) {
            return sendError(res, req.__("required_fields"));
        }

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        if (meeting.host.toString() !== req.userId.toString()) {
            return sendError(res, req.__("unauthorized"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { meeting: meetingId, user: userId, joinStatus: "pending" },
        });

        if (!participant) {
            return sendError(res, req.__("join_request_not_found"));
        }

        await globalService.updateById({
            model: MeetingParticipant,
            id: participant._id,
            update: { joinStatus: "rejected", isActive: false },
        });

        emitJoinResponse(io, userId, {
            status: "rejected",
            meeting: formatMeetingResponse(meeting),
        });

        return sendSuccess(res, 200, req.__("join_request_rejected"), {
            userId,
            joinStatus: "rejected",
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.getParticipants = async (req, res) => {
    try {
        const { meetingId } = req.params;

        const meeting = await globalService.findById({
            model: Meeting,
            id: meetingId,
        });

        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { meeting: meetingId, user: req.userId, joinStatus: "accepted" },
        });

        if (!participant) {
            return sendError(res, req.__("not_a_meeting_participant"));
        }

        const participants = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meeting: meetingId, joinStatus: "accepted", isActive: true },
            options: {
                populate: { path: "user", select: "fullName email profilePicture" },
            },
        });

        return sendSuccess(
            res,
            200,
            req.__("participants_fetched_successfully"),
            participants.map(formatParticipant)
        );
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.endMeeting = async (req, res) => {
    try {
        const { meetingId } = req.params;

        const meeting = await globalService.findById({
            model: Meeting,
            id: meetingId,
        });

        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        if (meeting.host.toString() !== req.userId.toString()) {
            return sendError(res, req.__("unauthorized"));
        }

        if (meeting.status === "ended") {
            return sendError(res, req.__("meeting_already_ended"));
        }

        const updatedMeeting = await globalService.updateById({
            model: Meeting,
            id: meetingId,
            update: { status: "ended" },
            options: { new: true },
        });

        await globalService.updateMany({
            model: MeetingParticipant,
            filter: { meeting: meetingId, isActive: true },
            update: { isActive: false, socketId: null, leftAt: new Date() },
        });

        return sendSuccess(res, 200, req.__("meeting_ended_successfully"), formatMeetingResponse(updatedMeeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};
