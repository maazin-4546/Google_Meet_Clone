const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema({
    title: {
        type: String,
        trim: true,
        maxlength: 120,
        default: "",
    },

    meetingCode: {
        type: String,
        required: true,
        unique: true,
        uppercase: true,
        trim: true,
        index: true,
    },

    meetingLink: {
        type: String,
        default: "",
    },

    hostParticipantId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "meeting_participant",
        default: null,
        index: true,
    },

    createdByUserId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
        index: true,
    },

    type: {
        type: String,
        enum: ["instant", "later", "scheduled"],
        required: true,
    },

    status: {
        type: String,
        enum: ["scheduled", "active", "ended"],
        default: "scheduled",
    },

    description: {
        type: String,
        trim: true,
        maxlength: 1000,
        default: "",
    },

    scheduledAt: {
        type: Date,
        default: null,
    },

    endAt: {
        type: Date,
        default: null,
    },

    googleCalendarLink: {
        type: String,
        default: "",
    },

}, { timestamps: true });

module.exports = mongoose.model("meeting", meetingSchema);
