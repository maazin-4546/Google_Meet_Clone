const mongoose = require("mongoose");

const meetingParticipantSchema = new mongoose.Schema(
    {
        meeting: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Meeting",
            required: true,
            index: true,
        },

        user: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "User",
            required: true,
            index: true,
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

meetingParticipantSchema.index({ meeting: 1, user: 1 }, { unique: true });

module.exports = mongoose.model("MeetingParticipant", meetingParticipantSchema);
