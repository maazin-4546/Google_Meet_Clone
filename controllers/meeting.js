const mongoose = require("mongoose");
const Meeting = require("../models/meeting");
const globalService = require("../services/global");
const meetingService = require("../services/meeting");
const elevenLabsStt = require("../services/elevenLabsStt");
const MeetingParticipant = require("../models/meetingParticipant");
const { sendSuccess, sendError } = require("../utils/responseWrapper");
const { formatJoinRequest, emitJoinRequest, emitJoinResponse } = require("../utils/meetingSocket");
const { generateMeetingCode, buildMeetingLink, buildGoogleCalendarLink } = require("../utils/meeting");

const getDisplayName = (req, suppliedName) => {
    if (req.user) return req.user.fullName.trim();
    return typeof suppliedName === "string" ? suppliedName.trim() : "";
};

const isValidName = (name) => name.length > 0 && name.length <= 60;
const isValidId = (id) => mongoose.isObjectIdOrHexString(id);
const isValidOptionalText = (value, maxLength) =>
    value === undefined ||
    value === null ||
    (typeof value === "string" && value.trim().length <= maxLength);

const isMeetingHost = (req, meetingId, guestParticipantId) =>
    meetingService.isMeetingHost(meetingId, {
        userId: req.userId,
        participantId: guestParticipantId,
    });

