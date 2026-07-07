const mongoose = require("mongoose");

const chatMessageSchema = new mongoose.Schema(
    {
        meetingId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "Meeting",
            required: true,
            index: true,
        },

        participantId: {
            type: mongoose.Schema.Types.ObjectId,
            ref: "MeetingParticipant",
            required: true,
        },

        displayName: {
            type: String,
            required: true,
            trim: true,
        },

        message: {
            type: String,
            required: true,
            trim: true,
        },
    },
    { timestamps: true }
);

module.exports = mongoose.model("ChatMessage", chatMessageSchema);
