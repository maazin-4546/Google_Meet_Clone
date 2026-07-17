const mongoose = require("mongoose");

const meetingParticipantSchema = new mongoose.Schema({
    meetingId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "meeting",
        required: true,
        index: true,
    },

    userId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "User",
        default: null,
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

}, { timestamps: true });

meetingParticipantSchema.index(
    { meetingId: 1, userId: 1 },
    {
        unique: true,
        partialFilterExpression: { userId: { $type: "objectId" } },
    }
);

module.exports = mongoose.model("meeting_participant", meetingParticipantSchema);
