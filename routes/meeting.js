const express = require("express");
const router = express.Router();
const controller = require("../controllers/meeting");
const optionalAuthUser = require("../middleware/optionalAuth");

router.post("/instant", optionalAuthUser, controller.startInstantMeeting);
router.post("/later", optionalAuthUser, controller.createMeetingForLater);
router.post("/schedule", optionalAuthUser, controller.scheduleMeeting);
router.post("/join/:meetingCode", optionalAuthUser, controller.joinMeeting);

router.get("/requests/:meetingId", optionalAuthUser, controller.getJoinRequests);
router.post("/accept", optionalAuthUser, controller.acceptJoinRequest);
router.post("/reject", optionalAuthUser, controller.rejectJoinRequest);
router.post("/end/:meetingId", optionalAuthUser, controller.endMeeting);
router.get("/participants/:meetingId", optionalAuthUser, controller.getParticipants);
router.get("/subtitles/config", controller.getSubtitleConfig);

module.exports = router;
