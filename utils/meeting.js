const crypto = require("crypto");

exports.generateMeetingCode = () => {
    return crypto.randomBytes(4).toString("hex").toUpperCase();
};

exports.buildMeetingLink = (meetingCode) => {
    const baseUrl = process.env.APP_URL || `http://localhost:${process.env.PORT || 5000}`;
    return `${baseUrl}/join/${meetingCode}`;
};

const formatGoogleDate = (date) => {
    return date.toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";
};

exports.buildGoogleCalendarLink = ({ title, description, startAt, endAt, meetingLink }) => {
    const end = endAt || new Date(startAt.getTime() + 60 * 60 * 1000);

    const params = new URLSearchParams({
        action: "TEMPLATE",
        text: title || "Video Meeting",
        details: `${description || ""}\n\nJoin meeting: ${meetingLink}`.trim(),
        dates: `${formatGoogleDate(startAt)}/${formatGoogleDate(end)}`,
    });

    return `https://calendar.google.com/calendar/render?${params.toString()}`;
};
