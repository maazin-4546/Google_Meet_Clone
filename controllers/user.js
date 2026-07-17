const User = require("../models/user");
const sendMail = require("../utils/mailSender");
const globalService = require("../services/global");
const { sendSuccess, sendError } = require("../utils/responseWrapper");
const { hash, compare, generateToken, generateOTP } = require("../utils/auth");

exports.register = async (req, res) => {
    try {
        const { fullName, email, password } = req.body;

        if (!fullName || !email || !password)
            return sendError(res, req.__("register_required_fields"));

        const existingUser = await globalService.findOne({
            model: User,
            filter: { email },
        });

        if (existingUser) return sendError(res, req.__("email_already_exists"));

        const hashedPassword = await hash(password);
        const profilePicture = req.file ? `/uploads/profilePicture/${req.file.filename}` : "";
        const otp = generateOTP();
        const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);


        const newUser = await globalService.create({
            model: User,
            data: {
                fullName,
                email,
                password: hashedPassword,
                profilePicture,
                otp,
                otpExpiry,
            },
        })

        await sendMail({
            email,
            subject: "Verify Your Account - OTP",
            template: "otp",
            data: { fullName, otp },
        });

        return sendSuccess(res, 201, req.__("otp_sent_successfully"), {
            id: newUser._id,
            email,
            isVerified: newUser.isVerified,
        });

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.googleLogin = async (req, res) => {
    try {
        const { fullName, email } = req.body;

        if (!fullName || !email) {
            return sendError(res, "Full name and email are required");
        }

        let user = await globalService.findOne({
            model: User,
            filter: { email },
        });

        // Existing user -> Login
        if (user) {
            const token = generateToken({
                id: user._id,
                email: user.email,
            });

            return sendSuccess(res, 200, "Login successful", {
                token,
                user,
            });
        }

        // New user -> Register
        user = await globalService.create({
            model: User,
            data: {
                fullName,
                email,
                password: "",
                provider: "google",
                isVerified: true,
            },
        });

        const token = generateToken({
            id: user._id,
            email: user.email,
        });

        return sendSuccess(res, 201, "Account created successfully", {
            token,
            user,
        });

    } catch (error) {
        console.log(error);
        return sendError(res, "Something went wrong", error.message);
    }
};

exports.verifyOtp = async (req, res) => {
    try {
        const { id, otp } = req.body;
        if (!id || !otp) return sendError(res, req.__("verify_otp_required_fields"));

        const user = await globalService.findOne({
            model: User,
            filter: { _id: id },
        });

        if (!user) return sendError(res, req.__("user_not_found"));
        if (user.isVerified) return sendError(res, req.__("user_already_verified"));
        if (user.otp !== otp) return sendError(res, req.__("invalid_otp"));

        if (!user.otpExpiry || user.otpExpiry < new Date())
            return sendError(res, req.__("otp_expired"));


        const updatedUser = await globalService.updateById({
            model: User,
            id: user._id,
            update: {
                isVerified: true,
                otp: null,
                otpExpiry: null,
            },
            options: { select: "-password -otp -otpExpiry" },
        });

        if (!updatedUser) return sendError(res, req.__("user_not_found"));

        const token = generateToken({ id: updatedUser._id });

        return sendSuccess(res, 200, req.__("otp_verified_successfully"), {
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                profilePicture: user.profilePicture,
                isVerified: user.isVerified,
            }
        });

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.login = async (req, res) => {
    try {
        const { email, password } = req.body;
        if (!email || !password) return sendError(res, req.__("login_required_fields"));

        const user = await globalService.findOne({
            model: User,
            filter: { email },
        });
        if (!user) return sendError(res, req.__("invalid_credentials"));

        const isMatch = await compare(password, user.password);
        if (!isMatch) return sendError(res, req.__("invalid_credentials"));

        if (!user.isVerified) {
            const otp = generateOTP();
            const otpExpiry = new Date(Date.now() + 10 * 60 * 1000);

            await globalService.updateById({
                model: User,
                id: user._id,
                update: { otp, otpExpiry },
            });

            await sendMail({
                email: user.email,
                subject: "Verify Your Account - OTP",
                template: "otp",
                data: { fullName: user.fullName, otp },
            });

            return sendSuccess(res, 200, req.__("otp_sent_successfully"), {
                id: user._id,
                email: user.email,
            });
        }

        if (!user.isActive) return sendError(res, req.__("user_inactive"));

        const token = generateToken({ id: user._id });

        return sendSuccess(res, 200, req.__("user_logged_in_successfully"), {
            token,
            user: {
                id: user._id,
                fullName: user.fullName,
                email: user.email,
                profilePicture: user.profilePicture,
                isVerified: user.isVerified,
            },
        });

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.viewProfile = async (req, res) => {
    try {
        const user = await globalService.findById({
            model: User,
            id: req.userId,
            projection: { password: 0, otp: 0, otpExpiry: 0 },
        });

        if (!user) return sendError(res, req.__("user_not_found"));
        if (!user.isActive) return sendError(res, req.__("user_inactive"));

        return sendSuccess(res, 200, req.__("profile_fetched_successfully"), {
            id: user._id,
            fullName: user.fullName,
            email: user.email,
            profilePicture: user.profilePicture,
        });

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};

exports.updateProfile = async (req, res) => {
    try {
        const { fullName, email, password } = req.body;
        const updateData = {};

        if (fullName) updateData.fullName = fullName;

        if (email) {
            const existingUser = await globalService.findOne({
                model: User,
                filter: { email, _id: { $ne: req.userId } },
            });
            if (existingUser) return sendError(res, req.__("email_already_exists"));
            updateData.email = email;
        }

        if (password) updateData.password = await hash(password);
        if (req.file) updateData.profilePicture = `/uploads/profilePicture/${req.file.filename}`;
        if (Object.keys(updateData).length === 0) return sendError(res, req.__("required_fields"));

        const user = await globalService.updateById({
            model: User,
            id: req.userId,
            update: updateData,
            options: { new: true, select: "-password -otp -otpExpiry" },
        });

        if (!user) return sendError(res, req.__("user_not_found"));

        return sendSuccess(res, 200, req.__("profile_updated_successfully"), {
            id: user._id,
            fullName: user.fullName,
            email: user.email,
            profilePicture: user.profilePicture,
        });

    } catch (error) {
        console.log(error);
        return sendError(res, req.__("something_went_wrong"), error.message);
    }
};