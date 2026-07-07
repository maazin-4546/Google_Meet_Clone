const User = require("../models/user");
const Meeting = require("../models/meeting");
const globalService = require("../services/global");
const meetingService = require("../services/meeting");
const MeetingParticipant = require("../models/meetingParticipant");
const { sendSuccess, sendError } = require("../utils/responseWrapper");
const { formatJoinRequest, emitJoinRequest, emitJoinResponse } = require("../utils/meetingSocket");
const { generateMeetingCode, buildMeetingLink, buildGoogleCalendarLink } = require("../utils/meeting");

exports.startInstantMeeting = async (req, res) => {
    try {
        const { title } = req.body;

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "instant",
            status: "active",
            hostId: req.userId,
        });

        await meetingService.addHostParticipant(meeting._id, req.userId);

        return sendSuccess(res, 201, req.__("instant_meeting_created_successfully"), meetingService.formatMeetingResponse(meeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.createMeetingForLater = async (req, res) => {
    try {
        const { title } = req.body;

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "later",
            status: "scheduled",
            hostId: req.userId,
        });

        return sendSuccess(res, 201, req.__("meeting_for_later_created_successfully"), meetingService.formatMeetingResponse(meeting));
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

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "scheduled",
            status: "scheduled",
            hostId: req.userId,
            description,
            scheduledAt: startDate,
            endAt: endDate,
            googleCalendarLink,
        });

        return sendSuccess(res, 201, req.__("meeting_scheduled_successfully"), meetingService.formatMeetingResponse(meeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.joinMeeting = async (req, res) => {
    try {
        const { meetingCode } = req.params;
        const io = req.app.get("io");

        if (!meetingCode) {
            return sendError(res, req.__("required_fields"));
        }

        const meeting = await meetingService.getMeetingByCode(meetingCode);
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        await meetingService.activateMeetingIfScheduled(meeting);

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

            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(res, 200, req.__("meeting_joined_successfully"), meetingService.buildJoinResponse(meeting, "accepted"));
        }

        if (participant?.joinStatus === "accepted") {
            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(res, 200, req.__("meeting_joined_successfully"), meetingService.buildJoinResponse(meeting, "accepted"));
        }

        if (participant?.joinStatus === "pending") {
            return sendSuccess(res, 200, req.__("join_request_pending"), meetingService.buildJoinResponse(meeting, "pending"));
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
            return sendSuccess(res, 200, req.__("join_request_sent"), meetingService.buildJoinResponse(meeting, "pending"));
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

        return sendSuccess(res, 201, req.__("join_request_sent"), meetingService.buildJoinResponse(meeting, "pending"));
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
            meeting: meetingService.formatMeetingResponse(meeting),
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
            meeting: meetingService.formatMeetingResponse(meeting),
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
            participants.map(meetingService.formatParticipant)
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

        return sendSuccess(res, 200, req.__("meeting_ended_successfully"), meetingService.formatMeetingResponse(updatedMeeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};
