const express = require("express");
const router = express.Router();
const controller = require("../controllers/meeting");

router.post("/instant", controller.startInstantMeeting);
router.post("/later", controller.createMeetingForLater);
router.post("/schedule", controller.scheduleMeeting);
router.post("/join/:meetingCode", controller.joinMeeting);

router.get("/requests/:meetingId", controller.getJoinRequests);
router.post("/accept", controller.acceptJoinRequest);
router.post("/reject", controller.rejectJoinRequest);
router.post("/end/:meetingId", controller.endMeeting);
router.get("/participants/:meetingId", controller.getParticipants);
router.get("/subtitles/config", controller.getSubtitleConfig);

module.exports = router;
