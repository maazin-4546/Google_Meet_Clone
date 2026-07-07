const Meeting = require("../models/meeting");
const MeetingParticipant = require("../models/meetingParticipant");
const globalService = require("../services/global");
const meetingService = require("../services/meeting");
const { sendSuccess, sendError } = require("../utils/responseWrapper");
const { formatJoinRequest, emitJoinRequest, emitJoinResponse } = require("../utils/meetingSocket");
const { generateMeetingCode, buildMeetingLink, buildGoogleCalendarLink } = require("../utils/meeting");

exports.startInstantMeeting = async (req, res) => {
    try {
        const { title, hostName } = req.body;

        if (!hostName?.trim()) {
            return sendError(res, req.__("required_fields"));
        }

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "instant",
            status: "active",
        });

        const participant = await meetingService.createHostParticipant(meeting._id, hostName.trim());

        return sendSuccess(res, 201, req.__("instant_meeting_created_successfully"), {
            ...meetingService.formatMeetingResponse(meeting),
            participantId: participant._id,
            displayName: participant.displayName,
            isHost: true,
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.createMeetingForLater = async (req, res) => {
    try {
        const { title, hostName } = req.body;

        if (!hostName?.trim()) {
            return sendError(res, req.__("required_fields"));
        }

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "later",
            status: "scheduled",
        });

        const participant = await meetingService.createHostParticipant(meeting._id, hostName.trim());

        return sendSuccess(res, 201, req.__("meeting_for_later_created_successfully"), {
            ...meetingService.formatMeetingResponse(meeting),
            participantId: participant._id,
            displayName: participant.displayName,
            isHost: true,
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.scheduleMeeting = async (req, res) => {
    try {
        const { title, description, scheduledAt, endAt, hostName } = req.body;

        if (!title || !scheduledAt || !hostName?.trim()) {
            return sendError(res, req.__("required_fields"));
        }

        const startDate = new Date(scheduledAt);
        const endDate = endAt ? new Date(endAt) : null;

        if (Number.isNaN(startDate.getTime())) {
            return sendError(res, req.__("invalid_schedule_time"));
        }

        if (endDate && Number.isNaN(endDate.getTime())) {
            return sendError(res, req.__("invalid_schedule_time"));
        }

        if (endDate && startDate >= endDate) {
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
            description,
            scheduledAt: startDate,
            endAt: endDate,
            googleCalendarLink,
        });

        const participant = await meetingService.createHostParticipant(meeting._id, hostName.trim());
        meeting.hostParticipantId = participant._id;

        return sendSuccess(res, 201, req.__("meeting_scheduled_successfully"), {
            ...meetingService.formatMeetingResponse(meeting),
            participantId: participant._id,
            displayName: participant.displayName,
            isHost: true,
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.joinMeeting = async (req, res) => {
    try {
        const { meetingCode } = req.params;
        const { displayName, participantId: existingParticipantId } = req.body;
        const io = req.app.get("io");

        if (!meetingCode || !displayName?.trim()) {
            return sendError(res, req.__("required_fields"));
        }

        const name = displayName.trim();

        const meeting = await meetingService.getMeetingByCode(meetingCode);
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        await meetingService.activateMeetingIfScheduled(meeting);

        let participant = null;

        if (existingParticipantId) {
            participant = await globalService.findOne({
                model: MeetingParticipant,
                filter: { _id: existingParticipantId, meetingId: meeting._id },
            });
        }

        if (participant?.isHost) {
            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(
                res,
                200,
                req.__("meeting_joined_successfully"),
                meetingService.buildJoinResponse(meeting, "accepted", participant)
            );
        }

        if (participant?.joinStatus === "accepted") {
            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(
                res,
                200,
                req.__("meeting_joined_successfully"),
                meetingService.buildJoinResponse(meeting, "accepted", participant)
            );
        }

        if (participant?.joinStatus === "pending") {
            return sendSuccess(
                res,
                200,
                req.__("join_request_pending"),
                meetingService.buildJoinResponse(meeting, "pending", participant)
            );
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

            emitJoinRequest(io, meeting, participant);
            return sendSuccess(
                res,
                200,
                req.__("join_request_sent"),
                meetingService.buildJoinResponse(meeting, "pending", participant)
            );
        }

        participant = await globalService.create({
            model: MeetingParticipant,
            data: {
                meetingId: meeting._id,
                displayName: name,
                joinStatus: "pending",
                isActive: false,
            },
        });

        emitJoinRequest(io, meeting, participant);

        return sendSuccess(
            res,
            201,
            req.__("join_request_sent"),
            meetingService.buildJoinResponse(meeting, "pending", participant)
        );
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

        const requests = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meetingId, joinStatus: "pending" },
            options: { sort: { createdAt: -1 } },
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
        const { meetingId, participantId } = req.body;

        if (!meetingId || !participantId) {
            return sendError(res, req.__("required_fields"));
        }

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { _id: participantId, meetingId, joinStatus: "pending" },
        });

        if (!participant) {
            return sendError(res, req.__("join_request_not_found"));
        }

        await globalService.updateById({
            model: MeetingParticipant,
            id: participant._id,
            update: { joinStatus: "accepted", joinedAt: new Date() },
        });

        emitJoinResponse(io, participantId, {
            status: "accepted",
            meeting: meetingService.formatMeetingResponse(meeting),
            meetingCode: meeting.meetingCode,
        });

        return sendSuccess(res, 200, req.__("join_request_accepted"), {
            participantId,
            displayName: participant.displayName,
            joinStatus: "accepted",
            hostParticipantId: meeting.hostParticipantId,
        });
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.rejectJoinRequest = async (req, res) => {
    try {
        const { meetingId, participantId } = req.body;

        if (!meetingId || !participantId) {
            return sendError(res, req.__("required_fields"));
        }

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { _id: participantId, meetingId, joinStatus: "pending" },
        });

        if (!participant) {
            return sendError(res, req.__("join_request_not_found"));
        }

        await globalService.updateById({
            model: MeetingParticipant,
            id: participant._id,
            update: { joinStatus: "rejected", isActive: false },
        });

        emitJoinResponse(io, participantId, {
            status: "rejected",
            meeting: meetingService.formatMeetingResponse(meeting),
        });

        return sendSuccess(res, 200, req.__("join_request_rejected"), {
            participantId,
            displayName: participant.displayName,
            joinStatus: "rejected",
            hostParticipantId: meeting.hostParticipantId,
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

        const participants = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meetingId, joinStatus: "accepted", isActive: true },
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
        const { participantId } = req.body;

        if (!participantId) {
            return sendError(res, req.__("required_fields"));
        }

        const meeting = await globalService.findById({
            model: Meeting,
            id: meetingId,
        });

        if (!meeting) {
            return sendError(res, req.__("meeting_not_found"));
        }

        const isHost = await meetingService.isMeetingHost(meetingId, participantId);
        if (!isHost) {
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
            filter: { meetingId, isActive: true },
            update: { isActive: false, socketId: null, leftAt: new Date() },
        });

        return sendSuccess(res, 200, req.__("meeting_ended_successfully"), meetingService.formatMeetingResponse(updatedMeeting));
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};