exports.startInstantMeeting = async (req, res) => {
    try {
        const { title, hostName } = req.body;
        const displayName = getDisplayName(req, hostName);
        if (!isValidName(displayName) || !isValidOptionalText(title, 120))
            return sendError(res, req.__("required_fields"));

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "instant",
            status: "active",
            createdByUserId: req.userId,
        });

        const participant = await meetingService.createHostParticipant(meeting._id, displayName, req.userId);
        meeting.hostParticipantId = participant._id;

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
        const displayName = getDisplayName(req, hostName);
        if (!isValidName(displayName) || !isValidOptionalText(title, 120))
            return sendError(res, req.__("required_fields"));

        const meeting = await meetingService.createMeetingRecord({
            title,
            type: "later",
            status: "scheduled",
            createdByUserId: req.userId,
        });

        const participant = await meetingService.createHostParticipant(meeting._id, displayName, req.userId);
        meeting.hostParticipantId = participant._id;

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
        const displayName = getDisplayName(req, hostName);

        if (
            typeof title !== "string" ||
            !title.trim() ||
            title.trim().length > 120 ||
            !isValidOptionalText(description, 1000) ||
            !scheduledAt ||
            !isValidName(displayName)
        )
            return sendError(res, req.__("schedule_meeting_required_fields"));

        const startDate = new Date(scheduledAt);
        const endDate = endAt ? new Date(endAt) : null;

        if (Number.isNaN(startDate.getTime()))
            return sendError(res, req.__("invalid_schedule_time"));

        if (endDate && Number.isNaN(endDate.getTime()))
            return sendError(res, req.__("invalid_schedule_time"));

        if (endDate && startDate >= endDate)
            return sendError(res, req.__("invalid_schedule_date"));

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
            createdByUserId: req.userId,
            meetingCode,
        });

        const participant = await meetingService.createHostParticipant(meeting._id, displayName, req.userId);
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
        const { displayName, participantId } = req.body;
        const io = req.app.get("io");
        const name = getDisplayName(req, displayName);

        if (typeof meetingCode !== "string" || !meetingCode.trim() || !isValidName(name))
            return sendError(res, req.__("join_meeting_required_fields"));

        const meeting = await meetingService.getMeetingByCode(meetingCode);
        if (!meeting) return sendError(res, req.__("meeting_not_found"));

        await meetingService.activateMeetingIfScheduled(meeting);

        let participant = null;

        if (req.userId) {
            participant = await globalService.findOne({
                model: MeetingParticipant,
                filter: { meetingId: meeting._id, userId: req.userId },
            });
        } else if (participantId && isValidId(participantId)) {
            participant = await globalService.findOne({
                model: MeetingParticipant,
                filter: { _id: participantId, meetingId: meeting._id },
            });
        }

        if (participant?.isHost) {
            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(res, 200, req.__("meeting_joined_successfully"), meetingService.buildJoinResponse(meeting, "accepted", participant));
        }

        if (participant?.joinStatus === "accepted") {
            await meetingService.prepareParticipantEntry(participant._id);
            return sendSuccess(res, 200, req.__("meeting_joined_successfully"), meetingService.buildJoinResponse(meeting, "accepted", participant));
        }

        if (participant?.joinStatus === "pending") {
            return sendSuccess(res, 200, req.__("join_request_pending"), meetingService.buildJoinResponse(meeting, "pending", participant));
        }

        if (participant?.joinStatus === "rejected") {
            participant = await globalService.updateById({
                model: MeetingParticipant,
                id: participant._id,
                update: { joinStatus: "pending", isActive: false, leftAt: null },
            });

            if (!participant) return sendError(res, req.__("join_request_not_found"));

            emitJoinRequest(io, meeting, participant);
            return sendSuccess(res, 200, req.__("join_request_sent"), meetingService.buildJoinResponse(meeting, "pending", participant));
        }

        participant = await globalService.create({
            model: MeetingParticipant,
            data: {
                meetingId: meeting._id,
                userId: req.userId || null,
                displayName: name,
                joinStatus: "pending",
                isActive: false,
            },
        });

        emitJoinRequest(io, meeting, participant);
        return sendSuccess(res, 201, req.__("join_request_sent"), meetingService.buildJoinResponse(meeting, "pending", participant));

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.getJoinRequests = async (req, res) => {
    try {
        const { meetingId } = req.params;
        const { hostParticipantId } = req.query;

        if (!isValidId(meetingId))
            return sendError(res, req.__("meeting_id_required"));

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) return sendError(res, req.__("meeting_not_found"));
        if (!await isMeetingHost(req, meetingId, hostParticipantId))
            return sendError(res, req.__("unauthorized"), null, 403);

        const requests = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meetingId, joinStatus: "pending" },
            options: { sort: { createdAt: -1 } },
        });

        return sendSuccess(res, 200,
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
        const { meetingId, participantId, hostParticipantId } = req.body;

        if (!isValidId(meetingId) || !isValidId(participantId))
            return sendError(res, req.__("accept_join_request_required_fields"));

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) return sendError(res, req.__("meeting_not_found"));
        if (!await isMeetingHost(req, meetingId, hostParticipantId))
            return sendError(res, req.__("unauthorized"), null, 403);

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { _id: participantId, meetingId, joinStatus: "pending" },
        });

        if (!participant) return sendError(res, req.__("join_request_not_found"));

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
        const { meetingId, participantId, hostParticipantId } = req.body;

        if (!isValidId(meetingId) || !isValidId(participantId))
            return sendError(res, req.__("accept_join_request_required_fields"));

        const io = req.app.get("io");

        const meeting = await globalService.findById({ model: Meeting, id: meetingId });
        if (!meeting) return sendError(res, req.__("meeting_not_found"));
        if (!await isMeetingHost(req, meetingId, hostParticipantId))
            return sendError(res, req.__("unauthorized"), null, 403);

        const participant = await globalService.findOne({
            model: MeetingParticipant,
            filter: { _id: participantId, meetingId, joinStatus: "pending" },
        });

        if (!participant) return sendError(res, req.__("join_request_not_found"));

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
        if (!isValidId(meetingId)) return sendError(res, req.__("meeting_id_required"));

        const meeting = await globalService.findById({
            model: Meeting,
            id: meetingId,
        });

        if (!meeting) return sendError(res, req.__("meeting_not_found"));

        const participants = await globalService.findMany({
            model: MeetingParticipant,
            filter: { meetingId, joinStatus: "accepted", isActive: true },
        });

        return sendSuccess(res, 200, req.__("participants_fetched_successfully"), participants.map(meetingService.formatParticipant));

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.getSubtitleConfig = async (req, res) => {
    try {
        return sendSuccess(res, 200, req.__("subtitle_config_fetched_successfully"), elevenLabsStt.getSubtitleConfig);
    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.endMeeting = async (req, res) => {
    try {
        const { meetingId } = req.params;
        const { participantId } = req.body;

        if (!isValidId(meetingId) || (!req.userId && !isValidId(participantId)))
            return sendError(res, req.__("accept_join_request_required_fields"));

        const meeting = await globalService.findById({
            model: Meeting,
            id: meetingId,
        });

        if (!meeting) return sendError(res, req.__("meeting_not_found"));

        const host = await isMeetingHost(req, meetingId, participantId);
        if (!host) return sendError(res, req.__("unauthorized"), null, 403);
        if (meeting.status === "ended") return sendError(res, req.__("meeting_already_ended"));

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

        return sendSuccess(res, 200,
            req.__("meeting_ended_successfully"),
            meetingService.formatMeetingResponse(updatedMeeting)
        );

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};
