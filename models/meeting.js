const mongoose = require("mongoose");

const meetingSchema = new mongoose.Schema(
    {
        title: {
            type: String,
            trim: true,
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
            ref: "MeetingParticipant",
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
    },
    { timestamps: true }
);

module.exports = mongoose.model("Meeting", meetingSchema);
