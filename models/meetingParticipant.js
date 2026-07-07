const mongoose = require("mongoose");

const meetingParticipantSchema = new mongoose.Schema(
    {
        meetingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Meeting",
            required: true,
            index: true,
        },

        displayName: {
            type: String,
            required: true,
            trim: true,
            maxlength: 60,
        },

        isHost: {
            type: Boolean,
            default: false,
        },

        socketId: {
            type: String,
            default: null,
        },

        joinStatus: {
            type: String,
            enum: ["pending", "accepted", "rejected"],
            default: "pending",
        },

        isActive: {
            type: Boolean,
            default: false,
        },

        joinedAt: {
            type: Date,
            default: null,
        },

        leftAt: {
            type: Date,
            default: null,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("MeetingParticipant", meetingParticipantSchema);
