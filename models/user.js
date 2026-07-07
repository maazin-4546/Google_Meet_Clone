const mongoose = require("mongoose");

const userSchema = new mongoose.Schema({
    fullName: {
        type: String,
        required: true,
        trim: true,
    },

    email: {
        type: String,
        required: true,
        unique: true,
        lowercase: true,
        trim: true,
        index: true,
    },

    password: {
        type: String,
        required: true,
    },

    profilePicture: {
        type: String,
        default: "",
    },

    isActive: {
        type: Boolean,
        default: true,
    },

    isVerified: {
        type: Boolean,
        default: false,
    },

    provider: {
        type: String,
        default: null,
        enum: ["google", "facebook"],
    },

    otp: String,
    otpExpiry: Date,

},
    { timestamps: true, }
);

module.exports = mongoose.model("User", userSchema);